// 離線快取：先走網路取最新版，斷線時才用快取。
const CACHE='pat-sim-v4.5-ui-2-p5';
const SHELL=['./','index.html','zh-canon.js','learned-lexicon.js','vocab.js','precedent-model.js','examiner-scale.js','rules/examiner-rules-v4.js','rule-engine-v4.js','prompt-screening-policy.js','case-identity.js','rebuttal-criteria.js','search-formula-check.js','manifest.webmanifest','icon.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));return r;}).catch(()=>caches.match(e.request)));
});
