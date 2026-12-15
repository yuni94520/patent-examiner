#!/usr/bin/env python3
"""v4.5 P6：案件排序學習（成對排序線性模型），取代手挑的 0.5 融合權重。

輸入：data/pairs.json（pairdump.js，每案 own + 他案候選的引擎輸出）與 data/vector_pairs.json（vector_eval.js 的摘要向量分數）。
特徵只用網頁批次比對當下就有的量（fuseBatchRanking 可直接算），全部在「同一批候選內」換算：
  final    相似度分數／100
  vnorm    摘要向量在本批內 min-max 正規化（與 index.html 現行做法相同）
  vz       摘要向量在本批內的 z 分數
  fz       相似度分數在本批內的 z 分數
  emean    要件分數平均／100
  ehit     要件分數 ≥50 的比例
  emin     最弱要件／100
成對樣本：同案 (own − other) 為正、(other − own) 為負；sklearn LogisticRegression(fit_intercept=False)。
評估：巢狀留一案（每次留出一案，用其他案的成對樣本擬合，再為留出案排序），正則化固定 C=1，不在任何測試案上挑參數。
輸出：data/rank_eval.json（各方法 Top-1/Top-3/MRR）與 --write 時的全資料係數 data/rank_model.json。
"""
import argparse,json,os,sys
import numpy as np
from sklearn.linear_model import LogisticRegression

FEATS=['final','vnorm','vz','fz','emean','ehit','emin']

def batch_features(rows):
    """rows：同一案的候選（含 own）。回傳 (n, len(FEATS)) 陣列。與 index.html 的 rankFeatures() 必須一致。"""
    f=np.array([r['final'] for r in rows],float);v=np.array([r['vec'] for r in rows],float)
    lo,hi=v.min(),v.max();vn=(v-lo)/(hi-lo) if hi>lo else np.zeros_like(v)
    z=lambda x:(x-x.mean())/x.std() if x.std()>0 else np.zeros_like(x)
    els=[np.array(r.get('els') or [0.0],float) for r in rows]
    X=np.column_stack([f/100,vn,z(v),z(f),[e.mean()/100 for e in els],[(e>=50).mean() for e in els],[e.min()/100 for e in els]])
    return X

def load(data_dir):
    P=json.load(open(os.path.join(data_dir,'pairs.json')));V=json.load(open(os.path.join(data_dir,'vector_pairs.json')))
    assert len(P)==len(V),'pairs.json 與 vector_pairs.json 筆數不同，請重跑 pairdump.js 與 vector_eval.js'
    by={}
    for p,v in zip(P,V):
        assert p['doc']==v['doc'] and p['own']==v['own'] and abs(p['final']-v['final'])<1e-9
        by.setdefault(p['doc'],[]).append({**p,'vec':v['vec']})
    return {d:R for d,R in by.items() if any(r['own'] for r in R)}

def rank_of(scores,own_idx):
    return 1+int(np.sum(np.delete(scores,own_idx)>=scores[own_idx]))

def metrics(ranks):
    r=np.array(ranks);return {'n':len(r),'top1':int((r==1).sum()),'top3':int((r<=3).sum()),'mrr':round(float((1/r).mean()),4)}

def pairwise(groups):
    Xs,ys=[],[]
    for X,o in groups:
        d=X[o]-np.delete(X,o,axis=0);Xs+=[d,-d];ys+=[np.ones(len(d)),np.zeros(len(d))]
    return np.vstack(Xs),np.concatenate(ys)

def fit(groups,feats_idx):
    X,y=pairwise([(G[:,feats_idx],o) for G,o in groups])
    m=LogisticRegression(fit_intercept=False,max_iter=2000)  # 預設正則化強度，不調參
    m.fit(X,y);return np.ravel(m.coef_)

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--data',default=os.path.join(os.path.dirname(__file__),'..','data'))
    ap.add_argument('--write',action='store_true',help='用全部案件擬合並寫出 data/rank_model.json')
    ap.add_argument('--feats',default='final,vnorm',help='模型使用的特徵（逗號分隔）；預設只用網頁現有的兩個量')
    a=ap.parse_args()
    by=load(a.data);docs=sorted(by)
    G={d:(batch_features(by[d]),next(i for i,r in enumerate(by[d]) if r['own'])) for d in docs}
    res={}
    base={'final':lambda X:X[:,0],'vector':lambda X:X[:,1],'final+0.5*vnorm（現行）':lambda X:X[:,0]+0.5*X[:,1]}
    for k,fn in base.items():res[k]=metrics([rank_of(fn(G[d][0]),G[d][1]) for d in docs])
    sets={'P6 final+vnorm':['final','vnorm'],'P6 全部特徵':FEATS,a.feats and 'P6 指定':a.feats.split(',')}
    coefs={}
    for name,fs in sets.items():
        if not name:continue
        idx=[FEATS.index(x) for x in fs];ranks=[]
        for d in docs:
            w=fit([G[x] for x in docs if x!=d],idx)
            ranks.append(rank_of(G[d][0][:,idx]@w,G[d][1]))
        res[name]=metrics(ranks);coefs[name]=dict(zip(fs,[round(float(x),4) for x in fit(list(G.values()),idx)]))
    out={'n_docs':len(docs),'candidates_per_doc':round(float(np.mean([len(by[d]) for d in docs])),1),'eval':'nested leave-one-case-out, C=1 fixed','results':res,'full_data_coef':coefs}
    json.dump(out,open(os.path.join(a.data,'rank_eval.json'),'w'),ensure_ascii=False,indent=1)
    for k,v in res.items():print('%-28s Top-1 %3d/%d  Top-3 %3d/%d  MRR %.3f'%(k,v['top1'],v['n'],v['top3'],v['n'],v['mrr']))
    print('coef',json.dumps(coefs,ensure_ascii=False))
    if a.write:
        fs=a.feats.split(',');w=fit(list(G.values()),[FEATS.index(x) for x in fs])
        json.dump({'version':'rank-4.5.0','feats':fs,'coef':[round(float(x),6) for x in w],'n_docs':len(docs)},open(os.path.join(a.data,'rank_model.json'),'w'),indent=1)
if __name__=='__main__':main()
