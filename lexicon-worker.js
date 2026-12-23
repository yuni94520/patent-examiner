// v4.5.5：在背景執行緒下載並整理詞庫，網頁不會因 42 萬詞而凍結。
// 訊息：{id,op:'loadBuiltin',url} → {id,ok,count,bytes,sample}
//       {id,op:'prepare',useBuiltin,user:[詞條…]} → {id,ok,packed}（見 LexiconPrep.pack）（內建詞條排在前面，與主執行緒順序相同）
importScripts('zh-canon.js','lexicon-prep.js');
let builtin=null;
const canon=s=>self.ZhCanon?self.ZhCanon.canon(String(s)):String(s);
self.onmessage=async e=>{
  const m=e.data||{};
  try{
    if(m.op==='loadBuiltin'){
      const r=await fetch(m.url);if(!r.ok)throw new Error('HTTP '+r.status);
      const txt=await r.text();builtin=LexiconPrep.parseTsv(txt);
      self.postMessage({id:m.id,ok:true,count:builtin.length,bytes:txt.length*2,sample:builtin.slice(0,5)});
    }else if(m.op==='prepare'){
      const entries=(m.useBuiltin&&builtin?builtin:[]).concat(m.user||[]);
      const buf=new TextEncoder().encode(LexiconPrep.pack(LexiconPrep.prepare(entries,canon))).buffer;
      self.postMessage({id:m.id,ok:true,packed:buf},[buf]);  // 以 ArrayBuffer 轉移，主執行緒免逐字複製
    }else throw new Error('unknown op '+m.op);
  }catch(err){self.postMessage({id:m.id,ok:false,error:String(err&&err.message||err)});}
};
