// 審查結論分：審查官點選結論後，依審查官規格的區間給分。
// 只用審查官點選的結論，不讀相似度、不猜結論，也不影響任何既有分數與排序。
(function(root,factory){const api=factory(typeof module!=='undefined'&&module.exports?require('./score-log.js'):root.ScoreLog);if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ConclusionScale=api;})(typeof globalThis!=='undefined'?globalThis:this,function(ScoreLog){
  'use strict';
  // 順序與 ScoreLog.CONCLUSIONS 相同；區間要改時只改這裡和 ScoreLog 的文字。
  const BANDS=[['單篇全部揭露',85,95],['單篇加簡單變更',76,84],['需要第二篇引證',60,75],['不足以核駁',0,59]];
  const LEVELS=BANDS.map(([label,min,max],i)=>({conclusion:ScoreLog.CONCLUSIONS[i],label,min,max,score:Math.round((min+max)/2)}));
  const of=conclusion=>LEVELS.find(l=>l.conclusion===conclusion)||null;
  return {LEVELS,of};
});
