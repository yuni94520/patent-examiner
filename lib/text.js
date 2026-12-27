// 函式庫 text（斷詞）：繁簡統一、斷詞、基本相似度。
// 更新會影響：分數、排序。更新前須跑 102 件意見書比對。版本與相依關係見 lib/manifest.js。
const _V = (typeof window!=='undefined' && window.VOCAB) || null;
if(!_V){ console.warn('vocab.js 未載入：v3.9 將使用內建 normalization fallback'); }
const ZH_EN = _V ? (_V.ZH_EN||[]) : [];
const SYN   = _V ? (_V.SYN||[]) : [];
const PATS  = _V ? (_V.PATS||{}) : {};
function clamp(v,a=0,b=1){return Math.max(a,Math.min(b,v));}
// ═══════════════════════════════════════
// v4.2 中文正規化（繁簡＋兩岸用語）＋判例詞庫
// 繁體請求項與 CN 簡體引證先統一字形與用語，再做中譯英；vocab.js 的中文 regex 也轉成同一字形。
// ═══════════════════════════════════════
const _ZC=(typeof window!=='undefined'&&window.ZhCanon)||null;
const _LL=(typeof window!=='undefined'&&window.LearnedLexicon)||null;
function zhCanon(s){return _ZC?_ZC.canon(String(s)):String(s);}
function _escRe(s){return String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function buildCanonZhEn(){
  if(!ZH_EN.length)return [];
  const cjk=re=>(re.source.match(/[一-鿿]/g)||[]).length;
  const conv=([p,r])=>{try{return [new RegExp(zhCanon(p.source),p.flags),r];}catch{return [p,r];}};
  const head=ZH_EN.slice(0,1).map(conv),tail=ZH_EN.slice(-1);
  const mid=ZH_EN.slice(1,-1).map(conv);
  const learned=(_LL?_LL.entries():[]).map(([zh,en])=>[new RegExp(_escRe(zhCanon(zh)),'g'),en]);
  const merged=[...learned,...mid].map((x,i)=>[x,i]).sort((a,b)=>cjk(b[0][0])-cjk(a[0][0])||a[1]-b[1]).map(x=>x[0]);
  return [...head,...merged,...tail];
}
let ZH_EN_C=buildCanonZhEn();
const _NORM_CACHE=new Map();
function normTxt(text=''){
  const key=String(text);
  const hit=_NORM_CACHE.get(key);if(hit!==undefined)return hit;
  let t=key.normalize('NFKC');
  if(/[一-鿿]/.test(t)){t=zhCanon(t);for(const [p,r] of ZH_EN_C) t=t.replace(p,' '+r+' ');}
  for(const [p,r] of SYN) t=t.replace(p,' '+r+' ');
  t=t.toLowerCase().replace(/[“”‘’]/g,'"').replace(/\s+/g,' ').trim();
  if(_NORM_CACHE.size>20000)_NORM_CACHE.clear();
  _NORM_CACHE.set(key,t);
  return t;
}
function tokens(text){
  const t=normTxt(text);
  const words=(t.match(/[a-z0-9]+(?:[-_/][a-z0-9]+)*/g)||[]).filter(x=>x.length>1);
  const zh=(t.match(/[\u4e00-\u9fff]+/g)||[]).flatMap(s=>{
    const r=[];for(let i=0;i<s.length-1;i++)r.push(s.slice(i,i+2));return r;
  });
  return [...words,...zh];
}
function cosineTF(a,b){
  const A=tokens(a),B=tokens(b);if(!A.length||!B.length)return 0;
  const fa={},fb={};for(const x of A)fa[x]=(fa[x]||0)+1;for(const x of B)fb[x]=(fb[x]||0)+1;
  const ks=new Set([...Object.keys(fa),...Object.keys(fb)]);let dot=0,na=0,nb=0;
  for(const k of ks){const x=fa[k]||0,y=fb[k]||0;dot+=x*y;na+=x*x;nb+=y*y;}
  return na&&nb?dot/(Math.sqrt(na)*Math.sqrt(nb)):0;
}
function trigramCosine(a,b){
  const clean=s=>normTxt(s).replace(/\s+/g,' ');
  const ng=s=>{const r={};if(s.length<3){if(s)r[s]=1;return r;}for(let i=0;i<=s.length-3;i++){const g=s.slice(i,i+3);r[g]=(r[g]||0)+1;}return r;};
  const A=ng(clean(a)),B=ng(clean(b));const ks=new Set([...Object.keys(A),...Object.keys(B)]);let dot=0,na=0,nb=0;
  for(const k of ks){const x=A[k]||0,y=B[k]||0;dot+=x*y;na+=x*x;nb+=y*y;}
  return na&&nb?dot/(Math.sqrt(na)*Math.sqrt(nb)):0;
}
// Legacy lexical helper retained only for 8D attribute extraction and non-evidence utilities.
function hybridSimilarity(a,b){
  if(!a||!b||a==='無明確對應'||b==='無明確對應')return 0;
  return lexicalSimilarity(a,b);
}
function splitSentences(text=''){
  return String(text).replace(/\r/g,'\n').split(/(?<=[。！？.!?;；])\s*|\n+/).map(s=>s.trim()).filter(s=>s.length>=8);
}
// 從 PDF／公報複製的請求項常有硬換行（字被切成兩行），也夾著頁碼頁尾：先接回，避免一個特徵被拆成兩半。
// 有些 PDF 複製出來每個字之間都有空格（「如 請 求 項 1 所 述」），會讓附屬項被當成獨立項、特徵比對失效。
// 只在偵測到連續字間空格時才接合，一般輸入逐字不變；數字只在「請求項」後面接合，避免併掉數值。
const CJK_SPACED_RE=/(?:[㐀-鿿][ \t]+){4}[㐀-鿿]/;
// 請求項（normalizeClaimInput）與引證（runCompare／runMulti）共用；force＝已確認是這種文字，不再偵測。
function joinSpacedCjk(text,force=false){
  text=String(text);if(!force&&!CJK_SPACED_RE.test(text))return text;
  const Z='[\\u3000-\\u303f\\u3400-\\u9fff\\uff00-\\uffef]';
  return text.replace(new RegExp(`(?<=${Z})[ \\t]+(?=${Z}|\\d)|(?<=\\d)[ \\t]+(?=${Z})`,'g'),'')
    .replace(/請求項\d+(?:[ \t]+\d+)+/g,m=>m.replace(/[ \t]+/g,''));
}
