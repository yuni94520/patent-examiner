# v4.5 P0 資料品質關卡：對 parse_oa.py 的輸出逐筆加 qa_status（pass／warn／fail＋原因），
# 並輸出排除 fail 的 precedents.json 給下游（build_lexicon／dump_rows／fit_model／eval）使用。
# X（fail）不進任何訓練、詞對學習與評估。完全離線：不連網、不爬取任何網站。
#
# 用法：python3 verify_refs.py <precedents_raw.json> <precedents.json> [--data DIR] [--repo DIR]
#   讀取（皆在 training/data/，不上傳）：
#     doc_registry.csv        匿名編號 ↔ 本機檔名（取得本案案號）
#     bib_cache.csv           書目：申請號、公開號、名稱、申請日、優先權日、公開日、IPC（欄名中英皆可）
#     qa/exclusions.csv       審查官確認的 X 名單：case,ref,reason
#     fulltext/<公開號>.txt   引證全文（可選 <公開號>.zh.txt 中譯）
#     oa/                     意見書原檔（掃描殘留標記）
#   輸出：qa/qa_report.json（逐筆狀態與原因）、<precedents.json>
#
# 五道關卡（規則代碼與 docs/DB-DESIGN.md 第 2.2 節一致）：
#   RESIDUAL_CITE_TAG  殘留標記：[cite:、「格式參考範例」、公開號重複後綴（A1A1）、檔名案號非 9 碼、未列引證
#   APP_PUB_MISMATCH   申請號↔公開號：書目有紀錄但與意見書所載公開號不符＝fail；書目查無＝warn（unverified）
#   REF_NOT_FOUND      引證存在：exclusions 名單＝fail；書目／全文皆無＝warn（unverified）
#   DATE_INVERSION     引證公開日不早於本案最早優先權日（無則申請日）＝fail；缺日期＝warn
#   PASSAGE_MISMATCH   引文 vs 引證全文：先經 zh-canon.js 正規化；同語言對不到＝fail；跨語言只能 warn
import argparse,csv,json,os,re,subprocess,sys

SEV={'pass':0,'warn':1,'fail':2}
CASE_RX=re.compile(r'(?<!\d)(\d{8,9})(?!\d)')

def norm_code(s):
    """公開號正規化：大寫、去空白與 / - . ，例：US2099/0000001A1 → US20990000001A1。"""
    return re.sub(r'[\s/\-\.,]','',str(s or '')).upper()

_CODE_RE=re.compile(r'\s*(US\s*PUB|US|CN|TW|JP|KR|EP|WO|DE|FR|GB)\s*([IMDHS]?)\s*(\d[\d\s,，/\-\.]{2,}\d)\s*((?:[A-Z]\d?){0,2})(?![A-Z0-9])')

def ref_code(s):
    """意見書所列引證號正規化：抽出開頭的專利號，去掉後接的人名或括號。
    例：'US 6,188,596，HOLST'→US6188596、'USPUB20080106547'→US20080106547、'TWI723410B' 不變。
    不是專利號（NPL）時回傳 norm_code(s)。"""
    m=_CODE_RE.match(str(s or '').upper())
    if not m:return norm_code(s)
    cc='US' if m.group(1).replace(' ','')=='USPUB' else m.group(1)
    return cc+m.group(2)+re.sub(r'\D','',m.group(3))+m.group(4)

def code_base(c):
    """去種類碼（A1、B2…），用於比對排除名單：US2022/0036942 與 US2022/0036942A1 視為同一篇。"""
    return re.sub(r'(?<=\d)(?:[A-Z]\d?){1,2}$','',c)

def title_overlap(a,b):
    """案名相似度：去標點、臺→台後，互相包含＝1；否則字元雙字組重疊係數（交集／較小集合）。
    「製造方法」vs「製作方法」、「及」vs「以及」這類用字差異約 0.7–0.95，不同發明約 0.1–0.2。"""
    nz=lambda x:re.sub(r'[^0-9A-Za-z一-鿿]','',str(x).replace('臺','台')).upper()
    a,b=nz(a),nz(b)
    if not a or not b:return 1.0
    if a in b or b in a:return 1.0
    A={a[i:i+2] for i in range(len(a)-1)};B={b[i:i+2] for i in range(len(b)-1)}
    return len(A&B)/max(1,min(len(A),len(B)))

