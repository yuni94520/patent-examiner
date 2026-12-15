#!/usr/bin/env python3
"""v4.5 P4：匯入審查官的檢索命中清單，產生「同案看過沒選」候選（只進案件級排序評估，不進要件訓練，DB-DESIGN 修正第 6 點）。

輸入：training/data/search_logs/*.csv（UTF-8，可含 BOM），欄位（中英文皆可）：
  case／申請號   本案申請號（9 碼）
  ref／公開號    檢索命中的公開／公告號
  reviewed／看過 1＝審查官實際看過全文或摘要（預設 0，DB-DESIGN 的 search_log.reviewed_flag）
  selected／選用 1＝最後在意見書引用（可省略；省略時以意見書的引證號判斷）
輸出：training/data/search_logs/seen_negatives.json
  {"D07": [{"code": "US2099...A1", "has_fulltext": true}, ...], ...}
  只收 reviewed=1、未被選用、且不是本案任何引證的文獻；用 doc_registry.csv 把案號換成匿名編號。
候選文字來自 training/data/fulltext/<公開號>.txt（import_fulltext.py）；沒有全文者列出但評估時跳過。
"""
import csv,glob,json,os,re,sys
sys.path.insert(0,os.path.dirname(__file__))
from verify_refs import ref_code,code_base

def pick(r,*keys):
    for k in keys:
        if k in r and r[k] is not None:return str(r[k]).strip()
    return ''

def main(data_dir=os.path.join(os.path.dirname(__file__),'..','data')):
    reg={}
    with open(os.path.join(data_dir,'doc_registry.csv'),encoding='utf-8') as f:
        for r in csv.DictReader(f):
            m=re.match(r'\d{8,9}',r['file_name'])
            if m:reg.setdefault(m.group(0),r['doc'])
    prec=json.load(open(os.path.join(data_dir,'precedents.json')))
    cited={d:{code_base(ref_code(c)) for c in (m.get('refs') or {}).values()} for d,m in prec['meta'].items()}
    ft=os.path.join(data_dir,'fulltext');out={};stats={'rows':0,'reviewed':0,'kept':0,'no_case_match':0,'no_fulltext':0}
    for p in sorted(glob.glob(os.path.join(data_dir,'search_logs','*.csv'))):
        with open(p,encoding='utf-8-sig',newline='') as f:
            for r in csv.DictReader(f):
                stats['rows']+=1
                if pick(r,'reviewed','看過','reviewed_flag') not in ('1','Y','y','是','true','True'):continue
                stats['reviewed']+=1
                case=re.sub(r'\D','',pick(r,'case','申請號','案號'));doc=reg.get(case)
                if not doc:stats['no_case_match']+=1;continue
                code=ref_code(pick(r,'ref','公開號','公告號'))
                if not code or pick(r,'selected','選用') in ('1','Y','是') or code_base(code) in cited.get(doc,set()):continue
                has=os.path.exists(os.path.join(ft,code+'.txt'));stats['no_fulltext']+=not has
                lst=out.setdefault(doc,[])
                if all(x['code']!=code for x in lst):lst.append({'code':code,'has_fulltext':has});stats['kept']+=1
    os.makedirs(os.path.join(data_dir,'search_logs'),exist_ok=True)
    json.dump(out,open(os.path.join(data_dir,'search_logs','seen_negatives.json'),'w'),indent=1)
    print('search logs',json.dumps(stats,ensure_ascii=False),'docs',len(out))

if __name__=='__main__':main(*sys.argv[1:])
