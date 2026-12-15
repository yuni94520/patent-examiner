# v4.5 P3：匯入引證全文（審查官從本機匯出的 PDF／TXT），不連網、不爬取任何網站。
# 用法：python3 import_fulltext.py <來源資料夾> [training/data/fulltext]
#   來源檔名需含公開號，例：US20990000001A1.pdf、CN1234567A_說明書.txt、TW200000001A.txt；
#   中譯版可命名為 <公開號>.zh.txt（或檔名含「中譯」），會輸出為 <公開號>.zh.txt。
# 輸出：<公開號>.txt（每段一行，保留段落號，如「[0012] …」）、index.json（語言、段落數、來源 sha256）。
import hashlib,json,os,re,subprocess,sys

CODE=re.compile(r'((?:US|CN|TW|JP|KR|EP|WO|DE|FR|GB)\s*[\d/\-]{5,}\s*[A-Z]?\d?)',re.I)
PARA=re.compile(r'[\[［【]\s*(\d{3,4})\s*[\]］】]')

def norm_code(s):return re.sub(r'[\s/\-\.,]','',s).upper()

def lang_of(s):
    han=len(re.findall(r'[一-鿿]',s));kana=len(re.findall(r'[぀-ヿ]',s));lat=len(re.findall(r'[A-Za-z]',s))
    if kana>=20:return 'ja'
    if han>=max(20,lat/4):return 'zh'
    return 'en' if lat else 'other'

def pdf_text(path):
    try:
        return subprocess.run(['pdftotext','-layout',path,'-'],capture_output=True,text=True,check=True).stdout
    except Exception:
        from pypdf import PdfReader
        return '\n'.join((p.extract_text() or '') for p in PdfReader(path).pages)

def paragraphs(text):
    """切段：優先依 [0001] 段落號；沒有段落號時依空行；接回 PDF 硬換行與頁首頁尾。"""
    t=text.replace('\r','').replace('\f','\n')
    t=re.sub(r'\n\s*(?:Page\s*\d+(?:\s*of\s*\d+)?|第\s*\d+\s*頁(?:，?共\s*\d+\s*頁)?|\d+\s*/\s*\d+)\s*\n','\n',t,flags=re.I)
    if len(PARA.findall(t))>=3:
        parts=PARA.split(t);out=[]
        for i in range(1,len(parts),2):
            body=re.sub(r'\s*\n\s*',' ',parts[i+1]).strip()
            if body:out.append('[%s] %s'%(parts[i],body))
        return out
    return [re.sub(r'\s*\n\s*',' ',p).strip() for p in re.split(r'\n\s*\n',t) if p.strip()]

def main():
    src=sys.argv[1];dst=sys.argv[2] if len(sys.argv)>2 else os.path.join(os.path.dirname(__file__),'..','data','fulltext')
    os.makedirs(dst,exist_ok=True)
    idx_path=os.path.join(dst,'index.json');idx=json.load(open(idx_path,encoding='utf-8')) if os.path.exists(idx_path) else {}
    done=skipped=0
    for fn in sorted(os.listdir(src)):
        p=os.path.join(src,fn)
        if not fn.lower().endswith(('.pdf','.txt')):continue
        m=CODE.search(fn)
        if not m:print('略過（檔名找不到公開號）：',fn);skipped+=1;continue
        code=norm_code(m.group(1));zh=fn.lower().endswith('.zh.txt') or '中譯' in fn
        text=pdf_text(p) if fn.lower().endswith('.pdf') else open(p,encoding='utf-8-sig',errors='replace').read()
        paras=paragraphs(text)
        if not paras:print('略過（抽不到文字，可能是掃描檔）：',fn);skipped+=1;continue
        name=code+('.zh.txt' if zh else '.txt')
        open(os.path.join(dst,name),'w',encoding='utf-8').write('\n\n'.join(paras))
        idx[name]={'code':code,'lang':'zh' if zh else lang_of(' '.join(paras[:30])),'paras':len(paras),
                   'numbered':sum(1 for x in paras if x.startswith('[')),'src_sha256':hashlib.sha256(open(p,'rb').read()).hexdigest()}
        done+=1
    json.dump(idx,open(idx_path,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
    print('匯入',done,'份；略過',skipped,'份；索引',idx_path)

if __name__=='__main__':main()
