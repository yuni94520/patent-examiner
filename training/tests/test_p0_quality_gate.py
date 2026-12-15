# v4.5 P0 單元測試：全部使用合成假資料（不含任何真實案件文字、案號或公開號）。
# 執行：python3 training/tests/test_p0_quality_gate.py
import csv,json,os,shutil,subprocess,sys,tempfile,unittest
HERE=os.path.dirname(os.path.abspath(__file__))
TOOLS=os.path.join(HERE,'..','tools');REPO=os.path.join(HERE,'..','..')
sys.path.insert(0,TOOLS)
import doc_registry,parse_oa

def oa(title,ref1,ref2='',feat='一記憶體單元包含一第一電晶體',orig='存储单元包括第一晶体管与第二晶体管，第一晶体管耦接字线',head=''):
    refs='引證1（%s）'%ref1+('、引證2（%s）'%ref2 if ref2 else '')
    return (head+'本案「%s」之請求項1不具進步性。\n%s\n'
            '本案請求項1\n經查%s已揭露：「%s【[0012] %s — 記憶體單元包括第一電晶體】；並由一控制電路控制該第一電晶體之導通【[0013] 控制电路控制第一晶体管导通 — 控制電路控制第一電晶體導通】」，'
            '雖引證1未揭露：「該第一電晶體之通道長度小於二十奈米」\n')%(title,refs,'引證1',feat,orig)

class Base(unittest.TestCase):
    def setUp(self):
        self.d=tempfile.mkdtemp();self.oa=os.path.join(self.d,'oa');os.makedirs(self.oa)
    def tearDown(self):shutil.rmtree(self.d)
    def put(self,name,text):
        with open(os.path.join(self.oa,name),'w',encoding='utf-8') as f:f.write(text)
    def run_parse(self):
        out=os.path.join(self.d,'raw.json')
        subprocess.run([sys.executable,os.path.join(TOOLS,'parse_oa.py'),self.oa,out],check=True,capture_output=True)
        return json.loads(open(out,encoding="utf-8").read())
    def run_verify(self):
        out=os.path.join(self.d,'precedents.json')
        p=subprocess.run([sys.executable,os.path.join(TOOLS,'verify_refs.py'),os.path.join(self.d,'raw.json'),out,'--data',self.d,'--repo',REPO],check=True,capture_output=True,text=True)
        return json.loads(open(out,encoding="utf-8").read()),json.load(open(os.path.join(self.d,'qa','qa_report.json'),encoding='utf-8'))

class TestRegistry(Base):
    def test_ids_stable_when_new_files_sort_earlier(self):
        self.put('900000002_b.txt',oa('乙','US1111111B1'));self.put('900000003_c.txt',oa('丙','US2222222B1'))
        a=self.run_parse();self.assertEqual(sorted(a['meta']),['D01','D02'])
        t={d:m['title'] for d,m in a['meta'].items()}
        self.put('900000001_a.txt',oa('甲','US3333333B1'))  # 排在最前面
        b=self.run_parse();tb={d:m['title'] for d,m in b['meta'].items()}
        self.assertEqual(tb['D01'],t['D01']);self.assertEqual(tb['D02'],t['D02']);self.assertEqual(tb['D03'],'甲')
    def test_seed_matches_legacy_sorted_order(self):
        for n in ('3','1','2'):self.put('90000000%s_x.txt'%n,oa('案'+n,'US444444%sB1'%n))
        a=self.run_parse();self.assertEqual([a['meta'][d]['title'] for d in ('D01','D02','D03')],['案1','案2','案3'])
    def test_identical_files_keep_legacy_order(self):
        for n in ('1','2','3'):self.put('90000000%s_x.txt'%n,oa('同','US4444441B1') if n!='2' else oa('乙','US4444442B1'))
        a=self.run_parse();self.assertEqual([a['meta'][d]['title'] for d in ('D01','D02','D03')],['同','乙','同'])
        b=self.run_parse();self.assertEqual(sorted(b['meta']),['D01','D02','D03'])
    def test_records_have_seq_and_sha(self):
        self.put('900000001_a.txt',oa('甲','US3333333B1'));a=self.run_parse()
        self.assertEqual([r['seq'] for r in a['records']],list(range(len(a['records']))))
        self.assertTrue(all(len(r['file_sha256'])==64 and r['parser_version'] for r in a['records']))

