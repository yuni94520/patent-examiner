// 開站時執行的程式。必須最後載入，屬於 ui 庫。
document.addEventListener('input',e=>{if(e.target&&e.target.id==='mCits'){clearTimeout(_batchParseTimer);_batchParseTimer=setTimeout(updateBatchParseInfo,180);}});
// v4.5.4：避免載入舊版。sw.js 不走 HTTP 快取；新版 service worker 接手時自動重新整理一次；
// 切回分頁或從主畫面 App 回來時檢查是否有新版。
// v4.7.1：網頁先用本機存檔開啟，新版可能在使用者貼上內容後才下載好；欄位有內容時只提示，不自動重新整理。
if('serviceWorker' in navigator&&location.protocol==='https:'){
  const hadController=!!navigator.serviceWorker.controller;let _swReloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!hadController||_swReloaded)return;if(_msDirty.size){toast('新版已就緒，存好分數後請重新整理');return;}if([...document.querySelectorAll('textarea')].some(t=>t.value!==t.defaultValue)){toast('新版已就緒，用完後重新整理即可換新');return;}_swReloaded=true;location.reload();});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{});});
  }).catch(()=>{});
}
// 測試沙箱沒有完整瀏覽器環境時不啟動動畫
if(typeof window!=='undefined'&&typeof requestAnimationFrame==='function'&&typeof setInterval==='function'&&typeof MutationObserver==='function'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initFx);else initFx();}
init();
document.addEventListener('DOMContentLoaded',()=>{
  const qe=document.getElementById('qeMode'),ql=document.getElementById('qeLimit'),rk=document.getElementById('rrfK');
  if(qe){qe.value=localStorage.getItem('pat_sim_v310_qe_mode')||'auto';qe.addEventListener('change',()=>localStorage.setItem('pat_sim_v310_qe_mode',qe.value));}
  if(ql){ql.value=localStorage.getItem('pat_sim_v310_qe_limit')||'4';ql.addEventListener('change',()=>localStorage.setItem('pat_sim_v310_qe_limit',ql.value));}
  if(rk){rk.value=localStorage.getItem('pat_sim_v310_rrf_k')||'60';rk.addEventListener('change',()=>localStorage.setItem('pat_sim_v310_rrf_k',rk.value));}
});
document.addEventListener('DOMContentLoaded',()=>{
  const ep=document.getElementById('semanticEndpoint');
  if(ep){
    ep.value=localStorage.getItem(SEMANTIC_ENDPOINT_KEY)||'';
    ep.addEventListener('change',saveSemanticEndpoint);
    const st=document.getElementById('semanticStatus');
    if(st&&ep.value)st.textContent='已載入 endpoint；尚未測試';
  }
});
