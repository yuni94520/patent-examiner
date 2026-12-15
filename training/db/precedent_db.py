# v4.5 P1 判例資料庫：入庫（ingest）、匯出（export）、等價核對（parity）。
# 資料庫只存在本機 training/data/precedents.sqlite（gitignore），不上傳。
#
#   python3 training/db/precedent_db.py ingest  <precedents_raw.json> [--db PATH] [--qa qa_report.json]
#   python3 training/db/precedent_db.py export  <out precedents.json>  [--db PATH]
#   python3 training/db/precedent_db.py parity  <exported.json> <baseline precedents.json>
#
# 入庫規則（docs/DB-DESIGN.md 第 2、4、7 節）：
#   * 冪等鍵 (file_sha256, parser_version)：已入庫的同版解析整份略過；同檔新版解析把舊版 is_latest_parse 設 0。
#   * 每筆舊紀錄 → 一個 pair（有段落時每段一個 pair，passage_order 依原順序），legacy_seq 保留原陣列序號。
#   * label：label=1 → direct_disclosure；label=0 → explicit_non_disclosure；預設 B 級。
#     qa fail → X 級、權重 0；條列格式（fmt='L'）→ C 級（待審查官決定是否納入），兩者都不會被匯出。
#   * 專利族：尚無書目時每案自成一族（family_key = 'case:'+案號 的雜湊），補書目後再歸戶。
import argparse,hashlib,json,os,re,sqlite3,sys,datetime

HERE=os.path.dirname(os.path.abspath(__file__))
DEFAULT_DB=os.path.join(HERE,'..','data','precedents.sqlite')
CONTRACT=['doc','claim','dependent','ref','element','label','passages','fmt']
SCHEMA_VERSION='v4.5-p1'

def h(s):return hashlib.sha256(s.encode('utf-8')).hexdigest()

def lang_of(s):
    han=len(re.findall(r'[一-鿿]',s));kana=len(re.findall(r'[぀-ヿ]',s));lat=len(re.findall(r'[A-Za-z]',s))
    if kana>=3:return 'ja'
    if han>=max(4,lat/4):return 'zh'
    return 'en' if lat else 'other'

def bigram_tokens(s):
    zh=re.findall(r'[一-鿿぀-ヿ]+',s);en=re.findall(r'[A-Za-z][A-Za-z0-9\-]+',s)
    toks=[w[i:i+2] for w in zh for i in range(max(1,len(w)-1))]+[w.lower() for w in en]
    return ' '.join(toks)

def norm_code(s):return re.sub(r'[\s/\-\.,]','',str(s or '')).upper()

def connect(path):
    os.makedirs(os.path.dirname(os.path.abspath(path)),exist_ok=True)
    c=sqlite3.connect(path);c.execute('PRAGMA foreign_keys=ON');c.execute('PRAGMA journal_mode=WAL')
    c.executescript(open(os.path.join(HERE,'schema.sql'),encoding='utf-8').read())
    return c

def one(c,sql,args=()):
    r=c.execute(sql,args).fetchone();return r[0] if r else None

def get_or_insert(c,select,sargs,insert,iargs):
    x=one(c,select,sargs)
    if x is not None:return x
    return c.execute(insert,iargs).lastrowid

def load_registry(raw_path):
    sys.path.insert(0,os.path.join(HERE,'..','tools'));import doc_registry
    p=os.path.join(os.path.dirname(os.path.abspath(raw_path)),'doc_registry.csv')
    return {r['doc']:r for r in doc_registry.load(p)}

