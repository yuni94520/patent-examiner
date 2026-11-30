// 申復階段必核駁準則（候選 v0.1）— 只做提示，不影響相似度分數。
// 來源：審查官 113、115 年核駁審定理由書歸納（22 件核駁、9 件核准反例）。案號不放在公開 repo。
(function(root,factory){
  const api=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.RebuttalCriteria=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const UNEXPECTED='所謂「無法預期之功效」，係指申請專利之發明與相關先前技術相較，產生無法預期之功效，包括產生功效的顯著提升（量的變化），或產生新的功效（質的變化），且其對於該發明所屬技術領域中具有通常知識者而言，係該發明申請時無法預期者。換言之，即使申請專利之發明產生功效的顯著提升，或產生新的功效，惟該功效對於該發明所屬技術領域中具有通常知識者而言，係發明申請時能夠預期者，仍非屬「無法預期之功效」。';
  const CRITERIA=[
    {id:'RJ01',caseCount:4,criterion:'數值範圍只是引證範圍中的任意區段，且無客觀佐證證明無法預期功效',
     triggers:['數值範圍','特定選擇','較小範圍','臨界','質量份','重量份','厚度','角度','濃度'],pattern:'\\d+(?:\\.\\d+)?\\s*(?:～|~|至|到|-)\\s*\\d+',
     snippet:'在引證文件揭露數值範圍的情況下，若所選擇的數值範圍是該數值範圍中任意一個區段，通常不具進步性；申請人雖主張具有無法預期的技術效果，但並未提供任何客觀佐證資料，單憑說明書的記載尚難認定。'+UNEXPECTED},
    {id:'RJ02',caseCount:3,criterion:'申復主張的差異或功效未記載於請求項（引入說明書內容，或請求項用語比主張寬）',
     triggers:['說明書記載','說明書段落','依說明書','參照說明書','本案之目的','本案所欲解決','直接','並非僅'],
     snippet:'按「申請專利之發明的範圍，係指請求項之文字所界定的範圍，該範圍以請求項為準。為了確定申請專利之發明的範圍，於解釋請求項時，得審酌說明書及圖式，但不得將說明書或圖式有揭露但請求項未記載之內容引入請求項」（審查基準2-3-17頁參照）。'},
    {id:'RJ03',caseCount:7,criterion:'用語或自定義名詞不同，但技術特徵實質對應',
     triggers:['名稱不同','用語','指的是','所指','不可能用作','完全不同','並非本案','不同於本案'],
     snippet:'專利審查重點在於引證文件是否揭露了本案申請專利之發明的技術特徵，而非二者在文字用語上是否完全一致。'},
    {id:'RJ04',caseCount:7,criterion:'常規簡單變更：步驟順序、參數、資料分類、觀察對象、排列方式、資料庫設計，且無無法預期之功效',
     triggers:['順序','先後','分類','參數','排列','數量','切分','資料庫','調整','設定'],
     snippet:'此為所屬技術領域中具有通常知識者可依照使用者需求簡單變更，並未產生無法預期之功效，不具備技術性特徵上的非顯而易見性。'+UNEXPECTED},
    {id:'RJ05',caseCount:1,criterion:'人為規則或心智活動（投票、專家審查）只是被電腦化',
     triggers:['投票','專家','表決','簽核','人工審核','人為','管理者決定','審查並制定'],
     snippet:'按「申請專利之發明係利用自然法則以外之規律者，例如…人為之規則、方法或計畫，或必須藉助人類推理力等心智活動始能執行之方法，該發明本身不具有技術性」（審查基準第二篇第二章1.3.4）。系統於此僅扮演被動傳輸資訊、收集結果之電腦化工具。'},
    {id:'RJ06',caseCount:3,criterion:'AI／ML 與 rule-based 互換，或只改變模型輸出目的',
     triggers:['rule-based','規則式','機器學習','人工智慧','貝葉斯','神經網路','模型不同','估算模型'],
     snippet:'按電腦軟體相關發明審查基準第4.2.2.1.1.1節規定，在電腦軟體相關技術領域，例如：以電腦取代人工作業，或將人工流程予以軟體化、系統化，或以人工智慧（AI）、模糊邏輯提高分析、預測的精確度…等，應視為通常知識者能易於思及的問題。'},
    {id:'RJ07',caseCount:2,criterion:'申請人對引證狹隘化解讀，或只看實施例',
     triggers:['實施例1','實施例中','僅揭露','只揭露','僅涉及','遠大於','來自不同'],
     snippet:'引證文件的教示並不侷限於實施例，而應以其整體內容為準；申請人擷取片面段落之實施例，屬對引證之狹隘化解讀。'},
    {id:'RJ08',caseCount:4,criterion:'否認結合動機只因應用場景或產品名稱不同',
     triggers:['技術領域不同','領域不同','無結合動機','缺乏結合動機','設計理念不同','目的不同','解決問題不同','應用情境'],
     snippet:'按「技術領域之關連性，係以複數引證之技術內容的技術領域是否相同或相關予以判斷。判斷某一引證之技術內容的技術領域，得就應用該技術之物、原理、機制（mechanism）或作用等予以考量」（審查基準2-3-19頁參照）。'},
    {id:'RJ09',caseCount:2,criterion:'特徵未界定取得方式，或用途界定未隱含特定結構，不足以構成區別',
     triggers:['品質等級','等級資訊','用於設置','用途','用以'],
     snippet:'請求項未界定如何獲得該參數，亦未隱含特定結構，僅以用途或名目區分，不足以與引證區別；必要時並指出不符專利法第26條第2項。'},
    {id:'RJ10',caseCount:2,criterion:'附屬項只以「獨立項具進步性」概括主張',
     triggers:['亦應具備進步性','亦具進步性','依附於','附屬項亦'],
     snippet:'申復理由書僅以「獨立項具進步性」概括帶過，未針對各附屬項附加特徵進行實質比對與論述，難謂申復有理。'},
    {id:'RJ11',caseCount:1,criterion:'引證比本案更下位、更具體',
     triggers:['上位','下位','更廣','僅限於'],
     snippet:'引證1較本案發明下位，已揭露本案上位之技術特徵。'},
    {id:'RJ12',caseCount:3,criterion:'以補充文獻證明通常知識，而非新增核駁引證',
     triggers:['未引用','新引證','未舉證','無證據','慣常知識','通常知識'],
     snippet:'所引文獻僅為證明此屬於本領域技術人員所遵循的習慣做法，並非新增之核駁引證，原核駁基礎不變。'},
    {id:'RJ13',caseCount:2,criterion:'主張的功效與區別特徵沒有直接因果，或僅以後見之明反駁',
     triggers:['後見之明','事後','功效','效果','優點'],
     snippet:'申請人所主張之功效與其區別技術特徵並無直接關係；以「後見之明」作為反駁理由，並不足以推翻原審查意見。'}
  ];
  // 核准反例：申復成立時的共同特徵。命中時提醒審查官先排除核准可能。
  const GUARDS=[
    {id:'AP01',message:'區別特徵是具體結構或訊號處理機制，且申復說明了與之直接相關的技術功效（核准反例常見）',
     rebuttalAny:['提高','減少','加快','精度','準確','可靠性','良率'],causalAny:['從而','藉此','使得','因此','以便']},
    {id:'AP02',message:'請求項已修正加入多條件判斷流程（門檻、條件分支），不是單純參數調整',
     claimMinHits:2,claimAny:['門檻','閾值','當','判斷是否','若','超過','未超過']},
    {id:'AP03',message:'引證可能只揭露相似功能，但作用方式不同；請逐段確認引證是否真的揭露該作用',
     rebuttalAny:['作用方式','並未揭露改變','不代表','一致','並非根據']}
  ];
  const norm=s=>String(s??'').normalize('NFKC').toLowerCase();
  function hitsOf(text,terms){const t=norm(text);return terms.filter(x=>t.includes(norm(x)));}
  function assess(rebuttal,claim=''){
    const out=[];
    for(const c of CRITERIA){
      const hits=hitsOf(rebuttal,c.triggers);
      if(c.pattern){const m=String(rebuttal??'').normalize('NFKC').match(new RegExp(c.pattern,'g'));if(m)hits.push(...m.slice(0,3));}
      if(hits.length)out.push({id:c.id,criterion:c.criterion,hits:[...new Set(hits)],snippet:c.snippet,caseCount:c.caseCount});
    }
    out.sort((a,b)=>b.hits.length-a.hits.length||b.caseCount-a.caseCount);
    const guards=[];
    for(const g of GUARDS){
      if(g.claimAny){const h=hitsOf(claim,g.claimAny);if(h.length>=g.claimMinHits)guards.push({id:g.id,message:g.message,hits:h});continue;}
      const h=hitsOf(rebuttal,g.rebuttalAny);
      if(!h.length)continue;
      if(g.causalAny){const c=hitsOf(rebuttal,g.causalAny);if(!c.length)continue;h.push(...c);}
      guards.push({id:g.id,message:g.message,hits:h});
    }
    return {version:'0.1-candidate',matches:out,guards,affectsSimilarityScore:false};
  }
  return {version:'0.1-candidate',CRITERIA,GUARDS,assess};
});
