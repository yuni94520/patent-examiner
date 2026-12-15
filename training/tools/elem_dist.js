// LOO element-level probabilities: pos (own ref), gap (own ref, examiner said not disclosed), xneg (other case's ref)
const fs=require('fs'),path=require('path');
const repo=process.argv[2],data=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const recs=data.records,docs=[...new Set(recs.map(r=>r.doc))];
function pool(doc,ref){const seen=new Set(),o=[];for(const r of recs)if(r.doc===doc&&r.ref===ref)for(const p of r.passages)if(!seen.has(p.orig)){seen.add(p.orig);o.push(p.orig);}return o;}
(async()=>{const out={pos:[],gap:[],xneg:[]};
for(const doc of docs){
  process.env.PE_EXCLUDE_DOC=doc;process.env.PE_MODEL_JSON=path.resolve(require('path').join(__dirname,'..','models',`model_${doc}.json`));
  delete require.cache[require.resolve('./engine.js')];const E=require('./engine.js').load(repo);
  for(const r of recs.filter(x=>x.doc===doc)){
    const P=pool(doc,r.ref);if(P.length<2)continue;
    const b=await E.bestEvidence(r.element,P.join('\n'));(r.label?out.pos:out.gap).push(b.score);
    if(r.label){for(const d2 of docs.filter(d=>d!==doc).slice(0,3)){const P2=pool(d2,'1');if(P2.length){const b2=await E.bestEvidence(r.element,P2.join('\n'));out.xneg.push(b2.score);}}}
  }
}
fs.writeFileSync('elem_dist.json',JSON.stringify(out));
const q=(a,p)=>{a=[...a].sort((x,y)=>x-y);return +a[Math.floor(p*(a.length-1))].toFixed(3);};
for(const k in out)console.log(k,out[k].length,'p10',q(out[k],.1),'p25',q(out[k],.25),'p50',q(out[k],.5),'p75',q(out[k],.75),'p90',q(out[k],.9));
})();
