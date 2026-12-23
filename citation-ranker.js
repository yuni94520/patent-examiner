// 批次排序：從多篇引證中找出最接近請求項的一篇。全部在瀏覽器計算，不呼叫模型，也不送出任何文字。
// 作法：
//   1. 每個技術特徵在每篇引證各找一段最佳對應段落（連續 1～5 句），合起來是該篇的重點內容。
//   2. 用本批引證計算詞的稀有度：每篇都有的通用詞幾乎不加分，只有少數篇才有的詞加分最多。
//   3. 整篇與重點內容各自和請求項算餘弦，兩者平均：短引證看整篇，全文引證不會被無關段落稀釋。
//   4. 外文引證只比英文術語，不因為沒有中文字而被扣分。
// 詞的格式：'z:' 開頭是中文二字詞，'e:' 開頭是英文術語（中文詞已由詞庫中譯英）。
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CitationRanker=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const WINDOW=5,WHOLE=0.5,MIN_CJK=0.2;
  const add=(into,v)=>{for(const [t,n] of v)into.set(t,(into.get(t)||0)+n);return into;};
  // 請求項與漢字為主（或日文）的引證比中文詞＋英文術語；其他外文引證只比英文術語。
  function usesHan(text){
    const s=String(text),han=(s.match(/[\u4e00-\u9fff]/g)||[]).length;
    return han/Math.max(1,s.length)>=MIN_CJK||/[ぁ-んァ-ヶ]{3}/.test(s);
  }
  // sentences：[Map(詞→次數)]。段落＝連續 1～5 句。
  function representative(elements,sentences,weight,allowed,win){
    if(sentences.length<=1)return sentences[0]||new Map();
    const picked=new Set();
    for(const el of elements){
      const terms=[...el.keys()].filter(allowed);let best=-1,at=0,len=1;
      const hits=sentences.map(s=>terms.filter(t=>s.has(t)));
      for(let i=0;i<sentences.length;i++){
        const seen=new Set();let sum=0;
        for(let k=0;k<win&&i+k<sentences.length;k++){
          for(const t of hits[i+k])if(!seen.has(t)){seen.add(t);sum+=weight(t);}
          if(sum>best+1e-12){best=sum;at=i;len=k+1;}
        }
      }
      if(best>0)for(let k=0;k<len;k++)picked.add(at+k);
    }
    const out=new Map();for(const i of picked)add(out,sentences[i]);return out;
  }
  function cosine(a,b,weight,allowed){
    let dot=0,na=0,nb=0;
    for(const [t,n] of a)if(allowed(t)){const x=(1+Math.log(n))*weight(t);na+=x*x;const m=b.get(t);if(m)dot+=x*(1+Math.log(m))*weight(t);}
    for(const [t,n] of b)if(allowed(t)){const y=(1+Math.log(n))*weight(t);nb+=y*y;}
    return na&&nb?dot/Math.sqrt(na*nb):0;
  }
  // elements：[Map]；docs：[{sentences:[Map],han:boolean}]。回傳每篇的接近度 0–1，順序與 docs 相同。
  function score(elements,docs,opt={}){
    const win=opt.window||WINDOW,mix=opt.whole==null?WHOLE:opt.whole;
    const claim=new Map();for(const e of elements)add(claim,e);
    const claimHan=[...claim.keys()].some(t=>t.charCodeAt(0)===122); // 請求項沒有中文詞時，一律只比英文術語
    const df=new Map(),N=docs.length;
    for(const d of docs){const seen=new Set();for(const s of d.sentences)for(const t of s.keys())seen.add(t);for(const t of seen)df.set(t,(df.get(t)||0)+1);}
    const memo=new Map(),weight=t=>{let w=memo.get(t);if(w===undefined){w=Math.log((N+1)/((df.get(t)||0)+0.5));memo.set(t,w);}return w;};
    return docs.map(d=>{
      const allowed=claimHan&&d.han?()=>true:t=>t.charCodeAt(0)===101; // 'e'
      const all=new Map();for(const v of d.sentences)add(all,v);
      return mix*cosine(claim,all,weight,allowed)+(1-mix)*cosine(claim,representative(elements,d.sentences,weight,allowed,win),weight,allowed);
    });
  }
  return {score,usesHan};
});
