# v4.5 去重：比對「新進意見書」與 training/data/oa/ 既有檔，找出同一案的重複檔。
# 只產生報告，不搬移、不刪除任何檔案；由審查官決定保留哪一份。
# 判定（任一成立即視為重複）：
#   1. 檔案 sha256 相同；
#   2. 請求項 1 特徵文字（正規化後中文二字詞）Jaccard ≥ 0.9，且引證號集合相同；
#   3. 全文（正規化後二字詞）Jaccard ≥ 0.9（供解析 0 筆的檔案使用，例如條列格式）。
# 另列 0.6–0.9 的「部分重疊」供人工確認（可能是同族、分割案或修正後再審）。
# 用法：python3 dedupe_oa.py <新進資料夾> <既有 oa 資料夾> [報告.json]
import json,os,re,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import doc_registry
from parse_oa import parse,read_source,ref_ids

def bigrams(s):
    s=re.sub(r'[^一-鿿A-Za-z0-9]','',s)
    return {s[i:i+2] for i in range(max(0,len(s)-1))}

def jac(a,b):return len(a&b)/len(a|b) if a and b else 0.0

def norm_code(s):return re.sub(r'[\s/\-\.,]','',s).upper()

def profile(path):
    t=read_source(path);recs,refmap=parse(t,'X')
    c1=' '.join(r['element'] for r in recs if r['claim']==1 and r['fmt']!='gap')
    return {'name':os.path.basename(path),'sha':doc_registry.sha256(path),'claim1':bigrams(c1),'all':bigrams(t),
            'refs':sorted(norm_code(v) for v in refmap.values()),'n':len(recs)}

def main():
    new_dir,old_dir=sys.argv[1],sys.argv[2];out=sys.argv[3] if len(sys.argv)>3 else None
    files=lambda d:[os.path.join(d,f) for f in sorted(os.listdir(d)) if f.lower().endswith(('.txt','.docx')) and not f.startswith('~$')]
    old=[profile(f) for f in files(old_dir)];new=[profile(f) for f in files(new_dir)]
    res=[]
    for n in new:
        best=None
        for o in old:
            jc=jac(n['claim1'],o['claim1']);ja=jac(n['all'],o['all'])
            dup=(n['sha']==o['sha']) or (jc>=0.9 and bool(n['refs']) and n['refs']==o['refs']) or ja>=0.9
            score=max(jc,ja)
            if best is None or (dup,score)>(best['duplicate'],best['score']):
                best={'new':n['name'],'existing':o['name'],'duplicate':dup,'same_sha':n['sha']==o['sha'],
                      'claim1_jaccard':round(jc,3),'fulltext_jaccard':round(ja,3),'same_refs':n['refs']==o['refs'],'score':score,
                      'new_records':n['n'],'existing_records':o['n']}
        if best:best['verdict']='duplicate' if best['duplicate'] else ('partial_overlap' if best['score']>=0.6 else 'new')
        res.append(best or {'new':n['name'],'verdict':'new'})
    summary={v:sum(1 for r in res if r.get('verdict')==v) for v in ('duplicate','partial_overlap','new')}
    print('summary',summary)
    for r in res:print(r.get('verdict'),r['new'],'<->',r.get('existing',''),'claim1',r.get('claim1_jaccard'),'全文',r.get('fulltext_jaccard'),'同引證' if r.get('same_refs') else '')
    if out:json.dump({'summary':summary,'pairs':res},open(out,'w',encoding='utf-8'),ensure_ascii=False,indent=1)

if __name__=='__main__':main()
