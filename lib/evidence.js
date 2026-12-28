// 函式庫 evidence（段落比對）：替每個特徵找最佳段落。
// 更新會影響：分數、排序。更新前須跑 102 件意見書比對。版本與相依關係見 lib/manifest.js。
const CONCEPT_STOP_V39=new Set([
  'comprising','wherein','including','include','forming','formed','form','said','the','and','with','from','into',
  'device','system','method','apparatus','portion','part','first','second','third','plurality','using','use',
  'semiconductor','layer','structure','unit','module','element','region','area','surface'
]);
function extractPassageConcepts(text){
  const n=normTxt(text);
  const set=new Set();
  // Generic, domain-extensible concept extraction from vocab.js PATS only.
  for(const arr of Object.values(PATS||{})){
    for(const p of arr||[]){
      try{
        const flags=p.flags.includes('g')?p.flags:p.flags+'g';
        const rx=new RegExp(p.source,flags);
        for(const m of n.matchAll(rx)){
          const v=String(m[0]||'').toLowerCase().trim();
          if(v.length>=3&&!CONCEPT_STOP_V39.has(v))set.add(v);
        }
      }catch{}
    }
  }
  // Add normalized informative tokens so synonyms translated by vocab.js can still align.
  for(const t of tokens(n)){
    const v=t.toLowerCase();
    if(v.length>=4&&!CONCEPT_STOP_V39.has(v)&&!/^\d+$/.test(v))set.add(v);
  }
  return set;
}
function technicalConceptScore(element,passage){
  // STRICTLY passage-local: synonym-aware, but never scan the whole citation.
  const vocabRecall=synonymAwareConceptScore(element,passage);
  const a=extractPassageConcepts(element),b=extractPassageConcepts(passage);
  let hit=0;
  if(a.size&&b.size)for(const x of a)if(b.has(x))hit++;
  const pats=a.size?hit/a.size:0;
  return clamp(0.55*vocabRecall+0.45*pats);
}
function lexicalSimilarity(a,b){
  return clamp(cosineTF(a,b)*0.60 + trigramCosine(a,b)*0.40);
}
function semanticFallbackScore(element,passage){
  // Explicit fallback only. It is NOT advertised as an embedding score.
  const lex=lexicalSimilarity(element,passage);
  const con=technicalConceptScore(element,passage);
  return clamp(0.65*lex+0.35*con);
}
async function elementEvidenceScore(element,passage,semanticScore=null){
  const lexical=lexicalSimilarity(element,passage);
  const concept=technicalConceptScore(element,passage);
  const semantic=semanticScore==null?semanticFallbackScore(element,passage):semanticScore;
  return {
    score:clamp(0.60*semantic+0.20*lexical+0.20*concept),
    semantic:clamp(semantic),
    lexical,
    concept,
    semantic_source:_semanticLastSource
  };
}
// ═══════════════════════════════════════
// v3.10 SYNONYM-AWARE QUERY EXPANSION + RRF
// ═══════════════════════════════════════
const QE_CACHE=new Map();
function vocabSynonymMap(){
  const map=new Map();
  // Build a lightweight normalized equivalence map from vocab.js ZH_EN/SYN outputs.
  // We do not try to reverse regex syntax; instead we use known replacement strings
  // and normalized variants to expand both query and evidence consistently.
  try{
    for(const pair of (ZH_EN||[])){
      const repl=String(pair?.[1]||'').trim();
      if(!repl)continue;
      const toks=tokens(repl).filter(x=>x.length>=3);
      for(const t of toks){
        const k=t.toLowerCase();
        if(!map.has(k))map.set(k,new Set());
        toks.forEach(x=>map.get(k).add(x.toLowerCase()));
      }
    }
    for(const pair of (SYN||[])){
      const repl=String(pair?.[1]||'').trim();
      if(!repl)continue;
      const toks=tokens(repl).filter(x=>x.length>=3);
      for(const t of toks){
        const k=t.toLowerCase();
        if(!map.has(k))map.set(k,new Set());
        toks.forEach(x=>map.get(k).add(x.toLowerCase()));
      }
    }
  }catch{}
  return map;
}
const _VOCAB_SYNONYM_MAP=vocabSynonymMap();
function canonicalTokenSet(text){
  const n=normTxt(text);
  const set=new Set(tokens(n).map(x=>x.toLowerCase()).filter(x=>x.length>=3));
  // Expand through vocab equivalence map.
  for(const t of [...set]){
    const ss=_VOCAB_SYNONYM_MAP.get(t);
    if(ss)for(const s of ss)set.add(s);
  }
  return set;
}
function synonymAwareConceptScore(a,b){
  const A=canonicalTokenSet(a),B=canonicalTokenSet(b);
  if(!A.size||!B.size)return 0;
  let hit=0;
  for(const x of A)if(B.has(x))hit++;
  return clamp(hit/A.size);
}
function buildQueryExpansions(element){
  const mode=document.getElementById('qeMode')?.value||'auto';
  const limit=Math.max(0,Math.min(8,Number(document.getElementById('qeLimit')?.value||4)));
  if(mode==='off'||limit===0)return [element];

  const key=mode+'|'+limit+'|'+normTxt(element);
  if(QE_CACHE.has(key))return QE_CACHE.get(key);

  const base=normTxt(element);
  const toks=[...canonicalTokenSet(base)];
  const expansions=[element];

  // 1) Canonical normalized variant.
  if(base&&base!==element)expansions.push(base);

  // 2) Vocab-expanded bag phrase preserving only technical tokens.
  const informative=toks.filter(t=>!CONCEPT_STOP_V39.has(t)).slice(0,12);
  if(informative.length)expansions.push(informative.join(' '));

  // 3) Build small synonym-substitution phrases from vocab equivalence sets.
  for(const t of informative){
    const ss=[...(_VOCAB_SYNONYM_MAP.get(t)||[])].filter(x=>x!==t).slice(0,2);
    for(const s of ss){
      const phrase=informative.map(x=>x===t?s:x).join(' ');
      if(phrase)expansions.push(phrase);
    }
  }

  const uniq=[];
  const seen=new Set();
  for(const q of expansions){
    const k=normTxt(q);
    if(!k||seen.has(k))continue;
    seen.add(k);uniq.push(q);
    if(uniq.length>=1+limit)break;
  }
  QE_CACHE.set(key,uniq);
  return uniq;
}
function reciprocalRankFusion(rankLists,k=60){
  const scores=new Map();
  for(const list of rankLists){
    list.forEach((item,idx)=>{
      const key=item.key;
      scores.set(key,(scores.get(key)||0)+1/(k+idx+1));
    });
  }
  return scores;
}
function sparseScoreQuerySet(queries,passage){
  let best=0;
  for(const q of queries){
    const lex=lexicalSimilarity(q,passage);
    const con=synonymAwareConceptScore(q,passage);
    best=Math.max(best,0.72*lex+0.28*con);
  }
  return clamp(best);
}
// ═══════════════════════════════════════
// v4.2 PRECEDENT-TRAINED EVIDENCE SCORE
// 要件分數＝「審查官會認定此段落已揭露此技術特徵」的機率。
// 特徵：中文字詞覆蓋率（繁簡/兩岸用語統一後）、英文術語覆蓋率（中譯英後）、既有詞彙/概念分數；
// 係數由審查官過往審查意見書擬合，固定寫在 precedent-model.js（介面不提供調權重）。
// ═══════════════════════════════════════
const ZH_STOP_GRAMS=new Set(['一种','一个','所述','其中','包括','包含','以及','用以','用于','进行','具有','至少','第一','第二','第三','第四','多个','复数','该等','个第','一第','该第','以使','使得','并且','系为','此外','上述','如下','藉由','透过','根据','用来','可以','能够','中的','之一','一或','或更','更多','个该','该一','一该','为一','于一','与一','及一','对该','于该','的该','以该','将该','由该','在该','从该']);
const EN_STOP_V42=new Set([...CONCEPT_STOP_V39,'the','and','for','with','that','this','these','those','which','are','may','can','one','more','each','such','also','other','than','being','based','according','whereby','further','thereof','herein','via','into','onto','within','between','any','all','some','not','has','have','having','its','their','when','where','then','there','example','embodiment','embodiments','configured','perform','performing','performed','provide','provided','providing']);
function zhGramSet(text){
  const runs=zhCanon(String(text)).match(/[一-鿿]+/g)||[];
  const s=new Set();
  for(const r of runs)for(let i=0;i<r.length-1;i++){const g=r.slice(i,i+2);if(!ZH_STOP_GRAMS.has(g))s.add(g);}
  return s;
}
const ZH_STOP_CHARS=new Set([...'的之及与和或于在为以将对由被其该所述一种个第包括含具有进行用使得并且中是可每此等从至少多']);
function zhCharSet(text){
  const s=new Set();for(const c of zhCanon(String(text)))if(/[一-鿿]/.test(c)&&!ZH_STOP_CHARS.has(c))s.add(c);return s;
}
// 關係/限定用語：請求項的比較、位置、順序、條件限定。引證若完全沒有這些字，常是審查官判「未揭露」的原因。
const REL_MARKERS=['大于','小于','高于','低于','等于','超过','不超过','以上','以下','之间','上方','下方','之上','之下','相邻','邻近','对准','对齐','平行','垂直','穿过','贯穿','延伸','环绕','围绕','覆盖','接触','重叠','直接','间接','同时','之前','之后','响应','回应','根据','依据','基于','当','若','如果','仅','不','未','无','至少','最高','最低','最大','最小','相同','不同','相反','互换','依序','依次','交替','分别','独立','共用','同一'];
function relMarkerSet(text){
  const t=zhCanon(String(text)),s=new Set();
  for(const m of REL_MARKERS)if(t.includes(m))s.add(m);
  for(const m of (t.match(/\d+(?:\.\d+)?\s*(?:%|nm|μm|um|mm|v|db|hz|khz|mhz|ghz|ms|奈米|微米|毫米|伏特|倍|度)/gi)||[]))s.add('#'+m.replace(/\s+/g,'').toLowerCase());
  return s;
}
function enStem(w){for(const suf of ['izations','ization','ations','ation','ings','ing','edly','ed','ers','er','es','s'])if(w.length>suf.length+3&&w.endsWith(suf))return w.slice(0,-suf.length);return w;}
function enTermSet(text){
  const s=new Set();
  for(const w of (normTxt(text).match(/[a-z][a-z0-9]{2,}/g)||[])){if(!EN_STOP_V42.has(w))s.add(enStem(w));}
  return s;
}
const _CIT_INDEX=new Map();
function citationIndex(citation){
  const key=String(citation);let ix=_CIT_INDEX.get(key);if(ix)return ix;
  const passages=splitCitationPassages(citation);
  const zh=passages.map(p=>zhGramSet(p.text)),en=passages.map(p=>enTermSet(p.text)),zh1=passages.map(p=>zhCharSet(p.text));
  const rel=passages.map(p=>relMarkerSet(p.text));
  const cjk=passages.map(p=>((p.text.match(/[一-鿿]/g)||[]).length/Math.max(1,p.text.length))>=0.2);
  const df=sets=>{const m=new Map();for(const s of sets)for(const x of s)m.set(x,(m.get(x)||0)+1);return m;};
  ix={passages,zh,en,zh1,rel,cjk,dfZh:df(zh),dfEn:df(en),dfZh1:df(zh1),N:passages.length};
  if(_CIT_INDEX.size>50)_CIT_INDEX.clear();
  _CIT_INDEX.set(key,ix);return ix;
}
function weightedCoverage(q,P,df,N){
  if(!q||!q.size)return 0;let num=0,den=0;
  for(const x of q){const w=Math.log((N+1)/((df.get(x)||0)+0.5))+1;den+=w;if(P.has(x))num+=w;}
  return den?num/den:0;
}
function elementQuery(element){return {zh:zhGramSet(element),en:enTermSet(element),zh1:zhCharSet(element),rel:relMarkerSet(element)};}
function evidenceFeatures(q,ix,i){
  if(q instanceof Set)q={zh:q,en:arguments[1],zh1:new Set(),rel:new Set()},ix=arguments[2],i=arguments[3]; // legacy signature (qZh,qEn,ix,i)
  const same=ix.cjk[i]&&q.zh.size>=2?1:0;
  const zh=same?weightedCoverage(q.zh,ix.zh[i],ix.dfZh,ix.N):0;
  const zh1=same?weightedCoverage(q.zh1,ix.zh1[i],ix.dfZh1,ix.N):0;
  const en=weightedCoverage(q.en,ix.en[i],ix.dfEn,ix.N);
  let rel=1;if(q.rel.size&&same){let h=0;for(const m of q.rel)if(ix.rel[i].has(m))h++;rel=h/q.rel.size;}
  return {zh,zh1,en,same,rel,relCount:q.rel.size};
}
// 一個技術特徵常由兩段引證共同揭露（審查官意見書中常見【0071；0072】）：加計與最佳另一段合併的覆蓋率。
function unionCoverage(q,ix,i,j){
  if(j==null||j===i)return null;
  const U=(a,b)=>{const s=new Set(a);for(const x of b)s.add(x);return s;};
  const same=ix.cjk[i]&&q.zh.size>=2;
  const zh=same?weightedCoverage(q.zh,U(ix.zh[i],ix.zh[j]),ix.dfZh,ix.N):0;
  const en=weightedCoverage(q.en,U(ix.en[i],ix.en[j]),ix.dfEn,ix.N);
  return Math.max(zh,en);
}
function passageEvidenceFeatures(element,q,ix,i,partner){
  const f=evidenceFeatures(q,ix,i),t=ix.passages[i].text;
  const cov=Math.max(f.zh,f.en);
  const cov2=Math.max(cov,unionCoverage(q,ix,i,partner)??cov);
  return {...f,cov,cov2,lexical:lexicalSimilarity(element,t),concept:technicalConceptScore(element,t)};
}
function rankPassagesQuick(q,ix){
  return ix.passages.map((p,i)=>{const f=evidenceFeatures(q,ix,i);return {i,f,q:Math.max(f.zh,f.en)+0.1*(f.zh+f.en)+0.05*f.zh1};}).sort((a,b)=>b.q-a.q);
}
// 前半（本機）：檢索候選段落並算出數值特徵。後半（伺服器）：依特徵計分並排序。伺服器收不到任何文字。
async function evidenceCandidates(element,citation){
  const ix=citationIndex(citation);
  if(!ix.N){
    const ev=await elementEvidenceScore(element,String(citation).slice(0,1200));
    return {fixed:{...ev,evidence:String(citation).slice(0,1200),top3:[],queries:[element]},c:{s:ev.score,m:ev.semantic}};
  }
  const q=elementQuery(element);
  const pool=rankPassagesQuick(q,ix).slice(0,24);
  let dense=null;
  if(semanticEndpoint()){
    const ds=await denseScoreQuerySet([element],pool.map(x=>ix.passages[x.i]));
    if(_semanticLastSource==='embedding')dense=ds;
  }
  const items=pool.map((x,k)=>{
    const p=ix.passages[x.i];
    const partner=pool[0].i===x.i?(pool[1]?.i):pool[0].i;
    const f={...passageEvidenceFeatures(element,q,ix,x.i,partner),dense:dense?dense[k]:null};
    return {semantic:dense?dense[k]:f.cov,lexical:f.lexical,concept:f.concept,
      zh_coverage:f.zh,en_coverage:f.en,sparse:x.q,semantic_source:dense?'embedding':'fallback',text:p.text,kind:p.kind,features:f};
  });
  return {items,element,c:items.map(x=>ScoreApi.pack(x.features))};
}
function applyEvidence(cand,top){
  if(cand.fixed)return cand.fixed;
  const ranked=top.map(([i,score])=>({score,...cand.items[i]}));
  return {...ranked[0],evidence:ranked[0].text,top3:ranked,queries:[cand.element]};
}
async function bestEvidence(element,citation){
  const cand=await evidenceCandidates(element,citation);
  if(cand.fixed)return cand.fixed;
  return applyEvidence(cand,(await ScoreApi.call({op:'ev',c:cand.c})).top);
}
