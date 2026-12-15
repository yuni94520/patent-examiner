# v4.5 P1 單元測試：入庫 → 匯出 → 等價核對、冪等、X 與條列格式不匯出。全部使用合成假資料。
import json,os,shutil,sqlite3,subprocess,sys,tempfile,unittest
HERE=os.path.dirname(os.path.abspath(__file__));T=os.path.join(HERE,'..','tools');DB=os.path.join(HERE,'..','db','precedent_db.py')
sys.path.insert(0,HERE)
from test_p0_quality_gate import oa
def run(*a):return subprocess.run([sys.executable,*a],check=True,capture_output=True,text=True).stdout
class TestDB(unittest.TestCase):
    def setUp(self):
        self.d=tempfile.mkdtemp();o=os.path.join(self.d,'oa');os.makedirs(o)
        for i in range(4):open(os.path.join(o,'90000000%d_x.txt'%i),'w',encoding='utf-8').write(oa('案%d'%i,'US100000%dB1'%i))
        open(os.path.join(o,'900000001_二通.txt'),'w',encoding='utf-8').write(oa('案1b','US1000001B1'))  # 同案號兩份
        open(os.path.join(o,'900000009_L.txt'),'w',encoding='utf-8').write('本案「丁」\n引證1（US5555555B1）\n本案請求項1\n【一種影像處理裝置包含一攝影單元】對應於【[0021]】「the imaging unit captures frames」\n')
        os.makedirs(os.path.join(self.d,'qa'));open(os.path.join(self.d,'qa','exclusions.csv'),'w').write('case,ref,reason\n900000002,US1000002B1,test\n')
        self.raw=os.path.join(self.d,'raw.json');self.base=os.path.join(self.d,'base.json');self.db=os.path.join(self.d,'p.sqlite')
        run(os.path.join(T,'parse_oa.py'),o,self.raw);run(os.path.join(T,'verify_refs.py'),self.raw,self.base,'--data',self.d)
    def tearDown(self):shutil.rmtree(self.d)
    def roundtrip(self,name):
        out=os.path.join(self.d,name);run(DB,'ingest',self.raw,'--db',self.db,'--qa',os.path.join(self.d,'qa','qa_report.json'));run(DB,'export',out,'--db',self.db)
        return subprocess.run([sys.executable,DB,'parity',out,self.base],capture_output=True,text=True)
    def test_parity_and_idempotent(self):
        self.assertEqual(self.roundtrip('e1.json').returncode,0)
        r=self.roundtrip('e2.json');self.assertEqual(r.returncode,0)
        c=sqlite3.connect(self.db)
        self.assertEqual(c.execute('select count(*) from source_document').fetchone()[0],6)
        conf=dict(c.execute('select confidence,count(*) from label group by 1').fetchall())
        self.assertGreater(conf.get('X',0),0);self.assertEqual(conf.get('C',0),1)
        self.assertGreater(c.execute("select count(*) from fts_passage_trigram where fts_passage_trigram match '晶体管'").fetchone()[0],0)
        recs=json.load(open(os.path.join(self.d,'e1.json'),encoding='utf-8'))['records']
        self.assertTrue(all(r['fmt']!='L' for r in recs))
        self.assertTrue(any(r['passages']==[] and r['label']==0 for r in recs))
if __name__=='__main__':unittest.main(verbosity=1)
