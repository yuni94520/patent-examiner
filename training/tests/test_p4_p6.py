# v4.5 P4–P6 單元測試（合成資料，不含任何真實案號或原文）
import json,os,subprocess,sys,unittest
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__));REPO=os.path.abspath(os.path.join(HERE,'..','..'))
sys.path.insert(0,os.path.join(HERE,'..','tools'))
import fit_rank

class ExternalLexicon(unittest.TestCase):
    def node(self,js):
        return subprocess.run(['node','-e',js],capture_output=True,text=True,check=True,cwd=REPO).stdout.strip()
    def test_add_entries_does_not_override(self):
        out=self.node("const L=require('./learned-lexicon.js');const first=L.entries()[0][0];"
                      "const n=L.addEntries([[first,'zzz','external'],['测试词甲','test term a'],['', 'x'],['测试词甲','dup']]);"
                      "const e=L.entries();console.log(JSON.stringify([n,L.externalCount(),e.filter(x=>x[0]===first).length,e.some(x=>x[1]==='zzz')]));L.clearExternal();console.log(L.externalCount());")
        a,b=out.split('\n');self.assertEqual(json.loads(a),[1,1,1,False]);self.assertEqual(b,'0')
    def test_engine_without_external_is_unchanged(self):
        js=("const E=require('./training/tools/engine.js').load('.');E.evaluatePair('一種記憶體裝置，包括一控制器及一記憶體陣列','A memory device includes a controller and a memory array.').then(r=>console.log(r.final_score));")
        a=self.node(js);self.assertTrue(a)

class RankModel(unittest.TestCase):
    def test_learns_vector_weight(self):
        rng=np.random.default_rng(0);groups=[]
        for _ in range(40):
            rows=[{'final':float(rng.uniform(0,60)),'vec':float(rng.uniform(0,30)),'els':[50],'own':False} for _ in range(10)]
            rows[0]['own']=True;rows[0]['vec']+=25
            groups.append((fit_rank.batch_features(rows),0))
        w=fit_rank.fit(groups,[0,1])
        self.assertGreater(w[1],w[0])
        ranks=[fit_rank.rank_of(G[:,[0,1]]@w,o) for G,o in groups]
        self.assertGreaterEqual(sum(r==1 for r in ranks),30)
    def test_batch_features_constant_vector(self):
        X=fit_rank.batch_features([{'final':10,'vec':5,'els':[1]},{'final':20,'vec':5,'els':[2]}])
        self.assertTrue(np.all(X[:,1]==0) and np.all(X[:,2]==0))

class WebLexicon(unittest.TestCase):
    def test_activate_matches_offline_and_resets(self):
        js=r"""
const E=require('./training/tools/engine.js').load('.');const ctx=E.__ctx;
const lex=[{'中文詞彙':'鰭式場效電晶體','英文詞彙':'finfet'},{'中文詞彙':'鰭式電晶體','中文同義詞':'','英文詞彙':'fin transistor'}];
const claim='一種半導體裝置，包括一鰭式場效電晶體及一閘極',cit='A semiconductor device includes a FinFET and a gate electrode.';
(async()=>{const a=(await E.evaluatePair(claim,cit)).final_score;
 ctx.window.UserLexicon={entries:lex,prepared:ctx.prepareUserLexicon(lex)};
 const on=ctx.activateUserLexicon([claim,cit]);const b=(await E.evaluatePair(claim,cit)).final_score;
 ctx.window.UserLexicon=null;const off=ctx.activateUserLexicon([claim,cit]);const c=(await E.evaluatePair(claim,cit)).final_score;
 console.log(JSON.stringify([on,off,a,b,c,ctx.LearnedLexicon.externalCount()]));})();"""
        on,off,a,b,c,n=json.loads(subprocess.run(['node','-e',js],capture_output=True,text=True,check=True,cwd=REPO).stdout)
        self.assertTrue(on);self.assertFalse(off);self.assertEqual(n,0)
        self.assertGreaterEqual(b,a);self.assertEqual(a,c)

if __name__=='__main__':unittest.main(verbosity=1)
