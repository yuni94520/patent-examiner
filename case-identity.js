// 驗證資料庫的案件身分：以「正規化請求項＋引證」雜湊作為紀錄 id，
// 避免舊標籤沿用到內容已改變的請求項或引證（07-NEXT-SESSION 第 1 項）。
(function(root,factory){
  const api=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.CaseIdentity=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const normText=s=>String(s??'').normalize('NFKC').replace(/\s+/g,' ').trim();
  function fnv1a(str){let h=0x811c9dc5;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16).padStart(8,'0');}
  function pairHash(claim,citation){return fnv1a(normText(claim))+fnv1a(normText(citation));}
  function pairId(claim,citation){return '單篇比對#'+pairHash(claim,citation).slice(0,10);}
  return {normText,fnv1a,pairHash,pairId};
});
