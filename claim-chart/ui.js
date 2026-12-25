// Claim chart 分頁的畫面：要件 × 引證矩陣、逐特徵對照表、差異特徵、引用前請確認、輸出 Word。邏輯在 core.js，Word 檔在 docx.js，樣式在 style.css；切分、檢索、計分沿用 index.html 既有函式。
(function(){
  'use strict';
  const HTML=`
      <div class="content">
        <div class="card">
          <div class="card-hd"><div class="step-num">C</div><div class="card-title">Claim chart</div><div class="card-sub">要件 × 引證</div></div>
          <div class="card-body">
            <div class="fg"><label for="ccClaim">請求項</label><textarea id="ccClaim" rows="5" placeholder="貼上請求項全文，獨立項和附屬項可以一起貼"></textarea></div>
            <div class="fg"><label for="ccCits">引證（最多 20 篇）</label><textarea id="ccCits" rows="8" placeholder="引證1(US2019/0304565A1)&#10;貼上引證內容，保留【0012】這類段落編號&#10;&#10;引證2(CN110322923A)&#10;貼上引證內容"></textarea><div class="cc-info" id="ccInfo">尚未解析</div></div>
            <div class="cc-bar">
              <label id="ccNoBox" hidden>比對 <select id="ccNo"></select></label>
              <label>組合最多 <select id="ccMax"><option value="1">1 篇</option><option value="2">2 篇</option><option value="3" selected>3 篇</option></select></label>
              <button class="btn-ghost" type="button" id="ccPull">帶入②或②b 的內容</button>
              <button class="btn-run" type="button" id="ccBtn">產生 claim chart</button>
            </div>
          </div>
        </div>
        <div class="card" id="ccOut" hidden>
          <div class="cc-combo" id="ccCombo"></div>
          <div class="cc-scroll"><table class="cc-table" id="ccTable"></table></div>
          <div class="cc-legend"><span class="yes">有對應</span><span class="part">部分對應</span><span class="no">找不到</span><span class="cc-pickkey">外框＝建議採用</span></div>
          <div class="cc-detail" id="ccDetail"></div>
          <div class="cc-chart" id="ccChart"></div>
          <div class="cc-note cc-foot">顏色是文字比對結果，不等於法律上的「已揭露」，請看段落確認。取消勾選可排除日期太晚的引證。</div>
        </div>
        <div class="cc-store"><span id="ccCount"></span><button class="btn-ghost" type="button" id="ccExport">↓ 匯出按讚紀錄</button><button class="btn-ghost" type="button" id="ccClear">清除</button>
          <div class="cc-note">紀錄含要件與段落文字，只存在這個瀏覽器，不會上傳。匯出檔可能含未公開案件，請依局內規定保管。</div></div>
      </div>
`;
  const C=window.ClaimChart,$=id=>document.getElementById(id);
  let S=null,busy=false,run=0; // S={rows:[{claim,dep,n,text}],elements,multi,cits:[{id,text,use,date}],cells[r][e]={base,ev,passages,judge},lex,open,caseDate}
  const votes=()=>C.load(localStorage);
  // 審查官改判優先，其次是按過讚的段落，最後才是系統初判
  const stateOf=(r,e)=>{const c=S.cells[r][e],s=C.cellState(c.base,c.passages);return c.judge?{...s,level:c.judge,manual:true}:s;};
  const label=e=>S.multi?`項${S.rows[e].claim}-${S.rows[e].n}`:`要件 ${e+1}`;
  const nameOf=r=>S.cits[r].id;

  function claimChoices(){
    const cs=parseClaimSet(normalizeClaimInput(C.numberClaims($('ccClaim').value.trim()))),sel=$('ccNo'),old=sel.value;
    $('ccNoBox').hidden=cs.length<2;
    sel.innerHTML=(cs.length>1?'<option value="all">全部請求項（附屬項只比新增特徵）</option>':'')+cs.map(c=>`<option value="${esc(c.number)}">請求項 ${esc(c.number)}${c.is_independent?'（獨立項）':''}</option>`).join('');
    sel.value=cs.some(c=>c.number===old)&&cs.length>1?old:cs.length>1?'all':cs[0].number;
    return cs;
  }
  function citInfo(){
    const raw=$('ccCits').value;if(!raw.trim()){$('ccInfo').textContent='尚未解析';return;}
    const p=parseBatchCitationsDetailed(raw),n=p.citations.length;
    $('ccInfo').textContent=`辨識到 ${n} 篇：${p.citations.slice(0,4).map(c=>c.citation_id).join('、')}${n>4?'…':''}${n>C.MAX_CITS?`（只做前 ${C.MAX_CITS} 篇）`:''}`;
  }
  function pull(){
    let a=$('mClaim').value.trim(),b=$('mCits').value.trim(),from='批量引證';
    if(!a&&!b){a=$('claimTxt').value.trim();const c=$('citTxt').value.trim();b=c?`引證1(未填公開號)\n${c}`:'';from='單篇比對';}
    if(!a&&!b){toast('「②」和「②b」都還沒有內容',true);return;}
    if(a)$('ccClaim').value=a;if(b)$('ccCits').value=b;claimChoices();citInfo();toast(`已帶入${from}的內容`);
  }

  // 每個候選段落各自計分（伺服器對每段獨立計分），排序後去掉重疊的段落
  async function loadPassages(element,cit){
    const cand=await evidenceCandidates(element,cit.text);
    let list;
    if(cand.fixed)list=[{text:cand.fixed.evidence,score:cand.fixed.score*100}];
    else{
      const rs=await Promise.all(cand.c.map(x=>ScoreApi.call({op:'ev',c:[x]})));
      list=cand.items.map((it,i)=>({text:it.text,score:rs[i].top[0][1]*100})).sort((a,b)=>b.score-a.score);
    }
    const saved=votes(),find=t=>saved.find(v=>v.id===C.voteId(element,cit.id,t))?.vote||'';
    // 按過的段落一定要留在清單裡
    const pool=list.map(p=>({text:p.text,score:Math.round(p.score*10)/10,vote:find(p.text)}));
    const voted=pool.filter(p=>p.vote),keep=C.dedupe([...voted,...C.singlesFirst(pool)],splitSentences,Math.max(5,voted.length));
    return keep.sort((a,b)=>b.score-a.score).map(p=>({...p,where:C.whereOf(cit.text,p.text)}));
  }

  async function build(){
    if(busy)return;
    const all=$('ccClaim').value.trim(),raw=$('ccCits').value.trim();
    if(!all||!raw){toast('請填入請求項與引證',true);return;}
    const cs=claimChoices(),no=$('ccNo').value,{rows,cut}=C.claimRows(cs,no,splitClaimElements),elements=rows.map(x=>x.text);
    if(!rows.length){toast('沒有拆出技術特徵，請檢查請求項',true);return;}
    if(cut)toast(`一次最多 ${C.MAX_ROWS} 個特徵，後面 ${cut} 個沒有比對；請改選單一請求項`,true);
    const parsed=parseBatchCitationsDetailed(raw).citations;if(!parsed.length){toast('沒有辨識到引證',true);return;}
    if(parsed.length>C.MAX_CITS)toast(`一次最多 ${C.MAX_CITS} 篇，已取前 ${C.MAX_CITS} 篇`,true);
    const cits=parsed.slice(0,C.MAX_CITS).map(c=>({id:c.citation_id,text:joinSpacedCjk(c.citation_text),use:true,date:C.day(c.metadata?.['公開日']||c.metadata?.['公告日'])}));
    busy=true;run++;$('ccBtn').disabled=true;showLoad(true);
    try{
      await builtinLexiconReady();activateUserLexicon([...elements,...cits.map(c=>c.text)]);
      const cells=[],saved=votes();
      for(let r=0;r<cits.length;r++){
        step(`[${r+1}/${cits.length}] 找對應段落 · ${cits[r].id}`,8+Math.round(r/cits.length*88));await sleep(8);
        // 這一格以前按過讚，就直接載入段落，讓判斷延續
        cells.push(await Promise.all(elements.map(async t=>{
          const e=await bestEvidence(t,cits[r].text),head=C.voteId(t,cits[r].id,'').split('.').slice(0,2).join('.')+'.';
          return {base:Math.round(e.score*1000)/10,ev:e.evidence,judge:'',passages:saved.some(v=>v.id.startsWith(head))?await loadPassages(t,cits[r]):null};
        })));
        hudFeed(cits[r].id,Math.round(cells[r].reduce((a,c)=>a+c.base,0)/elements.length),'L');
      }
      S={rows,elements,multi:cs.length>1&&no==='all',cits,cells,lex:lexicon([...elements,...cits.map(c=>c.text)].join('\n')),open:null,caseDate:S?.caseDate||''};
      _quote.clear();render();$('ccOut').scrollIntoView({block:'start',behavior:'smooth'});
    }catch(e){console.warn(e);toast('比對中斷：'+e.message,true);}
    finally{await hudHold();showLoad(false);busy=false;$('ccBtn').disabled=false;}
  }

  // 比對當下啟用的詞庫：內建詞彙規則＋判例詞庫＋TIPO／使用者詞庫中有出現的詞
  function lexicon(text){
    const src=_LL?_LL.entries():[],m=new Map(src.map(([zh,en])=>[zhCanon(zh),en])),strict=new Set(src.filter(x=>x[2]==='user').map(x=>zhCanon(x[0]))),t=zhCanon(text),memo=new Map();
    const res=(ZH_EN||[]).slice(1,-1).filter(([p,en])=>typeof en==='string'&&!en.includes('$')).map(([p,en])=>{try{return [new RegExp('^(?:'+zhCanon(p.source)+')$',p.flags.replace(/[gy]/g,'')),en,new RegExp(zhCanon(p.source),p.flags.replace(/[gy]/g,''))];}catch{return null;}}).filter(x=>x&&x[2].test(t));
    return {canon:zhCanon,get:c=>{if(!memo.has(c))memo.set(c,m.get(c)||(res.find(x=>x[0].test(c))||[])[1]||null);return memo.get(c);},loose:c=>!strict.has(c)};
  }
  const _quote=new Map(),feat=t=>new Set([...zhGramSet(t),...enTermSet(t)]);
  // 一格要引用的原文：審查官按讚的段落優先；太長時節錄最相關的幾句
  function cite(r,e){
    const c=S.cells[r][e],s=stateOf(r,e),src=s.pick>=0&&c.passages&&c.passages.some(p=>p.vote)?c.passages[s.pick].text:c.ev,k=r+'|'+e+'|'+src;
    if(!_quote.has(k)){const q=C.locate(S.cits[r].text,C.focus(S.elements[e],src,feat));
      _quote.set(k,{...q,foreign:(q.quote.match(/[㐀-鿿]/g)||[]).length<q.quote.length*.15,links:C.align(S.elements[e],q.quote,S.lex)});}
    return {..._quote.get(k),...s,label:label(e)};
  }
  // 對照表的欄：勾選的引證在 3 篇以內就照輸入順序全放，超過時放建議組合
  function columns(b){
    const on=S.cits.map((c,i)=>c.use?i:-1).filter(i=>i>=0);
    return on.length<=C.MAX_COLS?on:b?b.rows:[];
  }
  const combo=()=>{
    const idx=S.cits.map((c,i)=>c.use?i:-1).filter(i=>i>=0);if(!idx.length)return null;
    const b=C.bestCombo(idx.map(r=>({cells:S.elements.map((_,e)=>stateOf(r,e))})),Number($('ccMax').value)||2);
    return {...b,rows:b.rows.map(i=>idx[i]),by:b.by.map(i=>i<0?-1:idx[i])};
  };
  function render(){
    if(!S)return;
    const b=combo(),cols=columns(b);
    $('ccOut').hidden=false;
    $('ccCombo').innerHTML=!b?'<div class="cc-note">請至少勾選一篇引證。</div>':`
      <div class="cc-kicker">建議組合</div>
      <div class="cc-refs">${b.rows.map(r=>`<span class="cc-ref"><small>引證${cols.indexOf(r)+1}</small>${esc(nameOf(r))}</span>`).join('<span class="cc-plus">＋</span>')}</div>
      <div class="cc-cover"><b>${b.yes}</b> / ${b.total} 個要件有對應${b.part?`，另 ${b.part} 個部分對應`:''}</div>
      ${b.missing.length?`<div class="cc-gap">沒有引證對應到：${b.missing.map(e=>`<button type="button" data-goto="${e}">${label(e)}</button>`).join('')}</div>`:''}
      ${b.rows.length<Number($('ccMax').value)&&b.yes<b.total?'<div class="cc-note">再加一篇也不會多出「有對應」的要件，所以沒有加。</div>':''}`;
    $('ccTable').innerHTML=`<thead><tr><th class="cc-h0">引證</th>${S.elements.map((t,e)=>`<th id="ccE${e}"><b>${label(e)}</b><span title="${esc(t)}">${esc(t)}</span></th>`).join('')}</tr></thead><tbody>${
      S.cits.map((c,r)=>`<tr class="${b&&b.rows.includes(r)?'in':''}${c.use?'':' off'}"><th scope="row" class="cc-h0"><label><input type="checkbox" data-use="${r}" ${c.use?'checked':''}><span title="${esc(c.id)}">${esc(c.id)}</span></label></th>${
        S.elements.map((_,e)=>{const s=stateOf(r,e),pick=b&&b.by[e]===r,on=S.open&&S.open.r===r&&S.open.e===e;
          return `<td><button type="button" class="cc-cell ${s.level}${pick?' pick':''}${on?' on':''}" data-r="${r}" data-e="${e}" aria-label="${esc(c.id)} ${label(e)} ${C.LABEL[s.level]}${s.manual?' 你已確認':''}${pick?' 建議採用':''}"><b>${C.LABEL[s.level]}</b><small>${s.manual?'你已確認':Math.round(s.score)}</small></button></td>`;}).join('')}</tr>`).join('')}</tbody>`;
    renderDetail();renderChart(b,cols);renderCount();
  }
  function renderDetail(){
    const box=$('ccDetail');if(!S||!S.open){box.innerHTML='<div class="cc-note">點任一格，看引證段落並按讚或倒讚。</div>';return;}
    const {r,e}=S.open,cell=S.cells[r][e];
    box.innerHTML=`<div class="cc-kicker">${esc(nameOf(r))} · ${label(e)}</div><div class="cc-el">${esc(S.elements[e])}</div><div class="cc-judge" role="group" aria-label="改判">改判：${['yes','part','no'].map(k=>`<button type="button" data-judge="${k}" aria-pressed="${cell.judge===k}">${C.LABEL[k]}</button>`).join('')}</div>${cell.passages?.length&&!cell.passages.some(p=>p.vote)&&cell.base-cell.passages[0].score>=5?`<div class="cc-note">這格的 ${Math.round(cell.base)} 分是相鄰段落合起來比對的結果，單看一段會比較低。</div>`:''}${
      cell.passages?cell.passages.map((p,i)=>`<div class="cc-p ${p.vote}"><div class="cc-pt"><div class="cc-meta">${p.where?esc(p.where)+' · ':''}系統 ${Math.round(p.score)} 分</div>${esc(p.text)}</div>
        <div class="cc-v"><button type="button" data-vote="up" data-i="${i}" aria-pressed="${p.vote==='up'}" title="這段有對應到這個要件">👍 有對應</button><button type="button" data-vote="down" data-i="${i}" aria-pressed="${p.vote==='down'}" title="這段沒有對應到這個要件">👎 沒對應</button></div></div>`).join('')
      :'<div class="cc-note">讀取段落中…</div>'}`;
  }
  async function openCell(r,e){
    const id=run,s=S;s.open={r,e};render();
    $('ccDetail').scrollIntoView({block:'nearest',behavior:'smooth'});
    if(s.cells[r][e].passages)return;
    activateUserLexicon([...s.elements,...s.cits.map(c=>c.text)]); // 其他分頁比對過時，換回這張表的詞庫
    try{const ps=await loadPassages(s.elements[e],s.cits[r]);if(id!==run)return;s.cells[r][e].passages=ps;render();}
    catch(err){if(id===run&&s.open.r===r&&s.open.e===e)$('ccDetail').innerHTML='<div class="cc-note">讀取失敗：'+esc(err.message)+'</div>';}
  }
  function vote(i,v){
    const {r,e}=S.open,p=S.cells[r][e].passages[i],next=p.vote===v?'':v;
    const rec=C.normalize({vote:next||'up',element:S.elements[e],citation_no:nameOf(r),where:p.where,passage:p.text,system_score:p.score,scoring_version:SCORING_VERSION});
    if(!safeSet(C.KEY,JSON.stringify(C.setVote(votes(),{...rec,vote:next})),true)){toast('瀏覽器空間不足，沒有存到',true);return;}
    p.vote=next;render();
    document.querySelector(`#ccDetail [data-vote="${v}"][data-i="${i}"]`)?.focus();
  }
  function judge(k){const {r,e}=S.open,c=S.cells[r][e];c.judge=c.judge===k?'':k;render();document.querySelector(`#ccDetail [data-judge="${k}"]`)?.focus();}

  // ── 逐特徵對照表 ──
  const KIND={same:'同詞',syn:'同義詞',en:'英文'};
  const deg=s=>(s.score/100).toFixed(2);
  const verdict=s=>`${C.LABEL[s.level]}${s.manual?'（你已確認）':''}`;
  function marked(text,links){
    const ks=[...new Set(links.filter(l=>l.as).map(l=>l.as))].sort((a,b)=>b.length-a.length);if(!ks.length)return esc(text);
    return text.split(new RegExp('('+ks.map(_escRe).join('|')+')','gi')).map((t,i)=>i%2?`<mark>${esc(t)}</mark>`:esc(t)).join('');
  }
  const linkText=l=>l.kind==='miss'?`${l.term}（${l.en}）沒看到`:l.kind==='same'&&l.as===l.term?`${l.term}`:`${l.term}＝${l.as}`;
  function chartData(b,cols){
    const data=cols.map((r,k)=>({name:`引證${k+1}`,id:nameOf(r),text:S.cits[r].text,date:S.cits[r].date,cells:S.elements.map((_,e)=>cite(r,e))}));
    const main=b?Math.max(0,cols.indexOf(b.rows[0])):0,by=S.elements.map((_,e)=>b&&b.by[e]>=0?cols.indexOf(b.by[e]):-1);
    return {data,main,by,gaps:S.elements.map((_,e)=>e).filter(e=>data[main].cells[e].level!=='yes')};
  }
  // 差異特徵：主要引證沒有完整對應的，並列出別篇有沒有補上
  const gapLine=(d,e)=>{const o=d.data.map((c,k)=>({c,k})).filter(x=>x.k!==d.main&&x.c.cells[e].level!=='no');
    return `${d.data[d.main].name}${C.LABEL[d.data[d.main].cells[e].level]}；${o.length?o.map(x=>`${x.c.name}${x.c.cells[e].paras.map(p=>`【${p}】`).join('')}${x.c.cells[e].level==='yes'?'可補上':'部分對應'}`).join('、'):d.data.length>1?'其他引證也沒補上':'尚無其他引證可補'}`;};
  function renderChart(b,cols){
    const box=$('ccChart');if(!cols.length){box.innerHTML='';return;}
    const d=chartData(b,cols);let last='';
    box.innerHTML=`<div class="cc-kicker">逐特徵對照表</div>
      <div class="cc-scroll cc-full"><table><thead><tr><th>技術特徵</th>${d.data.map(c=>`<th>${c.name}<small>${esc(c.id)}</small></th>`).join('')}</tr></thead><tbody>${S.rows.map((row,e)=>{
        const head=S.multi&&row.claim!==last?`<tr class="cc-claim"><th colspan="${cols.length+1}">請求項 ${esc(row.claim)}${row.dep?`（依附請求項 ${esc(row.dep)}，只列新增特徵）`:'（獨立項）'}</th></tr>`:'';last=row.claim;
        return head+`<tr><td><b>${label(e)}</b>${esc(row.text)}</td>${d.data.map((c,k)=>{const s=c.cells[e];
          return `<td data-ref="${c.name}"><button type="button" class="cc-tag ${s.level}" data-r="${cols[k]}" data-e="${e}" title="看其他段落或改判">${deg(s)} ${verdict(s)}</button>${s.level==='no'?`<div class="cc-near">最接近的段落${s.paras.length?` 【${s.paras.join('】【')}】`:''}，按上方標籤查看</div>`
            :`<div class="cc-q">${s.paras.length?`<span class="cc-para">【${s.paras.join('】【')}】</span>`:''}${marked(s.quote,s.links)}</div>`}${s.level!=='no'&&s.links.length?`<div class="cc-links">${s.links.map(l=>`<span class="${l.kind}" title="${esc(l.en)}${KIND[l.kind]?' · '+KIND[l.kind]:''}">${esc(linkText(l))}</span>`).join('')}</div>`:''}</td>`;}).join('')}</tr>`;}).join('')}</tbody></table></div>
      <div class="cc-sec"><div class="cc-kicker">差異特徵（以${d.data[d.main].name}為主要引證）</div>${d.gaps.length?`<ul>${d.gaps.map(e=>`<li><b>${label(e)}</b>${esc(S.elements[e])}<span>${esc(gapLine(d,e))}</span></li>`).join('')}</ul>`:'<div class="cc-note">每個特徵都有對應。這是文字比對結果，請看原文確認。</div>'}</div>
      <div class="cc-sec"><div class="cc-kicker">引用前請確認</div>
        <div class="cc-dates"><label>本案最早日<input type="date" data-date="case" value="${esc(S.caseDate)}"></label>${d.data.map((c,k)=>`<label>${c.name}公開日<input type="date" data-date="${cols[k]}" value="${esc(c.date||'')}"></label>`).join('')}</div>
        <ul id="ccChecks"></ul></div>
      <div class="cc-bar cc-out"><button class="btn-run" type="button" data-out="docx">↓ 下載 Word</button><button class="btn-ghost" type="button" data-out="copy">複製意見書逐句格式</button></div>`;
    renderChecks(d);
  }
  function renderChecks(d){$('ccChecks').innerHTML=C.checks(d.data,S.caseDate).map(x=>`<li class="${x.kind}">${esc(x.text)}</li>`).join('')||'<li>沒有發現需要注意的地方。</li>';}
  const current=()=>{const b=combo(),cols=columns(b);return {b,cols,d:chartData(b,cols)};};
  function setDate(el){const k=el.dataset.date;if(k==='case')S.caseDate=el.value;else S.cits[+k].date=el.value;renderChecks(current().d);}
  function copyOpinion(){
    const {d}=current();
    navigator.clipboard.writeText(C.opinionText(S.rows,d.data,d.by,d.main)).then(()=>toast('已複製，可貼到意見書；標示〔待確認〕的請先核對')).catch(()=>toast('複製失敗',true));
  }
  function wordFile(){
    const {d}=current(),W=ClaimChartDocx,P=W.para,fill={yes:'E3F4EA',part:'FFF3D6',no:'FBE3EA'},n=d.data.length;
    const w0=n===1?5200:n===2?4200:3600,w=Math.floor((W.WIDTH-w0)/n),head=t=>P({t,b:1,s:24},80);let last='';const rows=[];
    S.rows.forEach((row,e)=>{
      const first=S.multi&&row.claim!==last?[P({t:`請求項 ${row.claim}${row.dep?`（依附請求項 ${row.dep}，只列新增特徵）`:'（獨立項）'}`,b:1})]:[];last=row.claim;
      rows.push([{paras:[...first,P([{t:label(e)+'　',b:1},row.text])]},...d.data.map(c=>{const s=c.cells[e],ls=s.links.map(linkText);
        return {fill:fill[s.level],paras:[P({t:`對應度 ${deg(s)}　${verdict(s)}`,b:1,s:18}),...(s.level==='no'?[]:[P([{t:s.paras.map(p=>`【${p}】`).join(''),b:1},s.quote]),...(ls.length?[P({t:'詞庫對應：'+ls.join('、'),s:16,c:'555555'})]:[])])]};})]);
    });
    const body=[P({t:'Claim Chart',b:1,s:32},100),...d.data.map(c=>P(`${c.name}：${c.id}${c.date?`（公開日 ${c.date}）`:''}`,20)),...(S.caseDate?[P(`本案最早日：${S.caseDate}`,20)]:[]),
      P({t:'對應度（0 到 1）與判斷是文字和詞庫比對的初判，不等於法律上的「已揭露」，請以原文為準。',s:18,c:'555555'},160),
      W.table({widths:[w0,...d.data.map(()=>w)],head:['技術特徵',...d.data.map(c=>`${c.name}　${c.id}`)],rows}),
      P('',60),head(`差異特徵（以${d.data[d.main].name}為主要引證）`),...(d.gaps.length?d.gaps.map(e=>P([{t:label(e)+'　',b:1},S.elements[e].replace(/[；;。，,\s]+$/,'')+'：',{t:gapLine(d,e),c:'A02050'}])):[P('每個特徵都有對應，請看原文確認。')]),
      P('',60),head('引用前請確認'),...C.checks(d.data,S.caseDate).map(x=>P('□ '+x.text))];
    downloadText(W.build(body),`claim_chart_${new Date().toISOString().slice(0,10)}.docx`,W.MIME);toast('已下載 Word 檔');
  }
  function renderCount(){const l=votes(),u=l.filter(x=>x.vote==='up').length;$('ccCount').textContent=`已累積 ${l.length} 筆（有對應 ${u}、沒對應 ${l.length-u}）`;}
  function exportVotes(){const l=votes();if(!l.length){toast('還沒有按讚紀錄',true);return;}downloadText(JSON.stringify({schema:'pat_sim_votes_v1',exported_at:new Date().toISOString(),passage_votes:l},null,2),`claim_chart_votes_${new Date().toISOString().slice(0,10)}.json`,'application/json');toast(`已匯出 ${l.length} 筆`);}
  function clearVotes(){if(!votes().length){toast('還沒有按讚紀錄',true);return;}if(!confirm('確定清除全部按讚紀錄？清除前請先匯出。'))return;localStorage.removeItem(C.KEY);if(S)for(const row of S.cells)for(const c of row)if(c.passages)c.passages.forEach(p=>p.vote='');render();renderCount();}

  function init(){
    $('tab-chart').innerHTML=HTML;
    $('ccBtn').onclick=build;$('ccPull').onclick=pull;$('ccExport').onclick=exportVotes;$('ccClear').onclick=clearVotes;
    $('ccMax').onchange=()=>{if(S)render();};
    let t;$('ccClaim').addEventListener('input',()=>{clearTimeout(t);t=setTimeout(claimChoices,200);});
    let u;$('ccCits').addEventListener('input',()=>{clearTimeout(u);u=setTimeout(citInfo,200);});
    $('ccTable').addEventListener('click',ev=>{const b=ev.target.closest('.cc-cell');if(b)openCell(+b.dataset.r,+b.dataset.e);});
    $('ccTable').addEventListener('change',ev=>{const i=ev.target.dataset.use;if(i!=null){S.cits[i].use=ev.target.checked;render();}});
    $('ccDetail').addEventListener('click',ev=>{const b=ev.target.closest('[data-vote],[data-judge]');if(!b)return;if(b.dataset.judge)judge(b.dataset.judge);else vote(+b.dataset.i,b.dataset.vote);});
    $('ccChart').addEventListener('click',ev=>{const t=ev.target.closest('.cc-tag'),o=ev.target.closest('[data-out]');if(t)openCell(+t.dataset.r,+t.dataset.e);else if(o)(o.dataset.out==='docx'?wordFile:copyOpinion)();});
    $('ccChart').addEventListener('change',ev=>{if(ev.target.dataset.date)setDate(ev.target);});
    $('ccCombo').addEventListener('click',ev=>{const b=ev.target.closest('[data-goto]');if(b)$('ccE'+b.dataset.goto).scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});});
    renderCount();
  }
  // 從「一鍵匯出」的檔案載回按讚紀錄
  function importVotes(list){
    const m=C.merge(votes(),list);if(!m.changed)return;
    if(!safeSet(C.KEY,JSON.stringify(m.list),true)){toast('瀏覽器空間不足，按讚紀錄沒有載入',true);return;}
    renderCount();
  }
  init();
  window.ClaimChartUI={importVotes};
})();
