// 函式庫 lexicon（詞庫）：載入與切換同義詞詞庫。
// 更新會影響：分數、排序。更新前須跑 102 件意見書比對。版本與相依關係見 lib/manifest.js。
// 同義詞詞庫（v4.5 P5）：使用者從本機載入的詞庫接進「中譯英」比對（LearnedLexicon.addEntries），不改打分公式。
// 規則與 training/tools/external_lexicon.js 相同：中文詞（含中文同義詞）對到英文詞彙；同一中文多個英文取票數最多、同票取短；
// 已在內建或判例詞庫的詞不覆蓋；每次比對只啟用請求項與引證文字中實際出現的詞（避免數萬條規則拖慢比對）。
// 判例留一案（102 件，每件 31 篇候選）：載入國家教育研究院詞庫後 Top-1 69→72（現行權重）、76（P6 權重），見 docs/V4.5-REPORT.md。
window.UserLexicon=null;let _EXT_LEX_ACTIVE=false;
// v4.5.5：實作搬到 lexicon-prep.js（與背景執行緒共用）
function _lexCleanEn(s){return LexiconPrep.cleanEn(s);}
// 多份詞庫：每筆可帶 __src（載入順序，0 最優先）。同一中文詞只採用最優先那份詞庫的英文，同份內再依票數。
function prepareUserLexicon(entries){return LexiconPrep.prepare(entries,zhCanon);}
function _clearTextCaches(){ZH_EN_C=buildCanonZhEn();_NORM_CACHE.clear();QE_CACHE.clear();_CIT_INDEX.clear();}
// 比對前呼叫：texts＝請求項＋引證文字。回傳是否有啟用外部詞庫。
function activateUserLexicon(texts){
  const L=window.UserLexicon;
  if(!_LL||!_LL.addEntries)return false;
  if(!L||!L.prepared){if(_EXT_LEX_ACTIVE){_LL.clearExternal();_clearTextCaches();_EXT_LEX_ACTIVE=false;}return false;}
  const t=zhCanon(texts.join('\n')),hit=new Set();
  for(let i=0;i<t.length-1;i++){const c=L.prepared.byHead.get(t.slice(i,i+2));if(c)for(const zh of c)if(!hit.has(zh)&&t.startsWith(zh,i))hit.add(zh);}
  const vocabRes=(ZH_EN||[]).slice(1,-1).map(([p])=>{try{return new RegExp(zhCanon(p.source),p.flags.replace('g',''));}catch{return null;}}).filter(Boolean);
  const list=[...hit].filter(zh=>!vocabRes.some(re=>re.test(zh))).sort((a,b)=>b.length-a.length).map(zh=>[zh,L.prepared.terms.get(zh),'user']);
  _LL.clearExternal();_LL.addEntries(list);_clearTextCaches();_EXT_LEX_ACTIVE=true;L.lastActive=_LL.externalCount();
  return true;
}
function parseLexiconText(name,text){
  const t=text.replace(/^\uFEFF/,'').trim();
  if(/\.json$/i.test(name)||t.startsWith('[')||t.startsWith('{')){
    const j=JSON.parse(t);const arr=Array.isArray(j)?j:(Array.isArray(j.entries)?j.entries:Object.values(j));
    return arr.filter(x=>x&&typeof x==='object');
  }
  const lines=t.split(/\r?\n/).filter(Boolean),sep=lines[0].includes('\t')?'\t':',';
  const head=lines[0].split(sep).map(h=>h.trim().replace(/^"|"$/g,''));
  return lines.slice(1).map(l=>{const c=l.split(sep);const o={};head.forEach((h,i)=>o[h]=(c[i]||'').trim().replace(/^"|"$/g,''));return o;});
}
function lexPick(o,keys){return LexiconPrep.pick(o,keys);}
function renderLexicon(){
  const st=document.getElementById('lexStatus'),sm=document.getElementById('lexSample'),dot=document.getElementById('lexDot');
  const L=window.UserLexicon;
  if(!L){let last='';try{const m=JSON.parse(localStorage.getItem('userLexiconMeta')||'null');if(m)last=`　上次載入：${esc(m.name)}（${m.count.toLocaleString()} 筆），重新整理後需再選檔`;}catch(e){}
    if(st)st.innerHTML='尚未載入詞庫'+last;if(sm)sm.innerHTML='';if(dot)dot.classList.remove('on');return;}
  const cats=new Set(L.entries.map(e=>lexPick(e,['主分類','category'])).filter(Boolean));
  const fl=(L.files&&L.files.length>1)?'<div class="lex-files">'+L.files.map((f,i)=>`<div><span class="lex-pri">優先 ${i+1}</span>${esc(f.name)}<em>${f.count.toLocaleString()} 筆</em></div>`).join('')+'</div>':'';
  if(st)st.innerHTML=`<b>${esc(L.name)}</b>　${(L.count??L.entries.length).toLocaleString()} 筆${cats.size?`　${cats.size} 個分類`:""}　${(L.bytes/1048576).toFixed(1)} MB　<span class="lex-on">已接入中譯英比對（${L.prepared?L.prepared.terms.size.toLocaleString():0} 個中文詞）</span>`+fl;
  if(sm)sm.innerHTML='<div class="lex-sh">前 5 筆</div>'+L.entries.slice(0,5).map(e=>`<div class="lex-row"><span>${esc(lexPick(e,['中文詞彙','zh','term_zh']))}</span><span>${esc(lexPick(e,['英文詞彙','en','term_en']))}</span><span>${esc(lexPick(e,['中文同義詞','zh_synonyms','英文同義詞','synonyms']).slice(0,60))}</span></div>`).join('');
  if(dot)dot.classList.add('on');
}
// v4.5.3：內建 TIPO 詞庫（lexicon/tipo-glossary.tsv，「中文<TAB>英文」每行一詞）。開啟網頁後於背景載入；
// 比對前會等它載完。內建詞庫 __src=0 最優先，使用者另選的檔案依選取順序排在後面（與 tipo_naer_cedict.json 的驗證設定相同）。
const BUILTIN_LEX_URL='lexicon/tipo-glossary.tsv',BUILTIN_LEX_NAME='內建 TIPO 專利技術名詞';
let _builtinLex=null,_builtinLexP=null,_userLexParts=[];
// v4.5.5：42 萬詞的下載與整理交給背景執行緒（lexicon-worker.js），網頁開啟時不再凍結；不支援時退回主執行緒，結果相同。
let _lexWorker=null,_lwSeq=0;const _lwWait=new Map();
try{if(typeof Worker!=='undefined'){_lexWorker=new Worker('lexicon-worker.js');
  _lexWorker.onmessage=e=>{const d=e.data||{},w=_lwWait.get(d.id);if(!w)return;_lwWait.delete(d.id);d.ok?w.ok(d):w.ng(new Error(d.error));};
  _lexWorker.onerror=ev=>{console.warn('lexicon worker',ev.message||ev);_lexWorker=null;for(const w of _lwWait.values())w.ng(new Error('worker failed'));_lwWait.clear();};}}catch(e){_lexWorker=null;}
