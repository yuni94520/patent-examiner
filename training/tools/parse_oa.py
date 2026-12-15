# Parse TIPO 審查意見書 plain text into element->passage pairs (no case numbers kept in output).
import re,json,sys,glob,os,hashlib
def balanced(s,i,o,c):
    d=0
    for k in range(i,len(s)):
        if s[k]==o:d+=1
        elif s[k]==c:
            d-=1
            if d==0:return k
    return -1
PARA=re.compile(r'^\s*(?:說明書段落)?\s*\[?\s*(\d{3,4}|第\s*\d+\s*欄[^\s】]*|col\.?\s*\d+[^\s]*)\s*\]?\s*')
REF_ONLY=re.compile(r'^[\s\[\]\d、,，\-–~至及和第段落欄行說明書圖式col\.]+$')
NEG=re.compile(r'未揭露|未明確記載|未記載|未揭示|未明確揭示')
def split_items(b):
    parts=re.split(r'[；;](?=\s*(?:\[?\d{3,4}\]?|第\s*\d+\s*欄))',b)
    out=[]
    for p in parts:
        p=p.strip()
        m=PARA.match(p); para=m.group(1) if m else ''
        body=p[m.end():] if m else p
        orig,trans=body,''
        if ' — ' in body: orig,trans=body.split(' — ',1)
        elif '—' in body and not re.search(r'[一-鿿]',body.split('—')[0][:40]): orig,trans=body.split('—',1)
        out.append({'para':para,'orig':orig.strip(),'trans':trans.strip()})
    return out
def ref_ids(text):
    m=re.findall(r'引證(\d)\s*（\s*([A-Z]{2}[\w/\-\. ]+?)\s*）',text)
    return {k:v for k,v in m}
def normalize(text):
    # 舊式意見書常有硬換行、半形標點：先把段內換行接回、統一冒號與逗號
    t=text.replace('\r','')
    t=re.sub(r'(已揭[露示])\s*[:：]\s*','\\1：',t)
    t=re.sub(r'\n(?!\s*(?:\d+\s*[、.．]\s*)?本案請求項\s*\d|\s*[（(][一二三四五六七八九十]+[)）]|\s*檢索式|\s*[A-Za-z茶P]{1,20}[^\n]{0,10}[:：])','',t)
    return t
def parse(text,doc):
    text=normalize(text)
    recs=[];refmap=ref_ids(text)
    items=re.split(r'\n(?=\s*(?:\d+\s*[、.．]\s*)?本案請求項\s*\d+)',text)
    for it in items:
        m=re.match(r'\s*(?:(\d+)\s*[、.．]\s*)?本案請求項\s*(\d+)',it)
        if not m:continue
        claim=int(m.group(2))
        dep=bool(re.search(r'除請求項\d+之論述外',it[:80]))
        # which reference is cited for each 已揭露 block: nearest preceding 引證N
        for bm in re.finditer(r'已揭[露示]：\s*「',it):
            st=bm.end()-1; en=balanced(it,st,'「','」')
            if en<0:continue
            pre=it[max(0,bm.start()-120):bm.start()]
            rn=re.findall(r'引證(\d)',pre); ref=rn[-1] if rn else '1'
            block=it[st+1:en]
            # collect claim segments and brackets
            k=0;cur='';segs=[]
            while k<len(block):
                ch=block[k]
                if ch=='【':
                    e=balanced(block,k,'【','】')
                    if e<0:break
                    segs.append((cur,block[k+1:e]));cur='';k=e+1
                    if k<len(block) and block[k] in '；;，,':k+=1
                    continue
                cur+=ch;k+=1
            allref=segs and all(REF_ONLY.match(b) for _,b in segs)
            if allref:
                # Format B: quoted citation text; claim feature = preceding 「…」 in this item
                cit=' '.join(c.strip('；; ') for c,_ in segs)
                fm=re.findall(r'(?:本案揭露|再查本項|本項)「([^」]{6,400})」',it[:bm.start()])
                if fm and cit.strip():
                    recs.append({'doc':doc,'claim':claim,'dependent':dep,'ref':ref,'element':fm[-1],'label':1,'passages':[{'para':'','orig':cit.strip(),'trans':''}],'fmt':'B'})
                continue
            for c,b in segs:
                el=re.sub(r'^[；;，,、\s]+','',c).strip()
                if len(el)<4:continue
                if (NEG.search(b) and len(b)<60) or re.match(r'\s*引證\s*\d*\s*(?:並?未|沒有)(?:明確)?(?:揭[露示]|記載)',b):
                    recs.append({'doc':doc,'claim':claim,'dependent':dep,'ref':ref,'element':el,'label':0,'passages':[],'fmt':'A'});continue
                its=[x for x in split_items(b) if len(x['orig'])>=6 and not (NEG.search(x['orig']) and len(x['orig'])<60)]
                if its:recs.append({'doc':doc,'claim':claim,'dependent':dep,'ref':ref,'element':el,'label':1,'passages':its,'fmt':'A'})
        # undisclosed features stated explicitly
        for nm in re.finditer(r'(?:雖引證\d未揭露：|未明確記載|未明確揭示本項之|再查本項|引證\d未揭[示露]本案之)「([^」]{6,400})」',it):
            rn=re.findall(r'引證(\d)',it[:nm.start()]); ref=rn[-1] if rn else '1'
            recs.append({'doc':doc,'claim':claim,'dependent':dep,'ref':ref,'element':nm.group(1),'label':0,'passages':[],'fmt':'gap'})
    return recs,refmap
if __name__=='__main__':
    out=[];meta={}
    for i,f in enumerate(sorted(glob.glob(sys.argv[1]+'/*.txt'))):
        t=open(f,encoding='utf-8-sig').read()
        doc='D%02d'%(i+1)
        title=re.search(r'本案「([^」]*)」',t); 
        r,refmap=parse(t,doc); out+=r
        meta[doc]={'title':title.group(1) if title else '','refs':refmap,'n':len(r)}
    json.dump({'meta':meta,'records':out},open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
    pos=[x for x in out if x['label']==1];neg=[x for x in out if x['label']==0]
    print('docs',len(meta),'pos',len(pos),'neg',len(neg),'fmtB',sum(x['fmt']=='B' for x in out))
    for d,m in meta.items():print(d,m['n'],m['title'][:20],m['refs'])
