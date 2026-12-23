// 進步性參考分：判斷「引證未直接揭露」的特徵是否疑似簡單變更（審查官 2026-12-23 核可另列，不影響相似度分數與排序）。
// 算法（審查官 2026-12-23）：以引證已揭露的分數為底，簡單變更只小幅加分，整篇引證合計最多 10 分。
// 原則：先認出差異類型，再確認引證已有同一套架構；架構不在就維持「未揭露」。簡單變更是進步性的論證，不等於引證已揭露。
// 規則只放一般化概念，不含任何案件內容。比對沿用既有 bestEvidence，本檔不改任何既有打分函式。
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SimpleChange=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const version='simple-change-0.1';
  const MAX_BONUS=10,FOUND=45,DISCLOSED=70;
  const JUDGE='判斷|判定|偵測|檢測|確定|是否|若|如果|當|超過|大於|小於|達到|未達|條件|門檻|閾值|篩選';
  // claim＝差異類型的用語；ev＝引證必須已有的架構；mask＝比對架構時先拿掉的差異用語
  const TYPES=[
    {id:'SC01',name:'門檻值／數值參數',claim:'門檻|閾值|臨界值|預定(?:倍數|次數|人數|金額|數量|值)|大於|小於|超過|達到?\\d+|\\d+[人日次天筆]|時間區間',ev:JUDGE,
      mask:'一?第?[一二三四五六]?[年金帳交]?[齡額號易]?(?:次數|數量|金額)?(?:門檻值?|閾值|臨界值)|大於等於|小於等於|大於|小於|分別|\\d+[人日次天筆]?|最近一第.時間區間內|預定倍數'},
    {id:'SC02',name:'後處理判斷式／條件內容',claim:'(?:判斷|判定).{0,60}(?:是否|符合|為|屬於)|其中一者|異常條件|當.{2,60}時',ev:JUDGE,
      mask:'處理單元|處理器|處理裝置|其中一者?|判斷|判定|是否|符合|其中一|多個|每一者|對於|條件'},
    {id:'SC03',name:'獎勵／回饋內容或給付時點',claim:'獎勵|回饋|抽獎|開獎|中獎|優惠|折扣|點數|現金|紅利|佣金',ev:'獎勵|回饋|抽獎|開獎|中獎|優惠|折扣|點數|贈送|佣金',
      mask:'獎勵|回饋|現金|直接以|專屬|裝置|單元|設定'},
    {id:'SC04',name:'資料來源置換',claim:'彩券|樂透|今彩|號碼|來源|資料庫|外部|地址',ev:'根據|依據|取得|來源|收盤價|公開|資料庫',
      mask:'今彩|當日的|所開出的|第\\d號|\\d+|來源|外部|指定的'},
    {id:'SC05',name:'標籤／分級',claim:'標籤|標記|等級|分類|分級',ev:'等級|標記|標註|分類|高風險|低風險|風險用戶',
      mask:'標籤|標記|增加一|處理單元|用戶資料|其中一者'},
    {id:'SC06',name:'通知／驗證／介面／傳輸方式',claim:'簡訊|信箱|寄信|電子郵件|通知|介面|選單|顯示|API|應用程式介面|連結',ev:'短信|簡訊|驗證碼|驗證密碼|通知|發送|傳送|顯示|連結|介面',
      mask:'簡訊和?|信箱|寄信|電子郵件|API|應用程式介面|功能|裝置|正確'}
  ];
  // 具體技術機制：不自動套用，交審查官判斷
  const GUARD='訓練|神經網路|模型參數|損失函數|加密|解密|金鑰|編碼|解碼|頻率|相位|電壓|電流|電晶體|閘極|基板|蝕刻|沉積|半導體|濾波|調變|光罩|摻雜|電容|電阻';
  const LABEL={disclosed:'已揭露',partial:'部分對應',simple:'疑似簡單變更',missing:'未揭露'};
  // 加分＝10 ×（疑似簡單變更數 ÷ 全部差異數），差異＝疑似簡單變更＋未揭露。差異全屬簡單變更才加滿；引證沒有任何對應特徵時不加分。
  function bonus(counts){
    const gaps=counts.simple+counts.missing;
    if(!gaps||!(counts.disclosed+counts.partial))return 0;
    return +(MAX_BONUS*counts.simple/gaps).toFixed(1);
  }
  const zhLen=s=>String(s).replace(/[^一-鿿]/g,'').length;

  // deps：{canon, bestEvidence, parseClaimSet, splitClaimElements}
  function create(deps){
    const canon=s=>deps.canon(String(s));
    const T=TYPES.map(t=>({...t,claim:new RegExp(canon(t.claim),'i'),ev:new RegExp(canon(t.ev),'i'),mask:new RegExp(canon(t.mask),'gi')}));
    const guard=new RegExp(canon(GUARD));
    const typesOf=text=>{const c=canon(text);return T.filter(t=>t.claim.test(c));};
    const grams=text=>{const s=new Set();for(const r of canon(text).match(/[一-鿿]+/g)||[])for(let i=0;i<r.length-1;i++)s.add(r.slice(i,i+2));return s;};
    async function find(text,citation){const e=await deps.bestEvidence(text,citation);return {score:e.score*100,evidence:e.evidence||''};}
    const simple=(base,type,via,evidence)=>({...base,label:'simple',type:{id:type.id,name:type.name},via,evidence});

    // known＝既有打分已算好的 {score,evidence}；parents＝所依附請求項的特徵判斷結果
    async function classify(text,citation,known=null,parents=[],context=text){
      const d=known||await find(text,citation),score=Math.round(d.score);
      const base={text,score:+d.score.toFixed(1),label:score>=DISCLOSED?'disclosed':score>=FOUND?'partial':'missing',type:null,via:'',evidence:d.evidence,guarded:false};
      if(score>=FOUND)return base;
      const types=typesOf(text);
      if(!types.length)return base;
      if(guard.test(canon(text)))return {...base,guarded:true};
      // 1) 附屬項只是進一步界定「引證已有的那個架構」
      if(parents.length){
        const own=grams(context);
        for(const p of parents){
          if(p.label==='missing')continue;
          const pg=grams(p.text),share=pg.size?[...pg].filter(x=>own.has(x)).length/pg.size:0;
          if(share<0.4)continue;
          const pt=typesOf(p.text).map(t=>t.id);
          const ty=types.find(t=>(pt.includes(t.id)||(t.id==='SC01'&&pt.includes('SC02')))&&t.ev.test(canon(p.evidence)));
          if(ty)return simple(base,ty,'所依附請求項的同一架構，引證已有對應',p.evidence);
        }
      }
      // 2) 去掉差異用語後，其餘部分在引證找得到
      let best=null;
      for(const t of types){
        const m=canon(text).replace(t.mask,'').replace(/[，、；]+/g,'，');
        if(zhLen(m)<6)continue;
        const r=await find(m,citation);
        if(Math.round(r.score)>=FOUND&&t.ev.test(canon(r.evidence))&&(!best||r.score>best.r.score))best={r,t};
      }
      if(best)return simple(base,best.t,'去掉差異用語後，其餘架構在引證找得到',best.r.evidence);
      // 3) 長特徵拆成子句，至少一半有對應，且至少一句屬於差異類型
      const clauses=String(text).split(/[，、,]/).map(x=>x.trim()).filter(x=>x.length>=6);
      if(clauses.length>=2){
        let hits=0,type=null,evidence='';
        for(const c of clauses){
          let r=await find(c,citation),hit=Math.round(r.score)>=FOUND;
          for(const t of types){
            if(!t.claim.test(canon(c)))continue;
            if(!hit){const m=canon(c).replace(t.mask,'');if(zhLen(m)<4)continue;r=await find(m,citation);hit=Math.round(r.score)>=FOUND;}
            if(hit&&t.ev.test(canon(r.evidence))){type=type||t;evidence=evidence||r.evidence;break;}
          }
          if(hit)hits++;
        }
        if(type&&hits*2>=clauses.length)return simple(base,type,`${clauses.length} 個子句中 ${hits} 個有對應`,evidence);
      }
      return base;
    }
    const body=t=>String(t).replace(/^\s*(?:如|依據?|根據)?\s*(?:申請專利範圍)?(?:第)?\s*請求項\s*\d+[^，,：:]*[，,：:]\s*/,'').replace(/^其中\s*[，,]?\s*/,'');
    const core=t=>t.replace(/^於[^，,]{4,60}時[，,]\s*/,''); // 前言只重述所依附的架構

    // knownElements＝既有打分結果的 elements（獨立項沿用同一個分數，不重算）
    async function analyze(claimText,citation,knownElements=[],opt={}){
      const known=new Map((knownElements||[]).map(e=>[e.text,{score:Number(e.prompt_score??e.score*100)||0,evidence:e.evidence||''}]));
      const claims=deps.parseClaimSet(claimText).slice(0,opt.maxClaims||30),done=new Map(),out=[];
      for(const c of claims){
        const parent=c.dependent_on?done.get(String(c.dependent_on)):null;
        const src=parent?body(c.text):c.text;
        const parts=(deps.splitClaimElements(src).length?deps.splitClaimElements(src):[src]).slice(0,24),rows=[];
        for(const p of parts)rows.push(await classify(parent?core(p):p,citation,parent?null:known.get(p),parent?parent.chain:[],p));
        const chain=[...(parent?parent.chain:[]),...rows];
        const item={number:c.number,dependent_on:parent?c.dependent_on:null,rows,chain};
        done.set(String(c.number),item);out.push(item);
        if(opt.pause)await opt.pause();
      }
      const rows=out.flatMap(x=>x.rows),count=k=>rows.filter(r=>r.label===k).length;
      const counts={total:rows.length,disclosed:count('disclosed'),partial:count('partial'),simple:count('simple'),missing:count('missing')};
      const base=Math.max(0,Math.min(100,Number(opt.baseScore)||0)),add=bonus(counts);
      return {version,base,bonus:add,score:+Math.min(100,base+add).toFixed(1),counts,claims:out.map(({chain,...x})=>x)};
    }
    return {classify,analyze};
  }
  return {version,MAX_BONUS,bonus,TYPES:TYPES.map(({id,name})=>({id,name})),LABEL,create};
});
