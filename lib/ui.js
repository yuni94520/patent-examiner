// 函式庫 ui（共用畫面）：分頁、動畫、提示訊息。
// 更新會影響：不影響分數與排序。版本與相依關係見 lib/manifest.js。
function esc(s=''){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
// ═══════════════════════════════════════
// UI UTILS
// ═══════════════════════════════════════
let _quickScreenP=null;
function loadQuickScreen(){
  if(window.QuickScreenUI||_quickScreenP)return _quickScreenP;
  const add=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error(src));document.body.appendChild(s);});
  const css=document.createElement('link');css.rel='stylesheet';css.href='quick-screen/style.css';document.head.appendChild(css);
  return _quickScreenP=add('quick-screen/core.js').then(()=>add('quick-screen/ui.js')).catch(e=>{_quickScreenP=null;toast('競賽快篩載入失敗：'+e.message,true);});
}
// Claim chart 是獨立模組，全部在 claim-chart/；第一次用到才載入，主程式只負責呼叫。
let _ccLoad=null;
function loadClaimChart(){
  if(window.ClaimChartUI)return Promise.resolve();
  const add=(tag,at)=>new Promise((ok,ng)=>{const el=Object.assign(document.createElement(tag),at);el.onload=ok;el.onerror=()=>ng(new Error('載入失敗'));document.head.appendChild(el);});
  return _ccLoad||=(async()=>{
    await add('link',{rel:'stylesheet',href:'claim-chart/style.css'});
    for(const f of ['core','docx','ui'])await add('script',{src:`claim-chart/${f}.js`});
  })().catch(e=>{_ccLoad=null;console.warn('claim chart',e);toast('Claim chart 載入失敗，請檢查網路後再點一次',true);throw e;});
}
function claimChartVotes(){try{return JSON.parse(localStorage.getItem('pat_sim_passage_votes_v1')||'[]');}catch{return [];}}
function switchTab(id,btn){
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(p=>p.classList.remove('active'));
  btn.classList.add('active');document.getElementById('tab-'+id).classList.add('active');
}
// ═══ v4.5 UI：計算中儀表板、鯨魚、粒子光環、分數往上數（純呈現，不影響任何分數） ═══
const WHALE_SVG=`<svg viewBox="0 0 120 54" aria-hidden="true"><defs>
<linearGradient id="wgB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4fafb"/><stop offset=".55" stop-color="#c9dcdf"/><stop offset="1" stop-color="#8fa9b0"/></linearGradient>
<linearGradient id="wgF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfeced"/><stop offset="1" stop-color="#a7bfc4"/></linearGradient>
<filter id="wgGlow" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="1.6" result="b"/><feColorMatrix in="b" values="0 0 0 0 .75  0 0 0 0 .95  0 0 0 0 .95  0 0 0 .55 0"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<g filter="url(#wgGlow)">
<path class="w-fluke" d="M18 25C14 21 9 16.5 3 14.5C2.2 14.3 2 15 2.6 15.4C7 18.5 10.5 22 13 26C10.5 30 7.5 33.5 3.5 36.5C3 37 3.3 37.6 4 37.3C10 35 14.5 31 18.5 27.5Z" fill="url(#wgF)"/>
<path d="M16 26C26 19 44 12.5 68 12C88 11.6 104 14.5 112.5 19.5C116.5 22 116 25.5 111 27.5C102 31.5 86 34.5 68 34.8C46 35 28 31 16 26Z" fill="url(#wgB)"/>
<path d="M50 13.2C52 10.4 54.2 9.2 56.6 9C55.8 10.6 55.9 12 57.4 13" fill="#e6f0f1"/>
<path class="w-fin" d="M80 30.5C77 36.5 71.5 43 63.5 48.5C62.4 49.2 61.6 48.3 62.4 47.4C68.5 41.5 72.5 36 74.5 31" fill="url(#wgF)"/>
<path d="M88 29.2Q100 29.4 111.5 26M85 31.2Q98 31.6 108.5 28.6M90 27.2Q101 27.2 112.5 24" stroke="#7f989f" stroke-width=".45" fill="none" stroke-linecap="round"/>
<circle cx="99" cy="21.2" r=".85" fill="#2b3a40"/>
<g fill="#b8cdd1"><circle cx="103" cy="16.3" r=".7"/><circle cx="106" cy="17.2" r=".7"/><circle cx="108.7" cy="18.4" r=".7"/><circle cx="111" cy="19.8" r=".6"/></g></g></svg>`;
const HUD_MIN_MS=1600; // 計算畫面最少停留時間，讓鯨魚游完一段；只影響畫面，不影響分數
const REDUCED_MOTION=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
let _hudT0=0,_hudSteps=[];
function hudStart(){
  _hudT0=performance.now();_hudSteps=[];
  const f=document.getElementById('hudFeed');if(f)f.innerHTML='';
  const t=document.getElementById('hudTicker');if(t)t.innerHTML='<span>引擎啟動</span><span>規則比對於本機執行</span>';
  const p=document.getElementById('hudPct');if(p)p.textContent='0';
  startFx();
}
function hudStep(txt,pct){
  const p=document.getElementById('hudPct');if(p)p.textContent=String(Math.round(pct));
  _hudSteps.push(txt);if(_hudSteps.length>8)_hudSteps.shift();
  const t=document.getElementById('hudTicker');if(t)t.innerHTML=_hudSteps.map(s=>`<span>${esc(s)}</span>`).join('');
}
function hudFeed(id,score,tier){
  const f=document.getElementById('hudFeed');if(!f)return;
  const c={H:'var(--a4)',M:'var(--a3)',L:'var(--a2)'}[tier]||'var(--tx)';
  const d=document.createElement('div');d.innerHTML=`<span>${esc(id)}</span><b style="color:${c}">${esc(String(score))}</b>`;
  f.prepend(d);while(f.children.length>12)f.lastChild.remove();
}
async function hudHold(){
  const left=HUD_MIN_MS-(performance.now()-_hudT0);
  const p=document.getElementById('hudPct'),b=document.getElementById('lbf');
  if(left>0&&!REDUCED_MOTION){const from=Number(p?.textContent)||0,t0=performance.now();
    await new Promise(res=>{(function f(now){const k=Math.min(1,(now-t0)/left),v=Math.round(from+(100-from)*k);if(p)p.textContent=String(v);if(b)b.style.width=v+'%';k<1?requestAnimationFrame(f):res();})(t0);});}
  if(p)p.textContent='100';if(b)b.style.width='100%';
}
// 分數像計時器一樣從 0 往上加，最後一格一定寫回引擎算出的原值
function countUp(el,target,ms=1200){
  if(!el)return;const s=String(target),end=Number(target),dec=(s.split('.')[1]||'').length;
  el.setAttribute('aria-label',s);
  if(!Number.isFinite(end)||REDUCED_MOTION){el.textContent=s;return;}
  const id=(el._cu=(el._cu||0)+1),t0=performance.now();
  (function tick(now){
    if(el._cu!==id)return;
    const p=Math.min(1,(now-t0)/ms),e=1-Math.pow(1-p,3);
    el.textContent=p<1?(end*e).toFixed(dec):s;
    if(p<1)requestAnimationFrame(tick);
  })(t0);
}
// 粒子光環（環面投影）＋鯨魚游動
const _rings=new WeakMap();let _fxOn=false;
function ringSeed(n){const a=[];for(let i=0;i<n;i++)a.push({u:Math.random()*Math.PI*2,v:Math.random()*Math.PI*2,s:.6+Math.random()*.8,w:(Math.random()-.5)*.0004});return a;}
function drawRing(cv,t){
  const dpr=Math.min(2,window.devicePixelRatio||1),w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return;
  if(cv.width!==Math.round(w*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);}
  let st=_rings.get(cv);if(!st){st={pts:ringSeed(cv.id==='hudRing'?1400:900),tone:'',tt:0};_rings.set(cv,st);}
  if(t-st.tt>800){st.tt=t;const big=cv.parentElement.querySelector('.score-big');st.tone=big?getComputedStyle(big).color:'rgb(94,234,212)';}
  const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.globalCompositeOperation='lighter';
  const hud=cv.id==='hudRing',R=hud?Math.min(w*.3,h*.42):Math.min(w*.3,h*.6),r=R*(hud?.3:.22),aF=hud?1:.55,tilt=1.15,ct=Math.cos(tilt),stl=Math.sin(tilt),cx=w/2,cy=h/2,spin=t*.00018;
  const m=st.tone.match(/\d+(\.\d+)?/g)||[94,234,212];const col=`${m[0]},${m[1]},${m[2]}`;
  for(const p of st.pts){
    const u=p.u+spin*p.s+p.w*t,v=p.v+t*.0006*p.s,rr=R+r*Math.cos(v);
    const x=rr*Math.cos(u),z=rr*Math.sin(u),y=r*Math.sin(v);
    const py=y*ct-z*stl*.45,depth=(z/(R+r)+1)/2;
    ctx.fillStyle=`rgba(${depth>.55?'232,241,242':col},${(.12+.55*depth)*aF})`;
    const sz=.5+depth*1.3;ctx.fillRect(cx+x-sz/2,cy+py*1.25-sz/2,sz,sz);
  }
  ctx.globalCompositeOperation='source-over';
}
function moveWhale(t){
  const el=document.getElementById('hudWhale');if(!el||!el.offsetParent)return;
  const st=el.parentElement,W=st.clientWidth,H=st.clientHeight,ww=el.clientWidth,wh=el.clientHeight;
  const k=t*.00035,x=(W-ww)/2+Math.sin(k)*(W-ww)*.46,y=(H-wh)/2+Math.sin(k*2.1+.6)*H*.28;
  const vx=Math.cos(k),vy=Math.cos(k*2.1+.6)*2.1*H*.28/((W-ww)*.46||1);
  const flip=vx<0?-1:1,ang=Math.atan2(vy,Math.abs(vx))*180/Math.PI*.5;
  el.style.transform=`translate(${x}px,${y}px) scaleX(${flip}) rotate(${ang*flip}deg)`;
}
function tickClock(){
  const now=new Date(),pad=n=>String(n).padStart(2,'0');
  const h=document.getElementById('hdrClock');if(h)h.textContent=`${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const c=document.getElementById('hudClock');if(c&&_hudT0){const e=(performance.now()-_hudT0)/1000;c.textContent=`${pad(Math.floor(e/60))}:${pad(Math.floor(e%60))}.${Math.floor(e*10)%10}`;}
}
function fxFrame(t){
  let any=false;
  document.querySelectorAll('canvas.ring-cv').forEach(cv=>{if(cv.offsetParent){any=true;drawRing(cv,t);}});
  if(document.getElementById('overlay')?.classList.contains('vis')){any=true;moveWhale(t);}
  tickClock();
  if(any&&!REDUCED_MOTION)requestAnimationFrame(fxFrame);else _fxOn=false;
}
function startFx(){if(_fxOn)return;_fxOn=true;requestAnimationFrame(fxFrame);}
function initFx(){
  const lw=document.getElementById('logoWhale');if(lw)lw.innerHTML=WHALE_SVG.replace(/wg(B|F|Glow)/g,'wl$1');
  const hw=document.getElementById('hudWhale');if(hw)hw.innerHTML=WHALE_SVG;
  tickClock();setInterval(tickClock,1000);
  new MutationObserver(()=>startFx()).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','open']});
  startFx();
}
function showLoad(v){if(v)hudStart();document.getElementById('overlay').classList.toggle('vis',v);}
function step(txt,pct){document.getElementById('ls').textContent=txt;document.getElementById('lbf').style.width=pct+'%';hudStep(txt,pct);}
function sleep(ms){return new Promise(r=>setTimeout(r,ms));}
function copyEl(id){
  const t=document.getElementById(id).textContent;
  navigator.clipboard.writeText(t).then(()=>toast('已複製')).catch(()=>toast('複製失敗',true));
}
function toast(msg,err=false){
  const ex=document.querySelector('.toast-el');if(ex)ex.remove();
  const t=document.createElement('div');t.className='toast-el';t.textContent=msg;
  t.style.cssText=`position:fixed;bottom:20px;right:20px;background:${err?'#3d1f00':'#0d2e1e'};border:1px solid ${err?'var(--a3)':'var(--a2)'};color:${err?'var(--a3)':'var(--a2)'};font-family:var(--mono);font-size:11px;padding:8px 15px;border-radius:7px;z-index:9999;animation:fadeIn .2s ease`;
  document.body.appendChild(t);setTimeout(()=>t.remove(),3000);
}
const _ss=document.createElement('style');_ss.textContent='@keyframes fadeIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}';document.head.appendChild(_ss);
function init(){
  const wl=document.getElementById('wList');if(wl)wl.innerHTML=ATTRS.map(a=>`
    <div class="w-row"><div class="w-head"><div class="w-name">${a.name}</div></div>
    </div>`).join('');
  addClaimRow('1','','[說明書段落0001]','indep');
  renderDB();renderAudit();renderCalibInfo();renderSemanticCfg();renderScores();renderStoreBar();
}