class TestParser(Base):
    def test_format_A_unchanged(self):
        self.put('900000001_a.txt',oa('甲','US3333333B1'));a=self.run_parse()
        fm=[(r['fmt'],r['label']) for r in a['records']]
        self.assertIn(('A',1),fm);self.assertIn(('gap',0),fm)
    def test_docx(self):
        import docx
        d=docx.Document()
        for line in oa('甲','US3333333B1').split('\n'):d.add_paragraph(line)
        d.save(os.path.join(self.oa,'900000001_a.docx'))
        a=self.run_parse();self.assertEqual(a['meta']['D01']['format'],'docx');self.assertGreater(a['meta']['D01']['n'],0)
    def test_list_format_kept_out_of_training(self):
        t=('本案「丁」\n引證1（US5555555B1）\n本案請求項1\n'
           '【一種影像處理裝置包含一攝影單元】對應於【[0021]】「the imaging unit captures frames of the scene」\n'
           '【該處理器比對物件特徵】對應於引證1【[0030]】「the processor matches object features between frames」\n')
        self.put('900000001_a.txt',t);a=self.run_parse()
        self.assertEqual(a['records'],[]);self.assertEqual(len(a['records_list_fmt']),2)
        self.assertTrue(all(r['fmt']=='L' for r in a['records_list_fmt']))
        self.assertEqual(a['records_list_fmt'][0]['passages'][0]['para'],'0021')

