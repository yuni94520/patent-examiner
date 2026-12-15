# Parse TIPO 審查意見書 (.txt / .docx) into element->passage pairs (no case numbers kept in output).
# 匿名編號由 doc_registry.py 依檔案 sha256 穩定指派（v4.5）。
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
PARSER_VERSION='parse_oa-4.5.0'
# 條列式比對（例：「【特徵】對應於引證1【[0012]】「原文」」）。v4.5 先只解析、標 fmt='L'，
# 放在 records_list_fmt，不進訓練與評估；是否納入由審查官依 LOFO 結果決定。
LIST_ITEM=re.compile(r'【([^】]{4,400})】\s*(?:係|即)?\s*(?:對應於|對應至|對應|揭露於|見於)\s*(?:引證\s*(\d))?\s*(?:之)?\s*【([^】]{0,60})】\s*[:：]?\s*「([^」]{6,1200})」')
def parse_list_format(text,doc):
    text=text.replace('\r','')
    items=re.split(r'\n(?=\s*(?:\d+\s*[、.．]\s*)?(?:本案)?請求項\s*\d+)',text)
    recs=[]
    for it in items:
        m=re.match(r'\s*(?:\d+\s*[、.．]\s*)?(?:本案)?請求項\s*(\d+)',it)
        claim=int(m.group(1)) if m else 1
        dep=bool(re.search(r'除請求項\d+之論述外|如請求項\d+所述',it[:120]))
        for lm in LIST_ITEM.finditer(it):
            el=lm.group(1).strip()
            if REF_ONLY.match(el):continue
            ref=lm.group(2)
            if not ref:
                rn=re.findall(r'引證(\d)',it[:lm.start()]);ref=rn[-1] if rn else '1'
            pm=PARA.match(lm.group(3));para=pm.group(1) if pm else lm.group(3).strip()
            body=lm.group(4).strip();orig,trans=body,''
            if ' — ' in body:orig,trans=body.split(' — ',1)
            recs.append({'doc':doc,'claim':claim,'dependent':dep,'ref':ref,'element':el,'label':1,
                         'passages':[{'para':para,'orig':orig.strip(),'trans':trans.strip()}],'fmt':'L'})
    return recs
def read_source(path):
    if path.lower().endswith('.docx'):
        import docx  # python-docx
        d=docx.Document(path)
        lines=[p.text for p in d.paragraphs]
        for t in d.tables:
            for row in t.rows:lines.append('\t'.join(c.text for c in row.cells))
        return '\n'.join(lines)
    return open(path,encoding='utf-8-sig').read()
if __name__=='__main__':
    import argparse
    sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
    import doc_registry
    ap=argparse.ArgumentParser()
    ap.add_argument('oa_dir');ap.add_argument('out')
    ap.add_argument('--registry',help='匿名編號對照表（預設：oa_dir 的上一層 doc_registry.csv）')
    a=ap.parse_args()
    reg=a.registry or os.path.join(os.path.dirname(os.path.abspath(a.oa_dir)),'doc_registry.csv')
    files,rep=doc_registry.assign(a.oa_dir,reg)
    out=[];meta={};listed=[]
    for doc,f,sha in files:
        t=read_source(f)
        title=re.search(r'本案「([^」]*)」',t)
        r,refmap=parse(t,doc)
        lr=parse_list_format(t,doc) if not r else []
        for x in r:x.update(file_sha256=sha,parser_version=PARSER_VERSION)
        for x in lr:x.update(file_sha256=sha,parser_version=PARSER_VERSION)
        out+=r;listed+=lr
        meta[doc]={'title':title.group(1) if title else '','refs':refmap,'n':len(r),'n_list_fmt':len(lr),
                   'file_sha256':sha,'format':os.path.splitext(f)[1].lstrip('.').lower()}
    for i,x in enumerate(out):x['seq']=i
    for i,x in enumerate(listed):x['seq']=len(out)+i
    json.dump({'meta':meta,'records':out,'records_list_fmt':listed,'parser_version':PARSER_VERSION},open(a.out,'w'),ensure_ascii=False,indent=1)
    pos=[x for x in out if x['label']==1];neg=[x for x in out if x['label']==0]
    print('docs',len(meta),'pos',len(pos),'neg',len(neg),'fmtB',sum(x['fmt']=='B' for x in out),'listfmt(未納入)',len(listed))
    print('registry',reg,'seeded' if rep['seeded'] else '','new',rep['new'],'changed',rep['changed'],'missing',rep['missing'])
    for d,m in meta.items():print(d,m['n'],m['title'][:20],m['refs'])
