// v4.5.5：詞庫整理（中文詞→英文詞投票）。網頁主執行緒與 lexicon-worker.js 共用同一份，結果逐筆相同。
// 內容由 index.html v4.5.4 的 lexPick／_lexCleanEn／prepareUserLexicon 原封搬出，只把 zhCanon 改成參數傳入。
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.LexiconPrep=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function pick(o,keys){for(const k of keys)if(o[k])return String(o[k]);return '';}
  function cleanEn(s){s=String(s||'').replace(/\{[^}]*\}/g,'').replace(/[（(][^)）]*[)）]/g,'').trim();const m=s.match(/^([^，,]+)[，,]\s*([^，,]+)$/);if(m)s=m[2].trim()+' '+m[1].trim();return s.replace(/\s+/g,' ').toLowerCase();}
  // 內建 TSV：「中文<TAB>英文」每行一詞
  function parseTsv(txt){const entries=[];for(const line of txt.split('\n')){const i=line.indexOf('\t');if(i>0)entries.push({'中文詞彙':line.slice(0,i),'英文詞彙':line.slice(i+1).trim(),__src:0});}return entries;}
  function prepare(entries,zhCanon){
    const votes=new Map(),srcOf=new Map();
    for(const r of entries){
      const src=Number.isFinite(+r.__src)?+r.__src:0;
      const en=cleanEn(pick(r,['英文詞彙','en','term_en']));if(!en||!/^[a-z0-9][a-z0-9 \-\/.+]*$/.test(en))continue;
      for(const zh of [pick(r,['中文詞彙','zh','term_zh']),...pick(r,['中文同義詞','zh_synonyms']).split(/[,，;；、]/)]){
        const z=String(zh||'').trim();if(z.length<2||!/^[\u4e00-\u9fff]+$/.test(z))continue;
        const k=zhCanon(z);if(srcOf.has(k)&&srcOf.get(k)<src)continue;if(!srcOf.has(k)||srcOf.get(k)>src){srcOf.set(k,src);votes.set(k,new Map());}
        const v=votes.get(k);v.set(en,(v.get(en)||0)+1);}
    }
    const terms=new Map(),byHead=new Map();
    for(const [zh,v] of votes){terms.set(zh,[...v].sort((a,b)=>b[1]-a[1]||a[0].length-b[0].length)[0][0]);const h=zh.slice(0,2);if(!byHead.has(h))byHead.set(h,[]);byHead.get(h).push(zh);}
    return {terms,byHead};
  }
  // 背景執行緒回傳用：整理結果壓成一個字串（中文詞只含漢字、英文詞只含 a-z0-9 與 -/.+ 空白，不會有 TAB 或換行），
  // 主執行緒分段還原，避免一次反序列化 40 萬筆 Map 造成卡頓。byHead 依 terms 順序重建，與 prepare() 相同。
  function pack(prepared){const out=[];for(const [zh,en] of prepared.terms)out.push(zh+'\t'+en);return out.join('\n');}
  // str 可為字串或 UTF-8 位元組（Uint8Array／ArrayBuffer）；位元組會依換行切成約 512 KB 一段逐段解碼，每段之間讓出主執行緒。
  async function unpack(str,yieldEvery){
    const terms=new Map(),byHead=new Map(),step=yieldEvery||0,pause=()=>new Promise(r=>setTimeout(r,0));
    let n=0;
    const eat=async txt=>{for(const l of txt.split('\n')){const k=l.indexOf('\t');if(k<1)continue;const zh=l.slice(0,k);terms.set(zh,l.slice(k+1));
      const h=zh.slice(0,2);let a=byHead.get(h);if(!a)byHead.set(h,a=[]);a.push(zh);
      if(step&&++n%step===0)await pause();}};
    if(typeof str==='string'||str==null){await eat(str||'');return {terms,byHead};}
    const u8=str instanceof Uint8Array?str:new Uint8Array(str),dec=new TextDecoder();
    for(let i=0;i<u8.length;){let j=Math.min(u8.length,i+524288);while(j<u8.length&&u8[j]!==10)j++;
      await eat(dec.decode(u8.subarray(i,j)));i=j+1;if(step)await pause();}
    return {terms,byHead};
  }
  return {version:'lexicon-prep-1.0',pick,cleanEn,parseTsv,prepare,pack,unpack};
});
