// Claim chart：要件 × 引證矩陣、最佳組合、段落按讚／倒讚、逐特徵對照表（原文、段落號、詞庫對應、對應度）與輸出文字。
// 沿用既有的要件切分、段落檢索與計分；本檔不改任何既有分數，按讚也不會影響「相似度比對」與「批量引證」。
// 按讚紀錄只存在這個瀏覽器；內含要件與段落文字（日後當訓練標籤用），不會上傳。
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ClaimChart=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const KEY='pat_sim_passage_votes_v1',YES=70,PART=45,MAX_CITS=20,MAX_ROWS=60,MAX_COLS=3,MAX_VOTES=1500;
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

  // ── 4. 請求項拆列 ──
  // 「1. 一種…」「請求項1：」這類寫法先換成【請求項N】；編號要從 1 開始逐一遞增才換，避免誤認步驟編號。
  function numberClaims(raw){
    const t=String(raw||'').replace(/\r/g,'');
    if(/【\s*請求項\s*\d+\s*】|\[\s*Claim\s*\d+\s*\]|(?:^|\n)\s*Claim\s+\d+/i.test(t))return t;
    for(const re of [/^[ \t]*請求項\s*(\d+)\s*[:：.．、]?(?!\s*(?:所述|之|或|至|及|中))/gm,/^[ \t]*(\d{1,3})\s*[.．、](?!\d)\s*/gm]){
      const ms=[...t.matchAll(re)];let want=1;const ok=new Set();
      for(const m of ms)if(+m[1]===want){ok.add(m.index);want++;}
      if(ok.size&&t.slice(0,ms[0].index).trim()===''&&ok.has(ms[0].index))return t.replace(re,(m,n,i)=>ok.has(i)?`【請求項${n}】`:m);
    }
    return t;
  }
  // 附屬項只留新增的特徵：去掉「如請求項1所述之…，其中」
  function dependentPart(text){
    const t=squash(text);
    const zh=t.replace(/^(?:一種)?[^，,；;：:]{0,30}?(?:如|依據|依|根據)\s*(?:申請專利範圍\s*)?(?:第\s*\d+\s*項|請求項)[^，,；;：:]*[，,：:]\s*/,'');
    const en=zh.replace(/^(?:The|A|An)\b[^,:;]*?\bclaims?\s+\d+[^,:;]*[,:]\s*/i,'');
    return en.replace(/^(?:其中|且|並且|更|還|wherein|further)[，,\s]*/i,'').trim()||t;
  }
  // claims＝parseClaimSet 的結果；split＝splitClaimElements。no＝'all' 或單一項號
  function claimRows(claims,no,split,max=MAX_ROWS){
    const out=[];
    for(const c of claims){
      if(no!=='all'&&c.number!==no)continue;
      const body=c.is_independent?c.text:dependentPart(c.text),els=split(body),list=els.length?els:[body];
      list.forEach((text,i)=>out.push({claim:c.number,dep:c.dependent_on||null,n:i+1,text}));
    }
    return {rows:out.slice(0,max),cut:Math.max(0,out.length-max)};
  }

  // ── 5. 引用原文 ──
  // 去掉空白後在引證裡定位，回傳引證本身的文字；找不到（跨段拼接）時 exact=false。
  const _ix=new Map();
  function citIndex(citation){
    let x=_ix.get(citation);if(x)return x;
    let s='';const pos=[];for(let i=0;i<citation.length;i++)if(!/\s/.test(citation[i])){s+=citation[i];pos.push(i);}
    x={s,pos,marks:[...s.matchAll(/[【\[](\d{3,5})[】\]]/g)].map(m=>({no:m[1],at:m.index}))};
    if(_ix.size>40)_ix.clear();_ix.set(citation,x);return x;
  }
  const LEAD=/^\s*[【\[]\s*\d{3,5}\s*[】\]]\s*/;
  function locate(citation,quote){
    citation=String(citation);const x=citIndex(citation),q=String(quote||'').replace(/\s+/g,''),i=q?x.s.indexOf(q):-1;
    if(i<0){
      const inside=[...q.matchAll(/[【\[](\d{3,5})[】\]]/g)].map(m=>m[1]);
      return {quote:squash(quote).replace(LEAD,''),paras:[...new Set(inside)],exact:false};
    }
    const before=x.marks.filter(m=>m.at<=i).pop(),inside=x.marks.filter(m=>m.at>i&&m.at<i+q.length);
    return {quote:squash(citation.slice(x.pos[i],x.pos[i+q.length-1]+1)).replace(LEAD,''),paras:[...new Set([before,...inside].filter(Boolean).map(m=>m.no))],exact:true};
  }
  // 段落太長時只引最相關的連續幾句。feat(text)→Set（中文二字詞＋中譯英術語）
  function sentences(text){return String(text).match(/(?:[^。！？!?;；.]|\.(?!\s|$))*(?:[。！？!?;；]|\.(?=\s|$))+\s*|[^。！？!?;；]+$/g)||[String(text)];}
  // 多引一句、多跨一段都要能多對到內容才划算，避免把整串段落都引進來。
  function focus(element,passage,feat){
    passage=String(passage||'');
    const want=[...feat(element)],ss=sentences(passage);if(!want.length||ss.length<2)return passage;
    const fs=ss.map(feat);let best=null;
    for(let i=0;i<ss.length;i++){const got=new Set();let len=0,marks=0;
      for(let j=i;j<Math.min(ss.length,i+4);j++){
        for(const g of want)if(fs[j].has(g))got.add(g);len+=ss[j].length;if(j>i)marks+=(ss[j].match(/[【\[]\s*\d{3,5}\s*[】\]]/g)||[]).length;
        const v=got.size/want.length-len*0.0004-(j-i)*0.03-marks*0.05;if(!best||v>best.v+1e-9)best={v,i,j};
      }}
    return ss.slice(best.i,best.j+1).join('').trim();
  }

  // ── 6. 詞庫對應 ──
  // lex＝{canon(文字), get(正規化後的中文詞)→英文|null}。每個特徵用詞在引用原文裡是：同詞／同義詞／英文／沒看到
  const GENERIC=['一種','一個','包括','包含','其中','所述','以及','用以','用於','具有','進行','根據','依據','第一','第二','第三','多個','複數','至少','方法','裝置','系統','步驟','單元','模組','元件','設備','方式','部分','可以','或者','相關','設置','提供','使用','利用','執行','上述','如果','之間','一者','複數個','至少一','技術','特徵','其他','不同','相同','產生','決定','數量','複數','應用'];
  const GENERIC_EN=new Set(['device','unit','system','method','module','component','element','apparatus','means','step','one','first','second','third','at least one','plurality','use','based on','according to','include','comprise','each','the','a','of']);
  const tokens=s=>[...String(s).matchAll(/[a-z0-9]+/gi)].map(m=>({w:m[0].toLowerCase(),at:m.index,end:m.index+m[0].length}));
  const stem=w=>w.length>4?w.replace(/ies$/,'y').replace(/(?:ing|ed|es|s)$/,''):w;
  // 同一個英文詞的不同詞形：decode／decoder、determining／determination；contact 和 contain 不算
  function alike(a,b){
    if(a===b)return true;const x=stem(a),y=stem(b);if(x===y)return true;
    const [p,q]=x.length<=y.length?[x,y]:[y,x];if(p.length>=4&&q.startsWith(p)&&q.length-p.length<=4)return true;
    let n=0;while(n<p.length&&p[n]===q[n])n++;return n>=6&&n/q.length>=0.55;
  }
  // 回傳引文裡實際出現的字；loose＝內建規則的英文欄是多個可替換的詞，對到其中一個實詞即可
  function findPhrase(text,hay,phrase,loose){
    const p=tokens(phrase).map(t=>t.w);if(!p.length)return '';
    for(let i=0;i+p.length<=hay.length;i++)if(p.every((w,k)=>alike(hay[i+k].w,w)))return text.slice(hay[i].at,hay[i+p.length-1].end);
    if(loose)for(const h of hay)if(p.some(w=>w.length>=4&&!GENERIC_EN.has(w)&&!/^(?:than|with|from|that|code)$/.test(w)&&alike(h.w,w)))return text.slice(h.at,h.end);
    return '';
  }
  function terms(text,lex){
    const out=[],seen=new Set(),stop=new Set(GENERIC.map(lex.canon));
    for(const run of String(text).match(/[㐀-鿿]+/g)||[])for(let i=0;i<run.length-1;){
      let hit=null;
      for(let n=Math.min(10,run.length-i);n>=2;n--){const s=run.slice(i,i+n),c=lex.canon(s),en=lex.get(c);if(en){hit={s,c,en};break;}}
      if(!hit){i++;continue;}
      i+=hit.s.length;
      if(stop.has(hit.c)||GENERIC_EN.has(hit.en.toLowerCase())||seen.has(hit.c))continue;seen.add(hit.c);out.push(hit);
    }
    return out;
  }
  function align(element,quote,lex){
    const T=terms(element,lex),Q=terms(quote,lex),qc=lex.canon(String(quote)),qw=tokens(quote),out=[];quote=String(quote);
    for(const t of T){
      const same=Q.find(q=>q.c===t.c),syn=Q.find(q=>q.en.toLowerCase()===t.en.toLowerCase());
      if(same||qc.includes(t.c))out.push({term:t.s,en:t.en,kind:'same',as:same?same.s:t.s});
      else if(syn)out.push({term:t.s,en:t.en,kind:'syn',as:syn.s});
      else{const f=findPhrase(quote,qw,t.en,lex.loose&&lex.loose(t.c));if(f)out.push({term:t.s,en:t.en,kind:'en',as:f});
      else out.push({term:t.s,en:t.en,kind:'miss',as:''});}
    }
    // 英文請求項：引證的中文詞譯成英文後，有沒有出現在特徵裡
    if(!T.length){const ew=tokens(element);for(const q of Q)if(findPhrase(element,ew,q.en))out.push({term:q.en,en:q.en,kind:'en',as:q.s});}
    return out;
  }

  // ── 7. 引用前請確認 ──
  const day=s=>{const m=String(s||'').match(/^\s*(\d{4})[-\/.年]?(\d{1,2})[-\/.月]?(\d{1,2})日?\s*$/);return m?`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`:'';};
  // cols＝[{name,id,text,date,cells:[{label,level,manual,exact,paras,foreign,links}]}]
  function checks(cols,caseDate){
    const out=[],add=(kind,text)=>out.push({kind,text}),mine=day(caseDate);
    if(!mine)add('todo','還沒填本案最早日（有優先權填優先權日），無法檢查引證日期。');
    for(const c of cols){
      const n=`${c.name}（${c.id}）`,d=day(c.date),marks=citIndex(String(c.text)).marks.map(m=>+m.no);
      if(!d)add('todo',`${n}還沒填公開日。`);
      else if(mine&&d>=mine)add('bad',`${n}公開日 ${d} 不早於本案最早日 ${mine}，不能直接當先前技術引用，請先確認。`);
      if(!marks.length)add('warn',`${n}的文字沒有【0012】這類段落編號，引用時請自行補上段號。`);
      else{
        const gaps=[];for(let i=1;i<marks.length;i++)if(marks[i]!==marks[i-1]+1&&marks[i]!==marks[i-1])gaps.push(`${pad(marks[i-1])}→${pad(marks[i])}`);
        if(gaps.length)add('warn',`${n}段號不連續（${gaps.slice(0,3).join('、')}${gaps.length>3?` 等 ${gaps.length} 處`:''}）。若貼的是節錄可忽略，否則請核對公報。`);
      }
      if(squash(c.text).length<600)add('warn',`${n}只貼了 ${squash(c.text).length} 字，可能只有摘要；「找不到」不代表全文沒有揭露。`);
      const used=c.cells.filter(x=>x.level!=='no'),pick=(f)=>used.filter(f).map(x=>x.label);
      const join=pick(x=>!x.exact),part=used.filter(x=>x.level==='part').map(x=>x.label);
      if(join.length)add('warn',`${n}${join.join('、')} 的引文由不相鄰的句子接成，請回原文確認。`);
      // 分數高但關鍵用詞在引文裡沒出現，最容易誤判成已揭露
      const thin=used.filter(x=>x.level==='yes'&&!x.manual).map(x=>({x,miss:(x.links||[]).filter(l=>l.kind==='miss').map(l=>l.term)})).filter(o=>o.miss.length>=2&&o.miss.length>=o.x.links.length*.35);
      if(thin.length)add('warn',`${n}${thin.map(o=>`${o.x.label}（${o.miss.slice(0,4).join('、')}）`).join('、')} 標為有對應，但括號內的用詞在引文裡沒看到，請優先核對。`);
      if(part.length)add('warn',`${n}${part.join('、')} 只有部分對應，請確認後再寫成已揭露。`);
      if(used.some(x=>x.foreign))add('todo',`${n}是外文，意見書引用時請補中文翻譯。`);
    }
    return out;
  }
  const pad=n=>String(n).padStart(4,'0');

  // ── 8. 意見書逐句格式：特徵【[0012] 原文】 ──
  // 只輸出比對事實與差異，不自動下新穎性／進步性結論。
  // rows＝[{claim,label,text}]；cols 同上，cells 另含 quote；by[e]＝採用哪一欄（-1 沒有）；main＝主要引證欄
  function opinionText(rows,cols,by,main){
    const cite=x=>`${x.paras.length?x.paras.map(p=>`[${p}]`).join('、')+' ':''}${x.quote}${x.foreign?' —（請補中譯）':''}${x.level==='part'?'〔待確認〕':''}`;
    const out=[];
    for(const no of [...new Set(rows.map(r=>r.claim))]){
      const es=rows.map((r,e)=>e).filter(e=>rows[e].claim===no),gap=[];
      const lines=es.map(e=>{
        const t=rows[e].text.replace(/[；;。.，,\s]+$/,''),m=cols[main].cells[e],k=by[e];
        if(m.level!=='no'&&(k===main||k<0))return `${t}【${cite(m)}】`;
        gap.push(t);
        return `${t}【${cols[main].name}未見對應${k>=0?`；${cols[k].name} ${cite(cols[k].cells[e])}`:''}】`;
      });
      out.push(`${no}、本案請求項${no}，與${cols[main].name}（${cols[main].id}）逐一比對：\n「${lines.join('；\n')}」`+(gap.length?`\n依上述比對，差異在於${cols[main].name}未見「${gap.join('」、「')}」。`:''));
    }
    return out.join('\n\n');
  }

  return {MAX_ROWS,MAX_COLS,numberClaims,dependentPart,claimRows,locate,focus,alike,terms,align,checks,day,opinionText,KEY,singlesFirst,YES,PART,MAX_CITS,LABEL,level,cellState,bestCombo,voteId,load,setVote,normalize,merge,whereOf,dedupe,squash};
});
