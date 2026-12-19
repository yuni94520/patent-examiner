// 用法：node backend-tests/audit_similarity.js <repo>：相似度漏洞重現（含尚未修的語意反轉、數值、衝突規則）
const fs=require('fs'),path=require('path'),vm=require('vm');
const repo=path.resolve(process.argv[2]||'.');
const warn=console.warn;console.warn=()=>{};
const E=require(path.join(repo,'training/tools/engine.js')).load(repo);const x=E.__ctx,g=n=>vm.runInContext(n,x);
x.__lex=fs.readFileSync(path.join(repo,'lexicon/tipo-glossary.tsv'),'utf8');
const pair=async(c,d)=>{c=E.normalizeClaimInput(c);g('activateUserLexicon')([c,d]);return E.evaluatePair(c,d);};
const batch=async(c,ds)=>{c=E.normalizeClaimInput(c);g('activateUserLexicon')([c,...ds]);const s=E.buildClaimSummary(c),v=await E.summaryVectorScores(s,ds),o=[];
 for(let i=0;i<ds.length;i++)o.push({...(await E.runScreeningEvaluation(c,ds[i])),summary_vector:v[i],i});E.fuseBatchRanking(o);return o;};
const show=(t,r)=>console.log(t.padEnd(30),'| 分數',r.final_score,'| 尺度',r.examiner_scale.score,r.examiner_scale.outcome,'| 要件',r.elements.map(e=>e.prompt_score).join('/'));
const H=t=>console.log('\n## '+t);
(async()=>{
await new Promise(r=>setTimeout(r,50));
g(`{const entries=[];for(const l of __lex.split('\\n')){const i=l.indexOf('\\t');if(i>0)entries.push({'中文詞彙':l.slice(0,i),'英文詞彙':l.slice(i+1).trim(),__src:0});}_builtinLex={name:'b',bytes:0,entries};rebuildLexicon();}`);
const C='一種無線通訊方法，包含：由使用者設備接收來自基地台之下行控制資訊；當通道品質高於第一閾值時，由該使用者設備將排程請求傳送至該基地台；以及由該基地台根據該排程請求分配上行資源予該使用者設備。';
const bg='本發明係關於一種行動通訊系統，特別是關於蜂巢式網路中之資源管理技術。\n\n圖1為系統架構之示意圖，包括核心網路及複數個存取點，其連線關係如圖所示。\n\n';
const D=bg+'於一實施例中，無線通訊方法包含由使用者設備接收來自基地台之下行控制資訊。\n\n當通道品質高於第一閾值時，使用者設備將排程請求傳送至基地台。\n\n基地台根據排程請求分配上行資源予使用者設備。';
H('1 語意反轉');
show('基準：真的揭露',await pair(C,D));
show('全部否定',await pair(C,D.replace('接收來自','不接收來自').replace('將排程請求傳送','禁止將排程請求傳送').replace('基地台根據','基地台不根據')));
show('高於→低於',await pair(C,D.replace('高於','低於')));
show('主客體互換',await pair(C,D.replace(/使用者設備/g,'@@').replace(/基地台/g,'使用者設備').replace(/@@/g,'基地台')));
show('只列名詞表',await pair(C,bg+'符號說明：無線通訊方法、使用者設備、基地台、下行控制資訊、通道品質、第一閾值、排程請求、上行資源、高於、接收、來自、傳送、分配、根據。'));
H('2 數值');
const N='一種半導體裝置，包含：一閘極介電層，其厚度為2nm至5nm；一通道層，其鍺濃度為20%至30%；以及一源極區，其鄰接該通道層。';
const ND=bg+'半導體裝置包含閘極介電層，其厚度為2nm至5nm。\n\n通道層之鍺濃度為20%至30%。\n\n源極區鄰接該通道層。';
show('數值相同',await pair(N,ND));show('數值完全不同',await pair(N,ND.replace('2nm至5nm','200nm至500nm').replace('20%至30%','80%至90%')));
H('3 全文單一換行 vs 空白行（同樣內容）');
// 各特徵的字散在不相干段落
const sc=['本裝置設有使用者設備之電源插座，其顏色為黑色且具有防水外殼可供使用。','氣象站接收雨量資料並顯示於螢幕，與其他系統並無任何關聯存在。','溫室之基地設有平台，資訊看板控制燈光亮度以供遊客下行參觀之用。','水質之品質檢測通道高於地面三公尺，閾值由人工設定並記錄於紙本。','餐廳排程表請求廚師每日傳送菜單至櫃台，由店長審核後公布於牆面。','倉庫根據庫存分配貨架，上行電梯載運資源回收物品至三樓之儲藏室。','無線吸塵器之通訊錄功能方法說明，請參閱附件所載之使用手冊內容。'];
show('段落間空白行',await pair(C,sc.join('\n\n')));show('僅單一換行',await pair(C,sc.join('\n')));
H('4 附屬項辨識');
for(const f of ['如請求項1所述之方法','如請求項1之方法','如請求項1或2所述之方法','如請求項1至3中任一項所述之方法','根據請求項1所述之方法','依據請求項1所述之方法','如申請專利範圍第1項所述之方法']){
 const p=g('parseClaimSet')('【請求項1】'+C+'\n【請求項2】'+f+'，其中該基地台為行動通訊系統之節點。');console.log(f.padEnd(22),p[1].is_independent?'誤判為獨立項':'OK');}
for(const f of ['The method of claim 1','The method as claimed in claim 1','The method as recited in claim 1','The method of any one of claims 1-3']){const p=g('parseClaimSet')('Claim 1. A method comprising x.\nClaim 2. '+f+', wherein y.');console.log(f.padEnd(40),p[1].is_independent?'misread as independent':'OK');}
const weak=bg+'行動通訊系統之基地台為節點，供使用者設備連線使用。';
for(const f of ['依據請求項1所述之方法','如請求項1之方法']){const r=(await batch('【請求項1】'+C+'\n【請求項2】'+f+'，其中該基地台為行動通訊系統之節點。',[weak]))[0];console.log(f,'→ 分數',r.final_score,'採用請求項',r.best_claim);}
H('5 要件錯位');
for(const t of ['一種通訊方法，包含:\n接收第一控制資訊之步驟；\n傳送排程請求之步驟；','1. A method. The method comprising receiving a signal; transmitting a request;']){
 console.log('評分引擎',JSON.stringify(E.splitClaimElements(t)),'\n規則引擎',JSON.stringify(x.RuleEngineV4.splitElements(t)));}
H('6 無分段請求項');
const one='一種無線通訊方法，包含由使用者設備接收來自基地台之下行控制資訊，當通道品質高於第一閾值時由該使用者設備將排程請求傳送至該基地台，並由該基地台根據該排程請求分配上行資源予該使用者設備。';
const part=bg+'使用者設備接收來自基地台之下行控制資訊，並監測通道品質。';
show('分號切開',await pair(C,part));show('全部逗號',await pair(one,part));
H('7 公式單調性');
const P=x.PromptScreeningPolicy;const sc2=a=>P.score({elementScores:a,processScore:a.filter(v=>v>=45).length/a.length*100}).final_score;
for(const n of [4,8,12,16,20]){const a=Array(n).fill(100);console.log('n='+n,'1弱69→70：',sc2([69,...a.slice(1)]),'→',sc2([70,...a.slice(1)]),'| 1缺44→45：',sc2([44,...a.slice(1)]),'→',sc2([45,...a.slice(1)]),'| 2缺',sc2([0,0,...a.slice(2)]));}
console.log('20要件全70→69.9:',sc2(Array(20).fill(70)),sc2(Array(20).fill(69.9)));
let bad=[];for(let n=2;n<=24;n++)for(let m=0;m<n;m++)for(let w=0;w+m<n;w++){if(m<1)continue;const mk=(m,w)=>[...Array(m).fill(44.9),...Array(w).fill(45),...Array(n-m-w).fill(80)];const a=sc2(mk(m,w)),b=sc2(mk(m-1,w+1));if(b<a-1e-9)bad.push([n,m,w,a,b]);}
console.log('要件變好、總分反降的組合',bad.length,bad.sort((p,q)=>(p[4]-p[3])-(q[4]-q[3])).slice(0,3));
H('8 語意模型上限');
const PM=x.PrecedentModel;const f={zh:0,zh1:0,en:0.1,cov:0.1,cov2:0.15,rel:1,lexical:0.05,concept:0.05,same:0};
for(const c of [null,0.7,0.9,1]){const d=c==null?null:(c+1)/2;const p=PM.score({...f,dense:d});console.log('字面幾乎不重疊，餘弦',c,'→ 要件分',PM.toElementScore(p).toFixed(1));}
for(const p0 of [.2,.3,.373,.4])console.log('字面機率',p0,'餘弦1.0 →',PM.toElementScore(.75*p0+.25).toFixed(1));
H('9 排名受無關文獻影響');
const F=(a)=>{const o=a.map(([id,f,v])=>({id,final_score:f,summary_vector:{score:v}}));g('fuseBatchRanking')(o);return o.map(r=>`${r.id}(${r.final_score}分,向量${r.summary_vector.score})`).join(' > ');};
g('activateUserLexicon')(['使用者設備']);
console.log('兩篇：',F([['A',90,40],['B',20,41]]));console.log('加入離群C：',F([['A',90,40],['B',20,41],['C',0,0]]));
H('10 英文請求項換行');
console.log(JSON.stringify(E.normalizeClaimInput('A method comprising:\nreceiving a downlink\ncontrol signal; and\ntransmitting a request.')));
H('11 中英夾雜係數');const base={zh:.8,zh1:.8,cov2:.8,rel:1,lexical:.5,concept:.5,same:1};for(const en of [0,.4,.8])console.log('英文術語命中',en,'→',PM.toElementScore(PM.score({...base,en})).toFixed(1));
H('12 衝突規則誤觸');
const CP='一種功率控制方法，包含：接收功率控制命令；根據該命令提高功率；以及於該提高功率之後傳送上行訊號。',DP=bg+'功率控制方法包含接收功率控制命令。\n\n根據該命令提高功率，並於提高功率之後傳送上行訊號。';
show('完整揭露',await pair(CP,DP));show('全文他處提到「降低功率」',await pair(CP,DP+'\n\n另一實施例中，於待機時可降低功率以節省電力消耗。'));
H('13 空泛/邊界');show('自比',await pair(C,C));
})();
