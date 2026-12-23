// Claim chart 分頁的畫面。邏輯在 claim-chart.js；切分、檢索、計分沿用 index.html 既有函式。
(function(){
  'use strict';
  const C=window.ClaimChart,$=id=>document.getElementById(id);
  let S=null,busy=false,run=0; // S={claim,claimNo,elements,cits:[{id,text,use}],cells[r][e]={base,passages},max,open}
  const votes=()=>C.load(localStorage);
  const stateOf=(r,e)=>C.cellState(S.cells[r][e].base,S.cells[r][e].passages);
  const nameOf=r=>S.cits[r].id;

  function claimChoices(){
    const cs=parseClaimSet(normalizeClaimInput($('ccClaim').value.trim())),sel=$('ccNo'),old=sel.value;
    $('ccNoBox').hidden=cs.length<2;
    sel.innerHTML=cs.map(c=>`<option value="${esc(c.number)}">請求項 ${esc(c.number)}${c.is_independent?'（獨立項）':''}</option>`).join('');
    if(cs.some(c=>c.number===old))sel.value=old;else sel.value=(cs.find(c=>c.is_independent)||cs[0]).number;
    return cs;
  }
  function citInfo(){
    const raw=$('ccCits').value;if(!raw.trim()){$('ccInfo').textContent='尚未解析';return;}
    const p=parseBatchCitationsDetailed(raw),n=p.citations.length;
    $('ccInfo').textContent=`辨識到 ${n} 篇：${p.citations.slice(0,4).map(c=>c.citation_id).join('、')}${n>4?'…':''}${n>C.MAX_CITS?`（只做前 ${C.MAX_CITS} 篇）`:''}`;
  }
  function pull(){
    const a=$('mClaim').value.trim(),b=$('mCits').value.trim();
    if(!a&&!b){toast('「②b 批量引證」還沒有內容',true);return;}
    if(a)$('ccClaim').value=a;if(b)$('ccCits').value=b;claimChoices();citInfo();toast('已帶入批量引證的內容');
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
    const all=normalizeClaimInput($('ccClaim').value.trim()),raw=$('ccCits').value.trim();
    if(!all||!raw){toast('請填入請求項與引證',true);return;}
    const cs=claimChoices(),cl=cs.find(c=>c.number===$('ccNo').value)||cs[0];
    const els=splitClaimElements(cl.text),elements=els.length?els:[cl.text];
    const parsed=parseBatchCitationsDetailed(raw).citations;if(!parsed.length){toast('沒有辨識到引證',true);return;}
    if(parsed.length>C.MAX_CITS)toast(`一次最多 ${C.MAX_CITS} 篇，已取前 ${C.MAX_CITS} 篇`,true);
    const cits=parsed.slice(0,C.MAX_CITS).map(c=>({id:c.citation_id,text:joinSpacedCjk(c.citation_text),use:true}));
    busy=true;run++;$('ccBtn').disabled=true;showLoad(true);
    try{
      await builtinLexiconReady();activateUserLexicon([cl.text,...cits.map(c=>c.text)]);
      const cells=[],saved=votes();
      for(let r=0;r<cits.length;r++){
        step(`[${r+1}/${cits.length}] 找對應段落 · ${cits[r].id}`,8+Math.round(r/cits.length*88));await sleep(8);
        // 這一格以前按過讚，就直接載入段落，讓判斷延續
        cells.push(await Promise.all(elements.map(async t=>{
          const e=await bestEvidence(t,cits[r].text),head=C.voteId(t,cits[r].id,'').split('.').slice(0,2).join('.')+'.';
          return {base:Math.round(e.score*1000)/10,passages:saved.some(v=>v.id.startsWith(head))?await loadPassages(t,cits[r]):null};
        })));
        hudFeed(cits[r].id,Math.round(cells[r].reduce((a,c)=>a+c.base,0)/elements.length),'L');
      }
      S={claim:cl.text,claimNo:cl.number,elements,cits,cells,open:null};
      render();
    }catch(e){console.warn(e);toast('比對中斷：'+e.message,true);}
    finally{await hudHold();showLoad(false);busy=false;$('ccBtn').disabled=false;}
  }

  const combo=()=>{
    const idx=S.cits.map((c,i)=>c.use?i:-1).filter(i=>i>=0);if(!idx.length)return null;
    const b=C.bestCombo(idx.map(r=>({cells:S.elements.map((_,e)=>stateOf(r,e))})),Number($('ccMax').value)||2);
    return {...b,rows:b.rows.map(i=>idx[i]),by:b.by.map(i=>i<0?-1:idx[i])};
  };
  function render(){
    if(!S)return;
    const b=combo();
    $('ccOut').hidden=false;
    $('ccCombo').innerHTML=!b?'<div class="cc-note">請至少勾選一篇引證。</div>':`
      <div class="cc-kicker">建議組合</div>
      <div class="cc-refs">${b.rows.map((r,i)=>`<span class="cc-ref"><small>引證${i+1}</small>${esc(nameOf(r))}</span>`).join('<span class="cc-plus">＋</span>')}</div>
      <div class="cc-cover"><b>${b.yes}</b> / ${b.total} 個要件有對應${b.part?`，另 ${b.part} 個部分對應`:''}</div>
      ${b.missing.length?`<div class="cc-gap">沒有引證對應到：${b.missing.map(e=>`<button type="button" data-goto="${e}">要件 ${e+1}</button>`).join('')}</div>`:''}
      ${b.rows.length<Number($('ccMax').value)&&b.yes<b.total?'<div class="cc-note">再加一篇也不會多出「有對應」的要件，所以沒有加。</div>':''}`;
    $('ccTable').innerHTML=`<thead><tr><th class="cc-h0">引證</th>${S.elements.map((t,e)=>`<th id="ccE${e}"><b>要件 ${e+1}</b><span title="${esc(t)}">${esc(t)}</span></th>`).join('')}</tr></thead><tbody>${
      S.cits.map((c,r)=>`<tr class="${b&&b.rows.includes(r)?'in':''}${c.use?'':' off'}"><th scope="row" class="cc-h0"><label><input type="checkbox" data-use="${r}" ${c.use?'checked':''}><span title="${esc(c.id)}">${esc(c.id)}</span></label></th>${
        S.elements.map((_,e)=>{const s=stateOf(r,e),pick=b&&b.by[e]===r,on=S.open&&S.open.r===r&&S.open.e===e;
          return `<td><button type="button" class="cc-cell ${s.level}${pick?' pick':''}${on?' on':''}" data-r="${r}" data-e="${e}" aria-label="${esc(c.id)} 要件${e+1} ${C.LABEL[s.level]}${s.manual?' 你已確認':''}${pick?' 建議採用':''}"><b>${C.LABEL[s.level]}</b><small>${s.manual?'你已確認':Math.round(s.score)}</small></button></td>`;}).join('')}</tr>`).join('')}</tbody>`;
    renderDetail();renderCount();
  }
  function renderDetail(){
    const box=$('ccDetail');if(!S||!S.open){box.innerHTML='<div class="cc-note">點任一格，看引證段落並按讚或倒讚。</div>';return;}
    const {r,e}=S.open,cell=S.cells[r][e];
    box.innerHTML=`<div class="cc-kicker">${esc(nameOf(r))} · 要件 ${e+1}</div><div class="cc-el">${esc(S.elements[e])}</div>${cell.passages?.length&&!cell.passages.some(p=>p.vote)&&cell.base-cell.passages[0].score>=5?`<div class="cc-note">這格的 ${Math.round(cell.base)} 分是相鄰段落合起來比對的結果，單看一段會比較低。</div>`:''}${
      cell.passages?cell.passages.map((p,i)=>`<div class="cc-p ${p.vote}"><div class="cc-pt"><div class="cc-meta">${p.where?esc(p.where)+' · ':''}系統 ${Math.round(p.score)} 分</div>${esc(p.text)}</div>
        <div class="cc-v"><button type="button" data-vote="up" data-i="${i}" aria-pressed="${p.vote==='up'}" title="這段有對應到這個要件">👍 有對應</button><button type="button" data-vote="down" data-i="${i}" aria-pressed="${p.vote==='down'}" title="這段沒有對應到這個要件">👎 沒對應</button></div></div>`).join('')
      :'<div class="cc-note">讀取段落中…</div>'}`;
  }
  async function openCell(r,e){
    const id=run,s=S;s.open={r,e};render();
    $('ccDetail').scrollIntoView({block:'nearest',behavior:'smooth'});
    if(s.cells[r][e].passages)return;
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
  function renderCount(){const l=votes(),u=l.filter(x=>x.vote==='up').length;$('ccCount').textContent=`已累積 ${l.length} 筆（有對應 ${u}、沒對應 ${l.length-u}）`;}
  function exportVotes(){const l=votes();if(!l.length){toast('還沒有按讚紀錄',true);return;}downloadText(JSON.stringify({schema:'pat_sim_votes_v1',exported_at:new Date().toISOString(),passage_votes:l},null,2),`claim_chart_votes_${new Date().toISOString().slice(0,10)}.json`,'application/json');toast(`已匯出 ${l.length} 筆`);}
  function clearVotes(){if(!votes().length){toast('還沒有按讚紀錄',true);return;}if(!confirm('確定清除全部按讚紀錄？清除前請先匯出。'))return;localStorage.removeItem(C.KEY);if(S)for(const row of S.cells)for(const c of row)if(c.passages)c.passages.forEach(p=>p.vote='');render();renderCount();}

  document.addEventListener('DOMContentLoaded',()=>{
    $('ccBtn').onclick=build;$('ccPull').onclick=pull;$('ccExport').onclick=exportVotes;$('ccClear').onclick=clearVotes;
    $('ccMax').onchange=()=>{if(S)render();};
    let t;$('ccClaim').addEventListener('input',()=>{clearTimeout(t);t=setTimeout(claimChoices,200);});
    let u;$('ccCits').addEventListener('input',()=>{clearTimeout(u);u=setTimeout(citInfo,200);});
    $('ccTable').addEventListener('click',ev=>{const b=ev.target.closest('.cc-cell');if(b)openCell(+b.dataset.r,+b.dataset.e);});
    $('ccTable').addEventListener('change',ev=>{const i=ev.target.dataset.use;if(i!=null){S.cits[i].use=ev.target.checked;render();}});
    $('ccDetail').addEventListener('click',ev=>{const b=ev.target.closest('[data-vote]');if(b)vote(+b.dataset.i,b.dataset.vote);});
    $('ccCombo').addEventListener('click',ev=>{const b=ev.target.closest('[data-goto]');if(b)$('ccE'+b.dataset.goto).scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});});
    renderCount();
  });
  window.ClaimChartUI={refresh:renderCount};
})();