function _lw(msg){return new Promise((ok,ng)=>{if(!_lexWorker){ng(new Error('no worker'));return;}const id=++_lwSeq;_lwWait.set(id,{ok,ng});_lexWorker.postMessage(Object.assign({},msg,{id}));});}
function builtinLexOn(){try{return localStorage.getItem('pat_sim_builtin_lex')!=='0';}catch{return true;}}
function loadBuiltinLexicon(){
  if(_builtinLexP)return _builtinLexP;
  const onMain=()=>fetch(BUILTIN_LEX_URL).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.text();}).then(txt=>{
    const entries=LexiconPrep.parseTsv(txt);return {name:BUILTIN_LEX_NAME,bytes:txt.length*2,count:entries.length,entries,inWorker:false};});
  const viaWorker=()=>_lw({op:'loadBuiltin',url:new URL(BUILTIN_LEX_URL,location.href).href})
    .then(r=>({name:BUILTIN_LEX_NAME,bytes:r.bytes,count:r.count,entries:r.sample,inWorker:true}));
  _builtinLexP=(_lexWorker?viaWorker().catch(e=>{console.warn('lexicon worker',e);_lexWorker=null;return onMain();}):onMain())
    .then(b=>{_builtinLex=b;return rebuildLexicon();}).then(()=>_builtinLex)
    .catch(e=>{console.warn('builtin lexicon',e);_builtinLex=null;return null;});
  return _builtinLexP;
}
// 比對前呼叫：最多等 15 秒，載不到就照常用內建規則比對
let _lexBuildSeq=0,_lexBuildP=Promise.resolve();
function builtinLexiconReady(){return Promise.race([Promise.all([builtinLexOn()?loadBuiltinLexicon():null,_lexBuildP]),new Promise(r=>setTimeout(r,15000))]);}
function rebuildLexicon(){
  const seq=++_lexBuildSeq,useB=!!(_builtinLex&&builtinLexOn());
  const parts=[];if(useB)parts.push(_builtinLex);parts.push(..._userLexParts);
  if(!parts.length){window.UserLexicon=null;renderLexicon();return _lexBuildP=Promise.resolve();}
  const base=useB?1:0,cnt=p=>p.count??p.entries.length;
  // 使用者單檔且檔內自帶 __src 時保留其相對順序；多檔依選取順序
  _userLexParts.forEach((p,i)=>p.entries.forEach(e=>{const own=Number.isFinite(+e.__origSrc)?+e.__origSrc:0;e.__src=base+(_userLexParts.length>1?i:own);}));
  const meta={name:parts.map(p=>p.name).join(' + '),bytes:parts.reduce((n,p)=>n+p.bytes,0),count:parts.reduce((n,p)=>n+cnt(p),0),
    entries:parts.flatMap(p=>p.entries),files:parts.map(p=>({name:p.name,bytes:p.bytes,count:cnt(p)}))};
  // 內建詞條在前、使用者詞條在後，與 v4.5.4 相同順序
  const prepP=_lexWorker?_lw({op:'prepare',useBuiltin:useB&&_builtinLex.inWorker,user:_userLexParts.flatMap(p=>p.entries)}).then(r=>LexiconPrep.unpack(r.packed,20000))
    :Promise.resolve().then(()=>prepareUserLexicon(meta.entries));
  return _lexBuildP=prepP.then(prepared=>{if(seq!==_lexBuildSeq)return;
    window.UserLexicon=Object.assign(meta,{prepared,loadedAt:new Date().toISOString()});renderLexicon();})
    .catch(e=>{console.warn('lexicon prepare',e);});
}
function toggleBuiltinLexicon(on){try{localStorage.setItem('pat_sim_builtin_lex',on?'1':'0');}catch(e){}if(on)loadBuiltinLexicon();rebuildLexicon();toast(on?'已啟用內建 TIPO 詞庫':'已停用內建 TIPO 詞庫');}
async function loadUserLexicons(fileList){
  const files=[...(fileList||[])];if(!files.length)return;
  try{
    const parts=[];
    for(const f of files){const e=parseLexiconText(f.name,await f.text());if(!e.length)throw new Error(f.name+' 沒有讀到任何詞條');e.forEach(x=>{x.__origSrc=x.__src;});parts.push({name:f.name,bytes:f.size,entries:e});}
    _userLexParts=parts;await rebuildLexicon();
    const n=parts.reduce((k,p)=>k+p.entries.length,0);
    try{localStorage.setItem('userLexiconMeta',JSON.stringify({name:parts.map(p=>p.name).join(' + '),count:n,at:new Date().toISOString()}));}catch(e){}
    toast(`已載入詞庫 ${parts.length} 份：${n.toLocaleString()} 筆，下次比對起接入中譯英比對`);
  }catch(e){toast('詞庫讀取失敗：'+e.message,true);}
}
async function loadUserLexicon(file){if(file)return loadUserLexicons([file]);}
function clearUserLexicon(){_userLexParts=[];try{localStorage.removeItem('userLexiconMeta');}catch(e){}const f=document.getElementById('lexFile');if(f)f.value='';rebuildLexicon();}
try{const go=()=>{const cb=document.getElementById('lexBuiltinOn');if(cb)cb.checked=builtinLexOn();if(builtinLexOn())loadBuiltinLexicon();};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();}catch(e){}
try{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',renderLexicon);else renderLexicon();}catch(e){}
