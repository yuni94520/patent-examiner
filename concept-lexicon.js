// 概念詞庫（中英雙語）：把同一技術概念的所有中英文詞形，正規化成同一個概念代號。
// 用法參照半導體製程審查科《半導體製程雙語詞彙庫》欄位：中文詞彙、中文同義詞（、分隔）、英文詞彙、英文同義詞（, 分隔）、主分類。
// 純規則、可重現；詞庫內容只存在使用者瀏覽器（IndexedDB），不放在公開 repo。
(function(root,factory){
  const api=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ConceptLexicon=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const KEYS={
    zh:['中文詞彙','中文主詞','中文名稱','中文','zh','chinese','term_zh'],
    zhSyn:['中文同義詞','中文同义词','中國大陸譯名','大陸譯名','zh_synonyms','chinese_synonyms','synonyms_zh'],
    en:['英文詞彙','英文主詞','英文名稱','英文','en','english','term_en'],
    enSyn:['英文同義詞','en_synonyms','english_synonyms','synonyms_en'],
    cat:['主分類','分類','category'],
  };
  const pick=(o,ks)=>{for(const k of ks)if(o[k]!=null&&String(o[k]).trim())return String(o[k]);return '';};
  const splitList=s=>String(s||'').split(/[、,，;；\n|]/).map(x=>x.trim()).filter(Boolean);
  const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
  const isLatin=ch=>/[a-z0-9]/.test(ch||'');
  // 太常見、會造成誤配的詞形不收（英文功能詞、中文請求項套語）
  const EN_STOP=new Set('the a an of to in on at by for from with and or as is are be this that these those it its into onto via per not no one two any each all such which wherein whereby said thereof'.split(' '));
  const ZH_STOP=new Set(['一種','包括','包含','其中','用以','用於','根據','依據','以及','一個','所述','該等','複數','多個','至少','方法','裝置','系統','單元','模組','步驟','進行','提供','具有','設置']);
  const okForm=f=>{const k=norm(f);if(k.length<2)return false;if(/[\u4e00-\u9fff]/.test(k))return !ZH_STOP.has(k);if(EN_STOP.has(k))return false;return k.length>=4||/^[A-Z0-9]{2,}$/.test(String(f).trim());};

  function parseCSV(text){
    const rows=[];let row=[],cell='',q=false;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=c;continue;}
      if(c==='"')q=true;else if(c===','){row.push(cell);cell='';}
      else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}
      else cell+=c;
    }
    if(cell||row.length){row.push(cell);rows.push(row);}
    const head=(rows.shift()||[]).map(h=>h.replace(/^﻿/,'').trim());
    return rows.filter(r=>r.some(x=>x.trim())).map(r=>Object.fromEntries(head.map((h,i)=>[h,r[i]??''])));
  }
  function parse(text){
    const t=String(text||'').trim();
    let arr;
    if(t.startsWith('[')||t.startsWith('{')){const j=JSON.parse(t);arr=Array.isArray(j)?j:(j.entries||j.terms||j.data||j.vocabulary||[]);}
    else arr=parseCSV(t);
    // 同一英文名稱的多列（例如國家教育研究院學術名詞一詞多譯）合併成同一概念
    const out=[],byEn=new Map();
    for(const o of arr){
      const zh=pick(o,KEYS.zh),en=pick(o,KEYS.en);
      const forms=[zh,...splitList(pick(o,KEYS.zhSyn)),en,...splitList(pick(o,KEYS.enSyn))].map(x=>x.trim()).filter(okForm);
      if(!forms.length||!(zh||en))continue;
      const key=en?norm(en):null;
      if(key&&byEn.has(key)){const e=byEn.get(key);e.forms=[...new Set([...e.forms,...forms])];if(!e.zh)e.zh=zh;continue;}
      const e={zh,en,cat:pick(o,KEYS.cat),forms:[...new Set(forms)]};out.push(e);if(key)byEn.set(key,e);
    }
    return out;
  }

  // 省記憶體的索引：詞形→代號的 Map，加上「首字→可能長度」表；比對時由長到短試
  let dict=null,lens=null,info={concepts:0,forms:0};
  function build(entries){
    const d=new Map(),l=new Map();
    entries.forEach((e,i)=>{
      const tag=` c${(i+1).toString(36)} ${norm(e.en||'')} `;
      for(const f of e.forms){
        const k=norm(f);if(k.length<2||d.has(k))continue;
        d.set(k,tag);
        const a=l.get(k[0])||[];if(!a.includes(k.length))a.push(k.length);l.set(k[0],a);
      }
    });
    for(const a of l.values())a.sort((x,y)=>y-x);
    cache.clear();dict=entries.length?d:null;lens=entries.length?l:null;info={concepts:entries.length,forms:d.size};
    return info;
  }
  // 由左到右最長比對；英文詞形須在單字邊界上，避免 "gate" 命中 "aggregate"
  const cache=new Map(); // 同一段文字在一次比對中會被正規化很多次
  function normalize(text){
    if(!dict)return text;
    const key=String(text??'');const hit0=cache.get(key);if(hit0!==undefined)return hit0;
    const r=normalizeRaw(key);if(cache.size>4000)cache.clear();cache.set(key,r);return r;
  }
  function normalizeRaw(text){
    const s=String(text??'').normalize('NFKC'),low=s.toLowerCase();
    let out='',i=0;
    while(i<low.length){
      const cand=lens.get(low[i]);let hit=0,tag='';
      if(cand)for(const n of cand){
        if(i+n>low.length)continue;
        const k=low.slice(i,i+n),v=dict.get(k);
        if(v&&!(isLatin(low[i])&&(isLatin(low[i-1])||isLatin(low[i+n])))){hit=n;tag=v;break;}
      }
      if(hit){out+=tag;i+=hit;}else{out+=s[i];i++;}
    }
    return out;
  }
  return {parse,build,normalize,ready:()=>!!dict,info:()=>({...info}),clear:()=>{dict=null;lens=null;cache.clear();info={concepts:0,forms:0};}};
});