def ingest(a):
    data=json.load(open(a.raw,encoding='utf-8'))
    qa={}
    qa_path=a.qa or os.path.join(os.path.dirname(os.path.abspath(a.raw)),'qa','qa_report.json')
    if os.path.exists(qa_path):
        for r in json.load(open(qa_path,encoding='utf-8'))['records']:qa[r['seq']]=r
    reg=load_registry(a.raw)
    c=connect(a.db);pv=data.get('parser_version','parse_oa-legacy')
    recs=data['records']+data.get('records_list_fmt',[])
    by_doc={}
    for r in recs:by_doc.setdefault(r['doc'],[]).append(r)
    stats={'docs_ingested':0,'docs_skipped':0,'pairs':0,'case_collisions':[]}
    with c:
        for doc,m in data['meta'].items():
            sha=m.get('file_sha256') or h(doc+json.dumps(by_doc.get(doc,[]),ensure_ascii=False))
            if one(c,'SELECT 1 FROM source_document WHERE file_sha256=? AND parser_version=?',(sha,pv)):
                stats['docs_skipped']+=1;continue
            fn=reg.get(doc,{}).get('file_name','') or doc
            cm=re.search(r'(?<!\d)(\d{8,9})(?!\d)',fn);case_no=cm.group(1) if cm else 'UNKNOWN-'+doc
            case_id=one(c,'SELECT case_id FROM patent_case WHERE legacy_doc_id=?',(doc,))
            if case_id is None:
                app_no=case_no
                if one(c,'SELECT 1 FROM patent_case WHERE app_no=?',(app_no,)):
                    # 同一案號有兩份意見書（例：一通、二通）：舊契約一份一個 D 編號，這裡保留兩個 case 並記錄
                    stats['case_collisions'].append(doc);app_no=case_no+'#'+doc
                fam=get_or_insert(c,'SELECT family_id FROM patent_family WHERE family_key=?',(h('case:'+case_no),),
                                  'INSERT INTO patent_family(family_key) VALUES (?)',(h('case:'+case_no),))
                case_id=c.execute('INSERT INTO patent_case(family_id,legacy_doc_id,app_no,legacy_title) VALUES (?,?,?,?)',
                                  (fam,doc,app_no,m.get('title',''))).lastrowid
            c.execute('UPDATE source_document SET is_latest_parse=0 WHERE file_sha256=?',(sha,))
            sc=re.search(r'相似度\s*(\d{1,3})',fn)
            sd=c.execute('INSERT INTO source_document(case_id,doc_type,file_format,file_name,file_sha256,parser_version,examiner_similarity_score) VALUES (?,?,?,?,?,?,?)',
                         (case_id,'office_action',m.get('format','txt') if m.get('format') in ('docx','txt','pdf') else 'txt',fn,sha,pv,float(sc.group(1)) if sc else None)).lastrowid
            stats['docs_ingested']+=1
            claims={}
            for r in by_doc.get(doc,[]):
                claims.setdefault(r['claim'],{'dep':r['dependent'],'els':[]})
                if r['element'] not in claims[r['claim']]['els']:claims[r['claim']]['els'].append(r['element'])
            claim_ids={}
            for no,v in claims.items():
                claim_ids[no]=c.execute('INSERT INTO claim(case_id,source_doc_id,claim_no,is_dependent,claim_status,claim_text) VALUES (?,?,?,?,?,?)',
                                        (case_id,sd,no,1 if v['dep'] else 0,'rejected','；'.join(v['els']))).lastrowid
            refs_meta=m.get('refs',{})
            for r in by_doc.get(doc,[]):
                cid=claim_ids[r['claim']]
                eh=h(r['element'])
                el=get_or_insert(c,'SELECT element_id FROM claim_element WHERE claim_id=? AND element_hash=?',(cid,eh),
                    'INSERT INTO claim_element(claim_id,source_doc_id,element_index,element_text,bigram_tokens,element_hash,lang) VALUES (?,?,?,?,?,?,?)',
                    (cid,sd,claims[r['claim']]['els'].index(r['element']),r['element'],bigram_tokens(r['element']),eh,lang_of(r['element'])))
                code=refs_meta.get(r['ref'],'')
                key=norm_code(code) if code else 'DOC:%s:REF%s'%(doc,r['ref'])
                kind='patent' if re.match(r'^[A-Z]{2}\d',key) else 'npl'
                ref=get_or_insert(c,'SELECT ref_id FROM reference WHERE ref_code_norm=?',(key,),
                                  'INSERT INTO reference(ref_code_norm,ref_kind) VALUES (?,?)',(key,kind))
                q=qa.get(r.get('seq'),{});st=r.get('qa_status') or q.get('qa_status','pass')
                if r['fmt']=='L':conf,w='C',0.0
                elif st=='fail':conf,w='X',0.0
                else:conf,w='B',1.0
                reasoning='direct_disclosure' if r['label']==1 else 'explicit_non_disclosure'
                ps=r['passages'] or [None]
                for k,p in enumerate(ps):
                    pid=None;cross=0
                    if p is not None:
                        th=h(p['orig']+'\x00'+(p.get('trans') or ''))
                        pid=get_or_insert(c,'SELECT passage_id FROM reference_passage WHERE ref_id=? AND passage_origin=? AND para_no=? AND text_hash=?',(ref,'oa_excerpt',p.get('para') or '',th),
                            'INSERT INTO reference_passage(ref_id,source_doc_id,passage_origin,para_no,lang,orig_text,trans_text,bigram_tokens,text_hash) VALUES (?,?,?,?,?,?,?,?,?)',
                            (ref,sd,'oa_excerpt',p.get('para') or '',lang_of(p['orig']),p['orig'],p.get('trans') or '',bigram_tokens(p['orig']+' '+(p.get('trans') or '')),th))
                        cross=int(lang_of(p['orig'])!=lang_of(r['element']))
                    pr=c.execute('INSERT INTO pair(case_id,element_id,ref_id,passage_id,source_doc_id,ref_label_in_doc,legacy_fmt,legacy_seq,legacy_dependent,passage_order,is_cross_lingual,pair_origin) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
                                 (case_id,el,ref,pid,sd,r['ref'],r['fmt'],r.get('seq'),1 if r['dependent'] else 0,k,cross,'oa_comparison')).lastrowid
                    c.execute('INSERT INTO label(pair_id,label_value,source_type,reasoning_type,confidence,suggested_weight,notes) VALUES (?,?,?,?,?,?,?)',
                              (pr,r['label'],'office_action',reasoning,conf,w,'fmt=L 待審查官決定' if r['fmt']=='L' else None))
                    stats['pairs']+=1
            for r in by_doc.get(doc,[]):
                q=qa.get(r.get('seq'))
                if not q:continue
                for x in q.get('issues') or [{'sev':q['qa_status'],'code':y.partition('：')[0],'msg':y.partition('：')[2]} for y in q.get('reasons',[])]:
                    c.execute('INSERT INTO validation_log(source_doc_id,target_table,target_id,rule_code,severity,detail_message) VALUES (?,?,?,?,?,?)',
                              (sd,'pair',r.get('seq'),x['code'],'error' if x['sev']=='fail' else 'warning',x['msg']))
            sev=[q['qa_status'] for q in (qa.get(r.get('seq')) for r in by_doc.get(doc,[])) if q]
            c.execute('UPDATE source_document SET validation_status=? WHERE source_doc_id=?',
                      ('quarantined' if sev and all(s=='fail' for s in sev) else 'warning' if any(s!='pass' for s in sev) else 'passed',sd))
    print(json.dumps(stats,ensure_ascii=False))

