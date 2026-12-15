// v4.5 P3：候選池共用函式。--pool=cited（預設，意見書引用段落）｜full（引證全文 training/data/fulltext/<公開號>.txt，無全文時退回引用段落）
const fs=require('fs'),path=require('path');
const FT_DIR=path.join(__dirname,'..','data','fulltext');
const normCode=s=>String(s||'').replace(/[\s\/\-.,]/g,'').toUpperCase();
function make(data,argv){
  const mode=((argv.find(a=>a.startsWith('--pool='))||'').split('=')[1]||'cited');
  const recs=data.records,used=new Set(),missing=new Set();
  function cited(doc,ref){const seen=new Set(),o=[];for(const r of recs)if(r.doc===doc&&r.ref===ref)for(const p of r.passages)if(!seen.has(p.orig)){seen.add(p.orig);o.push(p.orig);}return o;}
  function candidateText(doc){
    const c=cited(doc,'1').join('\n');if(mode!=='full')return c;
    const code=normCode(((data.meta||{})[doc]||{}).refs?.['1']);const f=path.join(FT_DIR,code+'.txt');
    if(code&&fs.existsSync(f)){used.add(doc);return fs.readFileSync(f,'utf8');}
    missing.add(doc);return c;
  }
  return {mode,cited,candidateText,stats:()=>({pool:mode,fulltext_docs:used.size,fulltext_fallback_to_cited:missing.size})};
}
module.exports={make};
