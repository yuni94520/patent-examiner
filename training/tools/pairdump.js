// LOO: dump claim-level components for own and other-case references
const fs=require('fs'),path=require('path');
const repo=process.argv[2],data=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const recs=data.records,docs=[...new Set(recs.map(r=>r.doc))];
function pool(doc,ref){const seen=new Set(),o=[];for(const r of recs)if(r.doc===doc&&r.ref===ref)for(const p of r.passages)if(!seen.has(p.orig)){seen.add(p.orig);o.push(p.orig);}return o;}
function claimText(doc,claim){return recs.filter(r=>r.doc===doc&&r.claim===claim&&r.fmt!=='gap').map(r=>r.element).filter((x,i,a)=>a.indexOf(x)===i).join('；');}
(async()=>{const rows=[];
for(const doc of docs){
  process.env.PE_EXCLUDE_DOC=doc;process.env.PE_MODEL_JSON=path.resolve(require('path').join(__dirname,'..','models',`model_${doc}.json`));
  delete require.cache[require.resolve('./engine.js')];const E=require('./engine.js').load(repo);
  const ct=claimText(doc,1);
  for(const d2 of docs){const r=await E.evaluatePair(ct,pool(d2,'1').join('\n'));rows.push({doc,d2,own:doc===d2,els:r.elements.map(e=>e.prompt_score),proc:r.prompt_policy.process_score,final:r.final_score});}
}
fs.writeFileSync('pairs.json',JSON.stringify(rows));})();
