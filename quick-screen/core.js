// 競賽快篩：把多次檢索的結果合成一份清單，排出最該先讀的幾篇，並提示「這批可能沒有最佳引證」。
// 純邏輯，不碰畫面、不連網（向量由畫面端傳入）、不改任何相似度分數。名次沿用 citation-ranker.js。
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.QuickScreen=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  // 最高接近度的門檻。取自審查官 102 件意見書的留一測試（每件 31 篇候選，拿掉引證1 前後對照）。
  // 意見書候選的主題差很遠；主題相近的真實清單上，這個訊號弱很多，所以只當提示，換不換仍以「前 10 篇都不對」為準。
  const LOW=0.10,HIGH=0.20,MIN_DOCS=10,WINDOW=5;
  const normId=id=>String(id).normalize('NFKC').toUpperCase().replace(/[\s/,.-]/g,'').replace(/^(WO|US)(\d{4})0*(\d+)/,'$1$2$3');

  // rounds：[{name,citations:[{citation_id,citation_text}]}]。同一篇只留文字最長的一份，並記下它在各式子的平台名次。
  function merge(rounds){
    const by=new Map();
    rounds.forEach((r,ri)=>r.citations.forEach((c,i)=>{
      const auto=/^(Citation|TIPO)_\d+$/.test(c.citation_id),key=auto?`${ri}:${c.citation_id}`:normId(c.citation_id),hit=by.get(key),at={round:ri,place:i+1};
      if(!hit){by.set(key,{id:c.citation_id,text:String(c.citation_text||''),ipc:c.ipc||[],seen:[at]});return;}
      if(!hit.ipc.length&&c.ipc)hit.ipc=c.ipc;
      if(!hit.seen.some(s=>s.round===ri))hit.seen.push(at);
      if(String(c.citation_text||'').length>hit.text.length)hit.text=String(c.citation_text);
    }));
    return [...by.values()];
  }

  // 每個特徵在每篇引證最佳段落（連續 1～5 句）裡，關鍵詞（按本批稀有度加權）對到幾成。
  function coverage(elements,docs){
    const N=docs.length,df=new Map();
    for(const d of docs){const s=new Set();for(const v of d.sentences)for(const t of v.keys())s.add(t);for(const t of s)df.set(t,(df.get(t)||0)+1);}
    const w=t=>Math.log((N+1)/((df.get(t)||0)+0.5)),claimHan=elements.some(e=>[...e.keys()].some(t=>t.startsWith('z:')));
    return elements.map(el=>docs.map(d=>{
      const terms=[...el.keys()].filter(t=>(claimHan&&d.han)||t.startsWith('e:')),all=terms.reduce((a,t)=>a+w(t),0);
      if(!all)return null; // 沒有可比的詞（例如英文引證而詞庫查不到這個特徵的英文），不是「沒揭露」
      let best=0;
      for(let i=0;i<d.sentences.length;i++){
        const got=new Set();let sum=0;
        for(let k=0;k<WINDOW&&i+k<d.sentences.length;k++)for(const t of terms)if(!got.has(t)&&d.sentences[i+k].has(t)){got.add(t);sum+=w(t);}
        if(sum>best)best=sum;
      }
      return best/all;
    }));
  }

  // 燈號只看最高接近度。red＝先換式子；yellow＝讀前幾篇再決定；green＝值得細讀。
  function verdict(scores){
    const n=scores.length,top=n?Math.max(...scores):0;
    if(n<MIN_DOCS)return {level:'few',top};
    return {level:top<LOW?'red':top<HIGH?'yellow':'green',top};
  }

  // 前幾名都沒對到的特徵：換式子時優先補這些詞。
  function weakElements(cov,order,k=5,below=0.25){
    const top=order.slice(0,k);
    return cov.map((row,i)=>{const v=top.map(j=>row[j]).filter(x=>x!=null);return {index:i,best:v.length?Math.max(...v):null};}).filter(x=>x.best!=null&&x.best<below);
  }

  const EN_STOP=new Set('the and for with from that this which wherein said having comprising comprises comprise includes including include based first second third one more least are were been has have into between each other such may can being thereof when where then than method device system apparatus invention present embodiment according provided used using configured unit module data plurality corresponding respectively disclosed discloses provides'.split(' '));
  function candidates(text){
    const out=new Set();
    for(const run of String(text).match(/[一-鿿]+/g)||[])for(let n=3;n<=8;n++)for(let i=0;i+n<=run.length;i++){const g=run.slice(i,i+n);if(!/^[的之於與及或在該所一係為以和並其而]|[的之於與及或在該所一係為以和並其而]$|[的該]|所述|其中|包括|包含|用於|根據|以及|進行/.test(g))out.add(g);}
    const words=String(text).toLowerCase().match(/[a-z][a-z0-9-]{2,}/g)||[];
    for(let i=0;i<words.length;i++){if(EN_STOP.has(words[i]))continue;if(words[i].length>=5)out.add(words[i]);if(words[i+1]&&!EN_STOP.has(words[i+1])&&words[i+1].length>=3)out.add(words[i]+' '+words[i+1]);}
    return out;
  }
  // 回饋詞：前幾名常用、整批少見、請求項沒寫到的詞，用來當下一個檢索式的同義詞。
  // isTerm(詞) 由畫面端提供（查詞庫），只留真正的技術用語，避免切出半個詞。
  function feedbackTerms(claim,texts,order,{top=5,limit=12,isTerm=()=>true}={}){
    const sets=texts.map(candidates),head=order.slice(0,top),have=String(claim).toLowerCase(),cnt=new Map();
    for(const i of head)for(const t of sets[i])cnt.set(t,(cnt.get(t)||0)+1);
    const list=[];
    for(const [t,c] of cnt){
      if(c<2||have.includes(t)||!isTerm(t))continue;
      const df=sets.reduce((a,s)=>a+s.has(t),0),rare=Math.log((texts.length+1)/(df+0.5));
      list.push({term:t,score:c*rare*(1+Math.min(t.length,6)/12)});
    }
    list.sort((a,b)=>b.score-a.score||b.term.length-a.term.length);
    const out=[];
    const overlap=(a,b)=>{if(a.includes(b)||b.includes(a))return true;if(!/[一-鿿]/.test(a+b))return a.split(' ').some(x=>b.split(' ').includes(x));for(let i=0;i+2<=a.length;i++)if(b.includes(a.slice(i,i+2)))return true;return false;};
    for(const x of list){if(out.some(y=>overlap(x.term,y.term)))continue;out.push(x);if(out.length>=limit)break;}
    return out.map(x=>x.term);
  }

  // 各式子帶進前十名幾篇：看得出哪個式子有用。
  function roundStats(rounds,docs,order){
    const top=new Set(order.slice(0,10));
    return rounds.map((r,ri)=>({name:r.name,total:r.citations.length,added:docs.filter(d=>d.seen[0].round===ri).length,inTop10:docs.filter((d,i)=>top.has(i)&&d.seen.some(s=>s.round===ri)).length}));
  }
  // 表格（CSV 或從 Excel 複製的 TSV）：看標題列找出號碼、名稱、摘要、請求項。認不出標題列就回傳 null，交給網頁原有的解析器。
  const HEAD={id:/^(id|publication ?(number|no\.?)|公開[／/]?公告號|公開號|公告號|公開公告號|專利號)$/i,title:/^(title.*|專利名稱.*|名稱.*|發明名稱.*)$/i,abs:/^(abstract.*|摘要.*)$/i,claims:/^(claims?.*|請求項.*|申請專利範圍.*|專利範圍.*)$/i,ipc:/^(ipc.*|國際專利分類.*|國際分類.*)$/i};
  function rowsOf(raw,sep){
    const rows=[];let row=[],f='',q=false;
    for(let i=0;i<raw.length;i++){const ch=raw[i];
      if(q){if(ch==='"'){if(raw[i+1]==='"'){f+='"';i++;}else q=false;}else f+=ch;}
      else if(ch==='"'&&f==='')q=true;
      else if(ch===sep){row.push(f);f='';}
      else if(ch==='\n'){row.push(f);rows.push(row);row=[];f='';}
      else f+=ch;}
    row.push(f);rows.push(row);return rows.filter(r=>r.some(x=>x.trim()));
  }
  // IPC 細分類：「H10B 12/00(2023.01); G06F 3/06」→ ["H10B12/00","G06F3/06"]
  const ipcCodes=s=>[...new Set([...String(s||'').toUpperCase().matchAll(/([A-H]\d{2}[A-Z])[\s-]*0*(\d{1,4})\/(\d{2,6})/g)].map(m=>`${m[1]}${m[2]}/${m[3]}`))];
  // 直接從 GPSS 結果頁複製的清單：儲存格內有換行，所以用「序號＋日期」切開每一筆，再依標題列對欄位。
  function parseGpss(raw){
    const head=raw.match(/^.*序號\t.*公開公告號\t.*專利名稱.*$/m);if(!head)return null;
    const cols=head[0].slice(head[0].indexOf('序號')).split('\t').map(x=>x.trim()),at=n=>cols.indexOf(n),body=raw.slice(head.index+head[0].length);
    const starts=[...body.matchAll(/^[ \t]*\d+[ \t]*\t(?=[^\n]*\d{4}\/\d{2}\/\d{2}\t)/gm)].map(m=>m.index);
    const citations=starts.map((s,i)=>{
      const f=body.slice(s,starts[i+1]).trim().split('\t').map(x=>x.trim()),get=n=>at(n)<0?'':f[at(n)]||'';
      return {citation_id:get('公開公告號'),citation_text:[get('專利名稱'),get('摘要'),get('專利範圍')].filter(Boolean).join('\n'),ipc:ipcCodes(get('IPC'))};
    }).filter(c=>/^[A-Z]{2}/.test(c.citation_id)&&c.citation_text);
    return citations.length?{citations,titleOnly:at('摘要')<0&&at('專利範圍')<0}:null;
  }
  // 重排前幾名最常見的 IPC 細分類，拿來開 IPC 那一路。
  function ipcTally(docs,order,{top=30,limit=6}={}){
    const n=new Map();for(const i of order.slice(0,top))for(const c of docs[i].ipc||[])n.set(c,(n.get(c)||0)+1);
    return [...n].filter(x=>x[1]>1).sort((a,b)=>b[1]-a[1]).slice(0,limit).map(([code,count])=>({code,count}));
  }
  const features=text=>String(text).split('\n').map(l=>[...new Set(l.split(/[、，,;；|]|\sOR\s/i).map(t=>t.replace(/[()（）@="“”]/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean))]).filter(l=>l.length);
  const day8=s=>{const d=String(s||'').replace(/\D/g,'');return d.length===8?d:'';};
  // GPSS 進階檢索的檢索式。features：每行一個特徵，第一行是必要技術特徵，同義詞用頓號或逗號隔開。
  // 欄位路：逐級收窄；IPC 路：只要求必要特徵，避免引證的 IPC 不同時整篇漏掉。
  function gpssQueries(featureText,ipcText='',before=''){
    const feats=features(featureText);
    if(!feats.length)return [];
    const g=(t,f='')=>`(${t.join(' OR ')})${f&&'@'+f}`,[key,...rest]=feats,ipc=ipcCodes(ipcText),day=day8(before),end=day?[`ID=:${day}`]:[];
    const and=(...p)=>[...p,...end].join(' AND '),both=`(${g(key,'TI')} OR ${g(key,'CL')})`,any=rest.map(t=>g(t));
    const out=[{route:'欄位',name:'必要特徵限標題或專利範圍',q:and(both,...any)},{route:'欄位',name:'必要特徵限標題',q:and(g(key,'TI'),...any)}];
    if(rest.length)out.push({route:'欄位',name:'必要特徵限標題，其他特徵限專利範圍',q:and(g(key,'TI'),...rest.map(t=>g(t,'CL')))});
    if(ipc.length){const ic=`(${ipc.map(c=>'IC='+c).join(' OR ')})`;out.push({route:'IPC',name:'IPC 加必要特徵（不限欄位）',q:and(ic,g(key))},{route:'IPC',name:'IPC 加必要特徵（限標題或專利範圍）',q:and(ic,both)});}
    return out.map(x=>({...x,bytes:new TextEncoder().encode(x.q).length}));
  }
  // Google Patents 的檢索式。2026-12-27 在網站上實測後才定的寫法：
  // 1. 欄位外面要再包一層括號並寫出 AND。TI=(A) (B) 會讓 B 也只查標題。
  // 2. 不轉換繁簡，所以每個中文詞都補上簡體。simplify 由呼叫端傳入（網頁用 ZhCanon.chars）。
  // 3. 網址裡的日期要放在 before 參數，寫在 q 裡會查不到；貼進檢索框則寫 before:publication:日期。
  function googleQueries(featureText,ipcText='',before='',simplify=t=>t){
    const feats=features(featureText).map(l=>[...new Set(l.flatMap(t=>[t,simplify(t)]))].map(t=>/\s/.test(t)?`"${t}"`:t));
    if(!feats.length)return [];
    const [key,...rest]=feats,or=t=>`(${t.join(' OR ')})`,f=(k,t)=>`(${k}=${or(t)})`,both=`(${f('TI',key)} OR ${f('CL',key)})`,cpc=ipcCodes(ipcText).map(c=>`CPC=${c.replace(/\/0+$/,'')}/low`),day=day8(before);
    const out=[{route:'欄位',name:'必要特徵限標題或專利範圍',p:[both,...rest.map(or)]},{route:'欄位',name:'必要特徵限標題',p:[f('TI',key),...rest.map(or)]}];
    if(rest.length)out.push({route:'欄位',name:'必要特徵限標題，其他特徵限專利範圍',p:[f('TI',key),...rest.map(t=>f('CL',t))]});
    if(cpc.length)out.push({route:'IPC',name:'CPC 加必要特徵（限標題或專利範圍）',p:[or(cpc),both]});
    return out.map(({route,name,p})=>{const q=p.join(' AND ');return {route,name,q:q+(day?` before:publication:${day}`:''),url:'https://patents.google.com/?q='+encodeURIComponent(q)+(day?`&before=publication:${day}`:'')+'&num=100'};});
  }
  const GPSS_MAX=1900; // GPSS 進階檢索框的上限（中文一字 3 Byte）
  function parseTable(raw){
    raw=String(raw).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
    const gpss=parseGpss(raw);if(gpss)return gpss;
    for(const sep of ['\t',',']){
      const rows=rowsOf(raw,sep);
      for(let h=0;h<Math.min(3,rows.length);h++){ // Google Patents 的 CSV 第一列是檢索網址，標題列在第二列
        const head=rows[h].map(x=>x.trim()),col={};
        for(const k in HEAD)col[k]=head.map((x,i)=>HEAD[k].test(x)?i:-1).filter(i=>i>=0);
        if(!col.id.length||!col.title.length)continue;
        const pick=(r,k)=>col[k].map(i=>(r[i]||'').trim()).filter(Boolean).join('\n');
        const citations=rows.slice(h+1).map(r=>({citation_id:col.id.map(i=>(r[i]||'').trim()).find(Boolean)||'',citation_text:[pick(r,'title'),pick(r,'abs'),pick(r,'claims')].filter(Boolean).join('\n'),ipc:ipcCodes(pick(r,'ipc'))})).filter(c=>c.citation_id&&c.citation_text);
        if(citations.length)return {citations,titleOnly:!col.abs.length&&!col.claims.length};
      }
    }
    return null;
  }
  // ── 向量複排（選用）：只重排關鍵詞排序的前 VEC_TOP 名，其餘名次不動 ──
  const VEC_TOP=30,VEC_SEGS=12,INSTRUCT='Instruct: Given a patent claim, retrieve prior art patent passages that disclose the same technical features\nQuery:';
  // 切段：中日文約 300 字、其他約 900 字元，在句尾切開。長文只取前 VEC_SEGS 段。
  function segments(text){
    const t=String(text),max=(t.match(/[\u4e00-\u9fff]/g)||[]).length>=0.2*t.length?300:900,out=[];let cur='';
    for(const s of t.split(/(?<=[。；;\n])|(?<=\. )/)){if(!s.trim())continue;if(cur&&cur.length+s.length>max){out.push(cur);cur='';}cur+=s;}
    if(cur)out.push(cur);return (out.length?out:[t.slice(0,max)]).slice(0,VEC_SEGS);
  }
  const cosine=(a,b)=>{let d=0,x=0,y=0;for(let i=0;i<a.length;i++){d+=a[i]*b[i];x+=a[i]*a[i];y+=b[i]*b[i];}return x&&y?d/Math.sqrt(x*y):0;};
  const zs=v=>{const m=v.reduce((a,b)=>a+b,0)/v.length,sd=Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/v.length)||1;return v.map(x=>(x-m)/sd);};
  // embed(文字陣列) → 向量陣列。回傳新名次；每篇取最像的一段，與關鍵詞接近度標準化後各占一半。
  async function rerank(claim,texts,scores,order,embed){
    const head=order.slice(0,VEC_TOP);if(head.length<3)return {order,sim:{}};
    const segs=head.map(i=>segments(texts[i])),[q,...v]=await embed([INSTRUCT+claim,...segs.flat()]);
    let k=0;const sim=segs.map(s=>Math.max(...s.map(()=>cosine(q,v[k++]))));
    const a=zs(head.map(i=>scores[i])),b=zs(sim),mix=new Map(head.map((i,j)=>[i,a[j]+b[j]]));
    return {order:[...head].sort((x,y)=>mix.get(y)-mix.get(x)).concat(order.slice(VEC_TOP)),sim:Object.fromEntries(head.map((i,j)=>[i,sim[j]]))};
  }
  return {gpssQueries,googleQueries,ipcTally,ipcCodes,GPSS_MAX,segments,rerank,VEC_TOP,parseTable,merge,coverage,verdict,weakElements,feedbackTerms,roundStats,normId,LOW,HIGH,MIN_DOCS};
});