def export(a):
    c=connect(a.db)
    rows=c.execute('SELECT legacy_seq,passage_order,doc,claim,dependent,ref,element,label,fmt,para_no,orig_text,trans_text FROM v_export_pairs_legacy ORDER BY legacy_seq,passage_order').fetchall()
    recs=[];cur=None
    for seq,po,doc,claim,dep,ref,el,lab,fmt,para,orig,trans in rows:
        if cur is None or cur['_seq']!=seq:
            cur={'_seq':seq,'doc':doc,'claim':claim,'dependent':bool(dep),'ref':ref,'element':el,'label':lab,'passages':[],'fmt':fmt};recs.append(cur)
        if orig is not None:cur['passages'].append({'para':para,'orig':orig,'trans':trans})
    out=[{k:r[k] for k in CONTRACT} for r in recs]
    blob=json.dumps(out,ensure_ascii=False,sort_keys=True)
    meta={'generated_at':datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),'schema_version':SCHEMA_VERSION,
          'source_doc_count':len({r['doc'] for r in out}),'record_count':len(out),'pos_count':sum(r['label']==1 for r in out),
          'neg_count':sum(r['label']==0 for r in out),'snapshot_hash':h(blob)}
    json.dump({'meta':meta,'records':out},open(a.out,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
    print(json.dumps(meta,ensure_ascii=False))

def parity(a):
    A=json.load(open(a.exported,encoding='utf-8'))['records'];B=json.load(open(a.baseline,encoding='utf-8'))['records']
    pick=lambda r:{k:r[k] for k in CONTRACT}
    A=[pick(r) for r in A];B=[pick(r) for r in B]
    cnt=lambda R:{'docs':len({r['doc'] for r in R}),'records':len(R),'pos':sum(r['label']==1 for r in R),'neg':sum(r['label']==0 for r in R),
                  'fmt':{f:sum(r['fmt']==f for r in R) for f in sorted({r['fmt'] for r in R})}}
    diff=[i for i,(x,y) in enumerate(zip(A,B)) if x!=y]
    ok=len(A)==len(B) and not diff
    res={'identical':ok,'exported':cnt(A),'baseline':cnt(B),'first_diff_index':diff[:5],'length_diff':len(A)-len(B)}
    print(json.dumps(res,ensure_ascii=False,indent=1))
    sys.exit(0 if ok else 1)

if __name__=='__main__':
    ap=argparse.ArgumentParser();sp=ap.add_subparsers(dest='cmd',required=True)
    p=sp.add_parser('ingest');p.add_argument('raw');p.add_argument('--db',default=DEFAULT_DB);p.add_argument('--qa');p.set_defaults(f=ingest)
    p=sp.add_parser('export');p.add_argument('out');p.add_argument('--db',default=DEFAULT_DB);p.set_defaults(f=export)
    p=sp.add_parser('parity');p.add_argument('exported');p.add_argument('baseline');p.set_defaults(f=parity)
    a=ap.parse_args();a.f(a)
