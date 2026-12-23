// 離線快取：先走網路取最新版（繞過瀏覽器 HTTP 快取），斷線時才用快取。
// v4.5.4：fetch 加 cache:'no-cache'，避免 GitHub Pages max-age=600 讓剛上線時拿到舊檔或新舊混搭。
const CACHE='pat-sim-v4.7.0-beta';
const SHELL=['./','index.html','zh-canon.js','learned-lexicon.js','vocab.js','score-api.js','rules/examiner-rules-v4.js','rule-engine-v4.js','case-identity.js','rebuttal-criteria.js','search-formula-check.js','lexicon-prep.js','score-log.js','simple-change.js','claim-chart.js','claim-chart-ui.js','lexicon-worker.js','manifest.webmanifest','icon.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));}return r;}).catch(()=>caches.match(e.request)));
});
