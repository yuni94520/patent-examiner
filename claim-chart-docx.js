// Claim chart 的 Word 檔（.docx）。在瀏覽器裡直接組檔，不連網、不用外部套件。
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ClaimChartDocx=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const enc=new TextEncoder();
  const x=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const FONT='<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="標楷體" w:cs="Times New Roman"/>';
  // run＝文字或 {t,b粗體,c顏色,h底色,s半點字級}
  const run=r=>{if(typeof r==='string')r={t:r};return `<w:r><w:rPr>${FONT}${r.b?'<w:b/>':''}${r.c?`<w:color w:val="${r.c}"/>`:''}<w:sz w:val="${r.s||20}"/><w:szCs w:val="${r.s||20}"/>${r.h?`<w:shd w:val="clear" w:color="auto" w:fill="${r.h}"/>`:''}</w:rPr><w:t xml:space="preserve">${x(r.t)}</w:t></w:r>`;};
  const para=(runs,after=60)=>`<w:p><w:pPr><w:spacing w:after="${after}"/></w:pPr>${[].concat(runs).map(run).join('')}</w:p>`;
  const cell=(paras,w,fill)=>`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${fill?`<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`:''}</w:tcPr>${paras.join('')||'<w:p/>'}</w:tc>`;
  // table＝{widths:[…],head:[文字],rows:[[{paras,fill}]]}
  function table(t){
    const b=['top','left','bottom','right','insideH','insideV'].map(k=>`<w:${k} w:val="single" w:sz="4" w:space="0" w:color="8A8A8A"/>`).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="${t.widths.reduce((a,c)=>a+c,0)}" w:type="dxa"/><w:tblBorders>${b}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${t.widths.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
      +`<w:tr><w:trPr><w:tblHeader/></w:trPr>${t.head.map((h,i)=>cell([para({t:h,b:1})],t.widths[i],'E7ECEE')).join('')}</w:tr>`
      +t.rows.map(r=>`<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c,i)=>cell(c.paras,t.widths[i],c.fill)).join('')}</w:tr>`).join('')+'</w:tbl>';
  }
  const CRC=(()=>{const t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[i]=c>>>0;}return t;})();
  const crc=u=>{let c=0xFFFFFFFF;for(const b of u)c=CRC[(c^b)&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;};
  // 不壓縮的 zip；檔名都是英數字
  function zip(files){
    const parts=[],dir=[];let off=0;
    const rec=(sig,mid,name)=>{const u=new Uint8Array(4+mid.length*2+name.length),v=new DataView(u.buffer);v.setUint32(0,sig,true);mid.forEach((n,i)=>v.setUint16(4+i*2,n,true));u.set(name,4+mid.length*2);return u;};
    const lo=n=>n&0xFFFF,hi=n=>n>>>16;
    for(const [name,text] of files){
      const n=enc.encode(name),d=enc.encode(text),c=crc(d),core=[20,0,0,0,33,lo(c),hi(c),lo(d.length),hi(d.length),lo(d.length),hi(d.length),n.length,0]; // 日期固定 1980-01-01
      const h=rec(0x04034b50,core,n);parts.push(h,d);
      dir.push(rec(0x02014b50,[20,...core,0,0,0,0,0,lo(off),hi(off)],n));off+=h.length+d.length;
    }
    const size=dir.reduce((a,u)=>a+u.length,0);
    const end=rec(0x06054b50,[0,0,files.length,files.length,lo(size),hi(size),lo(off),hi(off),0],new Uint8Array(0));
    const all=[...parts,...dir,end],out=new Uint8Array(all.reduce((a,u)=>a+u.length,0));let p=0;for(const u of all){out.set(u,p);p+=u.length;}
    return out;
  }
  function build(body){
    const H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    return zip([
      ['[Content_Types].xml',H+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
      ['_rels/.rels',H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/document.xml',H+`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>`]
    ]);
  }
  return {MIME:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',WIDTH:15138,para,table,build};
});
