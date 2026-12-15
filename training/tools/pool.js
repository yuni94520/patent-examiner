// v4.5 P3：候選池共用函式。--pool=cited（預設，意見書引用段落）｜full（引證全文 training/data/fulltext/<公開號>.txt，無全文時退回引用段落）
const fs=require('fs'),path=require('path');
const FT_DIR=path.join(__dirname,'..','data','fulltext');
const normCode=s=>String(s||'').replace(/[\s\/\-.,]/g,'').toUpperCase();
function make(data,argv){
  const mode=((argv.find(a=>a.startsWith('--pool='))||'').split('=')[1]||'cited');
  const recs=data.records,used=new Set(),missing=new Set();
  function cited(doc,ref){const seen=new Set(),o=[];for(const r of recs)if(r.doc===doc&&r.ref===ref)for(const p of r.passages)if(!seen.has(p.orig)){seen.add(p.orig);o.push(p.orig);}return o;}
  // v4.5 P4：「同案看過沒選」候選（import_search_logs.py → data/search_logs/seen_negatives.json），候選編號為 'seen:<公開號>'。
  const SEEN_F=path.join(__dirname,'..','data','search_logs','seen_negatives.json');
  const seenMap=fs.existsSync(SEEN_F)?JSON.parse(fs.readFileSync(SEEN_F,'utf8')):{};
  function seenFor(doc){return (seenMap[doc]||[]).filter(x=>x.has_fulltext&&fs.existsSync(path.join(FT_DIR,normCode(x.code)+'.txt'))).map(x=>'seen:'+normCode(x.code));}
  function candidateText(doc){
    if(String(doc).startsWith('seen:'))return fs.readFileSync(path.join(FT_DIR,doc.slice(5)+'.txt'),'utf8');
    const c=cited(doc,'1').join('\n');if(mode!=='full')return c;
    const code=normCode(((data.meta||{})[doc]||{}).refs?.['1']);const f=path.join(FT_DIR,code+'.txt');
    if(code&&fs.existsSync(f)){used.add(doc);return fs.readFileSync(f,'utf8');}
    missing.add(doc);return c;
  }
  return {mode,cited,candidateText,seenFor,stats:()=>({pool:mode,fulltext_docs:used.size,fulltext_fallback_to_cited:missing.size})};
}
module.exports={make};
