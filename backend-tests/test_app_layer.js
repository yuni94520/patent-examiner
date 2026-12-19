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
// 2026-12-15 審查官核可改版（v4.2→v4.3 判例訓練）：鎖定基準為 v4.3 快照；再改需另經核可並建立新快照。
const before=fs.readFileSync(path.join(root,'harness-kit','backups','20261215T0900Z-v4.3','index.html'),'utf8');
// 2026-12-19 審查官提議「語意順序」維度：只有 evaluatePair 改鎖新快照，其餘仍鎖 v4.3。
const orderSnap=fs.readFileSync(path.join(root,'harness-kit','backups','20261219T0840Z-v4.5.5-order','index.html'),'utf8');
const sha=s=>crypto.createHash('sha256').update(s||'').digest('hex');
for(const fn of ['compute8D','evaluatePair','refitCalib','pava','extractAttrs','tfidf','scorePair','bestEvidence','normTxt','evidenceFeatures','passageEvidenceFeatures']){
  const a=extractFn(fn==='evaluatePair'?orderSnap:before,fn),b=extractFn(html,fn);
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
  t('只有語意端點會呼叫外部模型',(h.replace(/fetch\(BUILTIN_LEX_URL\)/g,'').match(/fetch\(/g)||[]).length===1&&/async function fetchEmbeddings/.test(h));
  t('內建詞庫只從同網域相對路徑讀取',/const BUILTIN_LEX_URL='lexicon\/[^':]+\.tsv'/.test(h));
  console.log(`UI RESULT: ${p} passed, ${f} failed`);if(f)process.exit(1);
}
// 7. 語意模型連線：Gemini 請求格式與回應解析；詞庫跨語言
{
  const h=fs.readFileSync(path.join(root,'index.html'),'utf8');
  let p=0,f=0;const t=(n,v)=>{if(v)p++;else{f++;console.error('FAIL '+n);}};
  const store={pat_sim_semantic_model_cfg:JSON.stringify({provider:'gemini',clientId:'x.apps.googleusercontent.com',project:'P',model:'gemini-embedding-001'})};
  const ctx={localStorage:{getItem:k=>store[k]??null},document:{getElementById:()=>null},JSON,encodeURIComponent,String,Array,Object,Date};
  vm.createContext(ctx);
  for(const fn of ['semanticCfg','semanticEndpoint','semanticRequest','parseEmbeddingResponse','googleTokenValid'])vm.runInContext(extractFn(h,fn),ctx);
  vm.runInContext("const SEMANTIC_CFG_KEY='pat_sim_semantic_model_cfg',SEMANTIC_ENDPOINT_KEY='x';var _gTok={token:'',exp:0};",ctx);
  t('未登入 Google 時不送 Gemini（純規則）',vm.runInContext('semanticEndpoint()',ctx)==='');
  vm.runInContext("_gTok={token:'T',exp:Date.now()+3600000};",ctx);
  const ep=vm.runInContext('semanticEndpoint()',ctx);
  t('Gemini 設定被辨識',ep==='gemini:gemini-embedding-001');
  const rq=vm.runInContext(`semanticRequest(${JSON.stringify(ep)},['甲','b'])`,ctx);
  t('Gemini 網址',rq.url.endsWith('/models/gemini-embedding-001:batchEmbedContents'));
  t('登入權杖放在標頭、不用 API 金鑰',rq.init.headers['Authorization']==='Bearer T'&&!('x-goog-api-key' in rq.init.headers)&&!rq.url.includes('T?'));
  t('計費專案標頭',rq.init.headers['x-goog-user-project']==='P');
  t('網頁不再有 API 金鑰欄位',!h.includes('semCfgKey')&&!h.includes('x-goog-api-key'));
  t('權杖不寫入 localStorage',!/localStorage\.setItem\([^)]*_gTok/.test(h));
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
// v4.5.4：避免載入舊版（離線快取與版本標示）
{
  const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  let p=0,f=0;const t=(n,v)=>{if(v)p++;else{f++;console.error('FAIL '+n);}};
  const ver=(sw.match(/const CACHE='pat-sim-(v[\d.]+)'/)||[])[1];
  t('快取名稱含版本',!!ver);
  t('畫面版本標示與快取版本一致',html.includes(`<span class="logo-ver">${ver}</span>`));
  t('fetch 繞過 HTTP 快取',/fetch\(e\.request,\{cache:'no-cache'\}\)/.test(sw));
  t('安裝時取最新檔',/cache:'reload'/.test(sw));
  t('只快取成功回應',/if\(r\.ok\)/.test(sw));
  t('註冊時 updateViaCache none',/updateViaCache:'none'/.test(html));
  t('新版接手自動重整',/controllerchange/.test(html)&&/location\.reload\(\)/.test(html));
  t('切回頁面檢查更新',/visibilitychange[\s\S]{0,120}reg\.update\(\)/.test(html));
  console.log(`SW/CACHE RESULT: ${p} passed, ${f} failed`);if(f)process.exit(1);
}
