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
  console.log(`RESULT: ${pass} passed, ${fail} failed`);if(fail)process.exit(1);
})();
