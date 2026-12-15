// Build training rows (features + label) for the evidence model from examiner precedents.
const fs=require('fs');
const repo=process.argv[2],data=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),out=process.argv[4];
const E=require('./engine.js').load(repo);
const recs=data.records,docs=[...new Set(recs.map(r=>r.doc))];
function pool(doc,ref){const seen=new Set(),o=[];for(const r of recs)if(r.doc===doc&&r.ref===ref)for(const p of r.passages)if(!seen.has(p.orig)){seen.add(p.orig);o.push(p.orig);}return o;}
const isGold=(txt,golds)=>golds.some(g=>txt.includes(g.slice(0,30))||g.includes(txt.slice(0,30)));
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const rows=[];
function rowsFor(el,ix,k,filter,label,kind,doc,w){
  const q=E.elementQuery(el),rk=E.rankPassagesQuick(q,ix);const top=rk.slice(0,24);
  rk.filter(x=>filter(x.i)).slice(0,k).forEach((x,n)=>{const partner=top[0].i===x.i?top[1]?.i:top[0].i;rows.push({doc,kind,label,w:n?w*0.5:w,...E.passageEvidenceFeatures(el,q,ix,x.i,partner)});});
}
for(const r of recs){
  const P=pool(r.doc,r.ref);if(P.length<2)continue;
  const ix=E.citationIndex(P.join('\n'));
  if(r.label===1){
    const golds=r.passages.map(p=>p.orig);
    rowsFor(r.element,ix,1,i=>isGold(ix.passages[i].text,golds),1,'pos',r.doc,1);
    const others=docs.filter(d=>d!==r.doc);const d2=others[Math.floor(rnd()*others.length)];
    const P2=pool(d2,'1');if(P2.length)rowsFor(r.element,E.citationIndex(P2.join('\n')),2,()=>true,0,'xneg',r.doc,0.5);
  }else rowsFor(r.element,ix,2,()=>true,0,'gapneg',r.doc,1);
}
fs.writeFileSync(out,JSON.stringify(rows));
const c={};for(const x of rows)c[x.kind]=(c[x.kind]||0)+1;console.log(rows.length,c);
