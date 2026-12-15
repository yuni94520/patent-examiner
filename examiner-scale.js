// 審查官尺度：把要件分數換算成審查官過往給分的尺度與預測核駁類型。
// 依據：109 件過往審查意見書（留一案）＋13 件有檔名分數的案件。審查官選用並核駁的引證多落在 76–84（進步性）或 85 以上（新穎性），
// 只列差異未核駁者約 30 分。門檻由判例擬合：自身引證有 49% 落入 ≥76，他案引證只有 3%。
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ExaminerScale=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const version='examiner-scale-1.0';
  const T=Object.freeze({novelty_strong_share:0.6,inventive_coverage:0.7,combination_coverage:0.5});
  const LABEL={novelty:'新穎性核駁區間',inventive:'進步性（單篇＋簡單變更）區間',combination:'進步性（需結合第二篇引證）區間',insufficient:'不足以核駁'};
  const clamp01=v=>Math.max(0,Math.min(1,v));
  function score(elementScores=[]){
    const e=(elementScores||[]).map(Number).filter(Number.isFinite);
    if(!e.length)return {version,score:0,outcome:'insufficient',label:LABEL.insufficient,missing:0,coverage:0};
    const n=e.length,mean=e.reduce((a,b)=>a+b,0)/n,missing=e.filter(x=>x<45).length,coverage=e.filter(x=>x>=45).length/n,strong=e.filter(x=>x>=70).length/n;
    let s,outcome;
    if(missing===0&&strong>=T.novelty_strong_share){s=85+10*clamp01((mean-70)/30);outcome='novelty';}
    else if(missing<=1&&coverage>=T.inventive_coverage){s=76+8*clamp01((mean-55)/40);outcome='inventive';}
    else if(coverage>=T.combination_coverage){s=60+15*clamp01((coverage-T.combination_coverage)/(1-T.combination_coverage));outcome='combination';}
    else{s=Math.min(59,mean*coverage);outcome='insufficient';}
    return {version,score:+s.toFixed(1),outcome,label:LABEL[outcome],missing,coverage:+(coverage*100).toFixed(1),band:outcome==='novelty'?'85-95':outcome==='inventive'?'76-84':outcome==='combination'?'60-75':'<60'};
  }
  return {version,thresholds:T,LABEL,score};
});
