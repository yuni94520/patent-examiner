// 函式庫 page（結果頁）：單篇與批量的流程和顯示。
// 更新會影響：不影響分數與排序。版本與相依關係見 lib/manifest.js。
let _lastR=null,_hist=[];
// 只在主分數區右下角寫加分；算不出來就留白
async function showSimpleChange(host,claim,citation,known,baseScore){
  if(!host||!_simpleChange)return;
  const run=++_scRun;host.textContent='';
  try{
    const sc=await _simpleChange.analyze(claim,citation,known,{baseScore,pause:()=>sleep(0)});
    if(run===_scRun)host.textContent=`簡單變更 +${sc.bonus}`;
  }catch(e){console.warn('simple change',e);}
}
async function runCompare(){
  const claim=normalizeClaimInput(document.getElementById('claimTxt').value.trim()),citRaw=document.getElementById('citTxt').value.trim(),cit=joinSpacedCjk(citRaw);
  if(!claim||!cit){toast('請填入請求項與引證內容',true);return;}
  const pid=CaseIdentity.pairId(claim,citRaw),cl='獨立項';
  await builtinLexiconReady();activateUserLexicon([claim,cit]);
  const btn=document.getElementById('runBtn');btn.disabled=true;showLoad(true);step('拆解 Claim elements...',25);await sleep(40);
  step('Semantic evidence retrieval + rerank...',55);await sleep(40);const _t0=performance.now();let r;try{r=await evaluatePair(claim,cit);}catch(e){console.warn(e);showLoad(false);btn.disabled=false;toast('比對中斷：'+e.message,true);return;}const _ms=Math.round(performance.now()-_t0);
  step('Multi-feature raw model + scalar isotonic...',90);await sleep(40);await hudHold();showLoad(false);btn.disabled=false;_lastR=r;_lastPairId=pid;
  try{const summary=buildClaimSummary(claim);r.claim_summary=summary;r.summary_vector=(await summaryVectorScores(summary,[cit]))[0];}catch(e){console.warn('summary vector',e);}
  renderScoreV35(r,pid,cl);renderSXU(r);renderScoreReasons(r);
  if(r.examiner_scale)document.getElementById('tierLine').textContent+=` · 審查官尺度 ${r.examiner_scale.score}（${r.examiner_scale.label}）`;
  document.getElementById('tierLine').textContent+=` · 計算 ${_ms} ms · 語意比對：${r.semantic_source&&r.semantic_source!=='fallback'?'模型':'規則（未呼叫模型）'}`;
  autoSave(pid,r);recordAudit(pid,claim,cit,r,'single');
  showSimpleChange(document.getElementById('scAdd'),claim,cit,r.elements,r.final_score);
  mountScoreForm(document.getElementById('msSingle'),{id:pid,claim,citation_no:'',claim_no:'',system_score:r.final_score,mode:'single'});
  mountConclusion(document.getElementById('cxSingle'),document.getElementById('msSingle'));
  _hist.unshift({pid,score:r.final_score,tier:r.tier});if(_hist.length>20)_hist.pop();renderHist();
}
function renderScoreReasons(r){
  const box=document.getElementById('scoreReasons');if(box)box.innerHTML='<div class="rs-title">分數原因</div>'+renderReasonsHtml(buildScoreReasons(r));
  const ex=document.getElementById('examChip');
  if(ex){if(r.examiner_scale){ex.style.display='';ex.innerHTML=`<b>${r.examiner_scale.score}</b>審查官尺度 · ${esc(r.examiner_scale.label)}`;}else ex.style.display='none';}
  const sb=document.getElementById('claimSummaryBox');
  if(sb)sb.innerHTML=r.claim_summary?`<div class="rs-title">請求項摘要（用於向量比對）</div>${esc(r.claim_summary.zh)}${r.claim_summary.other_independents.length?'<br><span style="color:var(--mt)">其他獨立項：'+esc(r.claim_summary.other_independents.join('；'))+'</span>':''}`:'';
}
function renderScoreV35(r,pid,cl){
  document.getElementById('scoreCard').classList.add('vis');const big=document.getElementById('scoreBig');big.textContent=r.final_score;big.className='score-big '+r.tier;countUp(big,r.final_score);
  const chip=document.getElementById('tierChip'),labels={H:'高度相似 (HIGH)',M:'中度相似 (MID)',L:'低度相似 (LOW)'};chip.textContent=labels[r.tier];chip.className='tier-chip '+r.tier;
  const shadowLine=r.v4_shadow?` · obviousness candidate ${r.v4_shadow.obviousness_final_score}`:'';
  document.getElementById('tierLine').textContent=`Prompt-aligned ${r.semantic_source} · base ${r.raw_score} · final ${r.final_score} · legacy ${r.legacy_score}${shadowLine}`;document.getElementById('rPid').textContent=pid+' · '+cl;document.getElementById('rCit').textContent='引證內容';
  document.getElementById('ovElemAvg').textContent=r.element_avg+'%';document.getElementById('ovElemMin').textContent=r.element_min+'%';document.getElementById('ovCoverage').textContent=r.coverage+'%';document.getElementById('ovSemantic').textContent=r.semantic_consistency+'%';document.getElementById('ovStruct').textContent=r.structure_score;document.getElementById('ovFinal').textContent=r.final_score;
  document.getElementById('ovElemMin').style.color=r.element_min<40?'var(--a4)':r.element_min<60?'var(--a3)':'var(--a2)';
  document.getElementById('ovExplain').textContent=`Prompt-Aligned Direct Screening
Direct Similarity = ${r.final_score}
Base Score = ${r.raw_score}
Legacy v3.10 Score = ${r.legacy_score}
Element Average = ${r.element_avg}%
Weakest Element = ${r.element_min}%
Coverage = ${r.coverage}%
Process Completeness = ${r.process_score}% (要件在引證中找得到的比例)
8D Structure (legacy, audit only) = ${r.structure_process_score??'-'}%
Semantic Consistency = ${r.semantic_consistency}% (${r.semantic_source})
Element evidence = 判例訓練模型 （伺服器計算；繁簡/兩岸用語正規化＋判例詞庫）
Examiner scale = ${r.examiner_scale?r.examiner_scale.score+' · '+r.examiner_scale.label+'（'+r.examiner_scale.band+'；缺失要件 '+r.examiner_scale.missing+'）':'-'}
Hard cap = ${r.prompt_policy?.hard_cap??100}
Penalty = ${r.prompt_policy?.penalty_total??0}
Below 70 = summary-only; 70-84 = medium; 85+ = high.
Scoring version = ${SCORING_VERSION}`;
  if(r.v4_shadow){
    const ruleIds=r.v4_shadow.triggered_rules.map(x=>x.id).join(', ')||'無';
    document.getElementById('ovExplain').textContent+=`\n\nV4 STATIC RULE AUDIT\nDirect rule score = ${r.v4_shadow.direct_final_score}\nObviousness candidate = ${r.v4_shadow.obviousness_final_score}\nInference-only gaps = ${r.v4_shadow.inference_only_gap_count}\nCombination gate = ${r.v4_shadow.combination_gate}\nTriggered rules = ${ruleIds}\nArticle 26 flags = ${r.v4_shadow.article26_flags.length}\nRule version = ${r.v4_shadow.version}`;
  }
  const gb=document.getElementById('gateBox');if(r.gate){gb.textContent='⚠ '+r.gate;gb.classList.add('vis');}else gb.classList.remove('vis');
  const desc=document.getElementById('tierDescBox'),descs={H:'技術相關度高；仍請檢查 Weakest Element 與 Missing Limitation，再進行人工 claim chart。',M:'具實質相關性；建議依 element evidence 與 coverage 決定是否進一步閱讀全文。',L:'目前技術相關度較低，但仍應人工確認 evidence passage。'};desc.textContent=descs[r.tier];desc.className='tier-desc-box '+r.tier;
  const warn=document.getElementById('elemWarningChip');warn.innerHTML=r.element_min<40?'<span class="elem-warning">⚠ 最弱元件 &lt;40%</span>':r.element_min<60?'<span class="elem-warning">△ 最弱元件偏低</span>':'<span class="elem-ok">✓ 元件覆蓋穩定</span>';
  document.getElementById('elemRows').innerHTML=r.elements.map(e=>{
    const pct=Math.round(e.prompt_score??e.score*100),c=pct>=70?'#34d399':pct>=45?'#f5a623':'#f87171';
    const more=(e.top3||[]).slice(1).map((x,i)=>`Top ${i+2} ${Math.round(x.score*100)}% | sem ${Math.round((x.semantic||0)*100)} | lex ${Math.round((x.lexical||0)*100)} | concept ${Math.round((x.concept||0)*100)} | sparse ${Math.round((x.sparse||0)*100)} · ${x.text}`).join('\n');
    return `<div class="elem-row-v35"><div class="elem-top-v35"><div class="elem-idx">${e.index}</div><div class="elem-text" title="${esc(e.text)}">${esc(e.text)}</div><div class="elem-bar-bg"><div class="elem-bar-fill" style="width:${pct}%;background:${c}"></div></div><div class="elem-pct" style="color:${c}">${pct}%</div></div><div class="ev-sent" title="${esc((e.evidence||'')+(more?'\n\n'+more:''))}">${esc(e.evidence)}</div></div>`;
  }).join('');
  document.getElementById('dimRows').innerHTML=ATTRS.map((a,i)=>{const p=Math.round(r.sims[i]*100),c=p>=60?'#34d399':p>=35?'#f5a623':'#f87171';return `<div class="dim-row"><div class="dim-name">${a.name}</div><div class="dim-w"></div><div class="dim-bg"><div class="dim-fill" style="width:${p}%;background:${c}"></div></div><div class="dim-pct" style="color:${c}">${p}%</div><div class="dim-ctr"></div></div>`;}).join('');
  document.getElementById('vfyRow').classList.add('vis');const vb=document.getElementById('vfyBadge');vb.className='vfy-badge';vb.textContent='';const ex=(dbLoad().cases||[]).find(c=>c.id===pid);if(ex&&(ex.label===0||ex.label===1)){vb.className='vfy-badge '+(ex.label===1?'sep':'non');vb.textContent=ex.label===1?'✅ 相關':'❌ 不相關';}
  document.getElementById('dbPanel').classList.add('vis');document.getElementById('auditPanel').classList.add('vis');
}
function showLayer(id,btn){document.querySelectorAll('.slayer-btn').forEach(b=>b.classList.remove('active'));document.querySelectorAll('.slayer-pane').forEach(p=>p.classList.remove('active'));btn.classList.add('active');document.getElementById('layer-'+id).classList.add('active');}
function clearAll(){document.getElementById('scoreCard').classList.remove('vis');['claimTxt','citTxt'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});_lastR=null;}
function renderHist(){const el=document.getElementById('histList');if(!_hist.length){el.innerHTML='<div class="hist-empty">尚無紀錄</div>';return;}const c={H:'var(--a4)',M:'var(--a3)',L:'var(--a2)'};el.innerHTML=_hist.map(h=>`<div class="hist-row"><div class="hist-sc" style="color:${c[h.tier]}">${h.score}</div><div class="hist-id">${esc(h.pid)}</div></div>`).join('');}
async function runMulti(){
  const claim=normalizeClaimInput(document.getElementById('mClaim').value.trim()),raw=document.getElementById('mCits').value.trim();
  if(!claim||!raw){toast('請填寫請求項與引證清單',true);return;}
  const parsed=parseBatchCitationsDetailed(raw),citations=parsed.citations;
  if(!citations.length){toast('未能解析有效引證',true);return;}
  const profiles=buildClaimProfiles(claim);
  updateBatchParseInfo();
  toast(`Prompt-aligned v4.1：${parsed.format} ${citations.length} 筆｜獨立項 ${profiles.map(p=>p.claim_number).join(', ')}`);
  await builtinLexiconReady();const texts=citations.map(c=>joinSpacedCjk(c.citation_text)); // 只供比對；紀錄與編號仍用原文
  activateUserLexicon([claim,...texts]);
  const btn=document.getElementById('mBtn');btn.disabled=true;showLoad(true);const out=[];
  try{
    const summary=buildClaimSummary(claim);
    step(`請求項摘要 → 與 ${citations.length} 篇引證批次比對向量`,5);await sleep(12);
    const vec=await batchClosenessScores(claim,summary,texts);
    // 名次在這裡就已決定，先把最佳引證顯示出來；逐篇分數接著算。
    const order=vec.map((v,i)=>i).sort((a,b)=>(vec[b].raw??vec[b].score)-(vec[a].raw??vec[a].score));
    if(citations.length>1&&vec[0].source==='local')step(`最接近引證：${citations[order[0]].citation_id}｜逐篇計分中`,8);
    // 本機比對一篇接一篇，伺服器計分同時進行，不必等上一篇回來。
    let done=0,failed=null;const jobs=[];ScoreApi.wait=40;
    for(const i of order){
      await sleep(0);if(failed)break;
      if(semanticEndpoint())await jobs.at(-1); // 語意模型一次只送一篇，避免超過用量限制
      const c=citations[i];
      jobs.push(runScreeningEvaluation(claim,texts[i]).then(r=>{
        out[i]={...r,claim_summary:summary,summary_vector:vec[i],citation_id:c.citation_id,citation_text:c.citation_text,match_text:texts[i],metadata:c.metadata||{},source_format:c.source_format||parsed.format,rank:0};
        hudFeed(c.citation_id,r.final_score,r.tier);
        step(`最接近引證：${citations[order[0]].citation_id}｜[${++done}/${citations.length}] ${c.citation_id}`,8+Math.round((done/citations.length)*86));
      }).catch(e=>{failed=failed||e;}));
    }
    await Promise.all(jobs);if(failed)throw failed;
    out.forEach(r=>recordScreeningAudit(r.citation_id,claim,r.citation_text,r,parsed.format));
    await fuseBatchRanking(out);
    renderMultiRows(out);showSimpleChange(document.querySelector('#batchTop .sc-add'),claim,out[0].match_text,(out[0].claim_results||[]).flatMap(x=>x.element_matches||[]),out[0].final_score);mountBatchScoreForms(out,claim);document.getElementById('auditPanel').classList.add('vis');
  }catch(e){console.warn(e);toast('比對中斷：'+e.message,true);
  }finally{ScoreApi.wait=0;await hudHold();showLoad(false);btn.disabled=false;document.querySelectorAll('#batchTop [data-count],#mRows [data-count]').forEach(el=>countUp(el,el.dataset.count));}
}
function renderMetric(k,v,color='var(--tx)'){
  return `<div class="screen-metric"><div class="k">${k}</div><div class="v" style="color:${color}">${v}</div></div>`;
}
function batchReasons(r){
  const best=(r.claim_results||[])[0]||{};
  return buildScoreReasons({elements:best.element_matches||[],prompt_policy:best.prompt_policy||r.prompt_policy,examiner_scale:best.examiner_scale||r.examiner_scale,summary_vector:r.summary_vector,semantic_source:r.semantic_source});
}
function renderMultiRows(results){
  const top=results[0],topEl=document.getElementById('batchTop');
  topEl.style.display='block';
  const ev=(top.evidence_snippets||[]).map(e=>`<div class="evidence-hit"><b style="color:var(--a1)">E ${e.score}%</b> · ${esc(e.text)}</div>`).join('');
  topEl.innerHTML=`
    <div class="card closest-card">
      <div class="score-hero batch-hero">
        <canvas class="ring-cv"></canvas>
        <div class="hero-kicker">最接近引證 · <span class="hero-id">${esc(top.citation_id)}</span></div>
        <div class="hero-num"><div class="score-big ${top.tier}" data-count="${top.final_score}">${top.final_score}</div><div class="score-den">/ 100</div></div>
        <div class="hero-rule"></div>
        <div class="sc-add"></div>
      </div>
      <details class="more">
        <summary><span class="more-lbl">分析細節</span><span class="more-hint">審查官尺度、原因、請求項摘要與證據段落</span></summary>
        <div class="card-body">
          <div class="more-chips">
            <span class="claim-chip" title="關鍵詞在本批引證中越少見，加分越多；外文引證只比英文術語">排序依與請求項的接近度</span>
            <span class="claim-chip">Best Claim ${esc(top.best_claim)}</span>
            ${top.examiner_scale?`<div class="exam-chip"><b>${top.examiner_scale.score}</b>審查官尺度 · ${esc(top.examiner_scale.label)}</div>`:''}
          </div>
          <div class="screen-note">Prompt score ${top.final_score} · 審查官尺度 ${top.examiner_scale?top.examiner_scale.score+'（'+esc(top.examiner_scale.label)+'）':'-'} · Independent ${top.independent_score} · Weakest ${top.element_min}%</div>
          <div class="score-reasons" style="padding:.4rem 0 .8rem;border-bottom:none"><div class="rs-title">分數原因</div>${renderReasonsHtml(batchReasons(top))}</div>
          ${top.claim_summary?`<div class="claim-summary" style="padding:.4rem 0 .8rem;border-bottom:none"><div class="rs-title">請求項摘要（已與 ${results.length} 篇引證批次比對向量）</div>${esc(top.claim_summary.zh)}</div>`:''}
          <div class="screen-note">Prompt 對齊：獨立項為主、相關附屬項為輔；核心要件缺失、衝突或進步性橋接會啟動 hard cap，附屬項不得突破獨立項上限。</div>
          <div class="screen-grid">
            ${renderMetric('Element Avg',top.element_avg)}
            ${renderMetric('Semantic',top.semantic)}
            ${renderMetric('Structure',top.structure)}
            ${renderMetric('Coverage',top.coverage+'%')}
            ${renderMetric('Weakest',top.element_min+'%',top.element_min<30?'var(--a4)':'var(--a3)')}
            ${renderMetric('Hard Cap',top.prompt_policy?.hard_cap??100)}
          </div>
          <div class="evidence-list">${ev||'<div class="screen-note">未擷取到高信心 evidence passage。</div>'}</div>
        </div>
      </details>
    </div>`;
  const colors={H:'var(--a4)',M:'var(--a3)',L:'var(--a2)'};
  document.getElementById('mRows').innerHTML=results.map(r=>`
    <details class="b-row">
      <summary class="b-sum">
        <span class="b-rank">${String(r.rank).padStart(2,'0')}</span>
        <span class="b-id" title="${esc(r.citation_id)}">${esc(r.citation_id)}</span>
        <span class="b-score" style="color:${colors[r.tier]}" data-count="${r.final_score}">${r.final_score}</span>
      </summary>
      <div class="b-prev">
        <div class="b-text">${esc(r.citation_text)}</div>
        <div class="b-reasons">${renderReasonsHtml(batchReasons(r).filter(x=>x.kind!=='vector'),3)}</div>
        <div class="batch-detail">
          <span>${r.summary_vector?'接近度 '+r.summary_vector.score+'（第 '+r.vector_rank+' 名）':'接近度 -'}</span>
          ${r.examiner_scale?`<span>審查官尺度 ${r.examiner_scale.score}</span>`:''}
          <span>Claim ${esc(r.best_claim)}</span>
          <span>Avg ${r.element_avg}</span>
          <span>Semantic ${r.semantic}</span>
          <span>Structure ${r.structure}</span>
          <span>Coverage ${r.coverage}%</span>
          <span>Ind ${r.independent_score}</span>
          <span>${r.dependent_score==null?'No dependent':'Dep '+r.dependent_score}</span>
          <span>Cap ${r.prompt_policy?.hard_cap??100}</span>
          <span>${r.semantic_source}</span>
          <span style="color:${r.element_min<30?'var(--a4)':r.element_min<50?'var(--a3)':'var(--a2)'}">Weakest ${Math.round(r.element_min)}%</span>
        </div>
      </div>
    </details>`).join('');
}
// ═══════════════════════════════════════
// 申復判斷 · 檢索式格式檢查 · 標的名稱（皆不影響相似度分數）
// ═══════════════════════════════════════
let _lastPairId=null,_lastRb=null;
function renderSXU(r){
  const box=document.getElementById('sxuRows'),sum=document.getElementById('sxuSummary'),warn=document.getElementById('sxuWarn');
  if(!box)return;box.textContent='';warn.classList.remove('vis');warn.textContent='';
  const d=sxuOf(r.v4_shadow);
  if(!d){sum.textContent='本次沒有規則驗證結果';return;}
  sum.textContent=`S ${d.sN}／U ${d.uN}／X ${d.xN} · 直接揭露覆蓋 ${d.coverage}%`;
  if(d.xN||(r.final_score>=70&&d.coverage<70)){warn.textContent=`⚠ 排序分數 ${r.final_score}，但直接揭露覆蓋只有 ${d.coverage}%${d.xN?`，且有 ${d.xN} 項衝突`:''}：高分不代表引證已揭露全部技術條件。`;warn.classList.add('vis');}
  const color={S:'var(--a2)',U:'var(--a3)',X:'var(--a4)'};
  for(const x of d.rows){
    const row=document.createElement('div');row.className='elem-row-v35';
    const top=document.createElement('div');top.className='elem-top-v35';
    const st=document.createElement('div');st.className='elem-idx';st.textContent=x.status;st.style.color=color[x.status];st.style.fontWeight='700';
    const tx=document.createElement('div');tx.className='elem-text';tx.textContent=`${x.index}. ${x.text}`;tx.title=x.text;
    const nt=document.createElement('div');nt.className='elem-pct';nt.style.width='auto';nt.style.color=color[x.status];nt.textContent=x.note+(x.direct!=null?` · ${x.direct}`:'');
    top.append(st,tx,nt);row.appendChild(top);box.appendChild(row);
  }
}