def is_patent_code(s):
    return bool(re.match(r'^(?:US|CN|TW|JP|KR|EP|WO|DE|FR|GB)[IMDHS]?\d{4,}(?:[A-Z]\d?){0,2}$',ref_code(s)))

def norm_date(s):
    s=str(s or '').strip()
    m=re.match(r'^(\d{4})[-/.]?(\d{1,2})[-/.]?(\d{1,2})$',s)
    if m:return '%s-%02d-%02d'%(m.group(1),int(m.group(2)),int(m.group(3)))
    m=re.match(r'^(\d{2,3})[-/.](\d{1,2})[-/.](\d{1,2})$',s)  # 民國年
    if m:return '%d-%02d-%02d'%(int(m.group(1))+1911,int(m.group(2)),int(m.group(3)))
    return ''

ALIAS={'app_no':['app_no','申請號','申請案號'],'pub_no':['pub_no','公開號','公告號','公開/公告號'],
       'title':['title','名稱','發明名稱'],'filing_date':['filing_date','申請日'],
       'priority_date':['priority_date','優先權日','最早優先權日'],'pub_date':['pub_date','公開日','引證公開日','公告日'],
       'ipc':['ipc','IPC']}

def load_bib(path):
    """回傳 {正規化號碼: row}；一列可用申請號或公開號查到。"""
    out={}
    if not os.path.exists(path):return out,False
    with open(path,encoding='utf-8-sig',newline='') as f:
        for raw in csv.DictReader(f):
            r={k:next((raw[a].strip() for a in v if a in raw and raw[a] and raw[a].strip()),'') for k,v in ALIAS.items()}
            for k in ('filing_date','priority_date','pub_date'):r[k]=norm_date(r[k])
            for key in (r['app_no'],r['pub_no']):
                if key:out[norm_code(key)]=r
            if r['title'] and not r['app_no'] and not r['pub_no']:out['NPL:'+r['title'].lower()]=r
    return out,True

def load_exclusions(path):
    out=[]
    if not os.path.exists(path):return out
    with open(path,encoding='utf-8-sig',newline='') as f:
        for r in csv.DictReader(f):
            out.append({'case':(r.get('case') or r.get('案號') or '').strip(),'ref':(r.get('ref') or r.get('引證') or '').strip(),
                        'reason':(r.get('reason') or r.get('原因') or '').strip()})
    return out

def ref_texts(text):
    """意見書所列引證：{'1': 'US2099/0000001A1' 或 NPL 書目字串}。比 parse_oa.ref_ids 寬，涵蓋 NPL。"""
    out={}
    for n,v in re.findall(r'引證\s*(\d)\s*[（(]\s*([^（）()]{3,200}?)\s*[）)]',text):
        out.setdefault(n,v.strip())
    return out

def lang_of(s):
    s=str(s or '')
    han=len(re.findall(r'[一-鿿]',s));kana=len(re.findall(r'[぀-ヿ]',s));lat=len(re.findall(r'[A-Za-z]',s))
    if kana>=3:return 'ja'
    if han>=max(4,lat/4):return 'zh'
    return 'en' if lat else 'other'

def canon_batch(repo,texts):
    """用 repo 的 zh-canon.js 做繁簡與兩岸用語正規化（與網頁打分同一份程式）。"""
    if not texts:return []
    js=("const fs=require('fs'),vm=require('vm');const c={};vm.createContext(c);"
        "vm.runInContext(fs.readFileSync(process.argv[1],'utf8'),c);"
        "const a=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(a.map(x=>c.ZhCanon.canon(x))));")
    try:
        r=subprocess.run(['node','-e',js,os.path.join(repo,'zh-canon.js')],input=json.dumps(texts),capture_output=True,text=True,check=True)
        return json.loads(r.stdout)
    except Exception as e:  # 沒有 node 時退回原文，並在報告註明
        print('warning: zh-canon.js 無法執行，改用原文比對：',e,file=sys.stderr);return list(texts)

def grams(s,n=3):
    s=re.sub(r'\s+','',s.lower());s=re.sub(r'[，。、；：「」『』（）()\[\]【】,.;:!?！？"\'\-—]','',s)
    return {s[i:i+n] for i in range(max(0,len(s)-n+1))}

def split_paras(text):
    parts=re.split(r'\n\s*\n|(?=[\[［【]\s*\d{3,4}\s*[\]］】])',text)
    return [p.strip() for p in parts if p and p.strip()]

