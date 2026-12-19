// 用法：node backend-tests/audit_length.js <repo>：同一批無關文字，比較空白行分段與單一換行的分數
const fs=require('fs'),path=require('path'),vm=require('vm');const repo=path.resolve(process.argv[2]||'.');console.warn=()=>{};
const E=require(path.join(repo,'training/tools/engine.js')).load(repo),x=E.__ctx,g=n=>vm.runInContext(n,x);
x.__lex=fs.readFileSync(path.join(repo,'lexicon/tipo-glossary.tsv'),'utf8');
(async()=>{await new Promise(r=>setTimeout(r,50));
g(`{const entries=[];for(const l of __lex.split('\\n')){const i=l.indexOf('\\t');if(i>0)entries.push({'中文詞彙':l.slice(0,i),'英文詞彙':l.slice(i+1).trim(),__src:0});}_builtinLex={name:'b',bytes:0,entries};rebuildLexicon();}`);
const files=['docs/V4.5-REPORT.md','docs/DB-DESIGN.md','docs/UX-APP-PLAN.md','training/README.md','README.md','docs/PRECEDENT-TRAINING-REPORT.md','SPEC.md','CLAUDE.md'];
const txt=files.filter(f=>fs.existsSync(repo+'/'+f)).map(f=>fs.readFileSync(repo+'/'+f,'utf8')).join('\n').replace(/[|#*`>-]/g,' ').split('\n').map(s=>s.trim()).filter(s=>s.length>8);
const claims={無線:'一種無線通訊方法，包含：由使用者設備接收來自基地台之下行控制資訊；當通道品質高於第一閾值時，由該使用者設備將排程請求傳送至該基地台；以及由該基地台根據該排程請求分配上行資源予該使用者設備。',
記憶體:'一種記憶體裝置，包含：一記憶體陣列，其具有複數個記憶體胞元；一列解碼器，其耦接至該記憶體陣列並選擇字元線；以及一感測放大器，其比較位元線電壓與參考電壓以輸出資料。',
影像:'一種影像處理方法，包含：擷取輸入影像並將該輸入影像分割為複數個區塊；對各區塊計算特徵向量；以及根據該特徵向量與資料庫之距離判定該影像之類別。'};
console.log('無關文字可用長度',txt.join('\n').length);
for(const [k,c0] of Object.entries(claims)){const c=E.normalizeClaimInput(c0);for(const L of [1000,3000,8000,16000,24000]){const t=[];let n=0;for(const s of txt){if(n>L)break;t.push(s);n+=s.length;}
 const r=[];for(const sep of ['\n\n','\n']){const d=t.join(sep);g('activateUserLexicon')([c,d]);const q=await E.evaluatePair(c,d);r.push(q.final_score+' ('+q.elements.map(e=>Math.round(e.prompt_score)).join('/')+' 尺度'+q.examiner_scale.score+')');}
 console.log(k,'約',L,'字｜空白行分段',r[0],'｜單一換行',r[1]);}}
const PM=x.PrecedentModel,b={zh:.5,zh1:.5,cov2:.8,rel:1,lexical:.2,concept:.3,same:1};for(const en of [0,.2,.4])console.log('en命中',en,PM.toElementScore(PM.score({...b,en})).toFixed(1));
for(const w of [1,0.5,0])console.log('限定詞命中',w,PM.toElementScore(PM.score({...b,zh:.6,zh1:.7,en:.3,rel:w})).toFixed(1));
})();
