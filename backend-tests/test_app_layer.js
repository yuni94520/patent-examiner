// 應用層測試：申復準則、案件身分、檢索式格式檢查，並鎖定相似度打分程式碼未被改動。
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const RC=require(path.join(root,'rebuttal-criteria.js'));
const CI=require(path.join(root,'case-identity.js'));
const SF=require(path.join(root,'search-formula-check.js'));
let pass=0,fail=0;
function ok(name,v){if(v)pass++;else{fail++;console.error('FAIL '+name);}}
const ids=r=>r.matches.map(m=>m.id);

// 1. 申復準則（只提示）
let r=RC.assess('申請人主張交聯劑含量0.05～0.3質量份為特定選擇的較小範圍，具無法預期之功效');
ok('RJ01 數值範圍',ids(r).includes('RJ01'));
ok('不影響相似度分數',r.affectsSimilarityScore===false);
ok('RJ08 結合動機',ids(RC.assess('引證1與引證2技術領域不同，缺乏結合動機')).includes('RJ08'));
ok('RJ05 人為規則',ids(RC.assess('由複數專家察看後投票審查並制定最新版本')).includes('RJ05'));
ok('RJ10 附屬項概括',ids(RC.assess('附屬項依附於獨立項，故亦應具備進步性')).includes('RJ10'));
ok('RJ02 說明書引入',ids(RC.assess('依說明書段落0035記載，本案所欲解決之問題為顆粒產生')).includes('RJ02'));
ok('無關文字不命中',RC.assess('今天天氣很好').matches.length===0);
const g=RC.assess('本案從而提高讀取速度','當等待時間超過門檻時，判斷是否超過第二閾值');
ok('AP01 核准反例：功效有因果',g.guards.some(x=>x.id==='AP01'));
ok('AP02 核准反例：多條件流程',g.guards.some(x=>x.id==='AP02'));
ok('準則共 13 條',RC.CRITERIA.length===13);
ok('公開檔案不含案號',!/\b1[01]\d{7}\b/.test(fs.readFileSync(path.join(root,'rebuttal-criteria.js'),'utf8')));

// 2. 案件身分
ok('內容不同→id不同',CI.pairId('A請求項','B引證')!==CI.pairId('A請求項2','B引證'));
ok('只差空白→id相同',CI.pairId('A  請求項\n','B引證')===CI.pairId('A 請求項','B引證'));

// 3. autoSave 不再把舊標籤沿用到新文字
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
function extractFn(src,name){const i=src.indexOf('function '+name+'(');if(i<0)return null;let d=0,j=src.indexOf('{',i);for(let k=j;k<src.length;k++){if(src[k]==='{')d++;else if(src[k]==='}'){d--;if(!d)return src.slice(i,k+1);}}return null;}
const store={cases:[],rebuttals:[]};const inputs={claimTxt:'',citTxt:''};
const ctx={CaseIdentity:CI,SCORING_VERSION:'t',RULE_SCORING_VERSION:'t',renderDB(){},renderCalibInfo(){},dbLoad:()=>JSON.parse(JSON.stringify(store)),dbSave:d=>{store.cases=d.cases;},document:{getElementById:id=>({value:inputs[id]??''})}};
vm.createContext(ctx);vm.runInContext(extractFn(html,'autoSave'),ctx);
inputs.claimTxt='請求項甲';inputs.citTxt='引證乙';
let pid=CI.pairId(inputs.claimTxt,inputs.citTxt);ctx.autoSave(pid,{raw_score:50,final_score:50});
store.cases[0].label=1;
ctx.autoSave(pid,{raw_score:50,final_score:50});
ok('同內容重算保留標籤',store.cases[0].label===1);
store.cases.push({id:'單篇比對',claim:'舊',citation:'舊',label:1});
ctx.autoSave('單篇比對',{raw_score:10,final_score:10});
ok('舊版同 id 換內容時清掉標籤',store.cases.find(c=>c.id==='單篇比對').label===null);

// 4. 檢索式格式
const good=['A標準式：IC=(H04L OR H04W) AND (預留[0,3]資源 OR reserved[0,2]resource) AND (排程 OR scheduling) AND (基地台 OR gNB)',
'A放寬式：IC=(H04L OR H04W) AND (預留[0,3]資源 OR reserved[0,2]resource) AND (排程 OR scheduling)',
'B標準式：IC=(H04L OR H04W) AND (控制器 OR controller) AND (佇列 OR queue) AND (終端 OR UE)',
'B放寬式：IC=(H04L OR H04W) AND (控制器 OR controller) AND (佇列 OR queue) AND (UD=:20240101 OR GD=:20240101)'].join('\n');
ok('合格檢索式通過',SF.validate(good).ok);
ok('缺標籤會報錯',!SF.validate(good.split('\n').slice(0,3).join('\n')).ok);
ok('同義詞超過5個會報錯',!SF.validate(good.replace('(排程 OR scheduling)','(a OR b OR c OR d OR e OR f)')).ok);

