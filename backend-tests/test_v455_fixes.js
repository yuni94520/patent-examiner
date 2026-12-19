// v4.5.5：長全文切段、附屬項辨識、英文換行、批次排名離群值
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const repo=path.join(__dirname,'..');console.warn=()=>{};
const E=require(path.join(repo,'training/tools/engine.js')).load(repo),g=n=>vm.runInContext(n,E.__ctx);
let pass=0,fail=0;const ok=(n,v)=>{if(v)pass++;else{fail++;console.error('FAIL '+n);}};
const eq=(n,a,b)=>ok(`${n}：${JSON.stringify(a)}`,JSON.stringify(a)===JSON.stringify(b));
(async()=>{
  // 1. 附屬項
  const dep=(body,own='9')=>[...g('claimDependencies')(body,own)];
  for(const [t,want] of [['如請求項1所述之方法',['1']],['如請求項1之方法',['1']],['根據請求項2所述',['2']],['依據請求項1所述',['1']],['依請求項1之裝置',['1']],
    ['如請求項1或2所述',['1','2']],['如請求項1至3中任一項所述',['1','2','3']],['如請求項1、3或5',['1','3','5']],['如請求項1,2或3',['1','2','3']],['如請求項1至3及5中任一項',['1','2','3','5']],
    ['如請求項１之方法',['1']],['如申請專利範圍第1項所述',['1']],['如申請專利範圍第1項至第3項中任一項',['1','2','3']],['如請求項3，2奈米之間隔',['3']],
    ['The method of claim 1',['1']],['as claimed in claim 1',['1']],['as recited in claim 1',['1']],['any one of claims 1-3',['1','2','3']],['any of claims 1 to 3',['1','2','3']],['claims 1, 2, or 4',['1','2','4']],['claim 3, 2 nm thick',['3']],
    ['一種裝置，包含一處理器',[]],['A device comprising 3 layers',[]],['如請求項9之方法',[]]])eq('依附 '+t,dep(t),want);
  const cs=g('parseClaimSet')('【請求項1】一種方法，包含步驟甲。\n【請求項2】如請求項1之方法，其中乙。\n【請求項3】如請求項1或2之方法，其中丙。\n【請求項4】一種裝置，包含丁。');
  eq('獨立項',[...cs].filter(c=>c.is_independent).map(c=>c.number),['1','4']);
  eq('只有一項時視為獨立項',[...g('parseClaimSet')('一種方法，包含步驟甲。')].map(c=>c.is_independent),[true]);

  // 2. 長全文
  const split=t=>[...g('splitCitationPassages')(t)].map(p=>p.text);
  const short='第一段說明系統架構與其各節點之間的連線關係，內容長度足以成段。\n\n第二段說明資源管理技術之背景與其發展歷程，內容長度亦足以成段。';
  eq('短段落行為不變',split(short).slice(0,2),short.split('\n\n'));
  const uniq=[...Array(400)].map((_,i)=>`段落編號${i}之說明文字涉及元件${i*7}與參數${i*13}之設定`);
  for(const [name,sep] of [['有句號','。\n'],['無標點','\n'],['整篇一行','']]){
    const ps=split(uniq.join(sep)),all=ps.join('').replace(/\s/g,'');
    ok(name+'：沒有超長段落',Math.max(...ps.map(p=>p.length))<=1200);
    ok(name+'：首尾與中間都保留',[0,200,399].every(i=>all.includes(`編號${i}之`)));
  }
  ok('英文超長無標點可切',Math.max(...split('alpha beta gamma delta '.repeat(400)).map(p=>p.length))<=1200);
  const C='一種無線通訊方法，包含：由使用者設備接收來自基地台之下行控制資訊；當通道品質高於第一閾值時，由該使用者設備將排程請求傳送至該基地台；以及由該基地台根據該排程請求分配上行資源予該使用者設備。';
  const D='使用者設備自基地台接收下行控制資訊並解碼。若通道品質高於第一閾值，使用者設備將排程請求傳送至基地台。基地台根據該排程請求分配上行資源予使用者設備。';
  const noise=fs.readFileSync(path.join(repo,'docs/V4.5-REPORT.md'),'utf8').replace(/[|#*`>-]/g,' ').split('\n').map(s=>s.trim()).filter(s=>s.length>8).join('\n').slice(0,12000);
  const wrap=s=>s.match(/[^\n]{1,38}/g).join('\n');
  const s0=(await E.evaluatePair(C,wrap(noise))).final_score,s1=(await E.evaluatePair(C,wrap(noise)+'\n'+wrap(D))).final_score;
  ok('無關長全文不灌分：'+s0,s0<30);ok('揭露段落在長全文末端仍找得到：'+s1,s1>=85);

  // 3. 換行
  eq('英文換行補空白',E.normalizeClaimInput('receiving a downlink\ncontrol signal; and\nsending'),'receiving a downlink control signal; and sending');
  eq('連字號不補',E.normalizeClaimInput('a multi-\nchannel unit'),'a multi-channel unit');
  eq('中文換行直接相連',E.normalizeClaimInput('下行控\n制資訊'),'下行控制資訊');

  // 4. 排名
  const rank=a=>{const o=a.map(([id,f,v])=>({id,final_score:f,summary_vector:{score:v}}));E.fuseBatchRanking(o);return o;};
  eq('向量只差 1 分不翻盤',rank([['A',90,40],['B',20,41]]).map(r=>r.id),['A','B']);
  eq('加入離群文獻順序不變',rank([['A',90,40],['B',20,41],['C',0,0]]).map(r=>r.id),['A','B','C']);
  eq('差距 ≥20 與原 min-max 相同',rank([['A',50,10],['B',50,60],['C',50,35]]).map(r=>r.vector_norm),[1,0.5,0]);

  // 5. 數值差異視為滿分：只改數值，分數必須完全相同；引證沒有該特徵時不得因此得分
  const N='一種半導體裝置，包含：一閘極介電層，其厚度為2nm至5nm；一通道層，其鍺濃度為20%至30%；以及一源極區，其鄰接該通道層。';
  const score=async d=>E.evaluatePair(N,d);
  for(const [n,d] of [['逐字','於第一實施例中，半導體裝置之閘極介電層，其厚度為A。\n\n於第一實施例中，半導體裝置之通道層，其鍺濃度為B。\n\n於第一實施例中，半導體裝置之源極區鄰接該通道層。'],['改寫','該電晶體設有介電膜作為閘極絕緣之用，膜厚約A。\n\n於通道區域中摻入鍺，其含量約B。\n\n源極形成於通道旁側。'],
    ['英文','A gate dielectric layer has a thickness of A in the device.\n\nThe channel layer has a germanium concentration of B in total.\n\nA source region is adjacent to the channel layer.']]){
    const f=(a,b)=>d.replace(/A(?=。| in)/,a).replace(/B(?=。| in)/,b);
    const s=[];for(const [a,b] of [['2nm至5nm','20%至30%'],['200nm至500nm','80%至90%'],['0.3μm','85%'],['200-500奈米','５０％']])s.push((await score(f(a,b))).final_score);
    ok(n+' 數值不同分數相同：'+s,new Set(s).size===1);
  }
  const none=(await score('本發明之氣象站量測長度為3nm之探針，濕度為25%，與其他系統並無關聯。')).final_score;
  ok('只有數值同類、特徵無關仍為低分：'+none,none<30);
  const qd=(a,b)=>[...g('quantityDifferences')(a,b)].length;
  eq('數值差異提醒',[qd('厚度2nm至5nm','厚度200nm'),qd('厚度2nm至5nm','厚度0.003μm'),qd('厚度2nm','沒有數值'),qd('濃度1×10^18cm-3','濃度5e19 cm^-3'),qd('以5G及3GPP通訊','以4G通訊')],[1,0,0,1,0]);
  const r5=await score('閘極介電層之厚度為200nm。\n\n通道層之鍺濃度為25%。\n\n源極區鄰接該通道層。');
  ok('原因列出數值不同',E.buildScoreReasons(r5).some(x=>x.kind==='note'&&x.text.includes('2nm至5nm')&&!x.text.includes('20%')));

  // 6. 語意順序維度：平常滿分，確認顛倒才扣。每列＝[名稱, 請求項, 引證, 應判類型（null＝不得扣）]
  const t=(n,c,d,w)=>{const r=g('orderReversal')(c,g('orderRelations')(d));eq('順序 '+n,r?r.type:null,w);};
  const ca='當通道品質高於第一閾值時，由該使用者設備將排程請求傳送至該基地台',cb='由使用者設備接收來自基地台之下行控制資訊',cc='由該基地台根據該排程請求分配上行資源予該使用者設備';
// 顛倒
  t('將至 反',ca,'通道品質高於第一閾值時，基地台將排程請求傳送至使用者設備。','flow');
  t('接收 反',cb,'基地台接收來自使用者設備之下行控制資訊。','flow');
  t('自..接收 反',cb,'基地台自使用者設備接收下行控制資訊。','flow');
  t('分配 反',cc,'使用者設備分配上行資源予基地台。','flow');
  t('向 反',ca,'基地台向使用者設備發送排程請求。','flow');
  t('被動 反',ca,'排程請求由基地台傳送至使用者設備。','flow');
  t('高低 反',ca,'當通道品質低於第一閾值時，使用者設備將排程請求傳送至基地台。','gt');
  t('步驟 反','於形成閘極結構之後，沉積源極金屬層','於沉積源極金屬層之後，形成閘極結構。','step');
  t('先再 反','先進行訊號解調，再進行通道估計','首先進行通道估計，然後進行訊號解調。','step');
  t('英文 反',ca,'The base station transmits a scheduling request to the user equipment.','flow');
  t('英文接收 反',cb,'The base station receives downlink control information from the user equipment.','flow');
  t('英英 反','transmitting, by the user equipment, a scheduling request to the base station','The base station transmits the scheduling request to the user equipment.','flow');
  t('英文 高低反',ca,'When the channel quality is lower than a first threshold, the user equipment waits.','gt');
  t('序號 反','第一裝置將驗證金鑰傳送至第二裝置','第二裝置將驗證金鑰傳送至第一裝置。','flow');
// 不得扣
  t('接收=傳送 同向',cb,'基地台將下行控制資訊傳送至使用者設備。',null);
  t('同向 向',ca,'使用者設備向基地台發送排程請求，通道品質大於第一閾值。',null);
  t('被動 同向',ca,'排程請求由使用者設備傳送至基地台。',null);
  t('不同標的',ca,'基地台將下行控制資訊傳送至使用者設備。',null);
  t('兩向皆有',ca,'基地台將排程請求傳送至使用者設備。使用者設備將排程請求傳送至基地台。',null);
  t('雙重否定','通道品質高於第一閾值','通道品質不低於第一閾值。',null);
  t('互換同義','通道品質高於第一閾值','第一閾值小於通道品質。',null);
  t('低於時不傳送',ca,'當通道品質低於第一閾值時不傳送排程請求，使用者設備持續監測。',null);
  t('兩分支',ca,'當通道品質高於第一閾值時傳送。當通道品質低於第一閾值時等待。',null);
  t('數值單位','厚度大於5nm之介電層','介電層之厚度小於5nm。',null);
  t('配置 上下','源極層位於通道層上方','通道層位於源極層上方。',null);
  t('步驟 同向','於形成閘極結構之後，沉積源極金屬層','先形成閘極結構，再沉積源極金屬層。',null);
  t('之前 同義','於形成閘極結構之後，沉積源極金屬層','於沉積源極金屬層之前，形成閘極結構。',null);
  t('英文 同向',ca,'The user equipment transmits a scheduling request to the base station.',null);
  t('英文 被動同向',ca,'The scheduling request is transmitted from the user equipment to the base station.',null);
  t('英文 receive 同向',ca,'The base station receives a scheduling request from the user equipment.',null);
  t('省略主詞',cb,'接收下行控制資訊並解碼。',null);
  t('無關','一記憶體陣列，其具有複數個記憶體胞元','基地台將排程請求傳送至使用者設備。',null);
  t('上下行不同',cb,'使用者設備將上行控制資訊傳送至基地台。',null);
  t('只寫資訊',cb,'使用者設備將資訊傳送至基地台。',null);
  t('請求與回應',ca,'基地台將排程回應傳送至使用者設備。',null);
  t('英 上行',cb,'The user equipment transmits uplink control information to the base station.',null);
  t('不高於 反','通道品質高於第一閾值','通道品質不高於第一閾值。','gt');
  t('裝置序號不同',  '第一節點將驗證金鑰傳送至第二節點','第三節點將驗證金鑰傳送至第一節點。',null);

  t('PDF 硬換行 同向',ca,'使用者設\n備將排程請\n求傳送至基地\n台。',null);t('PDF 硬換行 反',ca,'基地\n台將排程請\n求傳送至使用者設\n備。','flow');
  const good=await E.evaluatePair(C,D),sw=D.replace(/使用者設備/g,'@').replace(/基地台/g,'使用者設備').replace(/@/g,'基地台'),bad=await E.evaluatePair(C,sw);
  const one=await E.evaluatePair(C,D.replace('高於','低於'));
  ok('正向：順序 100、分數不受影響',good.order_score===100&&good.final_score===good.prompt_policy.final_score);
  ok(`一項顛倒：順序 69、總分 ${one.final_score}`,one.order_score===69&&one.final_score<=69&&one.examiner_scale.outcome!=='novelty'&&one.tier==='L');
  ok(`全部互換：順序 55、總分 ${bad.final_score}`,bad.order_score===55&&bad.final_score<=55);
  ok('兩種方向都有記載時不扣',(await E.evaluatePair(C,sw+'\n\n'+D)).order_score===100);
  ok('原因寫明顛倒',E.buildScoreReasons(bad).some(x=>x.text.startsWith('傳送方向顛倒')));
  console.log(`RESULT: ${pass} passed, ${fail} failed`);if(fail)process.exit(1);
})();
