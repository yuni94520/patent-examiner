// Claim chart：要件 × 引證矩陣、最佳組合、段落按讚／倒讚。
// 沿用既有的要件切分、段落檢索與計分；本檔不改任何既有分數，按讚也不會影響「相似度比對」與「批量引證」。
// 按讚紀錄只存在這個瀏覽器；內含要件與段落文字（日後當訓練標籤用），不會上傳。
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ClaimChart=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const KEY='pat_sim_passage_votes_v1',YES=70,PART=45,MAX_CITS=20,MAX_VOTES=1500;
  const LABEL={yes:'有對應',part:'部分對應',no:'找不到'};
  const level=s=>s>=YES?'yes':s>=PART?'part':'no';
  const squash=s=>String(s??'').replace(/\s+/g,' ').trim();
  function hash(s){let a=0x811c9dc5,b=0x1b873593;for(const c of squash(s)){const k=c.codePointAt(0);a=Math.imul(a^k,0x01000193);b=Math.imul(b^k,0x5bd1e995);b^=b>>>13;}return (a>>>0).toString(36)+(b>>>0).toString(36);}

  // ── 1. 儲存格：審查官按過的段落優先於系統分數 ──
  // passages＝[{score,vote}]，依分數由高到低。按讚→有對應；倒讚→換下一段；全部倒讚→找不到。
  function cellState(score,passages){
    if(!passages||!passages.some(p=>p.vote))return {level:level(score),score,manual:false,pick:0};
    const up=passages.findIndex(p=>p.vote==='up');
    if(up>=0)return {level:'yes',score:passages[up].score,manual:true,pick:up};
    const i=passages.findIndex(p=>p.vote!=='down');
    if(i<0)return {level:'no',score:0,manual:true,pick:-1};
    return {level:level(passages[i].score),score:passages[i].score,manual:true,pick:i};
  }

  // ── 2. 最佳組合 ──
  // rows＝[{id,cells:[{level,score}]}]。先求「有對應」的要件最多；一樣多時引證越少越好；再比部分對應、總分。
  // 所以第二篇只有在能補上缺的要件時才會被加進來。
  function bestCombo(rows,max=2){
    const n=rows.length?rows[0].cells.length:0;if(!n)return null;
    let best=null;
    const better=(a,b)=>{for(const k of ['yes','few','part','sum'])if(Math.abs(a[k]-b[k])>1e-9)return a[k]>b[k];return false;};
    const visit=(start,pick)=>{
      if(pick.length){
        const by=[];let yes=0,part=0,sum=0;
        for(let e=0;e<n;e++){
          let b=pick[0];for(const r of pick)if(rank(rows[r].cells[e])>rank(rows[b].cells[e]))b=r;
          const c=rows[b].cells[e];by.push(c.level==='no'?-1:b);sum+=c.score;
          if(c.level==='yes')yes++;else if(c.level==='part')part++;
        }
        const cand={yes,few:-pick.length,part,sum,pick:[...pick],by};
        if(!best||better(cand,best))best=cand;
      }
      if(pick.length<max)for(let i=start;i<rows.length;i++)visit(i+1,[...pick,i]);
    };
    visit(0,[]);
    const count=r=>rows[r].cells.reduce((a,c)=>a+rank(c),0);
    return {rows:best.pick.sort((a,b)=>count(b)-count(a)),by:best.by,yes:best.yes,part:best.part,missing:best.by.map((r,e)=>r<0?e:-1).filter(e=>e>=0),total:n};
  }
  const rank=c=>({yes:2000,part:1000,no:0})[c.level]+c.score;

  // ── 3. 按讚紀錄 ──
  const cut=(s,n)=>squash(s).slice(0,n);
  const voteId=(element,citation,passage)=>hash(cut(element,1500))+'.'+hash(cut(citation,80))+'.'+hash(cut(passage,1500));
  function load(st){try{const d=JSON.parse(st.getItem(KEY)||'[]');return Array.isArray(d)?d.filter(x=>x&&x.id&&(x.vote==='up'||x.vote==='down')):[];}catch{return [];}}
  function setVote(list,rec){const rest=list.filter(x=>x.id!==rec.id);return rec.vote?[...rest,rec].slice(-MAX_VOTES):rest;}
  function normalize(r){
    if(!r||(r.vote!=='up'&&r.vote!=='down')||!r.element||!r.passage)return null;
    const s=(v,n)=>squash(v).slice(0,n),el=squash(r.element),ci=squash(r.citation_no),pa=squash(r.passage);
    return {id:voteId(el,ci,pa),at:isNaN(new Date(r.at))||!r.at?new Date().toISOString():String(r.at),vote:r.vote,element:s(el,1500),citation_no:s(ci,80),where:s(r.where,40),passage:s(pa,1500),system_score:Math.max(0,Math.min(100,Number(r.system_score)||0)),scoring_version:s(r.scoring_version,60)};
  }
  function merge(list,incoming){let added=0,out=list;for(const x of Array.isArray(incoming)?incoming:[]){const r=normalize(x);if(!r)continue;const old=out.find(y=>y.id===r.id);if(old&&old.at>=r.at)continue;if(!old)added++;out=setVote(out,r);}return {list:out,added,changed:out!==list};}

  // 段落在引證裡的位置：往前找最近的段落編號
  function whereOf(citation,passage){
    const t=squash(citation),i=t.indexOf(squash(passage).slice(0,60));if(i<0)return '';
    const ms=[...t.slice(0,i+12).matchAll(/[【\[]\s*(\d{3,5})\s*[】\]]/g)];
    return ms.length?`【${ms[ms.length-1][1]}】`:'';
  }
  // 滑動視窗會產生重疊段落，只留一段，免得同一句話要按好幾次
  function overlaps(a,b,split){a=squash(a);b=squash(b);if(a.includes(b)||b.includes(a))return true;return split(a).some(s=>s.length>=12&&b.includes(s));}
  function dedupe(list,split,max=5){const out=[];for(const p of list){if(!out.some(q=>overlaps(q.text,p.text,split)))out.push(p);if(out.length>=max)break;}return out;}

  // 按讚以單一段落為單位：跨好幾段的長視窗排在後面，只有沒被單段涵蓋時才列出
  const single=t=>t.length<=600&&(t.match(/[【\[]\s*\d{3,5}\s*[】\]]/g)||[]).length<=1;
  function singlesFirst(list){return [...list.filter(p=>single(p.text)),...list.filter(p=>!single(p.text))];}

  return {KEY,singlesFirst,YES,PART,MAX_CITS,LABEL,level,cellState,bestCombo,voteId,load,setVote,normalize,merge,whereOf,dedupe,squash};
});
