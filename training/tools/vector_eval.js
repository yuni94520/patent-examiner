// Does the claim-summary vector help pick the examiner's reference? Uses pairs.json (LOO final scores) for the same candidate sets.
const fs=require('fs'),path=require('path');
const repo=process.argv[2],data=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const pairs=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','pairs.json'),'utf8'));
const recs=data.records;
const POOL=require('./pool.js').make(data,process.argv);  // v4.5 P3：--pool=cited|full（須與 pairdump.js 相同）
function pool(doc,ref){const seen=new Set(),o=[];for(const r of recs)if(r.doc===doc&&r.ref===ref)for(const p of r.passages)if(!seen.has(p.orig)){seen.add(p.orig);o.push(p.orig);}return o;}
function claimText(doc){return recs.filter(r=>r.doc===doc&&r.claim===1&&r.fmt!=='gap').map(r=>r.element).filter((x,i,a)=>a.indexOf(x)===i).join('；');}
(async()=>{
  const docs=[...new Set(pairs.map(p=>p.doc))];const rows=[];
  for(const doc of docs){
    process.env.PE_EXCLUDE_DOC=doc;delete require.cache[require.resolve('./engine.js')];const E=require('./engine.js').load(repo);
    const cands=pairs.filter(p=>p.doc===doc);
    const summary=E.buildClaimSummary(claimText(doc));
    const vec=await E.summaryVectorScores(summary,cands.map(c=>POOL.candidateText(c.d2)));
    cands.forEach((c,i)=>rows.push({doc,own:c.own,final:c.final,vec:vec[i].score}));
  }
  fs.writeFileSync(path.join(__dirname,'..','data','vector_pairs.json'),JSON.stringify(rows));
  const rank=(key)=>{let r1=0,t3=0,n=0;for(const doc of docs){const R=rows.filter(r=>r.doc===doc);const o=R.find(r=>r.own);if(!o)continue;n++;const k=1+R.filter(r=>!r.own&&key(r)>=key(o)).length;r1+=k===1;t3+=k<=3;}return `${r1}/${n} top3 ${t3}/${n}`;};
  console.log(JSON.stringify(POOL.stats()));
  console.log('final only     ',rank(r=>r.final));
  console.log('vector only    ',rank(r=>r.vec));
  for(const w of [0.25,0.5,1,2])console.log('final+'+w+'*vec ',rank(r=>r.final+w*r.vec));
})();
