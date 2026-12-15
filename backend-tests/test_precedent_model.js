// v4.2 判例訓練相似度：繁簡/兩岸用語正規化、要件模型、跨語言、部署清單、公開檔案不含案號。
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
let pass=0,fail=0;
function ok(name,v,detail=''){if(v)pass++;else{fail++;console.error('FAIL '+name+(detail?': '+detail:''));}}

// 1. 中文正規化
const Z=require(path.join(root,'zh-canon.js'));
const same=(a,b)=>Z.canon(a)===Z.canon(b);
ok('繁簡＋汲極/漏極',same('源極/汲極接點','源极/漏极接点'),Z.canon('源極/汲極接點')+' vs '+Z.canon('源极/漏极接点'));
ok('閘極＝栅极',same('閘極結構','栅极结构'));
ok('記憶體＝存储器',same('記憶體','存储器'));
ok('通道＝信道',same('通道','信道'));
ok('矽＝硅',same('矽化物','硅化物'));
ok('訊號＝信号',same('訊號','信号'));
ok('不認識的字原樣保留',Z.canon('ABC 123')==='ABC 123');

// 2. 要件模型
const M=require(path.join(root,'precedent-model.js'));
ok('模型有版本',/^precedent-model-/.test(M.version));
ok('模型有同語言與跨語言兩組係數',!!M.model.weights&&!!M.model.cross?.weights);
const s45=M.toElementScore(M.model.score_map.missing),s70=M.toElementScore(M.model.score_map.present);
ok('機率門檻對應 45 分',Math.abs(s45-45)<1e-6,String(s45));
ok('機率門檻對應 70 分',Math.abs(s70-70)<1e-6,String(s70));
let mono=true,prev=-1;for(let p=0;p<=1.0001;p+=0.05){const v=M.toElementScore(p);if(v<prev)mono=false;prev=v;}
ok('分數對機率單調遞增',mono);
ok('機率 0→0 分、1→100 分',M.toElementScore(0)===0&&M.toElementScore(1)===100);

// 3. 整體引擎（瀏覽器程式碼在 Node 中執行）
const E=require(path.join(root,'training','tools','engine.js')).load(root);
const claimTW='一種積體電路裝置，包括：一閘極結構，包括閘極介電層與金屬閘極；一源極/汲極接點，位於源極/汲極上；以及一矽化物層，位於該源極/汲極與該源極/汲極接點之間';
const citCN='[0071] 移除虚置栅极结构并置换成功能栅极结构，栅极介电层可包含界面层与高介电常数的介电层，金属栅极形成于栅极介电层上。\n\n[0077] 形成硅化物层248与源极/漏极接点250于源极/漏极接点开口中，硅化物层位于源极/漏极结构与源极/漏极接点之间。';
const citOther='[0010] 用户设备接收基站发送的同步信号块，测量参考信号接收功率并进行小区重选。\n\n[0020] 服务器以私钥对交易签名后广播至区块链网络。';
const claimX='一種無線電發射器，包含一混頻器，將基頻訊號與時脈混頻以產生射頻訊號；以及一放大器，放大該射頻訊號';
const citEN='[0030] The mixer circuit mixes the baseband signal with the LO clock signal to generate an RF signal.\n\n[0031] The output of the mixer circuit is provided to a variable gain amplifier which amplifies the RF signal.';
const citENother='[0012] The photoresist layer is patterned to form a trench in the substrate, and an oxide liner is deposited in the trench.';
(async()=>{
  const a=await E.evaluatePair(claimTW,citCN),b=await E.evaluatePair(claimTW,citOther);
  ok('繁體請求項對 CN 簡體正確引證 ≥50',a.final_score>=50,String(a.final_score));
  ok('繁體請求項對無關引證 <45',b.final_score<45,String(b.final_score));
  ok('正確引證高於無關引證',a.final_score>b.final_score+20,`${a.final_score} vs ${b.final_score}`);
  ok('流程完整性＝要件找得到的比例',a.process_score===+(a.elements.filter(e=>e.prompt_score>=45).length/a.elements.length*100).toFixed(1));
  ok('保留 8D 結構分數供稽核',typeof a.structure_process_score==='number');
  const c=await E.evaluatePair(claimX,citEN),d=await E.evaluatePair(claimX,citENother);
  ok('跨語言：中文請求項對英文正確引證高於無關英文引證',c.final_score>d.final_score+15,`${c.final_score} vs ${d.final_score}`);
  ok('證據段落有選到',/栅极|硅化物/.test(a.elements[0].evidence||''));

  // 審查官尺度
  const X=require(path.join(root,'examiner-scale.js'));
  ok('全部要件強揭露→新穎性區間',X.score([90,85,80,95]).outcome==='novelty'&&X.score([90,85,80,95]).score>=85);
  ok('缺一要件→進步性 76–84',(()=>{const r=X.score([90,80,30,85,75]);return r.outcome==='inventive'&&r.score>=76&&r.score<=84;})());
  ok('缺兩要件、覆蓋過半→需結合',X.score([90,80,30,20,75,70]).outcome==='combination');
  ok('多數要件缺失→不足以核駁 <60',X.score([20,30,10,50]).score<60);
  ok('evaluatePair 回傳審查官尺度',!!a.examiner_scale&&typeof a.examiner_scale.score==='number');
  // 4. 部署清單與離線快取包含新檔
  const wf=fs.readFileSync(path.join(root,'.github','workflows','deploy-pages.yml'),'utf8');
  const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  for(const f of ['zh-canon.js','learned-lexicon.js','precedent-model.js','examiner-scale.js']){
    ok('部署會複製 '+f,wf.includes(f));
    ok('離線快取含 '+f,sw.includes(`'${f}'`));
    ok('index.html 載入 '+f,html.includes(`<script src="${f}"></script>`));
  }
  ok('評分版本含模型版本',/PrecedentModel\?\.version/.test(html.slice(html.indexOf('const SCORING_VERSION'),html.indexOf('const RULE_SCORING_VERSION'))));
  ok('新檔在 vocab.js 前後順序正確',html.indexOf('zh-canon.js')<html.indexOf('vocab.js')&&html.indexOf('vocab.js')<html.indexOf('precedent-model.js'));

  // 5. 公開檔案不含案號、不含訓練原文
  const pub=['zh-canon.js','learned-lexicon.js','precedent-model.js','examiner-scale.js',...fs.readdirSync(path.join(root,'training','tools')).filter(f=>/\.(js|py)$/.test(f)).map(f=>path.join('training','tools',f))];
  for(const f of pub){const t=fs.readFileSync(path.join(root,f),'utf8');ok('不含申請案號：'+f,!/\b1[01][0-9]{7}\b/.test(t));}
  const gi=fs.readFileSync(path.join(root,'training','.gitignore'),'utf8');
  ok('訓練資料夾 data/ 不上傳',/^data\/$/m.test(gi));

  console.log(`RESULT: ${pass} passed, ${fail} failed`);
  if(fail)process.exit(1);
})();
