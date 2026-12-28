// 函式庫 score（計分）：單篇分數、分數原因、S/X/U。
// 更新會影響：分數；排序同分時的先後。更新前須跑 102 件意見書比對。版本與相依關係見 lib/manifest.js。
const ATTRS=[
  {name:"元件",    key:"components",        color:"#818cf8"},
  {name:"步驟",    key:"steps",             color:"#818cf8"},
  {name:"流程",    key:"process_flow",      color:"#818cf8"},
  {name:"數學式",  key:"math_formula",      color:"#818cf8"},
  {name:"程式碼",  key:"pseudocode",        color:"#67e8f9"},
  {name:"相對位置",key:"relative_position", color:"#34d399"},
  {name:"順序",    key:"sequence",          color:"#34d399"},
  {name:"關聯性",  key:"relevance",         color:"#34d399"},
];
// ═══════════════════════════════════════
// v3.9.0 SEMANTIC EVIDENCE ALIGNMENT · MULTI-FEATURE RAW MODEL
// Initial raw-model weights are provisional and must later be replaced by validation-trained weights.
// ═══════════════════════════════════════
const SCORING_VERSION = 'v4.1.0-prompt-aligned-screening+precedent-model-1.1';
const RULE_SCORING_VERSION = (typeof window!=='undefined'&&window.RuleEngineV4?.version)||'v4-unavailable';
function buildScoreReasons(r){
  const els=(r.elements||r.element_matches||[]).map(e=>({text:compressClaimElement(e.text)||e.text,evidence:e.evidence||'',s:Number(e.prompt_score??(e.score*100))||0}));
  const out=[],clip=(s,n)=>{s=String(s||'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n)+'…':s;};
  const xs=r.examiner_scale;
  if(xs)out.push({kind:'verdict',text:`預測：${xs.label}（審查官尺度 ${xs.score} 分，區間 ${xs.band}）`});
  if(els.length){
    const found=els.filter(e=>e.s>=45).length,strong=els.filter(e=>e.s>=70).length;
    out.push({kind:'coverage',text:`${els.length} 個技術特徵中，${found} 個在引證找到對應，其中 ${strong} 個為強對應（≥70 分）`});
    const best=[...els].sort((a,b)=>b.s-a.s)[0];
    if(best&&best.s>=45)out.push({kind:'match',text:`最強對應：「${clip(best.text,26)}」↔ 引證「${clip(best.evidence,40)}」（${best.s.toFixed(0)} 分）`});
    for(const e of els.filter(e=>e.s<45).sort((a,b)=>a.s-b.s).slice(0,2))out.push({kind:'missing',text:`找不到：「${clip(e.text,30)}」（最佳段落僅 ${e.s.toFixed(0)} 分）`});
  }
  for(const c of (r.prompt_policy?.cap_reasons||[]))if(r.prompt_policy.hard_cap===c.cap)out.push({kind:'cap',text:c.text||`${c.id}，封頂 ${c.cap}`});
  const pen=(r.prompt_policy?.penalties||[]).find(p=>p.id==='WEAK_NONCORE_ELEMENTS');
  if(pen)out.push({kind:'penalty',text:`${pen.count} 個特徵僅弱對應（45–69 分），扣 ${pen.amount} 分`});
  if(r.summary_vector)out.push({kind:'vector',text:r.summary_vector.raw!=null?`與請求項的接近度 ${r.summary_vector.score}（批次排序依據，只能和同一批引證相比）`:`請求項摘要與引證的向量餘弦相似度 ${r.summary_vector.score}%（${r.summary_vector.source==='embedding'?'語意模型':'本機詞向量'}）`});
  const evid=els.map(e=>e.evidence).join('');
  if(r.semantic_source!=='embedding'&&evid&&!/[一-鿿]/.test(evid))out.push({kind:'note',text:'引證為外文且未接語意模型，分數可能偏低'});
  return out;
}
function renderReasonsHtml(list,limit=99){
  const icon={verdict:'◆',coverage:'●',match:'✓',missing:'✕',cap:'▲',penalty:'−',vector:'≈',note:'!'};
  return list.slice(0,limit).map(x=>`<div class="reason ${x.kind}"><span class="ri">${icon[x.kind]||'•'}</span><span>${esc(x.text)}</span></div>`).join('');
}
function buildFocusedCitation(elements,citation){
  // Use the strongest retrieved evidence passages for structural comparison.
  // Deduplicate passages while preserving the most relevant technical context.
  const seen=new Set(),parts=[];
  const add=s=>{
    const txt=String(s||'').replace(/\s+/g,' ').trim();
    if(txt.length<20)return;
    const key=normTxt(txt).slice(0,600);
    if(seen.has(key))return;
    seen.add(key);parts.push(txt);
  };
  for(const e of elements||[]){
    add(e.evidence);
    for(const x of (e.top3||[]).slice(1,2))add(x.text);
  }
  // If retrieval is sparse, include a compact beginning context rather than the entire document.
  if(parts.length<2){
    splitCitationPassages(citation).slice(0,6).forEach(p=>add(p.text));
  }
  return parts.slice(0,48).join('\n');
}
function extractAttrs(text){
  const n=normTxt(text),sents=splitSentences(n);const res={};
  for(const a of ATTRS){
    const pats=PATS[a.key]||[];
    if(!pats.length){res[a.key]=n;continue;}
    const scored=sents.map(s=>{let h=0;for(const p of pats){try{const m=s.match(new RegExp(p.source,p.flags));h+=m?m.length:0;}catch{}}return{s,h};});
    const top=scored.filter(x=>x.h>0).sort((a,b)=>b.h-a.h).slice(0,3).map(x=>x.s);
    res[a.key]=top.length?top.join(' '):'無明確對應';
  }
  return res;
}
function compute8D(citation,claim){
  const A=extractAttrs(citation),B=extractAttrs(claim);
  return {sims:ATTRS.map(a=>hybridSimilarity(A[a.key],B[a.key])),attrs_claim:B,attrs_citation:A};
}
function pava(points){
  const blocks=[];
  for(const p of points){blocks.push({x0:p.x,x1:p.x,sum:p.y,w:1,y:p.y});
    while(blocks.length>=2&&blocks[blocks.length-2].y>blocks[blocks.length-1].y){
      const b=blocks.pop(),a=blocks.pop(),w=a.w+b.w,sum=a.sum+b.sum;
      blocks.push({x0:a.x0,x1:b.x1,sum,w,y:sum/w});
    }
  }
  return blocks.map(b=>({x:(b.x0+b.x1)/2,y:b.y,x0:b.x0,x1:b.x1}));
}
function refitCalib(showToast=false){
  const labeled=(dbLoad().cases||[]).filter(c=>c.label===0||c.label===1).filter(c=>Number.isFinite(c.raw_score));
  const pos=labeled.filter(c=>c.label===1).length,neg=labeled.filter(c=>c.label===0).length;
  let model=null;
  if(labeled.length>=MIN_CALIB_SAMPLES&&pos>0&&neg>0){
    const pts=labeled.map(c=>({x:c.raw_score,y:c.label})).sort((a,b)=>a.x-b.x);
    model={version:`iso-${new Date().toISOString()}`,n:labeled.length,pos,neg,blocks:pava(pts)};
    localStorage.setItem(CALIB_KEY,JSON.stringify(model));
    if(showToast)toast(`Isotonic 已擬合：${labeled.length} 筆`);
  }else{
    localStorage.removeItem(CALIB_KEY);
    if(showToast)toast(`樣本不足：需 ≥${MIN_CALIB_SAMPLES} 且同時有正/負標記`,true);
  }
  renderCalibInfo();return model;
}
function calibrate(raw){
  const m=calibLoad();if(!m||!m.blocks?.length)return +raw.toFixed(1);
  const bs=m.blocks;if(raw<=bs[0].x)return +(bs[0].y*100).toFixed(1);if(raw>=bs.at(-1).x)return +(bs.at(-1).y*100).toFixed(1);
  for(let i=0;i<bs.length-1;i++)if(raw>=bs[i].x&&raw<=bs[i+1].x){
    const a=bs[i],b=bs[i+1],t=(raw-a.x)/Math.max(1e-9,b.x-a.x),y=a.y+(b.y-a.y)*t;return +(y*100).toFixed(1);
  }
  return +raw.toFixed(1);
}
function tierOf(score){return score>=85?'H':score>=70?'M':'L';}
async function evaluatePair(claim,citation){
  const els=splitClaimElements(claim),src=(els.length?els:[claim]).slice(0,24),cands=[];
  for(const text of src)cands.push(await evidenceCandidates(text,citation));
  // Candidate rules participate only as auditable evidence channels（文字規則在本機執行，只送出數字）
  const v4Shadow=(typeof window!=='undefined'&&window.RuleEngineV4)
    ? window.RuleEngineV4.scorePair(claim,citation,{combinationApproved:false,includeCandidateRules:true})
    : null;
  const v=v4Shadow||{elements:[],triggered_rules:[],conflicts:[]};
  const p=await ScoreApi.call({op:'pair',els:cands.map(c=>c.c),direct:src.map((_,i)=>Number(v.elements[i]?.direct_score)||0),
    v:{df:v.direct_final_score||0,dn:v.triggered_rules.filter(x=>x.channel!=='obviousness_only').length,gap:v.inference_only_gap_count||0,of:v.obviousness_final_score||0,cf:v.conflicts.length,comb:v.combination_gate==='needs_examiner_confirmation'}});
  const elements=src.map((text,i)=>{
    const m=applyEvidence(cands[i],p.top[i]);
    return {index:i+1,text,score:clamp(m.score),semantic:clamp(m.semantic||0),lexical:clamp(m.lexical||0),concept:clamp(m.concept||0),
      semantic_source:m.semantic_source||'fallback',evidence:m.evidence,top3:m.top3||[],query_expansions:m.queries||[text],prompt_score:p.prompt[i]};
  });
  const focusedCitation=buildFocusedCitation(elements,citation);
  const sims=compute8D(focusedCitation||citation,claim).sims;
  const st=await ScoreApi.call({op:'struct',sims:sims.map(ScoreApi.n),feat:p.feat});
  const legacyFinal=calibrate(st.raw),policy={...p.policy,conflicts:undefined};
  const gate=(policy.cap_reasons||[]).map(x=>`${x.id}≤${x.cap}`).join('；');
  return {
    scoring_version:SCORING_VERSION,
    mode:'prompt-aligned-direct-screening',
    final_score:policy.final_score,
    raw_score:policy.base_score,
    legacy_raw_score:st.raw,
    legacy_score:+legacyFinal.toFixed(1),
    element_avg:p.avg,
    element_min:p.min,
    coverage:p.feat.coverage,
    semantic_consistency:p.feat.semantic,
    semantic_source:elements.some(e=>e.semantic_source==='embedding')?'embedding':'fallback',
    elements,
    structure_score:st.structure,
    process_score:p.proc,
    sims,
    focused_citation:focusedCitation,
    structure_process_score:st.process,
    feature_vector:{...p.feat,structure:st.structure,prompt_component:p.comp,prompt_process:p.proc,prompt_cap:policy.hard_cap,prompt_penalty:policy.penalty_total},
    prompt_policy:policy,
    examiner_scale:p.scale,
    v4_shadow:v4Shadow,
    gate,
    tier:policy.tier
  };
}
// ═══════════════════════════════════════
// 簡單變更加分（simple-change.js）：另列顯示，不參與相似度、排序、稽核或校準
// ═══════════════════════════════════════
let _scRun=0;
const _simpleChange=(typeof window!=='undefined'&&window.SimpleChange)?window.SimpleChange.create({canon:zhCanon,bestEvidence:(t,c)=>bestEvidence(t,c),parseClaimSet,splitClaimElements}):null;
function extractScreenConcepts(text=''){
  const t=String(text);
  const concepts=[];
  if(typeof SEARCH_CONCEPTS!=='undefined'){
    for(const c of SEARCH_CONCEPTS){
      let hit=false;
      for(const p of c.patterns||[]){try{if(p.test(t)){hit=true;break;}}catch{}}
      if(hit)concepts.push({id:c.id,view:c.view||'both',weight:Number(c.score)||5,terms:c.terms||[]});
    }
  }
  // Extra process concepts useful before/without the search dictionary.
  const extras=[
    {id:'regrowth',view:'both',weight:12,re:/再生長|再成長|\bre-?growth\b|\bregrown\b/i},
    {id:'etch',view:'action',weight:10,re:/蝕刻|\betch(?:ing|ed)?\b/i},
    {id:'lithography',view:'action',weight:10,re:/微影|光罩|二氧化矽保護光罩|\blithograph|\bphotoresist\b|\bmask\b/i},
    {id:'deposition',view:'action',weight:8,re:/沉積|磊晶成長|磊晶生長|\bdeposit|\bepitax/i},
    {id:'pgan',view:'arch',weight:11,re:/p\s*型\s*氮化鎵|\bp-?gan\b|p-type\s+(?:gan|gallium nitride)/i},
    {id:'barrier',view:'arch',weight:8,re:/位障層|阻障層|\bbarrier\s+layer\b/i},
    {id:'channel',view:'arch',weight:6,re:/通道層|\bchannel\s+layer\b|\b2deg\b/i},
    {id:'spacing',view:'both',weight:10,re:/相隔.*距離|未物理性接觸|spaced\s+apart|separated\s+from|non[-\s]?contact/i},
    {id:'hemt',view:'arch',weight:10,re:/高電子遷移率電晶體|高電子移動率電晶體|\bHEMT\b|high[-\s]?electron[-\s]?mobility transistor/i}
  ];
  const have=new Set(concepts.map(x=>x.id));
  for(const e of extras)if(!have.has(e.id)&&e.re.test(t))concepts.push({id:e.id,view:e.view,weight:e.weight,terms:[]});
  return concepts;
}
function conceptCoverageScore(claimConcepts,citConcepts,filterFn=()=>true){
  const cc=(claimConcepts||[]).filter(filterFn);
  if(!cc.length)return 50;
  const ids=new Set((citConcepts||[]).map(x=>x.id));
  const den=cc.reduce((s,c)=>s+c.weight,0)||1;
  const num=cc.reduce((s,c)=>s+(ids.has(c.id)?c.weight:0),0);
  return clamp(num/den*100,0,100);
}
function extractNumericFeatures(text=''){
  const t=String(text);
  const out=[];
  const re=/(\d+(?:\.\d+)?)\s*(?:至|到|~|–|-)\s*(\d+(?:\.\d+)?)\s*(nm|奈米|μm|um|微米|mm|毫米|%|v|伏特)?|(\d+(?:\.\d+)?)\s*(nm|奈米|μm|um|微米|mm|毫米|%|v|伏特)/gi;
  let m;
  while((m=re.exec(t))&&out.length<20){
    out.push({raw:m[0],a:Number(m[1]||m[4]),b:m[2]?Number(m[2]):null,unit:(m[3]||m[5]||'').toLowerCase()});
  }
  return out;
}
function numericFeatureScore(claimNums,citationText){
  if(!claimNums?.length)return 100;
  const cnums=extractNumericFeatures(citationText);
  if(!cnums.length)return 0;
  let hit=0;
  for(const q of claimNums){
    const ok=cnums.some(c=>{
      const unitOK=!q.unit||!c.unit||q.unit===c.unit;
      if(!unitOK)return false;
      if(q.b!=null&&c.b!=null)return Math.max(q.a,c.a)<=Math.min(q.b,c.b);
      const qv=q.a,cv=c.a;
      return Math.abs(qv-cv)<=Math.max(1,Math.abs(qv)*0.12);
    });
    if(ok)hit++;
  }
  return hit/claimNums.length*100;
}
function passageConceptSimilarity(a,b){
  // Synchronous fallback for legacy utilities only. Detailed/batch scoring uses async elementEvidenceScore().
  return semanticFallbackScore(a,b);
}
function retrieveEvidenceForProfile(profile,citationText){
  const passages=splitCitationPassages(citationText);
  const els=(profile.elements?.length?profile.elements:[profile.claim_text]).slice(0,24);
  const matches=els.map((element,index)=>{
    let best=[];
    for(const p of passages){
      const s=passageConceptSimilarity(element,p.text);
      if(best.length<3){best.push({score:s,text:p.text,kind:p.kind});best.sort((a,b)=>b.score-a.score);}
      else if(s>best[2].score){best[2]={score:s,text:p.text,kind:p.kind};best.sort((a,b)=>b.score-a.score);}
    }
    const top=best[0]||{score:0,text:'',kind:''};
    return {index:index+1,element,score:top.score,evidence:top.text,top3:best};
  });
  return {passages,matches};
}
async function scoreOneClaimProfile(profile,citationText){
  // 獨立項與附屬項一起算，合併成同一次連線
  const deps=profile.related_dependents||[];
  const [r,...drs]=await Promise.all([evaluatePair(profile.claim_text,citationText),...deps.map(d=>evaluatePair(`${profile.claim_text}；${d.text}`,citationText))]);
  const dependent_results=deps.map((d,i)=>({claim_number:d.number,score:drs[i].final_score}));
  const depScores=dependent_results.map(x=>x.score);
  const weighted=depScores.length?(await ScoreApi.call({op:'dep',ind:r.final_score,deps:depScores})).score:r.final_score;
  // A dependent claim can refine ranking but may never defeat an independent-claim hard cap.
  const screeningScore=Math.min(weighted,r.prompt_policy?.hard_cap??100);
  return {
    claim_number:profile.claim_number,
    screening_score:+screeningScore.toFixed(1),
    independent_score:r.final_score,
    dependent_score:depScores.length?+(depScores.reduce((a,b)=>a+b,0)/depScores.length).toFixed(1):null,
    dependent_results,
    screening_raw:r.raw_score,
    legacy_score:r.legacy_score,
    element_avg:r.element_avg,
    weakest:r.element_min,
    coverage:r.coverage,
    semantic:r.semantic_consistency,
    structure:r.structure_score,
    semantic_source:r.semantic_source,
    evidence:r.elements.slice().sort((a,b)=>b.score-a.score).slice(0,3).map(x=>({
      element:x.text,score:+(x.score*100).toFixed(1),text:x.evidence
    })),
    element_matches:r.elements,
    feature_vector:r.feature_vector,
    prompt_policy:r.prompt_policy,
    examiner_scale:r.examiner_scale
  };
}
async function runScreeningEvaluation(claimText,citationText){
  const profiles=buildClaimProfiles(claimText);
  const claim_results=[];
  for(const p of profiles)claim_results.push(await scoreOneClaimProfile(p,citationText));
  claim_results.sort((a,b)=>b.screening_score-a.screening_score);
  const best=claim_results[0]||{screening_score:0,screening_raw:0,element_avg:0,weakest:0,coverage:0,semantic:0,structure:0,evidence:[],claim_number:'1',semantic_source:'fallback',independent_score:0,dependent_score:null,legacy_score:0};
  return {
    scoring_version:SCORING_VERSION,
    mode:'screening-semantic-evidence',
    final_score:best.screening_score,
    independent_score:best.independent_score,
    dependent_score:best.dependent_score,
    legacy_score:best.legacy_score,
    raw_score:best.screening_raw,
    tier:tierOf(best.screening_score),
    best_claim:best.claim_number,
    element_avg:best.element_avg,
    semantic:best.semantic,
    structure:best.structure,
    coverage:best.coverage,
    element_min:best.weakest,
    semantic_source:best.semantic_source,
    evidence_snippets:best.evidence,
    feature_vector:best.feature_vector,
    prompt_policy:best.prompt_policy,
    examiner_scale:best.examiner_scale||null,
    claim_results
  };
}
const SXU_S_MIN=80; // 顯示門檻：固定、不可調，不影響任何分數
function sxuOf(v4){
  if(!v4||!Array.isArray(v4.elements))return null;
  const els=v4.elements.filter(e=>!/^\s*\d+\s*[.、．]?\s*$/.test(e.text||''));
  const rows=els.map(e=>{
    const s=e.direct_score>=SXU_S_MIN;
    return {index:e.index,text:e.text,status:s?'S':'U',note:s?'直接揭露':(e.inference>e.direct_score?'僅能推論（進步性）':'證據不足'),direct:e.direct_score};
  });
  for(const c of (v4.conflicts||[]))rows.push({index:'—',text:`規則 ${c.id}`,status:'X',note:'偵測到衝突',direct:null});
  const n=els.length,sN=rows.filter(r=>r.status==='S').length,xN=rows.filter(r=>r.status==='X').length,uN=rows.filter(r=>r.status==='U').length;
  return {rows,n,sN,xN,uN,coverage:n?Math.round(100*sN/n):0};
}
