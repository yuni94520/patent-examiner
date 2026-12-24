// 計分伺服器連線：只送數值特徵，不送請求項、引證或案號。同一時間的多筆計算合併成一次連線。
(function(){
  'use strict';
  const URL_='https://examiner-engine.yuni94520.workers.dev/score';
  const KEYS=['zh','zh1','en','cov','cov2','rel','lexical','concept','same'],MAX_OPS=6;
  const n=v=>Math.round((Number(v)||0)*1e7)/1e7;
  const pack=f=>[...KEYS.map(k=>n(f[k])),f.dense==null?null:n(f.dense)];
  let queue=[],timer=null;
  async function post(ops){
    let r;
    try{r=await fetch(window.PE_API||URL_,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(ops),signal:AbortSignal.timeout(20000)});}
    catch(e){throw new Error('連不到計分伺服器，請檢查網路後再試');}
    const j=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(j.error||'伺服器錯誤 '+r.status);
    return j;
  }
  function flush(){
    timer=null;const q=queue;queue=[];
    for(let i=0;i<q.length;i+=MAX_OPS){const part=q.slice(i,i+MAX_OPS);post(part.map(x=>x.op)).then(rs=>part.forEach((x,k)=>x.ok(rs[k])),e=>part.forEach(x=>x.ng(e)));}
  }
  function call(op){return new Promise((ok,ng)=>{queue.push({op,ok,ng});if(!timer)timer=setTimeout(flush,api.wait);});}
  // wait：批次比對時多等幾毫秒，把多篇引證合併成同一次連線。
  const api={call,pack,n,wait:0};
  window.ScoreApi=api;
})();
