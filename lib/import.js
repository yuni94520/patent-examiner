// 函式庫 import（引證匯入）：解析 TIPO、PQAI、標記格式。
// 更新會影響：不影響分數與排序。版本與相依關係見 lib/manifest.js。
// Adaptive parser retained from v3.6: TIPO / PQAI / marked citations / TSV
const PATENT_ID_RE=/^(?:[A-Z]{2,3}\d{4,}[A-Z]\d?|TW[I]?\d{5,}[A-Z]?|I\d{5,}|\d{7,10})$/i;
const TIPO_LABELS=['公告號','公告日','公開號','公開日','申請號','申請日','專利名稱','優先權','IPC','發明人','申請人','代理人','類別碼','摘要'];
function normalizeBatchText(raw=''){
  return String(raw).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').trim();
}
function looksLikePatentId(v=''){return PATENT_ID_RE.test(String(v).trim().replace(/\s+/g,''));}
function parseTSVRecords(raw){
  // RFC4180-like TSV parser: supports quoted abstracts containing line breaks / tabs.
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<raw.length;i++){
    const ch=raw[i];
    if(quoted){
      if(ch==='"'&&raw[i+1]==='"'){field+='"';i++;}
      else if(ch==='"')quoted=false;
      else field+=ch;
    }else{
      if(ch==='"'&&field==='')quoted=true;
      else if(ch==='\t'){row.push(field);field='';}
      else if(ch==='\n'){row.push(field);rows.push(row);row=[];field='';}
      else field+=ch;
    }
  }
  row.push(field);if(row.some(x=>String(x).trim()))rows.push(row);
  return rows;
}
function parsePQAI(raw){
  if(!/Publication\s+Number\s*\t\s*Title\s*\(English\)\s*\t\s*Abstract\s*\(English\)/i.test(raw))return null;
  const rows=parseTSVRecords(raw);if(rows.length<2)return null;
  const header=rows[0].map(x=>x.trim().toLowerCase());
  const idI=header.findIndex(x=>x==='publication number');
  const titleI=header.findIndex(x=>x.startsWith('title'));
  const absI=header.findIndex(x=>x.startsWith('abstract'));
  if(idI<0||titleI<0||absI<0)return null;
  const citations=[];
  rows.slice(1).forEach((r,idx)=>{
    const id=(r[idI]||'').trim().replace(/\s+/g,'');
    if(!looksLikePatentId(id))return;
    const title=(r[titleI]||'').trim(),abstract=(r[absI]||'').trim();
    const scoring=[title,abstract].filter(Boolean).join('\n');
    if(!scoring)return;
    citations.push({citation_id:id,citation_text:scoring,raw_text:r.join('\t'),source_format:'PQAI TSV',metadata:{publication_no:id,title,abstract,row_index:idx+2}});
  });
  return citations.length?citations:null;
}
function parseGenericPatentTSV(raw){
  if(!raw.includes('\t'))return null;
  const rows=parseTSVRecords(raw),citations=[];
  for(const r of rows){
    const id=(r[0]||'').trim().replace(/\s+/g,'');
    if(!looksLikePatentId(id)||r.length<2)continue;
    const title=(r[1]||'').trim(),abstract=r.slice(2).join('\t').trim();
    const scoring=[title,abstract].filter(Boolean).join('\n');
    if(scoring)citations.push({citation_id:id,citation_text:scoring,raw_text:r.join('\t'),source_format:'Patent TSV',metadata:{publication_no:id,title,abstract}});
  }
  return citations.length>=2?citations:null;
}
function splitTIPOBlocks(raw){
  const lines=raw.split('\n');const starts=[];
  for(let i=0;i<lines.length;i++){
    const cur=lines[i].trim();if(!/^\d{1,4}$/.test(cur))continue;
    let j=i+1;while(j<lines.length&&!lines[j].trim())j++;
    if(j<lines.length&&new RegExp(`^(?:${TIPO_LABELS.join('|')})\\s*[:：\\t ]`).test(lines[j].trim()))starts.push(i);
  }
  if(!starts.length)return null;
  // If first record has no explicit "1" (common TIPO copy), keep the preamble as record #1.
  if(starts[0]>0)starts.unshift(0);
  const blocks=[];
  for(let k=0;k<starts.length;k++){
    let a=starts[k],b=k+1<starts.length?starts[k+1]:lines.length;
    let block=lines.slice(a,b).join('\n').trim();
    block=block.replace(/^\s*\d{1,4}\s*\n/,'').trim();
    if(block)blocks.push(block);
  }
  return blocks.length>=2?blocks:null;
}
function parseTIPOBlock(block,idx){
  const lines=block.split('\n').map(x=>x.trimEnd());
  const meta={};let title=[],abstract=[];let inAbstract=false;
  const fieldRe=/^(公告號|公告日|公開號|公開日|申請號|申請日|專利名稱|優先權|IPC|發明人|申請人|代理人|類別碼|摘要)\s*[:：\t ]\s*(.*)$/;
  for(let i=0;i<lines.length;i++){
    const line=lines[i].trim();if(!line)continue;
    const m=line.match(fieldRe);
    if(m){
      const key=m[1],val=m[2].trim();inAbstract=key==='摘要';
      if(key==='公開號')meta.publication_no=val.split(/\s+/)[0];
      else if(key==='公告號')meta.grant_no=val.split(/\s+/)[0];
      else if(key==='申請號')meta.application_no=val.split(/\s+/)[0];
      else if(key==='IPC')meta.ipc=val;
      else if(key==='申請人')meta.applicant=val;
      else if(key==='專利名稱'){if(val)title.push(val);inAbstract=false;}
      else if(key==='摘要'){if(val)abstract.push(val);}
      continue;
    }
    // English title usually follows the Chinese title; abstract may be bilingual/multiline.
    if(inAbstract){abstract.push(line);continue;}
    const prev=lines.slice(0,i).reverse().find(x=>x.trim());
    if(prev&&/^專利名稱\s*[:：\t ]/.test(prev.trim()))title.push(line);
  }
  // v3.8: publication number has highest priority. If TIPO omits the "公開號" label
  // for the first record, prefer a standalone patent number appearing before bibliographic fields.
  const firstLabelIndex=lines.findIndex(x=>/^(公告號|公告日|公開號|公開日|申請號|申請日|專利名稱|優先權|IPC|發明人|申請人|代理人|類別碼|摘要)\s*[:：\t ]/.test(x.trim()));
  const preamble=(firstLabelIndex>0?lines.slice(0,firstLabelIndex):lines.slice(0,3))
    .map(x=>x.trim().replace(/\s+/g,'')).find(x=>looksLikePatentId(x));
  const id=(meta.publication_no||preamble||meta.grant_no||meta.application_no||`TIPO_${idx+1}`).replace(/\s+/g,'');
  let scoring=[...title,...abstract].filter(Boolean).join('\n').trim();
  if(!scoring){
    // Defensive fallback: remove pure bibliographic rows, retain technical prose.
    scoring=lines.filter(line=>line&&!new RegExp(`^(?:${TIPO_LABELS.filter(x=>x!=='專利名稱'&&x!=='摘要').join('|')})\\s*[:：\\t ]`).test(line)&&!/^\d+$/.test(line)).join('\n');
  }
  return {citation_id:id,citation_text:scoring,raw_text:block,source_format:'TIPO list',metadata:meta};
}
function parseTIPO(raw){
  const blocks=splitTIPOBlocks(raw);if(!blocks)return null;
  const citations=blocks.map(parseTIPOBlock).filter(x=>x.citation_text&&x.citation_text.trim());
  return citations.length>=2?citations:null;
}
function parseMarkedCitations(raw){
  const pattern=/(?:引證\s*\d+|D\d+|Reference\s*\d+)\s*[\(（]([^）\)]+)[\)）]/gi,matches=[...raw.matchAll(pattern)];
  if(!matches.length)return null;
  return matches.map((m,i)=>({citation_id:m[1].trim(),citation_text:raw.substring(m.index+m[0].length,i+1<matches.length?matches[i+1].index:raw.length).trim(),raw_text:raw.substring(m.index,i+1<matches.length?matches[i+1].index:raw.length).trim(),source_format:'Marked citations',metadata:{}})).filter(x=>x.citation_text);
}
function parseLegacyBlocks(raw){
  const blocks=raw.split(/\n\s*===\s*\n|\n\s*\n\s*\n/).map(x=>x.trim()).filter(Boolean);
  return blocks.map((b,i)=>{
    const lines=b.split(/\n/).map(x=>x.trim()).filter(Boolean),first=(lines[0]||'').replace(/\s+/g,'');
    if(lines.length>1&&looksLikePatentId(first))return{citation_id:first,citation_text:lines.slice(1).join('\n'),raw_text:b,source_format:'Legacy blocks',metadata:{publication_no:first}};
    return{citation_id:`Citation_${i+1}`,citation_text:b,raw_text:b,source_format:'Legacy blocks',metadata:{}};
  });
}
function parseBatchCitationsDetailed(rawText){
  const raw=normalizeBatchText(rawText);if(!raw)return{format:'empty',citations:[],warnings:[]};
  const strategies=[
    ['PQAI TSV',parsePQAI],
    ['Marked citations',parseMarkedCitations],
    ['TIPO list',parseTIPO],
    ['Patent TSV',parseGenericPatentTSV]
  ];
  for(const [format,fn] of strategies){
    try{const citations=fn(raw);if(citations&&citations.length)return{format,citations,warnings:[]};}catch(e){console.warn('batch parser',format,e);}
  }
  const citations=parseLegacyBlocks(raw);
  const warnings=citations.some(c=>/^Citation_/.test(c.citation_id))?['無法辨識部分案號；已使用 Citation_N。建議確認原始欄位是否包含公開號。']:[];
  return{format:'Legacy / generic',citations,warnings};
}
function parseBatchCitations(rawText){return parseBatchCitationsDetailed(rawText).citations;}
function updateBatchParseInfo(){
  const el=document.getElementById('batchParseInfo'),ta=document.getElementById('mCits');if(!el||!ta)return;
  const raw=ta.value;if(!raw.trim()){el.textContent='尚未解析';el.style.color='var(--mt)';return;}
  const p=parseBatchCitationsDetailed(raw),ids=p.citations.slice(0,4).map(x=>x.citation_id).join(' · ');
  el.textContent=`✓ 自動辨識：${p.format} ｜ ${p.citations.length} 筆${ids?' ｜ '+ids+(p.citations.length>4?' …':''):''}${p.warnings.length?' ｜ ⚠ '+p.warnings.join('；'):''}`;
  el.style.color=p.citations.length>1?'var(--a2)':'var(--a3)';
}
let _batchParseTimer=null;