def passage_match(passage,paras_grams):
    """回傳 (coverage, jaccard)：引文 3-gram 在連續 3 段視窗的覆蓋率最大值；與單段 Jaccard 最大值。"""
    g=grams(passage)
    if not g or not paras_grams:return 0.0,0.0
    cov=jac=0.0
    for i,pg in enumerate(paras_grams):
        if pg:jac=max(jac,len(g&pg)/len(g|pg))
        win=set().union(*paras_grams[max(0,i-1):i+2])
        cov=max(cov,len(g&win)/len(g))
    return cov,jac

COV_MIN,JAC_MIN=0.70,0.45

class Doc:
    def __init__(self,doc,file_name,text):
        self.doc=doc;self.file_name=file_name;self.text=text
        m=CASE_RX.search(os.path.basename(file_name or ''))
        self.case=m.group(1) if m else ''
        self.refs=ref_texts(text)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('raw');ap.add_argument('out')
    here=os.path.dirname(os.path.abspath(__file__))
    ap.add_argument('--data',default=os.path.join(here,'..','data'))
    ap.add_argument('--repo',default=os.path.join(here,'..','..'))
    ap.add_argument('--keep-fail',action='store_true',help='不排除 fail（僅供檢查，勿用於訓練）')
    a=ap.parse_args()
    D=a.data
    data=json.load(open(a.raw,encoding='utf-8'))
    sys.path.insert(0,here);import doc_registry
    reg={r['doc']:r for r in doc_registry.load(os.path.join(D,'doc_registry.csv'))}
    bib,has_bib=load_bib(os.path.join(D,'bib_cache.csv'))
    excl=load_exclusions(os.path.join(D,'qa','exclusions.csv'))
    ft_dir=os.path.join(D,'fulltext')
    docs={}
    for doc in data['meta']:
        fn=reg.get(doc,{}).get('file_name','')
        path=os.path.join(D,'oa',fn)
        text=''
        if fn and os.path.exists(path):
            from parse_oa import read_source
            text=read_source(path)
        docs[doc]=Doc(doc,fn,text)

    # ── 文件級檢查（殘留標記、檔名、案號↔公開號、案件書目）
    doc_issues={d:[] for d in docs}
    def add(lst,sev,code,msg):lst.append({'sev':sev,'code':code,'msg':msg})
    for d,o in docs.items():
        L=doc_issues[d]
        if not o.text:add(L,'warn','SOURCE_MISSING','找不到原檔或原檔為空，無法掃描殘留標記')
        if '[cite:' in o.text:add(L,'warn','RESIDUAL_CITE_TAG','原文含 [cite: 殘留標記')
        if '格式參考範例' in o.text:add(L,'warn','RESIDUAL_CITE_TAG','原文含「格式參考範例」字樣')
        m=re.search(r'(?:依據|根據|按照)您的(?:指示|要求)',o.text)
        if m:add(L,'warn','RESIDUAL_CITE_TAG','原文含 AI 對話殘留字樣「%s」'%m.group(0))
        if not o.case:add(L,'warn','CASE_NO_FORMAT','檔名找不到案號')
        elif len(o.case)!=9:add(L,'warn','CASE_NO_FORMAT','檔名案號只有 %d 碼'%len(o.case))
        if o.text and not o.refs and not data['meta'][d].get('refs'):add(L,'warn','REF_NOT_LISTED','意見書未列引用文獻')
        t=re.search(r'本案「([^」]*)」',o.text);fn_title=re.sub(r'[\d_\-\s]|審查意見書|相似度\d+分|\.\w+$','',os.path.basename(o.file_name))
        if t and fn_title and len(fn_title)>=4 and title_overlap(fn_title,t.group(1))<0.5:
            add(L,'warn','TITLE_MISMATCH','意見書內案名與檔名不符')
        if data['meta'][d].get('n',1)==0:add(L,'warn','PARSE_EMPTY','解析 0 筆')
        cb=bib.get(norm_code(o.case)) if o.case else None
        if o.case and not cb:add(L,'warn','APP_PUB_MISMATCH','本案書目查無（unverified）' if has_bib else '未提供 bib_cache.csv（unverified）')
        if cb:
            oa_pub=re.findall(r'(TW\s*\d{9}\s*[AB])',o.text[:3000])
            if oa_pub and cb['pub_no'] and norm_code(oa_pub[0])!=norm_code(cb['pub_no']):
                add(L,'fail','APP_PUB_MISMATCH','意見書公開號與書目不符')
            if cb['title'] and t and cb['title'] not in t.group(1) and t.group(1) not in cb['title']:
                add(L,'warn','APP_PUB_MISMATCH','書目名稱與意見書案名不符')

    # ── 引證級檢查（每份文件每篇引證算一次）
    ref_issues={}
    need_canon=[]
    def ref_key(d,n):return (d,n)
    recs=data['records']+data.get('records_list_fmt',[])
    for r in recs:
        k=ref_key(r['doc'],r['ref'])
        if k in ref_issues:continue
        o=docs[r['doc']];L=[]
        code=o.refs.get(r['ref']) or data['meta'][r['doc']].get('refs',{}).get(r['ref'],'')
        if not code:add(L,'warn','REF_NOT_LISTED','引證%s 未列號碼'%r['ref'])
        nc=ref_code(code)
        if re.search(r'([A-Z]\d)\1$',nc):add(L,'warn','RESIDUAL_CITE_TAG','引證號後綴重複（%s）'%nc[-4:])
        for x in excl:
            if x['case'] and x['case']!=o.case:continue
            xn=ref_code(x['ref'])
            if xn and code and (xn==nc or (is_patent_code(x['ref']) and code_base(xn)==code_base(nc)) or (not is_patent_code(x['ref']) and norm_code(x['ref'])[:20] in norm_code(code))):
                add(L,'fail','EXCLUDED','審查官排除：'+(x['reason'] or 'X'))
        patent=is_patent_code(code)
        rb=bib.get(nc) if code else None
        if code and not patent and not rb:
            rb=next((v for k2,v in bib.items() if k2.startswith('NPL:') and k2[4:] in code.lower()),None)
            if not rb:add(L,'warn','REF_NOT_FOUND','NPL 書目查無（unverified）')
        ft_path=os.path.join(ft_dir,nc+'.txt') if patent else ''
        has_ft=bool(ft_path) and os.path.exists(ft_path)
        if patent and not rb and not has_ft:add(L,'warn','REF_NOT_FOUND','書目與全文皆查無（unverified）')
        # 時序
        cb=bib.get(norm_code(o.case)) if o.case else None
        base=(cb or {}).get('priority_date') or (cb or {}).get('filing_date') or ''
        pdate=(rb or {}).get('pub_date','')
        if code and (not base or not pdate):add(L,'warn','DATE_INVERSION','缺日期，無法核對時序（unverified）')
        elif code and pdate>=base:add(L,'fail','DATE_INVERSION','引證公開日 %s 不早於本案基準日 %s'%(pdate,base))
        ref_issues[k]={'issues':L,'code':nc,'fulltext':ft_path if has_ft else ''}
        if has_ft:need_canon.append(k)

    # ── 引文 vs 全文（PASSAGE_MISMATCH）
    ft_cache={}
    texts=[]
    for k in need_canon:
        p=ref_issues[k]['fulltext']
        if p not in ft_cache:
            ft=open(p,encoding='utf-8-sig').read();zh=p[:-4]+'.zh.txt'
            ft_cache[p]={'lang':lang_of(ft[:5000]),'paras':split_paras(ft),'zh_paras':split_paras(open(zh,encoding='utf-8-sig').read()) if os.path.exists(zh) else None}
    # 收集要正規化的中文字串：全文段落與引文
    pass_items=[]  # (record index, passage idx, text, lang)
    for i,r in enumerate(recs):
        k=ref_key(r['doc'],r['ref'])
        if k not in need_canon:continue
        for j,ps in enumerate(r['passages']):
            pass_items.append((i,j,ps['orig'],lang_of(ps['orig']),ps.get('trans','')))
    zh_texts=[]
    for p,c in ft_cache.items():
        if c['lang']=='zh':zh_texts+=c['paras']
        if c['zh_paras']:zh_texts+=c['zh_paras']
    zh_texts+=[t for _,_,t,l,_ in pass_items if l=='zh']+[tr for _,_,_,_,tr in pass_items if tr]
    canon=dict(zip(zh_texts,canon_batch(a.repo,zh_texts)))
    C=lambda s:canon.get(s,s)
    for p,c in ft_cache.items():
        c['g']=[grams(C(x) if c['lang']=='zh' else x) for x in c['paras']]
        c['zg']=[grams(C(x)) for x in c['zh_paras']] if c['zh_paras'] else None
    rec_pass_issues={}
    for i,j,t,l,tr in pass_items:
        r=recs[i];c=ft_cache[ref_issues[ref_key(r['doc'],r['ref'])]['fulltext']]
        L=rec_pass_issues.setdefault(i,[])
        if l==c['lang']:
            cov,jac=passage_match(C(t) if l=='zh' else t,c['g'])
            if cov<COV_MIN and jac<JAC_MIN:add(L,'fail','PASSAGE_MISMATCH','段落%d 同語言比對不到全文（覆蓋率 %.2f）'%(j+1,cov))
        else:
            # 引文語言≠全文語言（理由書常只給中譯）：比對全文中譯；沒有中譯就只能 warn
            q=C(t) if l=='zh' else C(tr)
            if c['zg'] and q:
                cov,jac=passage_match(q,c['zg'])
                if cov<COV_MIN and jac<JAC_MIN:add(L,'warn','PASSAGE_MISMATCH','段落%d 跨語言比對偏低（覆蓋率 %.2f），待人工確認'%(j+1,cov))
            else:add(L,'warn','PASSAGE_MISMATCH','段落%d 引文與全文語言不同且無全文中譯，未核對'%(j+1))
    # 引證級：同語言引文過半對不到全文 → 整篇引證判 TOPIC_MISMATCH（疑似錯號），連同該引證的未揭露負例一起排除
    chk={};bad={}
    for i,j,t,l,tr in pass_items:
        k=ref_key(recs[i]['doc'],recs[i]['ref']);chk[k]=chk.get(k,0)+1
    for i,L in rec_pass_issues.items():
        k=ref_key(recs[i]['doc'],recs[i]['ref']);bad[k]=bad.get(k,0)+sum(1 for x in L if x['sev']=='fail')
    for k,n in chk.items():
        if bad.get(k,0)*2>=n and bad.get(k,0)>0:
            add(ref_issues[k]['issues'],'fail','TOPIC_MISMATCH','%d/%d 段同語言引文對不到該號全文，疑似錯號'%(bad[k],n))
    for k,v in ref_issues.items():
        if k[1] and v['code'] and not v['fulltext'] and any(r['doc']==k[0] and r['ref']==k[1] and r['passages'] for r in recs):
            add(v['issues'],'warn','PASSAGE_MISMATCH','無引證全文，未核對引文')

    # ── 彙整
    report={'records':[],'docs':{},'inputs':{'bib_cache':has_bib,'exclusions':len(excl),'fulltext_refs':len(ft_cache)}}
    for d,L in doc_issues.items():report['docs'][d]={'case':docs[d].case,'issues':L}
    for i,r in enumerate(recs):
        L=doc_issues[r['doc']]+ref_issues[ref_key(r['doc'],r['ref'])]['issues']+rec_pass_issues.get(i,[])
        st=max([x['sev'] for x in L],key=SEV.get,default='pass')
        r['qa_status']=st
        report['records'].append({'seq':r.get('seq',i),'doc':r['doc'],'case':docs[r['doc']].case,'ref':r['ref'],
                                  'ref_code':ref_issues[ref_key(r['doc'],r['ref'])]['code'],'fmt':r['fmt'],'label':r['label'],
                                  'qa_status':st,'reasons':[x['code']+'：'+x['msg'] for x in L],'issues':L})
    os.makedirs(os.path.join(D,'qa'),exist_ok=True)
    json.dump(report,open(os.path.join(D,'qa','qa_report.json'),'w',encoding='utf-8'),ensure_ascii=False,indent=1)
    kept=[r for r in data['records'] if a.keep_fail or r['qa_status']!='fail']
    out={'meta':data['meta'],'records':kept}
    json.dump(out,open(a.out,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
    cnt={s:sum(1 for r in data['records'] if r['qa_status']==s) for s in SEV}
    print('qa',cnt,'（條列格式另計，不進訓練）','輸出',len(kept),'筆；fail 排除' if not a.keep_fail else '筆；保留 fail')
    print('inputs',report['inputs'])
    if not has_bib:print('提示：未提供 training/data/bib_cache.csv，書目與時序關卡皆為 unverified（warn）')

if __name__=='__main__':main()
