// LOO: claim-level components for own reference and up to N sampled other-case references
const fs=require('fs'),path=require('path');
const repo=process.argv[2],data=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),out=process.argv[4]||path.join(__dirname,'..','data','pairs.json');
const N=+(process.argv[5]||30);
const POOL=require('./pool.js').make(data,process.argv);
const NEG=((process.argv.find(a=>a.startsWith('--negatives='))||'').split('=')[1]||'random');  // v4.5 P4：random（預設，隨機他案）｜seen（同案看過沒選；沒有檢索清單的案件跳過）  // v4.5 P3：--pool=cited|full
const recs=data.records,docs=[...new Set(recs.map(r=>r.doc))];
function pool(doc,ref){const seen=new Set(),o=[];for(const r of recs)if(r.doc===doc&&r.ref===ref)for(const p of r.passages)if(!seen.has(p.orig)){seen.add(p.orig);o.push(p.orig);}return o;}
function claimText(doc,claim){return recs.filter(r=>r.doc===doc&&r.claim===claim&&r.fmt!=='gap').map(r=>r.element).filter((x,i,a)=>a.indexOf(x)===i).join('；');}
(async()=>{const rows=[];
for(const doc of docs){
  const ct=claimText(doc,1);if(ct.length<20||!pool(doc,'1').length)continue;
  process.env.PE_EXCLUDE_DOC=doc;const mp=path.join(__dirname,'..','models',`model_${doc}.json`);if(fs.existsSync(mp))process.env.PE_MODEL_JSON=mp;
  delete require.cache[require.resolve('./engine.js')];const E=require('./engine.js').load(repo);
  let h=0;for(const ch of doc)h=(h*31+ch.charCodeAt(0))>>>0;const rnd=()=>(h=(h*1103515245+12345)>>>0)/4294967296;
  let others=docs.filter(x=>x!==doc&&pool(x,'1').length).map(x=>[rnd(),x]).sort((a,b)=>a[0]-b[0]).slice(0,N).map(x=>x[1]);
  if(NEG==='seen'){const seen=POOL.seenFor(doc).slice(0,N);if(!seen.length)continue;others=[...seen,...others].slice(0,N);}  // v4.5 P4：看過沒選優先，不足再補他案
  for(const d2 of [doc,...others]){const r=await E.evaluatePair(ct,POOL.candidateText(d2));rows.push({doc,d2,own:doc===d2,els:r.elements.map(e=>e.prompt_score),proc:r.prompt_policy.process_score,final:r.final_score});}
}
fs.writeFileSync(out,JSON.stringify(rows));console.log('pairs',rows.length,JSON.stringify({...POOL.stats(),negatives:NEG}));})();
