// Score one claim set against candidate references with the batch screening path (runScreeningEvaluation).
const fs=require('fs');const repo=process.argv[2],c=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const E=require('./engine.js').load(repo);
(async()=>{const out=[];for(const r of c.refs){const s=await E.runScreeningEvaluation(c.claims,r.text);out.push({id:r.id,engine:s.final_score,best_claim:s.best_claim,ai:c.ai[r.id]??null});}
out.sort((a,b)=>b.engine-a.engine);console.table(out);})();
