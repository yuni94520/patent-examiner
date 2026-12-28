// 離線快取：先用本機存檔開啟，新版在背景下載，整套下載完成才一次換上（網頁會自動重新整理）。
// v4.7.1：改為存檔優先。先前每個檔案都先等網路，網路慢或斷線時，有存檔也要等到逾時才會開啟。
// 每次開啟仍會檢查 sw.js 是否有新版，所以上線時 CACHE 版本號一定要更新，否則使用者拿不到新檔。
const CACHE='pat-sim-v4.11.0';
// 詞庫約 14 MB，另外存放，換版時不必重新下載。詞庫內容有更動時，請更改這個名稱。
const LEX_CACHE='pat-sim-lexicon-1',isLex=u=>u.pathname.endsWith('/lexicon/tipo-glossary.tsv');
const SHELL=['./','index.html','zh-canon.js','learned-lexicon.js','vocab.js','score-api.js','citation-ranker.js','rules/examiner-rules-v4.js','rule-engine-v4.js','case-identity.js','rebuttal-criteria.js','search-formula-check.js','lexicon-prep.js','score-log.js','conclusion-scale.js','simple-change.js','quick-screen/core.js','quick-screen/ui.js','quick-screen/style.css','claim-chart/style.css','claim-chart/core.js','claim-chart/docx.js','claim-chart/ui.js','lexicon-worker.js','manifest.webmanifest','icon.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==LEX_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith((async()=>{
    const lex=isLex(u),c=await caches.open(lex?LEX_CACHE:CACHE),hit=await c.match(e.request,{ignoreSearch:true});
    if(hit)return hit;
    const r=await fetch(e.request,{cache:'no-cache'});
    if(lex&&r.ok){const copy=r.clone();e.waitUntil(c.put(e.request,copy).catch(()=>{}));} // 空間不足時不影響使用
    return r;
  })());
});
