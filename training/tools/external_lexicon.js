// v4.5 P5：把外部同義詞庫（例：國家教育研究院學術名詞 JSON）轉成 LearnedLexicon.addEntries() 的格式。
// 用法：node tools/external_lexicon.js <repo> <out.json> [--corpus=data/precedents.json] <lexicon1.json> [lexicon2.json ...]
// 規則（不看任何標註，只看詞庫本身與文字）：
//   1. 中文詞與中文同義詞都對到「英文詞彙」；中文須 ≥2 字且全為漢字，英文去掉 {=...}、「X，Y」倒裝改回「Y X」。
//   2. 同一中文對到多個英文時，取詞庫中出現次數最多者，同票取較短者。
//   3. 中文先經 zh-canon.js 轉成簡體字形（與 learned-lexicon.js 相同）。
//   4. 已被 vocab.js ZH_EN 規則或 learned-lexicon.js 收錄的中文詞跳過，不覆蓋人工詞庫。
//   5. --corpus：只保留在語料文字中出現過的中文詞（等同執行時「只載入本案請求項或候選文字出現的詞」，避免數萬條規則拖慢比對）。
// 輸出不含案號，但詞庫授權未確認前只放 training/data/（已 gitignore）。
const fs=require('fs'),path=require('path'),vm=require('vm');
const args=process.argv.slice(2),flags=Object.fromEntries(args.filter(a=>a.startsWith('--')).map(a=>a.slice(2).split('=')));
const [repo,out,...files]=args.filter(a=>!a.startsWith('--'));
const ctx={};ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
for(const f of ['zh-canon.js','learned-lexicon.js','vocab.js'])vm.runInContext(fs.readFileSync(path.join(repo,f),'utf8'),ctx);
const canon=s=>ctx.ZhCanon.canon(s);
const cleanEn=s=>{s=String(s||'').replace(/\{[^}]*\}/g,'').replace(/[（(][^)）]*[)）]/g,'').trim();const m=s.match(/^([^，,]+)[，,]\s*([^，,]+)$/);if(m)s=m[2].trim()+' '+m[1].trim();return s.replace(/\s+/g,' ').toLowerCase();};
const votes=new Map();
for(const f of files){for(const r of JSON.parse(fs.readFileSync(f,'utf8'))){
  const en=cleanEn(r['英文詞彙']);if(!en||!/^[a-z0-9][a-z0-9 \-\/.+]*$/.test(en))continue;
  for(const zh of [r['中文詞彙'],...String(r['中文同義詞']||'').split(/[,，;；、]/)]){const z=String(zh||'').trim();
    if(z.length<2||!/^[一-鿿]+$/.test(z))continue;const k=canon(z);if(!votes.has(k))votes.set(k,new Map());const v=votes.get(k);v.set(en,(v.get(en)||0)+1);}
}}
let corpus=null;
if(flags.corpus){const d=JSON.parse(fs.readFileSync(flags.corpus,'utf8'));const parts=[];for(const r of d.records){parts.push(r.element);for(const p of r.passages||[])parts.push(p.orig||'',p.zh||'');}corpus=canon(parts.join('\n'));}
const learned=new Set(ctx.LearnedLexicon.entries().map(x=>x[0]));
const vocabRes=(ctx.VOCAB.ZH_EN||[]).slice(1,-1).map(([p])=>{try{return new RegExp(canon(p.source),p.flags.replace('g',''));}catch{return null;}}).filter(Boolean);
const outList=[];let skipped={learned:0,vocab:0,corpus:0};
for(const [zh,v] of votes){
  if(learned.has(zh)){skipped.learned++;continue;}
  if(corpus&&!corpus.includes(zh)){skipped.corpus++;continue;}
  if(vocabRes.some(re=>re.test(zh))){skipped.vocab++;continue;}
  const en=[...v].sort((a,b)=>b[1]-a[1]||a[0].length-b[0].length)[0][0];
  outList.push([zh,en,'external']);
}
outList.sort((a,b)=>b[0].length-a[0].length);
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(outList));
console.log('external lexicon',outList.length,'entries; skipped',JSON.stringify(skipped),'from',votes.size,'zh terms');
