// 函式庫 query（檢索式）：檢索式提示詞與格式檢查。
// 更新會影響：不影響分數與排序。版本與相依關係見 lib/manifest.js。
// ═══════════════════════════════════════
// 8D CORE (保留原有邏輯，完整呈現)
// ═══════════════════════════════════════
const SEARCH_FORMULA_PROMPT="你是一名資深專利審查官，精通專利檢索策略、IPC/CPC分類體系，以及3GPP、O-RAN、IEEE、半導體與人工智慧等領域之技術標準術語。我將提供專利請求項與實施例文本，你的任務是生成一份僅包含專利檢索式的結果。\n\n###\n核心規則與語法約束（最高優先級）：\n\n1. 語法與括號完整性：\n- 每個獨立關鍵字組必須用大括號完整包覆：(詞1 OR 詞2 OR ...)\n- 嚴禁出現跨組未閉合括號，組與組之間一律使用 AND 連接。\n- 若有附加檢索條件（如日期 UD / GD），必須以 AND (UD=:... OR GD=:...) 的正確布林邏輯併入尾端。\n\n2. 同義詞數量限制：\n- 每個關鍵字組內，中英文同義詞與縮寫合計最多不得超過 5 個，僅保留最精準、最常用的詞彙。\n\n3. 英文標準術語：\n- 採用該領域國際標準術語與常見縮寫（如 5G 用 gNB, vRAN, O-RAN；半導體用 nanosheet, GAA；AI 用 NLP, ViT 等）。\n- 注意英美拼寫（如 fiber/fibre）。\n\n4. IPC 分類號：\n- 必置於檢索式最前端，格式為 IC=(IPC1 OR IPC2 ...)，推薦 2-4 個相關 subclass/group。\n\n5. 純淨輸出：\n- 僅輸出最終檢索式，嚴禁包含任何開頭問候、解釋過程、摘要或結語。\n\n###\n操作步驟：\n\n1. 理解專利範圍與核心特徵：\n- 閱讀請求項，識別 3-6 組最具區辨性的核心技術特徵。\n- 排除概括性詞彙（如「處理」、「系統」、「裝置」）。\n- 進行概念具體化（如「資源」依脈絡轉為「預留資源 reserved resource」）。\n\n2. 生成同義詞與鄰近檢索：\n- 對修飾關係詞組使用鄰近運算子（如 (預留[0,3]資源 OR reserved[0,2]resource)）。\n- 擴展中英文同義詞（總數 ≤ 5 個）。\n\n3. 構建雙視角檢索式：\n- 視角 A（技術動作視角）：以核心技術動作（動詞名詞化，如「配準」、「判斷」、「調整」）搭配觸發條件，抓「這個發明在做什麼」。\n- 視角 B（系統架構視角）：以系統元件、模型與資料流（如「圖像辨識模組」、「NLP模型」）為主軸，抓「這個發明由什麼組成」。\n- 標準式：包含 3-4 組關鍵字。\n- 放寬式：挑選最核心的 2-3 組關鍵字。\n\n###\n輸出格式範本（請嚴格照抄格式，勿更改標籤）：\n\nA標準式：IC=(IPC1 OR IPC2) AND (組1_中文 OR 組1_英文) AND (組2_中文 OR 組2_英文) AND (組3_中文 OR 組3_英文) AND (組4_中文 OR 組4_英文)\n\nA放寬式：IC=(IPC1 OR IPC2) AND (組1_中文 OR 組1_英文) AND (組2_中文 OR 組2_英文) AND (組3_中文 OR 組3_英文)\n\nB標準式：IC=(IPC1 OR IPC2) AND (組1_中文 OR 組1_英文) AND (組2_中文 OR 組2_英文) AND (組3_中文 OR 組3_英文) AND (組4_中文 OR 組4_英文)\n\nB放寬式：IC=(IPC1 OR IPC2) AND (組1_中文 OR 組1_英文) AND (組2_中文 OR 組2_英文)";
function buildSearchFormulaPromptInput(){
  const claim=(document.getElementById('kwTxt')?.value?.trim() || document.getElementById('claimTxt')?.value?.trim() || '');
  const ipc=(document.getElementById('kwIpc')?.value?.trim() || '');
  const n=(document.getElementById('kwCount')?.value || '8');
  return SEARCH_FORMULA_PROMPT + "\n\n【輸入資料】\nIPC/CPC 或技術領域提示：" + (ipc || "未提供，請依請求項與實施例自行判斷 2-4 個相關 IPC") + "\n關鍵字數量偏好：" + n + "\n請求項與實施例文本：\n" + claim;
}
// ═══════════════════════════════════════
// TAB 3: v3.7 專利檢索策略產生器
// 目的：從「詞頻」升級為「技術特徵」抽取，避免 comprising / wherein / forming 等 boilerplate 污染檢索式
// ═══════════════════════════════════════
const KW_STOP_EN=new Set([
  'a','an','the','is','are','was','were','be','been','being','have','has','had','do','does','did','will','would','could','should','may','might','shall','can',
  'in','on','at','to','for','of','with','by','from','as','into','through','that','this','which','where','when','or','and','but','not','also','if','then','it','its',
  'said','such','each','any','all','both','other','than','about','after','before','between','thereof','therein','thereon','thereto','respectively','according',
  'comprising','comprise','comprises','comprised','including','include','includes','included','wherein','whereby','configured','adapted','configured-to',
  'forming','formed','form','forms','provided','providing','disposed','arranged','located','positioned','having','consisting','containing','contain','contains',
  'one','first','second','third','fourth','plurality','least','portion','part','region','area','side','upper','lower','above','below','therebetween','among'
]);
const KW_STOP_ZH=[
  '一種','一個','一','該','前述','所述','其中','包含','包括','具有','以及','並且','且','或','至少','其中至少','之一','一者','複數個','第一','第二','第三','第四',
  '形成於','形成在','形成','設置於','設置在','設置','位於','配置於','配置','提供','包括以下','材質為','用於','方法','裝置','系統','元件','區域','部分','上方','下方','之間'
];
const GENERIC_TECH=new Set(['layer','structure','device','method','system','apparatus','module','unit','element','component','transistor','semiconductor','electrode','substrate','forming','channel']);
// 每個概念最多 5 個檢索詞；第一個詞盡量保留中文，後面放國際標準英文/縮寫
const SEARCH_CONCEPTS=[
  {id:'regrowth',view:'both',score:12,terms:['再生長','再成長','regrowth','regrown','regrown layer'],patterns:[/再生長|再成長/i,/\bregrow(?:th|n|ing)?\b/i]},
  {id:'pgan',view:'arch',score:12,terms:['p型氮化鎵','p-GaN','p-type GaN','p-type gallium nitride'],patterns:[/p\s*型\s*氮化鎵/i,/\bp[-\s]?gan\b/i,/p[-\s]?type\s+(?:gallium\s+nitride|gan)/i]},
  {id:'barrier',view:'arch',score:9,terms:['位障層','阻障層','barrier layer','AlGaN barrier'],patterns:[/位障層|阻障層/i,/\bbarrier\s+layer\b/i,/\balgan\s+barrier\b/i]},
  {id:'channel',view:'arch',score:7,terms:['通道層','channel layer','GaN channel','2DEG channel'],patterns:[/通道層/i,/\bchannel\s+layer\b/i,/\b2deg\b/i]},
  {id:'buffer',view:'arch',score:6,terms:['緩衝層','buffer layer','GaN buffer'],patterns:[/緩衝層/i,/\bbuffer\s+layer\b/i]},
  {id:'heteroepi',view:'arch',score:8,terms:['異質磊晶','異質外延','heteroepitaxy','heteroepitaxial'],patterns:[/異質磊晶|異質外延/i,/\bhetero[-\s]?epitax/i]},
  {id:'hemt',view:'arch',score:8,terms:['高電子遷移率電晶體','HEMT','high electron mobility transistor','III-nitride transistor'],patterns:[/高電子遷移率電晶體/i,/\bhemt\b/i,/high[-\s]?electron[-\s]?mobility[-\s]?transistor/i]},
  {id:'etch',view:'action',score:10,terms:['蝕刻','etch','etching','dry etch','plasma etch'],patterns:[/蝕刻/i,/\betch(?:ing|ed)?\b/i]},
  {id:'etchstop',view:'both',score:11,terms:['蝕刻停止層','etch stop layer','etch-stop layer'],patterns:[/蝕刻停止層/i,/etch[-\s]?stop\s+layer/i]},
  {id:'lithography',view:'action',score:9,terms:['微影','光罩','lithography','mask','photolithography'],patterns:[/微影|光罩/i,/\blithograph(?:y|ic)?\b/i,/\bphotolithograph(?:y|ic)?\b/i,/\bmask\b/i]},
  {id:'deposition',view:'action',score:8,terms:['沉積','deposition','deposit','epitaxial growth','epitaxy'],patterns:[/沉積|磊晶成長|磊晶生長/i,/\bdeposit(?:ion|ed|ing)?\b/i,/\bepitax(?:y|ial)\b/i]},
  {id:'sourceDrain',view:'arch',score:5,terms:['源極汲極','source drain','source electrode','drain electrode'],patterns:[/源極.*汲極|汲極.*源極/i,/source\s+(?:and\s+)?drain/i]},
  {id:'gate',view:'arch',score:5,terms:['閘極','gate','gate electrode','gate structure'],patterns:[/閘極/i,/\bgate(?:\s+electrode|\s+structure)?\b/i]},
  {id:'spacing',view:'both',score:10,terms:['相隔距離','spaced apart','separated from','non-contact','physical separation'],patterns:[/相隔.*距離|未物理性接觸|不接觸/i,/spaced\s+apart|separated\s+from|non[-\s]?contact/i]},
  {id:'nitrideGroupIII',view:'arch',score:7,terms:['III族氮化物','III-nitride','group III nitride','InAlGaN'],patterns:[/氮化物.*(?:銦|鋁|鎵)|III族氮化物/i,/\biii[-\s]?nitride\b|group\s+iii\s+nitride|inalgan/i]},
  {id:'thickness',view:'action',score:4,terms:['厚度','thickness','layer thickness'],patterns:[/厚度/i,/\bthickness\b/i]},
  {id:'distance',view:'action',score:5,terms:['間距','距離','spacing','separation distance'],patterns:[/間距|距離/i,/\bspacing\b|separation\s+distance/i]},
  {id:'nucleation',view:'arch',score:5,terms:['成核層','nucleation layer','nucleation'],patterns:[/成核層/i,/\bnucleation\s+layer\b/i]},
  {id:'backbarrier',view:'arch',score:7,terms:['背位障層','back barrier layer','back-barrier'],patterns:[/背位障層|背阻障層/i,/back[-\s]?barrier(?:\s+layer)?/i]},
  {id:'spacer',view:'arch',score:5,terms:['間隔層','spacer layer','spacer'],patterns:[/間隔層/i,/\bspacer\s+layer\b/i]}
];
function cleanClaimForSearch(text=''){
  let t=String(text).normalize('NFKC')
    .replace(/第\s*\d+\s*頁[^\n]*/g,' ')
    .replace(/【[^】]*(?:請求項|發明申請專利範圍)[^】]*】/g,' ')
    .replace(/【請求項\s*\d+】/g,' ')
    .replace(/如請求項\s*\d+\s*所述/g,' ');
  for(const z of KW_STOP_ZH)t=t.split(z).join(' ');
  return t.replace(/\s+/g,' ').trim();
}
function countConceptHits(text,concept){
  let hits=0;for(const p of concept.patterns){const m=String(text).match(new RegExp(p.source,p.flags.includes('g')?p.flags:p.flags+'g'));if(m)hits+=m.length;}
  return hits;
}
function detectConcepts(text){
  const raw=String(text), cleaned=cleanClaimForSearch(raw), normalized=normTxt(cleaned);
  return SEARCH_CONCEPTS.map(c=>{
    const hits=countConceptHits(raw,c)+countConceptHits(normalized,c);
    return {...c,hits,rankScore:c.score+(Math.min(hits,4)*1.6)};
  }).filter(c=>c.hits>0).sort((a,b)=>b.rankScore-a.rankScore);
}
function extractFallbackPhrases(text,count=8){
  const cleaned=cleanClaimForSearch(text), normalized=normTxt(cleaned).toLowerCase();
  const toks=(normalized.match(/[a-z0-9]+(?:[-_/][a-z0-9]+)*/g)||[]).filter(w=>w.length>2&&!KW_STOP_EN.has(w)&&!/^\d+(?:\.\d+)?$/.test(w));
  const freq=new Map();
  const add=(p,w)=>freq.set(p,(freq.get(p)||0)+w);
  toks.forEach(t=>{if(!GENERIC_TECH.has(t))add(t,1)});
  for(let i=0;i<toks.length-1;i++){
    const a=toks[i],b=toks[i+1]; if(KW_STOP_EN.has(a)||KW_STOP_EN.has(b))continue;
    const p=a+' '+b; if(/\b(?:wherein|comprising|forming|formed|including|provided)\b/.test(p))continue;
    const genericPenalty=(GENERIC_TECH.has(a)?0.45:1)*(GENERIC_TECH.has(b)?0.45:1);
    add(p,2.2*genericPenalty);
  }
  for(let i=0;i<toks.length-2;i++){
    const p=toks.slice(i,i+3).join(' ');if(/\b(?:wherein|comprising|forming|formed|including|provided)\b/.test(p))continue;
    add(p,2.8);
  }
  return [...freq.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0]).filter((p,i,a)=>!a.slice(0,i).some(q=>q.includes(p)||p.includes(q)&&q.split(' ').length>=2)).slice(0,count);
}
function qTerm(t){return /\s/.test(t)&&!/^[\u4e00-\u9fff\s]+$/.test(t)?`"${t}"`:t;}
function conceptGroup(c){return '('+c.terms.slice(0,5).map(qTerm).join(' OR ')+')';}
function fallbackGroup(term){return '('+qTerm(term)+')';}
function normalizeIPCInput(ipc){
  const vals=String(ipc||'').split(/[,;、\n]+/).map(x=>x.trim()).filter(Boolean).slice(0,4);
  if(!vals.length)return '';
  return `IC=(${vals.join(' OR ')})`;
}
function inferIPC(text){
  const t=(String(text)+' '+normTxt(text)).toLowerCase();
  if(/p[-\s]?gan|hemt|氮化鎵|gan|algan|iii[-\s]?nitride/.test(t)) return ['H10D30/47','H10D30/01','H10D62/80'];
  if(/wireless|5g|gnb|oran|o-ran|無線|基地台/.test(t)) return ['H04W','H04L'];
  if(/neural|machine learning|artificial intelligence|神經網路|人工智慧/.test(t)) return ['G06N'];
  return [];
}
function buildQuery(ipcPrefix,groups){return [ipcPrefix,...groups].filter(Boolean).join(' AND ');}
function selectConceptGroups(concepts,view,max){
  const preferred=concepts.filter(c=>c.view===view||c.view==='both');
  const used=new Set(),out=[];
  for(const c of preferred){if(used.has(c.id))continue;used.add(c.id);out.push(c);if(out.length>=max)break;}
  return out;
}
function runKeyword(){
  const prompt=buildSearchFormulaPromptInput();
  const card=document.getElementById('kwCard');
  card.classList.add('vis');
  document.getElementById('kwBody').textContent=prompt;
  toast('已產生 AI 檢索式 prompt，請複製至你的 API / Colab。');
}
function runFormulaCheck(){
  const r=SearchFormulaCheck.validate(document.getElementById('kwCheckTxt').value);
  const el=document.getElementById('kwCheckOut');el.style.display='block';
  el.textContent=r.ok?'✓ 四條檢索式皆符合格式規則':'需要修正：\n'+r.issues.map(x=>'・'+x).join('\n');
}
