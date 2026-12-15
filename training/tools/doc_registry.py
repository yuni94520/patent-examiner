# 穩定匿名編號（D01…）：以檔案 sha256 對應編號，寫在 training/data/doc_registry.csv（不上傳）。
# 為什麼：舊版 parse_oa.py 以「檔名排序序號」編號，新增檔案會讓舊案編號整批位移，
# glossary.py 手寫的 D 標記與 PE_EXCLUDE_DOC 留一案排除就會對到錯案。
# 規則：
#   1. registry 不存在時，先依舊版規則（*.txt 依檔名排序）編號，讓既有 109 件編號與 v4.4 完全一致；
#   2. 已登記的 sha → 沿用原編號；sha 變了但檔名相同 → 沿用原編號並更新 sha（回報 changed）；
#   3. 其餘新檔依檔名排序接在最大編號之後；編號一旦發出就不重用。
import csv,glob,hashlib,os

FIELDS=['doc','file_sha256','file_name']

def sha256(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for b in iter(lambda:f.read(1<<16),b''):h.update(b)
    return h.hexdigest()

def doc_id(n):return 'D%02d'%n

def _num(doc):return int(doc[1:])

def list_sources(oa_dir):
    """意見書來源檔：*.txt 與 *.docx；同名（去副檔名）同時有 txt 與 docx 時只取 txt。"""
    txt=sorted(glob.glob(os.path.join(oa_dir,'*.txt')))
    stems={os.path.splitext(os.path.basename(f))[0] for f in txt}
    docx=sorted(f for f in glob.glob(os.path.join(oa_dir,'*.docx'))
                if os.path.splitext(os.path.basename(f))[0] not in stems and not os.path.basename(f).startswith('~$'))
    return txt,docx

def load(path):
    if not os.path.exists(path):return []
    with open(path,encoding='utf-8',newline='') as f:return [dict(r) for r in csv.DictReader(f)]

def save(path,rows):
    os.makedirs(os.path.dirname(os.path.abspath(path)),exist_ok=True)
    with open(path,'w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=FIELDS);w.writeheader()
        for r in sorted(rows,key=lambda r:_num(r['doc'])):w.writerow({k:r[k] for k in FIELDS})

def assign(oa_dir,registry_path):
    """回傳 ([(doc, path, sha)] 依編號排序, 報告 dict)。會更新 registry 檔。"""
    txt,docx=list_sources(oa_dir)
    rows=load(registry_path);report={'seeded':False,'new':[],'changed':[],'missing':[]}
    files=[(f,sha256(f)) for f in txt+docx]
    if not rows:
        # 依舊版規則：只對 *.txt 依檔名排序編號
        report['seeded']=True
        for i,(f,s) in enumerate([x for x in files if x[0].endswith('.txt')]):
            rows.append({'doc':doc_id(i+1),'file_sha256':s,'file_name':os.path.basename(f)})
    by_pair={(r['file_name'],r['file_sha256']):r for r in rows}
    by_sha={}
    for r in rows:by_sha.setdefault(r['file_sha256'],[]).append(r)
    by_name={r['file_name']:r for r in rows}
    nxt=max([_num(r['doc']) for r in rows],default=0)+1
    out=[];used=set()
    for f,s in files:
        name=os.path.basename(f)
        # 先比對「檔名＋sha」，再比對 sha（檔案改名），最後比對檔名（內容改過）；內容相同的兩個檔各自保留原編號
        r=by_pair.get((name,s))
        if r is None or r['doc'] in used:r=next((x for x in by_sha.get(s,[]) if x['doc'] not in used),None)
        if r is None and name in by_name and by_name[name]['doc'] not in used:
            r=by_name[name];report['changed'].append(r['doc']);r['file_sha256']=s
        if r is None or r['doc'] in used:
            r={'doc':doc_id(nxt),'file_sha256':s,'file_name':name};nxt+=1;rows.append(r);report['new'].append(r['doc'])
        used.add(r['doc']);out.append((r['doc'],f,s))
    report['missing']=[r['doc'] for r in rows if r['doc'] not in used]
    save(registry_path,rows)
    return sorted(out,key=lambda x:_num(x[0])),report
