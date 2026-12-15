// Headless loader for index.html scoring engine (evaluation only).
const fs=require('fs'),path=require('path'),vm=require('vm');
function load(repo){
  const html=fs.readFileSync(path.join(repo,'index.html'),'utf8');
  const i=html.indexOf('<script>',html.indexOf('search-formula-check.js'));
  const j=html.indexOf('</script>',i);
  const inline=html.slice(i+8,j);
  const stub=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'' :(k==='value'?'':(k==='length'?0:stub())),apply:()=>stub(),set:()=>true});
  const store={};
  const ctx={console,setTimeout,clearTimeout,Promise,Math,JSON,Date,Map,Set,RegExp,Array,Object,Number,String,Boolean,Error,Symbol,Intl,
    localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}},
    navigator:{serviceWorker:null,clipboard:{}},location:{href:'',protocol:'file:'},
    fetch:async()=>{throw new Error('offline');},
    document:{getElementById:id=>(ctx.__dom&&ctx.__dom[id]!==undefined?ctx.__dom[id]:stub()),querySelectorAll:()=>[],querySelector:()=>stub(),addEventListener(){},createElement:()=>stub(),body:stub(),head:stub(),documentElement:stub(),readyState:'complete'},
    addEventListener(){},alert(){},confirm:()=>true,
  };
  ctx.window=ctx;ctx.globalThis=ctx;ctx.self=ctx;
  vm.createContext(ctx);
  for(const f of ['zh-canon.js','learned-lexicon.js','vocab.js','precedent-model.js','examiner-scale.js','rules/examiner-rules-v4.js','rule-engine-v4.js','prompt-screening-policy.js','case-identity.js','rebuttal-criteria.js','search-formula-check.js']){
    const p=path.join(repo,f); if(fs.existsSync(p)) vm.runInContext(fs.readFileSync(p,'utf8'),ctx,{filename:f});
    if(f==='learned-lexicon.js'&&ctx.LearnedLexicon&&process.env.PE_EXCLUDE_DOC)ctx.LearnedLexicon.excludePrecedent(process.env.PE_EXCLUDE_DOC);
    if(f==='learned-lexicon.js'&&ctx.LearnedLexicon&&process.env.PE_EXTERNAL_LEXICON&&ctx.LearnedLexicon.addEntries)ctx.LearnedLexicon.addEntries(JSON.parse(fs.readFileSync(process.env.PE_EXTERNAL_LEXICON,'utf8')));  // v4.5 P5
    if(f==='zh-canon.js'&&ctx.ZhCanon&&process.env.PE_EXCLUDE_DOC)ctx.ZhCanon.excludePrecedent(process.env.PE_EXCLUDE_DOC);
    if(f==='precedent-model.js'&&ctx.PrecedentModel&&process.env.PE_MODEL_JSON)ctx.PrecedentModel.setModel(JSON.parse(fs.readFileSync(process.env.PE_MODEL_JSON,'utf8')));
  }
  try{vm.runInContext(inline+'\n;globalThis.__api={'+['buildClaimSummary','summaryVectorScores','buildScoreReasons','fuseBatchRanking','compressClaimElement','normalizeClaimInput','elementQuery','passageEvidenceFeatures','rankPassagesQuick','citationIndex','zhGramSet','enTermSet','evidenceFeatures'].map(n=>n+':typeof '+n+'!=="undefined"?'+n+':null').join(',')+',lexicalSimilarity,technicalConceptScore,compute8D,evaluatePair,evaluateElements,bestEvidence,runScreeningEvaluation,splitClaimElements,normTxt,elementEvidenceScore};',ctx,{filename:'inline.js'});}
  catch(e){console.error('inline load error',e.message);throw e;}
  Object.defineProperty(ctx.__api,"__ctx",{value:ctx,enumerable:false});  // v4.5 P5：測試可呼叫 activateUserLexicon 等全域函式
  return ctx.__api;
}
module.exports={load};
