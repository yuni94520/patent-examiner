// 函式庫 claim（請求項）：拆請求項與特徵、分段、摘要。
// 更新會影響：分數、排序。更新前須跑 102 件意見書比對。版本與相依關係見 lib/manifest.js。
function splitClaimElements(text=''){
  let t=String(text).replace(/\r/g,'\n').trim();
  const colon=t.indexOf(':');if(colon>=0&&colon<Math.min(300,t.length*0.35))t=t.slice(colon+1);
  let parts=t.split(/\n+|;|；/).map(s=>s.trim()).filter(s=>s.length>=10);
  if(parts.length<2) parts=splitSentences(t);
  if(parts.length<2){
    parts=t.split(/,(?=\s*(?:wherein|whereby|and\s+(?:a|the|selecting|receiving|generating|determining|applying)|其中|以及|並且|且))/i).map(s=>s.trim()).filter(s=>s.length>=10);
  }
  const seen=new Set();return parts.filter(p=>{const k=normTxt(p);if(seen.has(k))return false;seen.add(k);return true;}).slice(0,24);
}
// ═══════════════════════════════════════
// v4.4 請求項摘要 ＋ 摘要向量批次比對 ＋ 分數原因
// 摘要：規則式（不呼叫模型）把獨立項濃縮成「標的：特徵1；特徵2；…」。
// 向量：接上語意模型時用嵌入向量餘弦；未接時用本機詞向量（繁簡/兩岸統一後的中文二字詞＋中譯英術語，TF-IDF）餘弦。
// 每篇引證先以摘要挑出最相關的 6 段，再與摘要比餘弦，避免全文長度稀釋分數。
// ═══════════════════════════════════════
const SUMMARY_LEAD_RE=/^(?:[；;，,、：:\s]|以及|及|且|並且|並|而|其中|其特徵在於|特徵在於|包括|包含|具有|該等|該|所述|此|一種|一個|一)+/;
function normalizeClaimInput(text=''){
  let t=String(text).replace(/\r/g,'');
  const spaced=CJK_SPACED_RE.test(t);
  if(spaced)t=joinSpacedCjk(t,true); // 先接合，「【請 求 項 2】」才認得出是新的一項
  t=t.replace(/第\s*\d+\s*頁[，,]?\s*共\s*\d+\s*頁[^\n]*/g,'')
    .replace(/\n(?!\s*(?:[【\[]\s*請求項|請求項\s*\d|\d+\s*[.．、]\s|(?:What is claimed|Claims?)\b))\s*/g,'');
  if(spaced)t=joinSpacedCjk(t,true); // 接回硬換行後，行尾留下的空格
  return t.replace(/[ \t]{2,}/g,' ').trim();
}
function compressClaimElement(s,max=60){
  let t=String(s||'').replace(/[（(]\s*\d+[a-zA-Z]?\s*[）)]/g,'').replace(/\s+/g,'');
  t=t.replace(/^[【\[]?請求項\d+[】\]]?/,'');
  const pre=t.slice(0,80).search(/(?:其?包括|其?包含|包括有|comprising)[：:]/);if(pre>=0)t=t.slice(pre).replace(/^(?:其?包括|其?包含|包括有|comprising)[：:]/,'');
  t=t.replace(/操作性地|可操作地|經組態以|被配置為|被配置以|配置以|用以|係/g,'').replace(/其中[，,]?/g,'').replace(/可執行/g,'執行');
  t=t.replace(SUMMARY_LEAD_RE,'').replace(/(?:該|所述)(?=[一-鿿A-Za-z])/g,'').replace(/[。．.；;，,]+$/,'');
  if(t.length>max){const cut=t.slice(0,max),k=Math.max(cut.lastIndexOf('，'),cut.lastIndexOf(','));t=(k>24?cut.slice(0,k):cut)+'…';}
  return t;
}
function buildClaimSummary(text=''){
  text=normalizeClaimInput(text);
  const profiles=buildClaimProfiles(text);
  const p=profiles[0]||{claim_number:'1',claim_text:text,elements:splitClaimElements(text)};
  const ct=String(p.claim_text||text).replace(/^\s*[【\[]?\s*請求項\s*\d+\s*[】\]]?\s*/,'').trim();
  const m=ct.match(/^\s*一種([^，,：:；;]{2,40}?)[，,：:\s]*(?:其?包括|其?包含|包括有|具有|係包含|，|：)/);
  const subject=(m?m[1]:'').trim();
  const points=(p.elements&&p.elements.length?p.elements:[ct]).map(e=>compressClaimElement(e)).filter(x=>x.length>=4&&x!==subject).slice(0,12);
  const others=profiles.slice(1).map(q=>{const mm=String(q.claim_text).match(/一種([^，,：:；;]{2,30})/);return mm?`請求項${q.claim_number}：${mm[1]}`:null;}).filter(Boolean);
  const full=(p.elements&&p.elements.length?p.elements:[ct]).map(e=>compressClaimElement(e,Infinity)).filter(x=>x.length>=4&&x!==subject);
  return {subject,points,claim_number:p.claim_number||'1',other_independents:others,zh:(subject?subject+'：':'')+points.join('；'),zh_full:(subject?subject+'：':'')+full.join('；')};
}
// ═══════════════════════════════════════
// v3.8 EVIDENCE-FIRST PRIOR ART SCREENING ENGINE
// Batch goal: rank documents worth opening, NOT decide anticipation.
// Detailed single-document mode above keeps the strict Element-Min gate.
// ═══════════════════════════════════════
function parseClaimSet(text=''){
  const raw=String(text).replace(/\r/g,'\n').trim();
  const re=/(?:【\s*請求項\s*(\d+)\s*】|\[\s*Claim\s*(\d+)\s*\]|(?:^|\n)\s*Claim\s+(\d+)\s*[:：.]?)/gi;
  const ms=[...raw.matchAll(re)];
  if(!ms.length)return [{number:'1',text:raw,dependent_on:null,is_independent:true}];
  const claims=[];
  for(let i=0;i<ms.length;i++){
    const n=ms[i][1]||ms[i][2]||ms[i][3]||String(i+1);
    const body=raw.slice(ms[i].index+ms[i][0].length,i+1<ms.length?ms[i+1].index:raw.length).trim();
    const depZh=body.match(/如\s*請求項\s*(\d+)\s*所述|依(?:據)?\s*請求項\s*(\d+)/);
    const depEn=body.match(/(?:according to|of)\s+claim\s+(\d+)/i);
    const dep=(depZh&&(depZh[1]||depZh[2]))||(depEn&&depEn[1])||null;
    claims.push({number:String(n),text:body,dependent_on:dep,is_independent:!dep});
  }
  return claims.filter(c=>c.text);
}
function buildClaimProfiles(text=''){
  const claims=parseClaimSet(text);
  let indep=claims.filter(c=>c.is_independent);
  if(!indep.length)indep=[claims[0]];
  // Avoid turning a malformed paste into dozens of independent claims.
  if(indep.length>8)indep=indep.slice(0,8);
  return indep.map(c=>({
    claim_number:c.number,
    claim_text:c.text,
    elements:splitClaimElements(c.text),
    concepts:extractScreenConcepts(c.text),
    numerics:extractNumericFeatures(c.text),
    related_dependents:claims.filter(d=>!d.is_independent&&String(d.dependent_on)===String(c.number)).slice(0,3)
  }));
}
function splitCitationPassages(text=''){
  const raw=String(text).replace(/\r/g,'\n').trim();
  const passages=[],seen=new Set();
  const add=(s,kind='paragraph')=>{
    s=String(s||'').replace(/\s+/g,' ').trim();
    if(s.length<24)return;
    const key=normTxt(s).slice(0,500);
    if(seen.has(key))return;seen.add(key);
    passages.push({text:s,kind});
  };
  // Patent paragraph markers / natural paragraphs first.
  raw.split(/\n\s*\n+/).forEach(p=>add(p,'paragraph'));
  raw.split(/\n+/).forEach(p=>{
    if(/^\s*(?:\[\d{3,5}\]|【.*?】|摘要|發明內容|實施方式|BACKGROUND|SUMMARY|ABSTRACT|DETAILED DESCRIPTION)/i.test(p)||p.length>=80)add(p,'line');
  });
  // Sliding sentence windows preserve relations split across sentence boundaries.
  const sents=splitSentences(raw);
  for(let i=0;i<sents.length;i++){
    add(sents.slice(i,Math.min(i+3,sents.length)).join(' '),'window3');
    if(i+1<sents.length)add(sents.slice(i,Math.min(i+2,sents.length)).join(' '),'window2');
  }
  if(!passages.length)add(raw,'whole');
  return passages.slice(0,900);
}
