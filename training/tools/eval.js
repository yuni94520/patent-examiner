// Evaluate engine against examiner precedents. Usage: node eval.js <repo> <data.json> [--loo]
const fs=require('fs');
const repo=process.argv[2],data=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const LOO=process.argv.includes('--loo');
const SAMPLE=+((process.argv.find(a=>a.startsWith('--sample='))||'').split('=')[1]||0);
const recs=data.records;
const POOL=require('./pool.js').make(data,process.argv);  // v4.5 P3：--pool=cited|full
const candidateText=d=>POOL.candidateText(d);

const docs=[...new Set(recs.map(r=>r.doc))];
function pool(doc,ref){const seen=new Set(),out=[];for(const r of recs)if(r.doc===doc&&r.ref===ref)for(const p of r.passages){const k=p.orig;if(!seen.has(k)){seen.add(k);out.push(p.orig);}}return out;}
function claimText(doc,claim){return recs.filter(r=>r.doc===doc&&r.claim===claim&&r.fmt!=='gap').map(r=>r.element).filter((x,i,a)=>a.indexOf(x)===i).join('；');}
function auc(pos,neg){let s=0;for(const p of pos)for(const n of neg)s+=p>n?1:p===n?0.5:0;return pos.length&&neg.length?s/(pos.length*neg.length):NaN;}
const mean=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length);
(async()=>{
  const res={element:{pos:[],neg:[],top1:0,n:0},claim:{pos:[],neg:[],rank1:0,n:0,rows:[]}};
  let E=null;
  if(!LOO)E=require('./engine.js').load(repo);
  for(const doc of docs){
    if(LOO){process.env.PE_EXCLUDE_DOC=doc;if(require('fs').existsSync(`models/model_${doc}.json`))process.env.PE_MODEL_JSON=require('path').resolve(`models/model_${doc}.json`);delete require.cache[require.resolve('./engine.js')];E=require('./engine.js').load(repo);}
    // element level
    for(const r of recs.filter(x=>x.doc===doc)){
      const P=pool(doc,r.ref);if(P.length<2)continue;
      const cit=P.join('\n');
      const b=await E.bestEvidence(r.element,cit);
      if(r.label===1){res.element.pos.push(b.score*100);res.element.n++;
        const gold=r.passages.map(p=>p.orig);if(gold.some(g=>b.evidence&&(b.evidence.includes(g.slice(0,30))||g.includes(String(b.evidence).slice(0,30)))))res.element.top1++;}
      else res.element.neg.push(b.score*100);
    }
    // claim level: independent claim 1 (or first claim with elements) vs every doc's ref1 pool
    const claims=[...new Set(recs.filter(x=>x.doc===doc&&!x.dependent&&x.fmt==='A').map(x=>x.claim))].slice(0,1);
    for(const c of claims){
      const ct=claimText(doc,c);if(ct.length<20)continue;
      const scores=[];
      let others=docs;if(SAMPLE){let h=0;for(const ch of doc)h=(h*31+ch.charCodeAt(0))>>>0;const rnd=()=>(h=(h*1103515245+12345)>>>0)/4294967296;others=[doc,...docs.filter(x=>x!==doc).map(x=>[rnd(),x]).sort((a,b)=>a[0]-b[0]).slice(0,SAMPLE).map(x=>x[1])];}
      for(const d2 of others){const P=pool(d2,'1');if(!P.length)continue;const r=await E.evaluatePair(ct,candidateText(d2));scores.push({d2,s:r.final_score,cap:(r.prompt_policy.cap_reasons||[]).map(x=>x.id).join('|')});}
      const own=scores.find(x=>x.d2===doc);if(!own)continue;
      res.claim.pos.push(own.s);for(const x of scores)if(x.d2!==doc)res.claim.neg.push(x.s);
      const rank=1+scores.filter(x=>x.d2!==doc&&x.s>=own.s).length;if(rank===1)res.claim.rank1++;res.claim.n++;
      res.claim.rows.push({doc,claim:c,own:own.s,cap:own.cap,rank,bestOther:Math.max(...scores.filter(x=>x.d2!==doc).map(x=>x.s))});
    }
  }
  const e=res.element,c=res.claim;
  const out={
    ...POOL.stats(),
    element_pos_mean:+mean(e.pos).toFixed(1),element_neg_mean:+mean(e.neg).toFixed(1),element_auc:+auc(e.pos,e.neg).toFixed(3),
    element_pos_ge70:+(e.pos.filter(x=>x>=70).length/e.pos.length).toFixed(3),element_top1:+(e.top1/e.n).toFixed(3),n_pos:e.pos.length,n_neg:e.neg.length,
    claim_own_mean:+mean(c.pos).toFixed(1),claim_other_mean:+mean(c.neg).toFixed(1),claim_auc:+auc(c.pos,c.neg).toFixed(3),
    claim_own_ge70:+(c.pos.filter(x=>x>=70).length/c.pos.length).toFixed(3),claim_own_ge50:c.pos.filter(x=>x>=50).length+'/'+c.pos.length,claim_other_ge50:c.neg.filter(x=>x>=50).length+'/'+c.neg.length,claim_rank1:`${c.rank1}/${c.n}`,claim_top3:c.rows.filter(r=>r.rank<=3).length+'/'+c.n
  };
  console.log(JSON.stringify(out,null,1));
  if(process.argv.includes('--rows'))console.table(c.rows);
})();
