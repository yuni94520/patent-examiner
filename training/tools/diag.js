const fs=require('fs'),path=require('path');
const repo=process.argv[2],data=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),only=process.argv[4];
const recs=data.records,docs=[...new Set(recs.map(r=>r.doc))];
function pool(doc,ref){const seen=new Set(),o=[];for(const r of recs)if(r.doc===doc&&r.ref===ref)for(const p of r.passages)if(!seen.has(p.orig)){seen.add(p.orig);o.push(p.orig);}return o;}
function claimText(doc,claim){return recs.filter(r=>r.doc===doc&&r.claim===claim&&r.fmt!=='gap').map(r=>r.element).filter((x,i,a)=>a.indexOf(x)===i).join('；');}
(async()=>{for(const doc of docs.filter(d=>!only||only.split(',').includes(d))){
  process.env.PE_EXCLUDE_DOC=doc;process.env.PE_MODEL_JSON=require('path').join(__dirname,'..','models',`model_${doc}.json`);
  delete require.cache[require.resolve('./engine.js')];const E=require('./engine.js').load(repo);
  const r=await E.evaluatePair(claimText(doc,1),pool(doc,'1').join('\n'));
  const pp=r.prompt_policy;
  console.log(doc,'final',r.final_score,'comp',pp.component_score,'proc',pp.process_score,'pen',pp.penalty_total,'cap',pp.hard_cap,'nEl',r.elements.length,'v4conf',(r.v4_shadow?.conflicts||[]).length, 'comb',r.v4_shadow?.combination_gate);
  if(process.argv[5])for(const e of r.elements)console.log('   ',e.prompt_score,'|',e.text.slice(0,50),'=>',String(e.evidence).slice(0,60));
}})();
