// 檢查 AI 回傳的 A/B 檢索式是否符合審查官的格式規則（只檢查格式，不產生檢索式）。
(function(root,factory){
  const api=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.SearchFormulaCheck=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const LABELS=[['A標準式',3,4],['A放寬式',2,3],['B標準式',3,4],['B放寬式',2,3]];
  function topGroups(expr){
    const groups=[];let depth=0,start=-1;
    for(let i=0;i<expr.length;i++){
      const ch=expr[i];
      if(ch==='('){if(depth===0)start=i;depth++;}
      else if(ch===')'){depth--;if(depth<0)return null;if(depth===0)groups.push({text:expr.slice(start,i+1),prefix:expr.slice(Math.max(0,start-3),start)});}
    }
    return depth===0?groups:null;
  }
  function checkLine(label,expr,min,max){
    const issues=[];
    const groups=topGroups(expr);
    if(!groups){issues.push(`${label}：括號沒有成對閉合`);return issues;}
    if(!/^\s*IC=\(/.test(expr))issues.push(`${label}：IC=(…) 沒有放在最前面`);
    const ic=groups[0]&&/IC=$/.test(groups[0].prefix)?groups[0]:null;
    if(ic){const n=ic.text.split(/\bOR\b/).length;if(n<2||n>4)issues.push(`${label}：IPC 應為 2–4 個（目前 ${n} 個）`);}
    const kw=groups.filter(g=>!/(IC|UD|GD)=$/.test(g.prefix)&&!/\b(UD|GD)=/.test(g.text));
    if(kw.length<min||kw.length>max)issues.push(`${label}：關鍵字組應為 ${min}–${max} 組（目前 ${kw.length} 組）`);
    kw.forEach((g,i)=>{const n=g.text.split(/\bOR\b/).length;if(n>5)issues.push(`${label}：第 ${i+1} 組同義詞超過 5 個（${n} 個）`);});
    const between=expr.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g,'').replace(/IC=|UD=|GD=/g,'').trim();
    if(between&&/\S/.test(between.replace(/\bAND\b/g,'')))issues.push(`${label}：組與組之間只能用 AND 連接`);
    if(/\b(UD|GD)=/.test(expr)&&!/AND\s*\(\s*UD=:[^)]*OR\s*GD=:[^)]*\)\s*$/.test(expr))issues.push(`${label}：日期條件應寫成結尾的 AND (UD=:… OR GD=:…)`);
    return issues;
  }
  function validate(text){
    const t=String(text??'').normalize('NFKC');
    const issues=[];const found={};
    for(const [label,min,max] of LABELS){
      const m=t.match(new RegExp(label+'\\s*[:：]\\s*(.+)'));
      if(!m){issues.push(`缺少「${label}」`);continue;}
      found[label]=m[1].trim();
      issues.push(...checkLine(label,found[label],min,max));
    }
    const extra=t.split(/\n/).map(x=>x.trim()).filter(x=>x&&!LABELS.some(([l])=>x.startsWith(l)));
    if(extra.length)issues.push(`有 ${extra.length} 行不是檢索式（規則要求只輸出檢索式）`);
    return {ok:issues.length===0,issues,found};
  }
  return {validate};
});
