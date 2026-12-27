// 函式庫 semantic（語意模型）：選用的語意比對與登入。
// 更新會影響：開啟語意比對時的分數、排序。更新前須跑 102 件意見書比對。版本與相依關係見 lib/manifest.js。
// ═══════════════════════════════════════
// v3.9 SEMANTIC EMBEDDING CLIENT
// Candidate retrieval remains local; only shortlisted passages are sent to the endpoint.
// ═══════════════════════════════════════
const SEMANTIC_ENDPOINT_KEY='pat_sim_v39_embedding_endpoint';
const _embeddingCache=new Map();
let _semanticLastSource='fallback';
const SEMANTIC_CFG_KEY='pat_sim_semantic_model_cfg';
function semanticCfg(){try{return JSON.parse(localStorage.getItem(SEMANTIC_CFG_KEY)||'null')||{};}catch{return {};}}
function semanticEndpoint(){
  const c=semanticCfg();
  if(c.provider==='gemini')return googleTokenValid()?'gemini:'+(c.model||'gemini-embedding-001'):'';
  if(c.provider==='custom'&&c.url)return c.url;
  return (document.getElementById('semanticEndpoint')?.value||localStorage.getItem(SEMANTIC_ENDPOINT_KEY)||'').trim();
}
// v4.5.2：以 Google 帳號登入（OAuth，Google Identity Services 權杖模式）取代 API 金鑰。
// 權杖只放記憶體，不寫入 localStorage；GIS 腳本只在按下登入時才載入。
let _gTok={token:'',exp:0},_gisLoading=null;
const G_SCOPES='https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/generative-language.retriever';
function googleTokenValid(){return !!_gTok.token&&Date.now()<_gTok.exp-60000;}
function _loadGis(){if(window.google&&google.accounts&&google.accounts.oauth2)return Promise.resolve();
  if(_gisLoading)return _gisLoading;
  _gisLoading=new Promise((ok,ng)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=ok;s.onerror=()=>{_gisLoading=null;ng(new Error('無法載入 Google 登入元件'));};document.head.appendChild(s);});
  return _gisLoading;}
function _semFormCfg(){const $=id=>document.getElementById(id),old=semanticCfg();
  return {provider:$('semCfgProvider')?.value??old.provider??'',model:($('semCfgModel')?.value||'').trim()||old.model||'gemini-embedding-001',url:($('semCfgUrl')?.value||'').trim(),clientId:($('semCfgClientId')?.value||'').trim(),project:($('semCfgProject')?.value||'').trim()};}
