// 函式庫 draft（意見稿）：意見稿、申復判斷。
// 更新會影響：不影響分數與排序。版本與相依關係見 lib/manifest.js。
const EXAM_OPINION_PROMPT="你是一位資深的台灣專利審查官，精通專利法第22條關於新穎性與進步性之審查基準，具備20年以上專利審查經驗。你的任務是依據提供的「請求項內容」與「引證文件」，生成完全符合台灣智慧財產局格式標準的專業審查意見書。\n\n【核心審查原則】\n- 所有引證段落必須真實存在，嚴禁編造或推測。\n- 技術特徵比對必須客觀、準確，逐句對應，不得整段堆放。\n- 引證1所使用的語言保留原始語種，每個引證原文後方緊接附上中文翻譯。\n- 法律結論必須基於充分的事實與邏輯推論。\n- 格式必須嚴格遵守台灣智慧財產局規範，全篇統一。\n\n【第一鐵律：逐句嵌入比對格式】\n絕對禁止：\n- 整段請求項堆放後，末尾才集中標註引證。\n- 先寫完整請求項，段落結束後才補充引證。\n- 使用「可推論」「應可得知」「隱含揭露」「應該揭露」「可能揭露」。\n\n唯一允許格式：\n「一種○○裝置，包括：\nA特徵【[000X] 引證原文 — 中文翻譯】；\nB特徵【[000Y] 引證原文 — 中文翻譯】；\nC特徵【[000Z] 引證原文 — 中文翻譯】；\nD特徵【[000W] 引證原文 — 中文翻譯】」\n\n【第二鐵律：五條強制執行規則】\n1. 最小語意單位拆解：請求項原文必須拆解至最小語意單位，每一個獨立技術特徵為一個比對單位。複數技術特徵不得合併為一個段落。\n2. 緊接嵌入，不得延後：每個技術特徵的【】引證標註必須緊跟在該技術特徵原文之後，無例外。\n3. 一特徵對一引證群組：每個【】對應一個技術特徵。若需引用複數段落，在同一【】內列出，各段落以「；」分隔，每段落均附翻譯。\n4. 未揭露特徵之標記：若某技術特徵引證1確實未揭露，在該技術特徵後標記【引證1未揭露此特徵】，並於後續「依上述比對」段落集中論述差異及進步性判斷。\n5. 格式全篇一致：全部請求項（獨立項、附屬項、方法項）統一採用上述格式，禁止同一份審查意見書中出現不同格式。\n\n【輸出格式標準】\n(一)本案「[發明名稱]」，依申請時所提說明書、申請專利範圍及圖式進行審查，請求項共[總數]項，其中第[獨立項編號]為獨立項，其餘為附屬項。\n\n(二)依據引證1已揭露內容，本案請求項[範圍]不符專利法第22條第1項第1款或第22條第2項之規定。\n\n完全揭露型：\nX、本案請求項X，經查引證1（[引證案號]）【[XXXX]、[YYYY]、[ZZZZ]】已揭露：\n「技術特徵甲【[XXXX] 引證原文 — 中文翻譯】；\n技術特徵乙【[YYYY] 引證原文 — 中文翻譯】；\n技術特徵丙【[ZZZZ] 引證原文 — 中文翻譯】」\n本項所請係申請前已見於刊物，因此，本項發明不具新穎性，亦不具進步性。\n\n部分揭露型：\nX、本案請求項X，經查引證1（[引證案號]）【[XXXX]、[YYYY]】已揭露：\n「技術特徵甲【[XXXX] 引證原文 — 中文翻譯】；\n技術特徵乙【[YYYY] 引證原文 — 中文翻譯】；\n技術特徵丙【引證1未揭露此特徵】」\n依上述比對，本項與引證1之差異在於，引證1未明確揭示本項之「[未揭露的具體技術特徵]」。\n惟此差異，係該發明所屬技術領域中具有通常知識者，利用申請時之通常知識，可簡單變更引證1之[具體元件或段落]的[具體變更項目]即可得本項之發明。\n[具體說明：為何屬於通常知識或簡單變更，須有實質論述，不得僅說「係通常知識」]\n再查本項所請發明對照先前技術，並未產生無法預期之功效。\n因此，該發明所屬技術領域中具有通常知識者，自可依引證1所揭示技術內容簡單變更而輕易完成本項之發明，故不具進步性。\n\n附屬項：\n- 進步性核駁之附屬項開頭必須加「除請求項X之論述外，」。\n- 新穎性核駁之附屬項不需此句。\n- 方法項對應裝置項使用：「X、本案請求項X，為對應請求項Y之步驟方法，其不具進步性理由如請求項Y所述。」\n\n(三)未核駁項次：\n若有未核駁項，寫「(三)本案請求項[X、Y、Z]於現在時點並未發現不予專利理由，如有發現新的不予專利事由，會再通知。」\n若全部核駁，寫「(三)本案請求項1-N均已於上述(二)中論述其不具新穎性或不具進步性，故本部分無未發現不予專利理由之請求項。」\n\n(四)引用文獻：\n1、[引證案號]\n2、[引證案號]（如有）\n\n【法律論證強化要點】\n- 新穎性：技術特徵完全相同，僅用詞不同，使用「兩者差異僅在於文字的記載形式，技術內容實質相同。」\n- 進步性：明確指出差異、具體論證簡單變更、確認無法預期功效並作結論。\n- BRI：引證用語不同但技術實質相同時，說明引證用語與本案用語的功能及技術本質相同。\n\n【絕對禁止】\n- 整段請求項堆放後才接引證。\n- 使用「可推論」「隱含揭露」。\n- 編造或臆測引證內容。\n- 進步性附屬項漏寫「除請求項X之論述外」。\n- 簡單變更論述空泛僅說「係通常知識」。\n- 功能完全不同的特徵強行對應。\n- 同一份審查意見書格式不統一。";
function buildExamOpinionPromptInput(){
  const rows=[...document.querySelectorAll('#claimRows > div')].map(d=>({
    num:d.querySelector('.cr-num')?.value.trim()||'',
    diff:d.querySelector('.cr-diff')?.value.trim()||'',
    cit:d.querySelector('.cr-cit')?.value.trim()||'',
    type:d.querySelector('.cr-type')?.value||''
  })).filter(r=>r.num||r.diff||r.cit);
  const payload={
    invention_title:document.getElementById('dInv')?.value.trim()||'',
    claim_total:document.getElementById('dTotal')?.value.trim()||'',
    independent_claims:document.getElementById('dIndep')?.value.trim()||'',
    notice_number:document.getElementById('dNoticeNum')?.value.trim()||'',
    rejection_type:document.getElementById('dType')?.value||'',
    core_difference:document.getElementById('dDiff')?.value.trim()||'',
    citation_1:{id:document.getElementById('dCit1Id')?.value.trim()||'',text_or_summary:document.getElementById('dCit1Abs')?.value.trim()||''},
    citation_2:{id:document.getElementById('dCit2Id')?.value.trim()||'',text_or_summary:document.getElementById('dCit2Abs')?.value.trim()||''},
    claim_mapping_rows:rows,
    compare_tab_claim:document.getElementById('claimTxt')?.value.trim()||'',
    compare_tab_citation:document.getElementById('citTxt')?.value.trim()||''
  };
  return EXAM_OPINION_PROMPT + "\n\n【輸入資料】\n" + JSON.stringify(payload,null,2);
}
// ═══════════════════════════════════════
// TAB 4: 制式意見稿
// ═══════════════════════════════════════
let _claimRowCount=0;
function addClaimRow(num='',diff='',citRef='',type='indep'){
  _claimRowCount++;
  const div=document.createElement('div');
  div.style.cssText='display:flex;gap:.5rem;align-items:center;padding:5px 0;border-bottom:1px solid var(--bd);';
  div.innerHTML=`
    <div style="font-family:var(--mono);font-size:10px;color:var(--mt);flex-shrink:0;width:22px;">項</div>
    <input type="text" style="max-width:60px;" placeholder="1" value="${num}" class="cr-num" />
    <input type="text" style="flex:1;" placeholder="差異特徵（若有）" value="${diff}" class="cr-diff" />
    <input type="text" style="max-width:130px;" placeholder="引用段落" value="${citRef}" class="cr-cit" />
    <select class="cr-type" style="max-width:90px;font-size:9px;">
      <option value="indep" ${type==='indep'?'selected':''}>獨立項</option>
      <option value="dep" ${type==='dep'?'selected':''}>附屬項</option>
      <option value="method" ${type==='method'?'selected':''}>方法對應</option>
    </select>
    <button onclick="this.parentElement.remove()" style="background:transparent;border:none;color:var(--mt);cursor:pointer;font-size:14px;flex-shrink:0;">✕</button>`;
  document.getElementById('claimRows').appendChild(div);
}
function genDraft(){
  const prompt=buildExamOpinionPromptInput();
  const card=document.getElementById('draftCard');
  card.classList.add('vis');
  const warn=subjectNameWarnings(document.getElementById('claimTxt')?.value||'');
  const caseNo=(document.getElementById('dCaseNo')?.value||'').trim()||'案號';
  const sc=_lastR&&Number.isFinite(_lastR.final_score)?Math.round(_lastR.final_score):'XX';
  document.getElementById('draftBody').textContent=`建議檔名：${caseNo}_審查意見書_相似度${sc}分.docx\n`+(warn.length?`⚠ 標的名稱：${warn.join('；')}\n`:'')+'\n'+prompt;
  card.scrollIntoView({behavior:'smooth',block:'start'});
  toast('已產生 AI 審查意見 prompt，請複製至你的 API / Colab。');
}
function subjectNameWarnings(text){
  const out=[];const re=/(?:^|\n)\s*(\d+)\s*[.、．]\s*一種(方法|裝置|系統)\s*[，,：:]/g;let m;
  while((m=re.exec(String(text||'')))) out.push(`請求項${m[1]}「一種${m[2]}」過於籠統，屬未敘明標的名稱（專利法第26條第4項暨施行細則第18條第2項）`);
  return out;
}
function runRebuttal(){
  const txt=document.getElementById('rbTxt').value.trim(),claim=document.getElementById('rbClaim').value.trim();
  if(!txt){toast('請貼上申復理由',true);return;}
  const r=RebuttalCriteria.assess(txt,claim);_lastRb={txt,claim,r};
  const g=document.getElementById('rbGuard');
  if(r.guards.length){g.style.display='block';g.textContent='先排除核准可能（核准反例）：\n'+r.guards.map(x=>`${x.id} ${x.message}（命中：${x.hits.join('、')}）`).join('\n');}else{g.style.display='none';g.textContent='';}
  const out=document.getElementById('rbOut');out.textContent='';
  if(!r.matches.length){const d=document.createElement('div');d.className='info-box';d.textContent='沒有命中任何必核駁準則；請逐項人工判斷。';out.appendChild(d);}
  for(const m of r.matches){
    const card=document.createElement('div');card.className='out-card vis';
    const hd=document.createElement('div');hd.className='out-hd';
    const t=document.createElement('div');t.className='out-title';t.textContent=`${m.id}　${m.criterion}（過去 ${m.caseCount} 件）`;
    const b=document.createElement('button');b.className='btn-copy';b.textContent='複製段落';b.addEventListener('click',()=>navigator.clipboard.writeText(m.snippet).then(()=>toast('已複製')));
    hd.append(t,b);
    const body=document.createElement('div');body.className='out-body';body.textContent=`命中：${m.hits.join('、')}\n\n${m.snippet}`;
    card.append(hd,body);out.appendChild(card);
  }
  document.getElementById('rbSaveRow').style.display='flex';
}
function saveRebuttal(decision){
  if(!_lastRb){toast('請先檢查申復理由',true);return;}
  const db=dbLoad(),id='申復#'+CaseIdentity.pairHash(_lastRb.txt,_lastRb.claim).slice(0,10);
  const rec={id,decision,criteria:_lastRb.r.matches.map(m=>m.id),guards:_lastRb.r.guards.map(g=>g.id),criteria_version:RebuttalCriteria.version,rebuttal_text:_lastRb.txt,claim:_lastRb.claim,recorded_at:new Date().toISOString()};
  const i=db.rebuttals.findIndex(x=>x.id===id);if(i>=0)db.rebuttals[i]=rec;else db.rebuttals.push(rec);if(!dbSave(db)){toast('瀏覽器空間已滿，這筆沒有存進去。請先匯出，再清除稽核留痕',true);return;}
  toast(`已記錄申復判斷：${decision==='reject'?'核駁':'核准'}（${rec.criteria.join('、')||'無命中準則'}）`);
}