class TestVerify(Base):
    def write_csv(self,path,head,rows):
        os.makedirs(os.path.dirname(path),exist_ok=True)
        with open(path,'w',encoding='utf-8',newline='') as f:w=csv.writer(f);w.writerow(head);w.writerows(rows)
    def test_gates(self):
        self.put('900000001_甲.txt',oa('甲','US2099/0000001A1'))            # 日期倒置
        self.put('900000002_乙.txt',oa('乙','US3333333B1'))                 # 全文主題不符
        self.put('900000003_丙.txt',oa('丙','CN1234567A','J. Doe et al., Fake Journal Vol.1 No.1 2012'))  # 全部通過＋NPL 排除
        self.put('90000004_丁.txt',oa('丁','US4444444A1A1',head='格式參考範例\n'))  # 8 碼、殘留、A1A1
        self.write_csv(os.path.join(self.d,'bib_cache.csv'),['申請號','公開號','名稱','申請日','優先權日','公開日','IPC'],[
            ['900000001','TW200000001A','甲','2020-09-22','2020-09-22','',''],
            ['900000002','','乙','2021-01-01','','',''],['900000003','','丙','2021-01-01','2020-06-01','',''],
            ['','US2099/0000001A1','x','','','2022-02-03',''],['','US3333333B1','y','','','2019-01-01',''],
            ['','CN1234567A','z','','','2019-01-01','']])
        self.write_csv(os.path.join(self.d,'qa','exclusions.csv'),['case','ref','reason'],[['900000003','J. Doe et al., Fake Journal Vol.1 No.1 2012','查無此文獻']])
        os.makedirs(os.path.join(self.d,'fulltext'))
        with open(os.path.join(self.d,'fulltext','US3333333B1.txt'),'w',encoding='utf-8') as f:f.write('[0001] 一种电磁阀状态监测方法，检测阀门线圈电流。\n\n[0002] 根据电流波形判断阀门开闭状态。')
        with open(os.path.join(self.d,'fulltext','CN1234567A.txt'),'w',encoding='utf-8') as f:
            f.write('[0011] 背景技术。\n\n[0012] 存储单元包括第一晶体管与第二晶体管，第一晶体管耦接字线。\n\n[0013] 控制电路控制第一晶体管导通。')
        self.run_parse();out,rep=self.run_verify()
        by={}
        for r in rep['records']:by.setdefault((r['doc'],r['ref']),set()).add(r['qa_status'])
        reasons=lambda d,ref:' '.join(x for r in rep['records'] if r['doc']==d and r['ref']==ref for x in r['reasons'])
        self.assertEqual(by[('D01','1')],{'fail'});self.assertIn('DATE_INVERSION',reasons('D01','1'))
        self.assertEqual(by[('D02','1')],{'fail'});self.assertIn('PASSAGE_MISMATCH',reasons('D02','1'))
        self.assertEqual(by[('D03','1')],{'pass'},reasons('D03','1'))
        d4=' '.join(x for x in rep['docs']['D04']['issues'] for x in [x['msg']])
        self.assertIn('8 碼',d4);self.assertIn('格式參考範例',d4);self.assertIn('後綴重複',reasons('D04','1'))
        self.assertTrue(all(r['doc'] not in ('D01','D02') for r in out['records']))
        self.assertTrue(any(r['doc']=='D03' for r in out['records']))
    def test_npl_exclusion(self):
        t=oa('丙','CN1234567A').replace('本案請求項1','本案請求項1\n再查引證2（J. Doe et al., Fake Journal Vol.1 No.1 2012）已揭露：「一控制電路【[p.3] the controller drives the gate】」\n',1)
        self.put('900000003_丙.txt',t)
        self.write_csv(os.path.join(self.d,'qa','exclusions.csv'),['case','ref','reason'],[['900000003','J. Doe et al., Fake Journal Vol.1 No.1 2012','查無此文獻']])
        self.run_parse();out,rep=self.run_verify()
        st={r['ref']:r['qa_status'] for r in rep['records']}
        self.assertEqual(st.get('2'),'fail');self.assertNotEqual(st.get('1'),'fail')
    def test_cross_language_only_warns(self):
        self.put('900000001_甲.txt',oa('甲','US7777777B1',orig='記憶體單元包括第一電晶體與第二電晶體'))
        os.makedirs(os.path.join(self.d,'fulltext'))
        with open(os.path.join(self.d,'fulltext','US7777777B1.txt'),'w',encoding='utf-8') as f:f.write('[0012] A solenoid valve monitor measures coil current.')
        self.run_parse();out,rep=self.run_verify()
        r=[x for x in rep['records'] if x['label']==1]
        self.assertTrue(r and all(x['qa_status']=='warn' for x in r),r)
    def test_no_inputs_is_warn_not_pass(self):
        self.put('900000001_甲.txt',oa('甲','US3333333B1'));self.run_parse();out,rep=self.run_verify()
        self.assertTrue(all(r['qa_status']=='warn' for r in rep['records']))
        self.assertEqual(len(out['records']),len(rep['records']))

class RealDataNormalization(unittest.TestCase):
    """真實資料驗收時發現的格式（號碼皆為虛構）。"""
    def setUp(self):
        import verify_refs;self.v=verify_refs
    def test_ref_code_formats(self):
        v=self.v
        self.assertEqual(v.ref_code('US 9,999,991，SMITH'),'US9999991')
        self.assertEqual(v.ref_code('USPUB20990000001'),'US20990000001')
        for c in ['TWI999991B','TWM999991U','JPH199999A','CN199999991A']:
            self.assertTrue(v.is_patent_code(c),c)
        self.assertFalse(v.is_patent_code('HIGH LEVEL POLICIES DOI:10.1007/1'))
        self.assertEqual(v.code_base(v.ref_code('US 2099/0000001')),v.code_base(v.ref_code('US2099/0000001A1')))
    def test_title_overlap(self):
        v=self.v
        self.assertGreaterEqual(v.title_overlap('半導體元件及其製造方法','半導體元件及其製作方法'),0.5)
        self.assertGreaterEqual(v.title_overlap('設備驗證方法及設備驗證系統','設備驗證方法及系統'),0.5)
        self.assertLess(v.title_overlap('加速多重金鑰封裝機制之技術','多項式運算設備及其模式選擇機制'),0.5)

if __name__=='__main__':unittest.main(verbosity=2)