// 5. 相似度打分程式碼鎖定：與改版前備份逐字相同
const before=fs.readFileSync(path.join(root,'harness-kit','backups','20261130T0600Z','index.html'),'utf8');
const sha=s=>crypto.createHash('sha256').update(s||'').digest('hex');
for(const fn of ['compute8D','evaluatePair','refitCalib','pava','extractAttrs','tfidf','scorePair']){
  const a=extractFn(before,fn),b=extractFn(html,fn);
  if(a===null&&b===null)continue;
  ok('打分函式未改動：'+fn,sha(a)===sha(b));
}
const gold=s=>{const i=s.indexOf('let GOLDEN=[');return s.slice(i,s.indexOf('];',i));};
ok('GOLDEN 未改動',sha(gold(before))===sha(gold(html)));
ok('ATTRS 權重未改動',sha(before.slice(before.indexOf('const ATTRS=['),before.indexOf('];',before.indexOf('const ATTRS=['))))===sha(html.slice(html.indexOf('const ATTRS=['),html.indexOf('];',html.indexOf('const ATTRS=[')))));

console.log(`RESULT: ${pass} passed, ${fail} failed`);
if(fail)process.exit(1);
// 6. UI 規範：不出現調權重／重新擬合，S/X/U 門檻固定
{
  const h=fs.readFileSync(path.join(root,'index.html'),'utf8');
  let p=0,f=0;const t=(n,v)=>{if(v)p++;else{f++;console.error('FAIL '+n);}};
  t('沒有權重面板',!/id="wList"/.test(h)&&!/8 維屬性權重/.test(h));
  t('沒有重新擬合按鈕',!/refitCalib\(true\)/.test(h));
  t('沒有可調權重的 range 輸入',!/type="range"/.test(h));
  t('S/X/U 分頁存在',/id="layer-sxu"/.test(h));
  t('S/X/U 門檻為常數',/const SXU_S_MIN=80;/.test(h));
  t('只有語意端點會呼叫外部模型（其餘 fetch 只讀本站 lexicons/）',(h.match(/fetch\((?!'lexicons\/)/g)||[]).length===1&&/async function fetchEmbeddings/.test(h));
  console.log(`UI RESULT: ${p} passed, ${f} failed`);if(f)process.exit(1);
}
// 7. 語意模型連線：Gemini 請求格式與回應解析；詞庫跨語言
{
  const h=fs.readFileSync(path.join(root,'index.html'),'utf8');
  let p=0,f=0;const t=(n,v)=>{if(v)p++;else{f++;console.error('FAIL '+n);}};
  const store={pat_sim_semantic_model_cfg:JSON.stringify({provider:'gemini',key:'K',model:'gemini-embedding-001'})};
  const ctx={localStorage:{getItem:k=>store[k]??null},document:{getElementById:()=>null},JSON,encodeURIComponent,String,Array};
  vm.createContext(ctx);
  for(const fn of ['semanticCfg','semanticEndpoint','semanticRequest','parseEmbeddingResponse'])vm.runInContext(extractFn(h,fn),ctx);
  vm.runInContext("const SEMANTIC_CFG_KEY='pat_sim_semantic_model_cfg',SEMANTIC_ENDPOINT_KEY='x';",ctx);
  const ep=vm.runInContext('semanticEndpoint()',ctx);
  t('Gemini 設定被辨識',ep==='gemini:gemini-embedding-001');
  const rq=vm.runInContext(`semanticRequest(${JSON.stringify(ep)},['甲','b'])`,ctx);
  t('Gemini 網址',rq.url.endsWith('/models/gemini-embedding-001:batchEmbedContents'));
  t('金鑰放在標頭不放網址',rq.init.headers['x-goog-api-key']==='K'&&!rq.url.includes('K'));
  t('批次請求數量',JSON.parse(rq.init.body).requests.length===2);
  const parsed=vm.runInContext('parseEmbeddingResponse({embeddings:[{values:[1,2]},{values:[3,4]}]})',ctx);
  t('解析 Gemini 回應',JSON.stringify(parsed)==='[[1,2],[3,4]]');
  const V=require(path.join(root,'vocab.js'));
  const tr=s=>{let x=s;for(const [re,r] of V.ZH_EN)x=x.replace(re,' '+r+' ');return x.replace(/\s+/g,' ').toLowerCase();};
  t('中文詞轉英文：奈米片',tr('多個奈米片通道').includes('nanosheet'));
  t('括號英文直接取用',tr('等價多路徑(Equal-Cost Multi-Path)路由').includes('equal-cost multi-path'));
  t('當…時轉成 when',tr('當等待時間超過門檻時').includes('when'));
  console.log(`MODEL/VOCAB RESULT: ${p} passed, ${f} failed`);if(f)process.exit(1);
}
// 8. 開源模型：Ollama 請求格式、瀏覽器模型設定
{
  const h=fs.readFileSync(path.join(root,'index.html'),'utf8');
  let p=0,f=0;const t=(n,v)=>{if(v)p++;else{f++;console.error('FAIL '+n);}};
  const mk=cfg=>{const st={pat_sim_semantic_model_cfg:JSON.stringify(cfg)};const ctx={localStorage:{getItem:k=>st[k]??null},document:{getElementById:()=>null},JSON,encodeURIComponent,String,Array};vm.createContext(ctx);
    for(const fn of ['semanticCfg','semanticEndpoint','semanticRequest'])vm.runInContext(extractFn(h,fn),ctx);vm.runInContext("const SEMANTIC_CFG_KEY='pat_sim_semantic_model_cfg',SEMANTIC_ENDPOINT_KEY='x';",ctx);return ctx;};
  let c=mk({provider:'ollama',model:'bge-m3',url:'http://localhost:11434/'});
  const ep=vm.runInContext('semanticEndpoint()',c);
  const rq=vm.runInContext(`semanticRequest(${JSON.stringify(ep)},['甲','b'])`,c);
  t('Ollama 網址',rq.url==='http://localhost:11434/api/embed');
  t('Ollama 本文',JSON.parse(rq.init.body).model==='bge-m3'&&JSON.parse(rq.init.body).input.length===2);
  c=mk({provider:'browser'});
  t('瀏覽器模型預設 multilingual-e5-small',vm.runInContext('semanticEndpoint()',c)==='browser:Xenova/multilingual-e5-small');
  t('瀏覽器模型不走 fetch',/if\(ep\.startsWith\('browser:'\)\)\{const part=await browserEmbed/.test(h));
  console.log(`OPEN-MODEL RESULT: ${p} passed, ${f} failed`);if(f)process.exit(1);
}
// 9. 概念詞庫：中英詞形正規化成同一代號
{
  const L=require(path.join(root,'concept-lexicon.js'));
  let p=0,f=0;const t=(n,v)=>{if(v)p++;else{f++;console.error('FAIL '+n);}};
  const csv='中文詞彙,中文同義詞,英文詞彙,英文同義詞,主分類\n淺溝槽隔離,淺溝渠隔離、STI結構,shallow trench isolation,"STI, shallow-trench isolation",製程\n閘極,閘電極,gate,gate electrode,元件\n';
  const e=L.parse(csv);t('CSV 解析 2 筆',e.length===2&&e[0].forms.includes('淺溝渠隔離'));
  const j=L.parse(JSON.stringify([{中文詞彙:'磊晶',中文同義詞:'外延',英文詞彙:'epitaxy',英文同義詞:'epitaxial growth, epi'}]));t('JSON 解析',j.length===1);
  L.build(e);t('已啟用',L.ready()&&L.info().concepts===2);
  const a=L.normalize('形成淺溝渠隔離於基板'),b=L.normalize('forming a Shallow Trench Isolation in the substrate');
  const tag=x=>(x.match(/\bc[0-9a-z]+\b/g)||[]);
  t('中英對到同一代號',tag(a)[0]&&tag(a)[0]===tag(b)[0]);
  t('英文需在單字邊界：aggregate 不命中 gate',tag(L.normalize('aggregate value')).length===0);
  t('最長詞優先：gate electrode 命中一次',tag(L.normalize('the gate electrode is')).length===1);
  L.clear();t('移除後不改文字',L.normalize('淺溝渠隔離')==='淺溝渠隔離');
  const h=fs.readFileSync(path.join(root,'index.html'),'utf8');
  t('normTxt 先做概念正規化再翻譯',h.indexOf('ConceptLexicon.normalize(t)')<h.indexOf("for(const [p,r] of ZH_EN) t=t.replace"));
  console.log(`LEXICON RESULT: ${p} passed, ${f} failed`);if(f)process.exit(1);
}
// 10. 國家教育研究院學術名詞 CSV（英文名稱、中文名稱、中國大陸譯名）
{
  const L=require(path.join(root,'concept-lexicon.js'));
  let p=0,f=0;const t=(n,v)=>{if(v)p++;else{f++;console.error('FAIL '+n);}};
  const csv='序號,英文名稱,中文名稱,中國大陸譯名,來源網站\n1,packet,封包,分组,x\n2,Packet,分封,,x\n3,buffer,緩衝器,缓冲器,x\n';
  const e=L.parse(csv);t('一詞多譯合併為一個概念',e.length===2&&e[0].forms.includes('分封')&&e[0].forms.includes('分组'));
  L.build(e);const tag=x=>(x.match(/\bc[0-9a-z]+\b/g)||[]);
  t('台灣譯名、大陸譯名、英文對到同一代號',tag(L.normalize('封包'))[0]===tag(L.normalize('分组'))[0]&&tag(L.normalize('a packet'))[0]===tag(L.normalize('封包'))[0]);
  L.clear();console.log(`NAER RESULT: ${p} passed, ${f} failed`);if(f)process.exit(1);
}
