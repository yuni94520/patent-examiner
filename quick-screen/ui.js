// 競賽快篩的畫面。計算在 core.js；斷詞、詞庫與排序沿用網頁既有函式，不呼叫計分伺服器。
// 預設不呼叫模型。勾選「向量複排」時，只把文字送到這台電腦上的 Ollama，不出電腦。
(function(){
  'use strict';
  const Q=QuickScreen,$=id=>document.getElementById(id);
  const rounds=[],read=new Map(); // read：'hit'＝可用、'no'＝排除
  let last=null;
  const VEC={url:'http://localhost:11434/api/embed',model:'qwen3-embedding:0.6b',key:'qs_vector_on'},cache=new Map();
  async function embed(list){
    const need=[...new Set(list.filter(t=>!cache.has(t)))];
    for(let i=0;i<need.length;i+=16){
      const part=need.slice(i,i+16),r=await fetch(VEC.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:VEC.model,input:part}),targetAddressSpace:'loopback'});
      if(!r.ok)throw new Error(r.status===404?`Ollama 沒有 ${VEC.model} 模型`:'Ollama 回應 '+r.status);
      const j=await r.json();if(!j.embeddings||j.embeddings.length!==part.length)throw new Error('Ollama 回傳格式不符');
      part.forEach((t,k)=>cache.set(t,j.embeddings[k]));
      const el=$('qsVecState');if(el)el.textContent=`向量複排中 ${Math.min(i+16,need.length)}/${need.length}`;
    }
    return list.map(t=>cache.get(t));
  }
  const LIGHT={
    red:['先換檢索式','前幾名和請求項的接近度都很低，這批多半沒有最佳引證。'],
    stop:['該換檢索式了','前 10 篇都被你排除了。測試中，清單裡若有合適的引證，多半會排在前 10 名，繼續往下讀不划算。'],
    yellow:['先讀前 10 篇','有幾篇沾得上邊，但不確定。前 10 篇都不對就換檢索式。'],
    green:['從第 1 名開始讀','第一名的用詞很接近請求項。用詞接近不等於有揭露，前 10 篇都不對還是要換檢索式。'],
    few:['篇數太少','少於 10 篇時無法判斷有沒有漏，請放寬檢索式或再加一批。']
  };
  function mount(){
    $('tab-quick').innerHTML=`<div class="content"><div class="card">
      <div class="card-hd"><div class="step-num">C</div><div class="card-title">競賽快篩</div><div class="card-sub">把每次檢索的結果都貼進來，合併重排，不打分數</div></div>
      <div class="card-body">
        <details class="qs-gen" id="qsGen"><summary>產生檢索式（GPSS、Google Patents）</summary>
          <div class="fg"><label for="qsSite">檢索平台</label><select id="qsSite"><option value="gpss">GPSS</option><option value="google">Google Patents</option></select></div>
          <div class="fg"><label for="qsFeat">技術特徵與同義詞</label><textarea id="qsFeat" rows="4" placeholder="一行一個特徵，第一行放必要技術特徵。同義詞用頓號隔開，例如：&#10;電容、電容器&#10;溝槽、凹槽&#10;介電層、絕緣層"></textarea></div>
          <div class="qs-two"><div class="fg"><label for="qsIpc">IPC 細分類（選填，建議 3 到 5 個）</label><input type="text" id="qsIpc" placeholder="H10B 12/00、H10D 1/68"></div>
          <div class="fg"><label for="qsDate">公開日不晚於（選填）</label><input type="text" id="qsDate" inputmode="numeric" placeholder="20240828"></div></div>
          <button class="btn-ghost" id="qsMake">產生檢索式</button><div id="qsForms" aria-live="polite"></div></details>
        <div class="fg"><label for="qsClaim">請求項</label><textarea id="qsClaim" rows="5" placeholder="貼上請求項"></textarea></div>
        <div class="fg"><label for="qsName">這次的檢索式（選填，方便比較哪個式子有用）</label><input type="text" id="qsName" placeholder="例如 (電容 OR capacitor) AND (溝槽 OR trench)"></div>
        <div class="fg"><label for="qsRaw">檢索結果</label><textarea id="qsRaw" rows="7" placeholder="貼上檢索平台的清單，或從 Excel 連同標題列一起複製。內容要有摘要，有請求項更好；只有標題幾乎排不出來。"></textarea></div>
        <div class="btn-row"><button class="btn-run" id="qsAdd">加入這批並重排</button><label class="btn-ghost qs-file">選 CSV 檔<input type="file" id="qsFile" accept=".csv,.tsv,.txt" multiple hidden></label><button class="btn-ghost" id="qsReset">清空重來</button></div>
        <label class="qs-vec"><input type="checkbox" id="qsVec"> 用本機向量模型複排前 ${Q.VEC_TOP} 名（需先安裝 Ollama 與 ${VEC.model}，文字不會離開這台電腦）</label>
        <div id="qsOut" aria-live="polite"></div>
      </div></div></div>`;
    try{$('qsVec').checked=localStorage.getItem(VEC.key)==='1';}catch{}
    $('qsVec').onchange=e=>{try{localStorage.setItem(VEC.key,e.target.checked?'1':'0');}catch{}};
    $('qsMake').onclick=make;
    $('qsSite').onchange=()=>{if($('qsForms').innerHTML)make();};
    $('qsAdd').onclick=()=>add($('qsName').value.trim(),$('qsRaw').value);
    $('qsFile').onchange=async e=>{for(const f of e.target.files)await add(f.name.replace(/\.\w+$/,''),await f.text());e.target.value='';};
    $('qsReset').onclick=()=>{rounds.length=0;read.clear();last=null;$('qsOut').innerHTML='';$('qsRaw').value='';$('qsName').value='';};
  }
  const copy=(text,msg)=>navigator.clipboard?.writeText(text).then(()=>toast(msg)).catch(()=>toast('瀏覽器不允許複製',true));
  function make(){
    const google=$('qsSite').value==='google',list=google?Q.googleQueries($('qsFeat').value,$('qsIpc').value,$('qsDate').value,window.ZhCanon?.chars):Q.gpssQueries($('qsFeat').value,$('qsIpc').value,$('qsDate').value);
    if(!list.length){toast('請先填必要技術特徵',true);return;}
    const hint={'欄位':'欄位路：從上往下越來越窄，先用篇數讀得完的那一式。','IPC':'IPC 路：另外跑，不要併進欄位路。引證的 IPC 可能和你選的不同。'};
    const note=google?'<p>已自動補上簡體字，因為 Google Patents 不會轉換繁簡。英文同義詞請自己加，不然會漏掉只有外文的文獻。Google 匯出的 CSV 只有標題，不適合拿來重排。</p>':'';
    $('qsForms').innerHTML=note+['欄位','IPC'].map(k=>{const L=list.filter(x=>x.route===k);return L.length?`<p>${hint[k]}</p>`+L.map(x=>`<div class="qs-form"><div><b>${x.name}</b><code>${esc(x.q)}</code>${x.bytes>Q.GPSS_MAX?`<em>超過 GPSS 上限 ${Q.GPSS_MAX} Byte，請刪減同義詞</em>`:''}</div><div class="qs-go">${x.url?`<a class="btn-ghost" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">開啟</a>`:''}<button class="btn-ghost" data-q="${esc(x.q)}">複製</button></div></div>`).join(''):'';}).join('');
    $('qsForms').querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{$('qsName').value=b.dataset.q;copy(b.dataset.q,'已複製檢索式');});
  }
  async function add(name,raw){
    const claim=$('qsClaim').value.trim();
    if(!claim){toast('請先貼上請求項',true);return;}
    if(raw.trim()){
      const t=Q.parseTable(raw),citations=t?t.citations:parseBatchCitationsDetailed(raw).citations;
      if(!citations.length){toast('認不出這批的格式，請確認有公開號與摘要',true);return;}
      rounds.push({name:name||`第 ${rounds.length+1} 次檢索`,citations,titleOnly:!!(t&&t.titleOnly)});
      $('qsRaw').value='';$('qsName').value='';
    }else if(!rounds.length){toast('請貼上檢索結果',true);return;}
    $('qsAdd').disabled=true;
    try{await rank(normalizeClaimInput(claim));}catch(e){console.warn(e);toast('快篩中斷：'+e.message,true);}finally{$('qsAdd').disabled=false;}
  }
  // 回饋詞只留詞庫裡有的技術用語；請求項已有對應英文的也不再建議。
  let enTerms=null;
  function termFilter(claimVec){
    const L=window.UserLexicon?.prepared?.terms;if(!L)return ()=>true;
    enTerms=enTerms||new Set(L.values());
    const known=w=>claimVec.some(v=>v.has('e:'+enStem(w)));
    return t=>/[一-鿿]/.test(t)?L.has(zhCanon(t)):enTerms.has(t)&&!t.split(' ').every(known);
  }
  async function rank(claim){
    const t0=performance.now();await builtinLexiconReady();
    const docs=Q.merge(rounds),texts=docs.map(d=>joinSpacedCjk(d.text));
    activateUserLexicon([claim,...texts]);
    const p=buildClaimProfiles(claim)[0],els=p?.elements?.length?p.elements:[claim];
    const vecs=[];let mark=performance.now();
    for(const t of texts){
      const s=splitSentences(t);vecs.push({sentences:sentenceTermVectors(s.length?s:[t]),han:CitationRanker.usesHan(t)});
      if(performance.now()-mark>60){await sleep(0);mark=performance.now();}
    }
    const elv=sentenceTermVectors(els),scores=CitationRanker.score(elv,vecs);
    const order=scores.map((_,i)=>i).sort((a,b)=>scores[b]-scores[a]),cov=Q.coverage(sentenceTermVectors(els.map(e=>compressClaimElement(e,Infinity)||e)),vecs),verdict=Q.verdict(scores);
    last={claim,docs,texts,els,scores,order,cov,verdict,weak:Q.weakElements(cov,order),terms:verdict.level==='red'?[]:Q.feedbackTerms(claim,texts,order,{isTerm:termFilter(elv)}),ipc:Q.ipcTally(docs,order),stats:Q.roundStats(rounds,docs,order),ms:performance.now()-t0,vec:''};
    draw();
    if(!$('qsVec').checked)return;
    const now=last;now.vec='向量複排中';draw(); // 關鍵詞名次先顯示，向量算完再更新
    try{const v=await Q.rerank(claim,texts,scores,order,embed);if(last!==now)return;now.order=v.order;now.sim=v.sim;now.ipc=Q.ipcTally(docs,v.order);now.stats=Q.roundStats(rounds,docs,v.order);now.vec='已用向量複排前 '+Math.min(Q.VEC_TOP,docs.length)+' 名';}
    catch(e){console.warn(e);now.vec='向量複排沒有完成（'+e.message+'），目前是關鍵詞名次';}
    draw();
  }
  const pct=x=>Math.round(x*100);
  function draw(){
    const r=last,head=r.order.slice(0,10).map(i=>read.get(r.docs[i].id)),level=head.length===10&&head.every(m=>m==='no')?'stop':r.verdict.level,[title,why]=LIGHT[level],short=e=>esc(compressClaimElement(e,40)||e.slice(0,40));
    const titleOnly=rounds.filter(x=>x.titleOnly).length;
    const row=(i,k)=>{const d=r.docs[i],mark=read.get(d.id)||'',from=d.seen.map(s=>`式 ${s.round+1} 的第 ${s.place} 筆`).join('、');
      return `<li class="qs-row ${mark}"><div class="qs-n">${k+1}</div><div class="qs-main"><div class="qs-id">${esc(d.id)}<span>接近度 ${pct(r.scores[i])}</span></div><div class="qs-t">${esc(d.text.split('\n')[0].slice(0,90))}</div>
        <div class="qs-cov" role="img" aria-label="各特徵關鍵詞對到的比例">${r.els.map((e,j)=>{const v=r.cov[j][i];return `<i title="特徵 ${j+1}：${short(e)}｜${v==null?'無法比較':'對到 '+pct(v)+'%'}" class="${v==null?'na':v>=.5?'hi':v>=.25?'mid':''}"></i>`;}).join('')}</div>
        <div class="qs-from">${from}</div></div>
        <div class="qs-act"><button data-id="${esc(d.id)}" data-m="hit" aria-pressed="${mark==='hit'}">可用</button><button data-id="${esc(d.id)}" data-m="no" aria-pressed="${mark==='no'}">排除</button></div></li>`;};
    $('qsOut').innerHTML=`
      <div class="qs-light ${level}" id="qsLight"><b>${title}</b><span>${why}</span></div>
      ${titleOnly?`<p class="qs-warn">有 ${titleOnly} 批只有標題、沒有摘要。只靠標題重排，和平台原本的順序差不多準，請改匯出含摘要與請求項的清單。</p>`:''}
      <div class="qs-next"><h4>下一個檢索式可以怎麼改</h4>
        <p>${r.weak.length?'前 5 篇都沒對到的特徵：'+r.weak.map(w=>`<em>${w.index+1}. ${short(r.els[w.index])}</em>`).join(''):'前 5 篇合起來，每個特徵都有部分用詞對到。'}</p>
        ${r.verdict.level==='red'?'<p>前幾名都不像，從它們挑同義詞會被帶偏，所以這次不建議新詞。請先放寬詞組或改用 IPC。</p>':''}
        ${r.ipc.length?`<p>前 30 名最常見的 IPC（點一下加到檢索式產生器）：</p><div class="qs-terms">${r.ipc.map(x=>`<button data-ipc="${x.code}">${x.code}（${x.count} 篇）</button>`).join('')}</div>`:''}
        ${r.terms.length?`<p>前 5 篇常用、但請求項沒寫的詞（點一下複製）：</p><div class="qs-terms">${r.terms.map(t=>`<button data-term="${esc(t)}">${esc(t)}</button>`).join('')}</div>`:''}
      </div>
      <table class="qs-stat"><thead><tr><th>檢索式</th><th>篇數</th><th>新增</th><th>進前 10</th></tr></thead><tbody>${r.stats.map((s,i)=>`<tr><td>式 ${i+1}　${esc(s.name)}</td><td>${s.total}</td><td>${s.added}</td><td>${s.inTop10}</td></tr>`).join('')}</tbody></table>
      ${r.vec?`<p class="qs-vecs" id="qsVecState">${esc(r.vec)}</p>`:''}
      <ol class="qs-list">${r.order.slice(0,30).map(row).join('')}</ol>
      <p class="qs-foot">共 ${r.docs.length} 篇（已去重複），列出前 30 篇，耗時 ${(r.ms/1000).toFixed(1)} 秒。小方塊依序是各特徵：亮色代表用詞對到一半以上，斜線代表無法比較。接近度只用來排序，不是相似度分數。</p>`;
    $('qsOut').querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{const {id,m}=b.dataset;if(read.get(id)===m)read.delete(id);else read.set(id,m);draw();});
    $('qsOut').querySelectorAll('[data-term]').forEach(b=>b.onclick=()=>copy(b.dataset.term,'已複製：'+b.dataset.term));
    $('qsOut').querySelectorAll('[data-ipc]').forEach(b=>b.onclick=()=>{const el=$('qsIpc'),have=Q.ipcCodes(el.value);if(!have.includes(b.dataset.ipc))have.push(b.dataset.ipc);el.value=have.join('、');$('qsGen').open=true;if($('qsFeat').value.trim())make();toast('已加入 '+b.dataset.ipc);});
  }
  mount();window.QuickScreenUI={result:()=>last,rounds};
})();
