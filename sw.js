// 離線快取：先用本機存檔開啟，新版在背景下載，整套下載完成才一次換上（網頁會自動重新整理）。
// v4.7.1：改為存檔優先。先前每個檔案都先等網路，網路慢或斷線時，有存檔也要等到逾時才會開啟。
// 每次開啟仍會檢查 sw.js 與 lib/manifest.js 是否有新版。
importScripts('lib/manifest.js');
// 版本由 lib/manifest.js 的雜湊自動算出：任何一個庫有更新，這裡就會變，不必手動改。
const FILES=new Map(LibManifest.libs.flatMap(l=>l.files.map(f=>[f,l.hash[f]])));
let h=2166136261;for(const c of [...FILES].join('|')){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}
const CACHE='pat-sim-lib-'+(h>>>0).toString(16);
// 詞庫約 14 MB，另外存放，換版時不必重新下載。詞庫內容有更動時，請更改這個名稱。
const LEX_CACHE='pat-sim-lexicon-1',isLex=u=>u.pathname.endsWith('/lexicon/tipo-glossary.tsv');
const BASE=new URL('./',self.location.href),keyOf=f=>new URL(f+'?h='+(FILES.get(f)||''),BASE).href;
const nameOf=u=>{const p=u.pathname.startsWith(BASE.pathname)?decodeURIComponent(u.pathname.slice(BASE.pathname.length)):'';return p===''?'index.html':p;};
const sha=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,16);
// 沒有變的檔案直接沿用本機舊存檔，只下載有變的庫。下載內容和清單不符時整套不換，使用者繼續用舊版。
self.addEventListener('install',e=>{e.waitUntil((async()=>{
  const c=await caches.open(CACHE);
  await Promise.all([...FILES].map(async([f,want])=>{
    const key=keyOf(f),old=await caches.match(key);if(old){await c.put(key,old);return;}
    const r=await fetch(new Request(new URL(f,BASE),{cache:'reload'}));if(!r.ok)throw new Error(f+' HTTP '+r.status);
    if(await sha(await r.clone().arrayBuffer())!==want)throw new Error(f+' 與清單不符');
    await c.put(key,r);
  }));
  const m=await fetch(new Request(new URL('lib/manifest.js',BASE),{cache:'reload'}));if(!m.ok)throw new Error('manifest HTTP '+m.status);
  await c.put(keyOf('lib/manifest.js'),m);
  await self.skipWaiting();
})());});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==LEX_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith((async()=>{
    const lex=isLex(u),c=await caches.open(lex?LEX_CACHE:CACHE),hit=lex?await c.match(e.request,{ignoreSearch:true}):await c.match(keyOf(nameOf(u)));
    if(hit)return hit;
    const r=await fetch(e.request,{cache:'no-cache'});
    if(lex&&r.ok){const copy=r.clone();e.waitUntil(c.put(e.request,copy).catch(()=>{}));} // 空間不足時不影響使用
    return r;
  })());
});
