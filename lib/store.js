// 函式庫 store（紀錄）：我的分數、驗證紀錄、匯出。
// 更新會影響：不影響分數與排序。版本與相依關係見 lib/manifest.js。
// Keep v3.5 storage keys so existing verification/calibration data survives the v3.6 UI/parser upgrade.
const DB_KEY='pat_sim_v35_db';
const CALIB_KEY='pat_sim_v35_calibration';
const AUDIT_KEY='pat_sim_v35_audit';
const MIN_CALIB_SAMPLES=8;
function dbLoad(){try{const r=localStorage.getItem(DB_KEY);const d=r?JSON.parse(r):{cases:[]};if(!Array.isArray(d.cases))d.cases=[];if(!Array.isArray(d.rebuttals))d.rebuttals=[];return d;}catch{return{cases:[],rebuttals:[]};}}
// 所有紀錄寫入都經過 safeSet：空間滿了回傳 false 並提醒，不讓比對中斷。
// important＝審查官自己輸入的資料；空間滿時會用掉預留空間（STORE_RESERVE_KEY）再試一次。
const STORE_RESERVE_KEY='pat_sim_reserve',STORE_RESERVE_CHARS=150000,STORE_NEAR_CHARS=500000;
let _storeFull=false;
function safeSet(key,value,important=true){
  try{localStorage.setItem(key,value);_storeFull=false;return true;}
  catch(e){
    if(important){
      try{localStorage.removeItem(STORE_RESERVE_KEY);localStorage.setItem(key,value);_storeFull=true;renderStoreBar();return true;}catch(e2){}
    }
    _storeFull=true;renderStoreBar();return false;
  }
}
function ensureStoreReserve(){try{if(!localStorage.getItem(STORE_RESERVE_KEY))localStorage.setItem(STORE_RESERVE_KEY,'0'.repeat(STORE_RESERVE_CHARS));return true;}catch{return false;}}
// 各瀏覽器上限不同，所以直接試寫一塊來判斷是否快滿，不猜上限數字。
function storeNearFull(){const k='pat_sim_probe';try{localStorage.setItem(k,'0'.repeat(STORE_NEAR_CHARS));return false;}catch{return true;}finally{try{localStorage.removeItem(k);}catch{}}}
function dbSave(db,important=true){return safeSet(DB_KEY,JSON.stringify(db),important);}
function calibLoad(){try{return JSON.parse(localStorage.getItem(CALIB_KEY)||'null');}catch{return null;}}
function renderCalibInfo(){
  const el=document.getElementById('calibInfo');if(!el)return;
  const cs=dbLoad().cases||[],l=cs.filter(c=>c.label===0||c.label===1),m=calibLoad();
  el.innerHTML=`已標記樣本 <b>${l.length}</b> 筆<br>${m?`模式：Isotonic · ${m.n} samples`:'模式：Baseline raw score'}`;
}
function auditLoad(){try{return JSON.parse(localStorage.getItem(AUDIT_KEY)||'[]');}catch{return[];}}
function auditSave(a){const ok=safeSet(AUDIT_KEY,JSON.stringify(a.slice(-300)),false);renderStoreBar();return ok;}
function recordAudit(pid,claim,citation,r,mode='single'){
  const a=auditLoad();a.push({
    timestamp:new Date().toISOString(),id:pid,mode,
    scoring_version:SCORING_VERSION,calibration_version:calibLoad()?.version||'baseline',
    claim,citation,raw_score:r.raw_score,final_score:r.final_score,legacy_score:r.legacy_score,
    element_avg:r.element_avg,element_min:r.element_min,coverage:r.coverage,
    semantic_consistency:r.semantic_consistency,semantic_source:r.semantic_source,
    structure_score:r.structure_score,feature_vector:r.feature_vector,
    query_expansion_enabled:(document.getElementById('qeMode')?.value||'auto')!=='off',
    elements:r.elements,sims:r.sims,focused_citation:r.focused_citation||'',
    rule_scoring_version:RULE_SCORING_VERSION,prompt_policy:r.prompt_policy||null,v4_shadow:r.v4_shadow||null
  });auditSave(a);renderAudit();
}
function recordScreeningAudit(pid,claim,citation,r,format){
  const a=auditLoad();
  a.push({
    timestamp:new Date().toISOString(),id:pid,mode:'screening:'+format,
    scoring_version:SCORING_VERSION,claim,citation,
    screening_score:r.final_score,best_claim:r.best_claim,
    element_avg:r.element_avg,semantic:r.semantic,structure:r.structure,
    coverage:r.coverage,weakest:r.element_min,semantic_source:r.semantic_source,
    feature_vector:r.feature_vector,evidence:r.evidence_snippets
  });
  auditSave(a);renderAudit();
}
// ═══════════════════════════════════════
// 我的分數（score-log.js）：只記錄，不參與打分、排序或校準
// ═══════════════════════════════════════
let _msLastCase={claimHash:'',case_no:''};
const _msDirty=new Set();
function scoresLoad(){return ScoreLog.load(localStorage);}
function scoresSave(list){return safeSet(ScoreLog.KEY,JSON.stringify(list),true);}
function mountScoreForm(host,meta,onSaved){
  if(!host)return;
  _msDirty.delete(host.id);
  const old=scoresLoad().find(x=>x.id===meta.id),claimHash=CaseIdentity.fnv1a(CaseIdentity.normText(meta.claim));
  const v=old||{case_no:_msLastCase.claimHash===claimHash?_msLastCase.case_no:'',claim_no:meta.claim_no||'',citation_no:meta.citation_no||'',my_score:'',conclusion:'',role:'',note:''};
  const opts=(list,cur)=>'<option value="">（未選）</option>'+list.map(x=>`<option${x===cur?' selected':''}>${esc(x)}</option>`).join('');
  host.innerHTML=`<div class="ms-hd">我的分數　<span class="ms-state">系統 ${esc(meta.system_score)} 分</span></div>
    <label>我的分數（0–100）<input type="text" inputmode="decimal" data-f="my_score" value="${esc(v.my_score)}"></label>
    <label>結論<select data-f="conclusion">${opts(ScoreLog.CONCLUSIONS,v.conclusion)}</select></label>
    <label>引證角色<select data-f="role">${opts(ScoreLog.ROLES,v.role)}</select></label>
    <label>請求項<input type="text" data-f="claim_no" value="${esc(v.claim_no)}"></label>
    <label>申請案號<input type="text" data-f="case_no" value="${esc(v.case_no)}"></label>
    <label>引證公開號<input type="text" data-f="citation_no" value="${esc(v.citation_no)}"></label>
    <label class="ms-note">備註<input type="text" data-f="note" value="${esc(v.note)}"></label>
    <div class="ms-act"><button type="button" class="btn-vfy sep">儲存我的分數</button><span class="ms-state" data-state aria-live="polite">${old?'已存過 '+esc(old.my_score)+' 分，可直接修改':'只存在這個瀏覽器'}</span></div>`;
  host.hidden=false;
  const f=k=>host.querySelector(`[data-f="${k}"]`),state=host.querySelector('[data-state]');
  let picked=!!v.conclusion;
  const say=(t,c='')=>{state.textContent=t;state.className='ms-state '+c;};
  host.oninput=e=>{
    _msDirty.add(host.id);
    if(e.target===f('conclusion'))picked=!!e.target.value;
    if(e.target===f('my_score')&&!picked)f('conclusion').value=ScoreLog.suggestConclusion(ScoreLog.parseScore(e.target.value));
    say('尚未儲存');
  };
  const save=()=>{
    const get=k=>f(k).value;
    if(ScoreLog.parseScore(get('my_score'))==null){say('請填 0 到 100 的數字','bad');f('my_score').focus();return;}
    const rec=ScoreLog.normalize({id:meta.id,at:new Date().toISOString(),system_score:meta.system_score,mode:meta.mode,scoring_version:SCORING_VERSION,
      my_score:get('my_score'),conclusion:get('conclusion'),role:get('role'),claim_no:get('claim_no'),case_no:get('case_no'),citation_no:get('citation_no'),note:get('note')});
    if(!scoresSave(ScoreLog.upsert(scoresLoad(),rec))){say('瀏覽器空間已滿，沒有存進去。請先匯出，再清除稽核留痕','bad');return;}
    _msDirty.delete(host.id);_msLastCase={claimHash,case_no:rec.case_no};
    say(`已儲存 ${rec.my_score} 分`,'ok');renderScores();renderStoreBar();if(onSaved)onSaved(rec);
  };
  host.querySelector('button').onclick=save;
  host.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.tagName==='INPUT'){e.preventDefault();save();}};
}
// 審查結論分（conclusion-scale.js）：審查官點選結論後依區間給分。不影響相似度與排序，也不會替審查官填「我的分數」。
// 和下方表單的「結論」是同一個欄位，兩邊互相同步。
function mountConclusion(host,form){
  const pick=()=>form.querySelector('[data-f="conclusion"]');if(!host||!form||!pick())return;
  host.innerHTML=`<div class="cx-hd">審查結論分　<span class="ms-state">這篇引證對請求項的審查結論是哪一種？</span></div>
    <div class="cx-opts" role="group" aria-label="審查結論">${ConclusionScale.LEVELS.map(l=>`<button type="button" data-c="${esc(l.conclusion)}">${esc(l.label)}</button>`).join('')}</div>
    <div class="cx-out" aria-live="polite"></div>
    <div class="cx-note">依您的給分區間取中間值，不影響相似度和排序，也不會填入「我的分數」。再按一次可取消。</div>`;
  const draw=()=>{
    const cur=pick().value,l=ConclusionScale.of(cur);
    host.querySelectorAll('[data-c]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.c===cur)));
    host.querySelector('.cx-out').innerHTML=l?`<b>${l.score}</b><span>區間 ${l.min}–${l.max}</span>`:'<b>—</b><span>尚未點選</span>';
  };
  host.querySelector('.cx-opts').onclick=e=>{
    const b=e.target.closest('[data-c]');if(!b)return;
    const sel=pick();sel.value=b.dataset.c===sel.value?'':b.dataset.c;
    sel.dispatchEvent(new Event('input',{bubbles:true}));
  };
  // 每次比對都會重建表單內容，先移除舊的同步，避免重複
  if(form._cxDraw)form.removeEventListener('input',form._cxDraw);
  form._cxDraw=draw;form.addEventListener('input',draw);
  host.hidden=false;draw();
}
function mountBatchScoreForms(results,claim){
  [..._msDirty].filter(k=>k.startsWith('msBatch')).forEach(k=>_msDirty.delete(k));
  document.querySelectorAll('#mRows .b-row').forEach((row,i)=>{
    const r=results[i];if(!r)return;
    const id='批次#'+CaseIdentity.pairHash(claim,r.citation_text);
    const badge=document.createElement('span');badge.className='ms-mine';row.querySelector('.b-id').appendChild(badge);
    const show=x=>{badge.textContent=x?`我的 ${x.my_score}`:'';};
    show(scoresLoad().find(x=>x.id===id));
    const host=document.createElement('div');host.className='ms-form';host.id='msBatch'+i;host.hidden=true;const cx=document.createElement('div');cx.className='cx';cx.hidden=true;row.querySelector('.b-prev').prepend(cx,host);
    // 展開該列時才建立表單，並帶入同一請求項上一筆填過的案號
    row.addEventListener('toggle',()=>{if(row.open&&!host.innerHTML){mountScoreForm(host,{id,claim,citation_no:r.citation_id,claim_no:r.best_claim,system_score:r.final_score,mode:'batch'},show);mountConclusion(cx,host);}});
  });
}
function renderScores(){
  const list=scoresLoad(),tb=document.getElementById('scoreBody');if(!tb)return;
  document.getElementById('scorePanel').classList.toggle('vis',list.length>0||auditLoad().length>0||dbLoad().cases.length>0);
  if(!list.length){tb.innerHTML='<tr><td colspan="9" style="text-align:center;color:var(--dm);padding:12px">還沒有紀錄。比對後在結果下方填「我的分數」。</td></tr>';return;}
  tb.innerHTML=[...list].sort((a,b)=>b.at.localeCompare(a.at)).map(r=>{const c=ScoreLog.toRow(r);return `<tr title="${esc(r.note)}"><td>${esc(c[0])}</td><td>${esc(c[1])}</td><td>${esc(c[2])}</td><td>${esc(c[3])}</td><td>${esc(c[4])}</td><td style="color:var(--a2)">${esc(c[5])}</td><td>${c[6]>0?'+':''}${esc(c[6])}</td><td>${esc(c[7])}</td><td><button data-del="${esc(r.id)}" aria-label="刪除這筆" style="background:none;border:none;color:var(--dm);cursor:pointer">✕</button></td></tr>`;}).join('');
  tb.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{if(!confirm('確定刪除這筆我的分數？'))return;scoresSave(scoresLoad().filter(x=>x.id!==b.dataset.del));renderScores();});
}
function renderStoreBar(){
  const bar=document.getElementById('storeBar');if(!bar)return;
  const reserved=ensureStoreReserve(),near=storeNearFull(),full=_storeFull||!reserved;
  bar.classList.toggle('vis',near||full);bar.classList.toggle('full',full);
  document.getElementById('storeMsg').textContent=full?'瀏覽器空間已滿，新的比對紀錄可能存不進去。請先匯出，再清除稽核留痕。':'瀏覽器空間快滿了。請先匯出，再清除稽核留痕。';
  let n=0;for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k!==STORE_RESERVE_KEY)n+=k.length+(localStorage.getItem(k)||'').length;}
  const el=document.getElementById('storeInfo');if(el)el.textContent=`紀錄已用約 ${(n/1e6).toFixed(1)} 百萬字。只存在這個瀏覽器，手機和電腦不互通。`;
}
function downloadText(text,name,type){const u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);}
function exportAll(){
  const db=dbLoad(),scores=scoresLoad(),audit=auditLoad(),stamp=new Date().toISOString().slice(0,16).replace(/[-:]/g,'');
  downloadText(JSON.stringify({schema:'pat_sim_v38',scoring_version:SCORING_VERSION,exported_at:new Date().toISOString(),scores,passage_votes:claimChartVotes(),...db,audit}),`pat_sim_all_${stamp}.json`,'application/json');
  toast(`已匯出：我的分數 ${scores.length} 筆、驗證 ${db.cases.length} 筆、稽核 ${audit.length} 筆`);
}
function exportScoresCSV(){const l=scoresLoad();if(!l.length){toast('還沒有我的分數',true);return;}downloadText(ScoreLog.toCSV(l),'審查打分紀錄_'+new Date().toISOString().slice(0,10)+'.csv','text/csv;charset=utf-8');toast(`已匯出 ${l.length} 筆`);}
function copyScores(){const l=scoresLoad();if(!l.length){toast('還沒有我的分數',true);return;}navigator.clipboard.writeText(ScoreLog.toTSV(l)).then(()=>toast(`已複製 ${l.length} 筆，到試算表 A 欄的空白列貼上`)).catch(()=>toast('無法複製，請改用分數表 CSV',true));}
// ═══════════════════════════════════════
// v3.6 VERIFICATION DB + AUDIT TRAIL · backward-compatible storage
// ═══════════════════════════════════════
function autoSave(pid,r){
  const db=dbLoad(),claim=document.getElementById('claimTxt').value.trim(),cit=document.getElementById('citTxt').value.trim();
  const entry={id:pid,pair_hash:CaseIdentity.pairHash(claim,cit),claim,citation:cit,label:null,reviewer_label:null,raw_score:r.raw_score,calibrated_score:r.final_score,legacy_score:r.legacy_score,prompt_policy:r.prompt_policy||null,elem_min:r.element_min,element_avg:r.element_avg,structure_score:r.structure_score,coverage:r.coverage,semantic:r.semantic_consistency,feature_vector:r.feature_vector,sims:r.sims,scoring_version:SCORING_VERSION,rule_scoring_version:RULE_SCORING_VERSION,v4_shadow:r.v4_shadow||null,detected_at:new Date().toISOString()};
  const i=db.cases.findIndex(c=>c.id===pid);if(i>=0){const old=db.cases[i],same=old.pair_hash===entry.pair_hash;db.cases[i]={...entry,label:same?old.label:null,reviewer_label:same?old.reviewer_label:null,verified_at:same?old.verified_at:undefined};}else db.cases.push(entry);dbSave(db,false);renderDB();renderCalibInfo();
}
function doVerify(label){
  if(!_lastR){toast('請先執行比對',true);return;}const pid=CaseIdentity.pairId(document.getElementById('claimTxt').value.trim(),document.getElementById('citTxt').value.trim());if(pid!==_lastPairId){toast('請求項或引證已改變，請重新比對後再標記',true);return;}const db=dbLoad();let i=db.cases.findIndex(c=>c.id===pid);
  const base={id:pid,pair_hash:CaseIdentity.pairHash(document.getElementById('claimTxt').value.trim(),document.getElementById('citTxt').value.trim()),claim:document.getElementById('claimTxt').value.trim(),citation:document.getElementById('citTxt').value.trim(),raw_score:_lastR.raw_score,calibrated_score:_lastR.final_score,legacy_score:_lastR.legacy_score,prompt_policy:_lastR.prompt_policy||null,elem_min:_lastR.element_min,element_avg:_lastR.element_avg,structure_score:_lastR.structure_score,coverage:_lastR.coverage,semantic:_lastR.semantic_consistency,feature_vector:_lastR.feature_vector,sims:_lastR.sims,scoring_version:SCORING_VERSION,rule_scoring_version:RULE_SCORING_VERSION,v4_shadow:_lastR.v4_shadow||null};
  const entry={...(i>=0?db.cases[i]:base),...base,label,reviewer_label:label===1?'highly_relevant':'low_relevance',verified_at:new Date().toISOString()};if(i>=0)db.cases[i]=entry;else db.cases.push(entry);if(!dbSave(db)){toast('瀏覽器空間已滿，這筆沒有存進去。請先匯出，再清除稽核留痕',true);return;}try{refitCalib(false);}catch(e){console.warn('calibration',e);}renderDB();renderCalibInfo();
  const vb=document.getElementById('vfyBadge');vb.className='vfy-badge '+(label===1?'sep':'non');vb.textContent=label===1?'✅ 相關':'❌ 不相關';toast(`已記錄：${label===1?'相關引證':'不相關'}`);
}
function renderDB(){
  const cs=dbLoad().cases||[];document.getElementById('dbTot').textContent=cs.length;document.getElementById('dbSep').textContent=cs.filter(c=>c.label===1).length;document.getElementById('dbNon').textContent=cs.filter(c=>c.label===0).length;document.getElementById('dbPnd').textContent=cs.filter(c=>c.label!==0&&c.label!==1).length;
  const tb=document.getElementById('dbBody');if(!cs.length){tb.innerHTML='<tr><td colspan="7" style="text-align:center;color:var(--dm);padding:12px;font-family:var(--mono);font-size:9px;">尚無紀錄</td></tr>';return;}
  tb.innerHTML=[...cs].reverse().map((r,i)=>{const lbl=r.label===1?'<span style="color:var(--a2);font-weight:700">相關</span>':r.label===0?'<span style="color:var(--a4);font-weight:700">不相關</span>':'<span style="color:var(--dm)">待驗</span>',dt=(r.verified_at||r.detected_at||'').slice(0,10);return `<tr><td style="color:var(--a1)">${esc(r.id)}${r.pair_hash?'':' <span style="color:var(--a3)" title="舊版身分，可能混到其他請求項的標籤">舊</span>'}</td><td>${r.raw_score??'—'}</td><td>${r.calibrated_score??'—'}</td><td>${r.elem_min!=null?r.elem_min+'%':'—'}</td><td>${lbl}</td><td style="color:var(--dm)">${dt}</td><td><button onclick="delCase(${cs.length-1-i})" style="background:none;border:none;color:var(--dm);cursor:pointer">✕</button></td></tr>`;}).join('');
}
function delCase(i){const db=dbLoad();db.cases.splice(i,1);dbSave(db);refitCalib(false);renderDB();renderCalibInfo();}
function exportDB(){const db=dbLoad(),b=new Blob([JSON.stringify({schema:'pat_sim_v38',scoring_version:SCORING_VERSION,...db},null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='pat_sim_v38_'+new Date().toISOString().slice(0,10)+'.json';a.click();toast(`已匯出 ${db.cases.length} 筆`);}
function importDB(e){const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=ev=>{try{const d=JSON.parse(ev.target.result),cs=d.cases||(Array.isArray(d)?d:[]),db=dbLoad();let a=0,u=0;for(const c of cs){const i=db.cases.findIndex(x=>x.id===c.id);if(i>=0){db.cases[i]=c;u++;}else{db.cases.push(c);a++;}}if(Array.isArray(d.rebuttals))for(const rb of d.rebuttals){if(!db.rebuttals.some(x=>x.id===rb.id))db.rebuttals.push(rb);}if(!dbSave(db)){toast('瀏覽器空間不足，沒有載入',true);return;}const ms=ScoreLog.merge(scoresLoad(),d.scores);if(ms.added||ms.updated){if(!scoresSave(ms.list)){toast('瀏覽器空間不足，「我的分數」沒有載入',true);return;}}if(Array.isArray(d.passage_votes)&&d.passage_votes.length)loadClaimChart().then(()=>ClaimChartUI.importVotes(d.passage_votes)).catch(()=>{});refitCalib(false);renderDB();renderCalibInfo();renderScores();toast(`新增${a}，更新${u}`+(ms.added||ms.updated?`；我的分數新增${ms.added}，更新${ms.updated}`:''));}catch{toast('JSON 格式錯誤',true);}};r.readAsText(f);e.target.value='';}
function clearDB(){if(!confirm('確定清除所有驗證紀錄與校準模型？'))return;localStorage.removeItem(DB_KEY);localStorage.removeItem(CALIB_KEY);_storeFull=false;renderDB();renderCalibInfo();renderStoreBar();toast('已清除驗證庫');}
function renderAudit(){const rows=auditLoad(),tb=document.getElementById('auditBody');if(!tb)return;if(!rows.length){tb.innerHTML='<tr><td colspan="7" style="text-align:center;color:var(--dm);padding:12px;font-family:var(--mono);font-size:9px;">尚無稽核紀錄</td></tr>';return;}tb.innerHTML=[...rows].reverse().slice(0,120).map(r=>`<tr><td>${r.timestamp.slice(0,19).replace('T',' ')}</td><td style="color:var(--a1)">${esc(r.id)}</td><td>${esc(r.scoring_version)}</td><td>${r.raw_score}</td><td>${r.final_score}</td><td>${r.element_min}%</td><td>${r.mode}</td></tr>`).join('');}
function exportAudit(){const a=auditLoad(),b=new Blob([JSON.stringify(a,null,2)],{type:'application/json'}),x=document.createElement('a');x.href=URL.createObjectURL(b);x.download='pat_sim_v36_audit_'+new Date().toISOString().slice(0,10)+'.json';x.click();}
function clearAudit(){if(!confirm('確定清除 Audit Trail（稽核留痕）？清除前請先匯出。我的分數與驗證紀錄會保留。'))return;localStorage.removeItem(AUDIT_KEY);_storeFull=false;renderAudit();renderStoreBar();toast('Audit Trail 已清除');}