async function googleSignIn(){
  const c=_semFormCfg();
  if(!/\.apps\.googleusercontent\.com$/.test(c.clientId)){toast('請先填 Google OAuth 用戶端 ID（…apps.googleusercontent.com）',true);return;}
  if(c.provider!=='gemini'){c.provider='gemini';const p=document.getElementById('semCfgProvider');if(p)p.value='gemini';}
  localStorage.setItem(SEMANTIC_CFG_KEY,JSON.stringify(c));
  try{await _loadGis();}catch(e){toast(e.message,true);return;}
  const client=google.accounts.oauth2.initTokenClient({client_id:c.clientId,scope:G_SCOPES,callback:r=>{
    if(r.error){toast('Google 登入失敗：'+r.error,true);return;}
    _gTok={token:r.access_token,exp:Date.now()+(+r.expires_in||3600)*1000};_embeddingCache.clear();renderSemanticCfg();toast('已登入 Google，語意比對會使用 Gemini');}});
  client.requestAccessToken({prompt:googleTokenValid()?'':'consent'});
}
function googleSignOut(){
  if(_gTok.token&&window.google&&google.accounts&&google.accounts.oauth2){try{google.accounts.oauth2.revoke(_gTok.token,()=>{});}catch(e){}}
  _gTok={token:'',exp:0};_embeddingCache.clear();renderSemanticCfg();toast('已登出 Google');
}
// 舊版曾把 Gemini API 金鑰存在瀏覽器：開啟網頁時直接刪除。
(function purgeStoredApiKey(){try{
  const c=JSON.parse(localStorage.getItem(SEMANTIC_CFG_KEY)||'null');
  if(c&&('key' in c)){delete c.key;localStorage.setItem(SEMANTIC_CFG_KEY,JSON.stringify(c));}
  const ep=localStorage.getItem(SEMANTIC_ENDPOINT_KEY)||'';if(/[?&](key|api_key|apikey)=/i.test(ep))localStorage.removeItem(SEMANTIC_ENDPOINT_KEY);
}catch(e){}})();
function semanticRequest(ep,texts){
  if(ep.startsWith('gemini:')){
    const model=ep.slice(7),c=semanticCfg();
    return {url:`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents`,
      init:{method:'POST',headers:Object.assign({'Content-Type':'application/json','Authorization':'Bearer '+_gTok.token},c.project?{'x-goog-user-project':c.project}:{}),
        body:JSON.stringify({requests:texts.map(t=>({model:`models/${model}`,content:{parts:[{text:t}]}}))})}};
  }
  return {url:ep,init:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({texts})}};
}
function saveSemanticEndpoint(){
  if(!document.getElementById('semanticEndpoint'))return;
  const v=document.getElementById('semanticEndpoint')?.value?.trim()||'';
  if(v)localStorage.setItem(SEMANTIC_ENDPOINT_KEY,v); else localStorage.removeItem(SEMANTIC_ENDPOINT_KEY);
}
function cosineVector(a,b){
  if(!Array.isArray(a)||!Array.isArray(b)||!a.length||a.length!==b.length)return 0;
  let dot=0,na=0,nb=0;
  for(let i=0;i<a.length;i++){const x=Number(a[i])||0,y=Number(b[i])||0;dot+=x*y;na+=x*x;nb+=y*y;}
  return na&&nb?clamp(dot/(Math.sqrt(na)*Math.sqrt(nb)),-1,1):0;
}
function parseEmbeddingResponse(j){
  if(Array.isArray(j?.embeddings)&&j.embeddings.every(x=>Array.isArray(x?.values)))return j.embeddings.map(x=>x.values);
  if(Array.isArray(j?.embeddings))return j.embeddings;
  if(Array.isArray(j?.vectors))return j.vectors;
  if(Array.isArray(j?.data)&&j.data.every(x=>Array.isArray(x?.embedding)))return j.data.map(x=>x.embedding);
  if(Array.isArray(j)&&j.every(Array.isArray))return j;
  return null;
}
async function fetchEmbeddings(texts){
  const ep=semanticEndpoint();
  if(!ep)return null;
  saveSemanticEndpoint();
  const out=new Array(texts.length),missing=[],missingIdx=[];
  texts.forEach((t,i)=>{
    const k=String(t).normalize('NFKC').replace(/\s+/g,' ').trim();
    if(_embeddingCache.has(k))out[i]=_embeddingCache.get(k);
    else{missing.push(String(t));missingIdx.push(i);}
  });
  if(missing.length){
    const data=[];
    for(let b=0;b<missing.length;b+=100){
      const chunk=missing.slice(b,b+100),rq=semanticRequest(ep,chunk);
      const res=await fetch(rq.url,rq.init);
      if(!res.ok)throw new Error(`HTTP ${res.status}`);
      const part=parseEmbeddingResponse(await res.json());
      if(!part||part.length!==chunk.length)throw new Error('embedding response shape / length mismatch');
      data.push(...part);
    }
    data.forEach((v,j)=>{
      if(!Array.isArray(v)||!v.length)throw new Error('invalid embedding vector');
      const idx=missingIdx[j],k=String(texts[idx]).normalize('NFKC').replace(/\s+/g,' ').trim();
      _embeddingCache.set(k,v);out[idx]=v;
    });
  }
  return out;
}
async function testSemanticEndpoint(){
  const st=document.getElementById('semanticStatus');
  try{
    const ep=semanticEndpoint();
    if(!ep){st.textContent='請先選擇來源並儲存';st.style.color='var(--a4)';return;}
    const vs=await fetchEmbeddings(['再生長磊晶層','epitaxial regrowth layer']);
    const sim=cosineVector(vs[0],vs[1]);
    st.textContent=`✓ API 正常｜vector dim ${vs[0].length}｜test cosine ${sim.toFixed(3)}`;
    st.style.color='var(--a2)';
  }catch(e){
    st.textContent=`✕ API 失敗：${e.message}`;
    st.style.color='var(--a4)';
  }
}
async function semanticScoresForElement(element,candidates){
  const ep=semanticEndpoint();
  if(!ep){
    _semanticLastSource='fallback';
    return candidates.map(c=>semanticFallbackScore(element,c.text));
  }
  try{
    const texts=[element,...candidates.map(c=>c.text)];
    const vecs=await fetchEmbeddings(texts);
    _semanticLastSource='embedding';
    return candidates.map((c,i)=>(cosineVector(vecs[0],vecs[i+1])+1)/2);
  }catch(e){
    _semanticLastSource='fallback';
    const st=document.getElementById('semanticStatus');
    if(st){st.textContent=`Embedding 失敗，已使用 fallback：${e.message}`;st.style.color='var(--a4)';}
    return candidates.map(c=>semanticFallbackScore(element,c.text));
  }
}
async function denseScoreQuerySet(queries,passages){
  const ep=semanticEndpoint();
  if(!ep){
    return passages.map(p=>{
      let best=0;
      for(const q of queries)best=Math.max(best,semanticFallbackScore(q,p.text));
      return best;
    });
  }
  try{
    const all=[...queries,...passages.map(p=>p.text)];
    const vecs=await fetchEmbeddings(all);
    const qv=vecs.slice(0,queries.length),pv=vecs.slice(queries.length);
    _semanticLastSource='embedding';
    return pv.map(v=>{
      let best=-1;
      for(const q of qv)best=Math.max(best,(cosineVector(q,v)+1)/2);
      return clamp(best);
    });
  }catch(e){
    _semanticLastSource='fallback';
    return passages.map(p=>{
      let best=0;
      for(const q of queries)best=Math.max(best,semanticFallbackScore(q,p.text));
      return best;
    });
  }
}
function renderSemanticCfg(){
  const c=semanticCfg(),$=id=>document.getElementById(id);if(!$('semCfgProvider'))return;
  $('semCfgProvider').value=c.provider||'';$('semCfgModel').value=c.model||'';$('semCfgUrl').value=c.url||'';
  if($('semCfgClientId'))$('semCfgClientId').value=c.clientId||'';if($('semCfgProject'))$('semCfgProject').value=c.project||'';
  const gs=$('gSignState');if(gs)gs.textContent=googleTokenValid()?'● 已登入 Google（約 '+Math.max(1,Math.round((_gTok.exp-Date.now())/60000))+' 分鐘後需重新登入）':(_gTok.token?'○ 登入已過期，請重新登入':'○ 未登入');
  $('semModelState').textContent=semanticEndpoint()?(c.provider==='gemini'?'● 已連線：Gemini（Google 登入）':'● 已連線設定：自訂端點'):(c.provider==='gemini'?'○ 純規則（Gemini 需先登入 Google）':'○ 純規則');
}
function saveSemanticCfg(){
  const c=_semFormCfg();
  localStorage.setItem(SEMANTIC_CFG_KEY,JSON.stringify(c));_embeddingCache.clear();renderSemanticCfg();toast('已儲存語意模型設定');
}
function clearSemanticCfg(){googleSignOut();localStorage.removeItem(SEMANTIC_CFG_KEY);_embeddingCache.clear();renderSemanticCfg();toast('已改回純規則');}
