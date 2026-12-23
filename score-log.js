// 「我的分數」：審查官自己給的分數，只存在這個瀏覽器，不參與相似度計算或校準。
// 不存請求項與引證全文，只存案號、公開號、分數與結論，一筆約 0.4 KB。
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ScoreLog=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const KEY='pat_sim_scores_v1';
  // 與審查官尺度（examiner-scale.js）相同的分數區間；文字與 Drive 試算表「審查打分紀錄」的下拉選單一致。
  const CONCLUSIONS=['新穎性（85–95）','進步性，單篇（76–84）','進步性，需結合（60–75）','不足以核駁（低於60）'];
  const ROLES=['引證1','引證2','看過沒選'];
  const COLUMNS=['日期','申請案號','請求項','引證公開號','系統分數','我的分數','差距（我的−系統）','結論','引證角色','備註'];
  const clean=(s,n=200)=>String(s??'').replace(/\s+/g,' ').trim().slice(0,n);
  function parseScore(v){
    const s=String(v??'').normalize('NFKC').trim();
    if(!/^\d+(\.\d+)?$/.test(s))return null;
    const n=Number(s);return n<=100?+n.toFixed(1):null;
  }
  function suggestConclusion(score){return score==null?'':score>=85?CONCLUSIONS[0]:score>=76?CONCLUSIONS[1]:score>=60?CONCLUSIONS[2]:CONCLUSIONS[3];}
  function localDate(iso){const d=new Date(iso);if(isNaN(d))return '';const z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`;}
  function normalize(r){
    const my=parseScore(r?.my_score);if(my==null||!r.id)return null;
    return {id:clean(r.id,80),at:isNaN(new Date(r.at))||!r.at?new Date().toISOString():r.at,case_no:clean(r.case_no,40),claim_no:clean(r.claim_no,20),citation_no:clean(r.citation_no,80),
      system_score:parseScore(r.system_score),my_score:my,conclusion:CONCLUSIONS.includes(r.conclusion)?r.conclusion:'',role:ROLES.includes(r.role)?r.role:'',
      note:clean(r.note,500),mode:clean(r.mode,20),scoring_version:clean(r.scoring_version,60)};
  }
  function upsert(list,rec){const i=list.findIndex(x=>x.id===rec.id);if(i>=0){const n=[...list];n[i]=rec;return n;}return [...list,rec];}
  function merge(list,incoming){
    let added=0,updated=0,out=list;
    for(const raw of Array.isArray(incoming)?incoming:[]){
      const r=normalize(raw);if(!r)continue;
      const old=out.find(x=>x.id===r.id);
      if(!old){added++;out=upsert(out,r);}else if(r.at>old.at){updated++;out=upsert(out,r);}
    }
    return {list:out,added,updated};
  }
  function toRow(r){return [localDate(r.at),r.case_no,r.claim_no,r.citation_no,r.system_score??'',r.my_score,r.system_score==null?'':+(r.my_score-r.system_score).toFixed(1),r.conclusion,r.role,r.note];}
  // 以 = + - @ 開頭的文字會被試算表當成公式，前面補一個單引號
  const cell=v=>typeof v==='string'&&/^[=+\-@]/.test(v)?"'"+v:String(v);
  function toCSV(list){const q=v=>{const s=cell(v);return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};return '\ufeff'+[COLUMNS,...list.map(toRow)].map(r=>r.map(q).join(',')).join('\r\n')+'\r\n';}
  function toTSV(list){return list.map(r=>toRow(r).map(v=>cell(v).replace(/[\t\r\n]/g,' ')).join('\t')).join('\n');}
  function load(storage){try{const d=JSON.parse(storage.getItem(KEY)||'[]');return Array.isArray(d)?d.filter(x=>x&&x.id):[];}catch{return [];}}
  return {KEY,CONCLUSIONS,ROLES,COLUMNS,parseScore,suggestConclusion,normalize,upsert,merge,toRow,toCSV,toTSV,load};
});
