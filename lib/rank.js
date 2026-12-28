// 函式庫 rank（排序）：批量引證的接近度排序。
// 更新會影響：排序。更新前須跑 102 件意見書比對。版本與相依關係見 lib/manifest.js。
function termVector(text){
  const v=new Map(),add=k=>v.set(k,(v.get(k)||0)+1);
  for(const r of (zhCanon(String(text)).match(/[一-鿿]+/g)||[]))for(let i=0;i<r.length-1;i++){const g=r.slice(i,i+2);if(!ZH_STOP_GRAMS.has(g))add('z:'+g);}
  for(const w of (normTxt(text).match(/[a-z][a-z0-9]{2,}/g)||[]))if(!EN_STOP_V42.has(w))add('e:'+enStem(w));
  return v;
}
function summaryRepresentative(summary,citation,k=6){
  const ix=citationIndex(citation);
  if(!ix.N)return String(citation).slice(0,2000);
  const q=elementQuery(summary.zh_full||summary.zh);
  return rankPassagesQuick(q,ix).slice(0,k).map(x=>ix.passages[x.i].text).join('\n');
}
async function summaryVectorScores(summary,citationTexts){
  const reps=citationTexts.map(t=>summaryRepresentative(summary,t));
  if(semanticEndpoint()){
    try{
      const vecs=await fetchEmbeddings([summary.zh_full||summary.zh,...reps]);
      return reps.map((rep,i)=>({score:+(Math.max(0,cosineVector(vecs[0],vecs[i+1]))*100).toFixed(1),source:'embedding',representative:rep}));
    }catch(e){/* 模型失敗時退回本機詞向量 */}
  }
  // 本機 TF-IDF：IDF 取自本批全部引證的段落，單篇比對時取自該篇段落
  const df=new Map();let N=0;
  for(const t of citationTexts){const ix=citationIndex(t);for(const p of ix.passages){N++;for(const k of termVector(p.text).keys())df.set(k,(df.get(k)||0)+1);}}
  const weigh=v=>{const o=new Map();for(const [k,tf] of v)o.set(k,(1+Math.log(tf))*Math.log((N+1)/((df.get(k)||0)+0.5)));return o;};
  const cos=(a,b)=>{let d=0,na=0,nb=0;for(const [k,x] of a){na+=x*x;const y=b.get(k);if(y)d+=x*y;}for(const y of b.values())nb+=y*y;return na&&nb?d/Math.sqrt(na*nb):0;};
  const q=weigh(termVector(summary.zh_full||summary.zh));
  return reps.map(rep=>({score:+(cos(q,weigh(termVector(rep)))*100).toFixed(1),source:'local',representative:rep}));
}
// 一次正規化整段文字再切回單句，避免重疊段落重複做中譯英（全文引證時最耗時的一步）。
const RANK_SEP='\u241E';
function sentenceTermVectors(sentences){
  if(!sentences.length)return [];
  const norm=normTxt(sentences.join(RANK_SEP)).split(RANK_SEP),aligned=norm.length===sentences.length;
  return sentences.map((s,i)=>{
    const v=new Map(),add=k=>v.set(k,(v.get(k)||0)+1);
    for(const r of (zhCanon(s).match(/[一-鿿]+/g)||[]))for(let j=0;j<r.length-1;j++){const g=r.slice(j,j+2);if(!ZH_STOP_GRAMS.has(g))add('z:'+g);}
    for(const w of ((aligned?norm[i]:normTxt(s)).match(/[a-z][a-z0-9]{2,}/g)||[]))if(!EN_STOP_V42.has(w))add('e:'+enStem(w));
    return v;
  });
}
// 批次排序用的接近度（citation-ranker.js）。只決定名次，不影響各篇顯示的分數。
async function closestCitationScores(claim,citationTexts){
  const p=buildClaimProfiles(claim)[0],els=(p?.elements?.length?p.elements:[claim]);
  const docs=[];let t0=performance.now();
  for(const t of citationTexts){
    const sents=splitSentences(t);
    docs.push({sentences:sentenceTermVectors(sents.length?sents:[String(t)]),han:CitationRanker.usesHan(t)});
    if(performance.now()-t0>60){await sleep(0);t0=performance.now();} // 引證很長時讓畫面保持流暢
  }
  return CitationRanker.score(sentenceTermVectors(els),docs).map(x=>({score:+(x*100).toFixed(1),raw:x,source:'local'}));
}
// 批次接近度：接上語意模型時沿用摘要的嵌入向量；沒有接時用 citation-ranker.js。
async function batchClosenessScores(claim,summary,texts){
  if(semanticEndpoint()){
    const v=await summaryVectorScores(summary,texts);
    if(v.every(x=>x.source==='embedding'))return v;
  }
  return closestCitationScores(claim,texts);
}
// 批次排序只看與請求項的接近度；各篇顯示的分數不變，只在同分時用來分先後。
// 接上語意模型時沿用原本的排序（相似度分數＋嵌入向量，由伺服器合併）。
async function fuseBatchRanking(out){
  if(out.every(r=>r.summary_vector?.source==='local'))out.forEach(r=>{r.rank_score=r.summary_vector.raw;});
  else{
    const vec=out.map(r=>Number.isFinite(r.summary_vector?.score)?r.summary_vector.score:null);
    const {r:rs}=await ScoreApi.call({op:'fuse',f:out.map(r=>r.final_score),v:vec,ext:!!_EXT_LEX_ACTIVE});
    out.forEach((r,i)=>{r.rank_score=rs[i];});
  }
  [...out].sort((a,b)=>(b.summary_vector?.score||0)-(a.summary_vector?.score||0)).forEach((r,i)=>r.vector_rank=i+1);
  out.sort((a,b)=>b.rank_score-a.rank_score||b.final_score-a.final_score);out.forEach((r,i)=>r.rank=i+1);
  return out;
}
