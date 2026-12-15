# Fit the precedent evidence model (separate weights for same-language and cross-language pairs), with leave-one-case-out folds.
import json,sys,numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
rows=json.load(open(sys.argv[1]));outdir=sys.argv[2];C=float(sys.argv[3]) if len(sys.argv)>3 else 1
F_SAME=['zh','zh1','en','cov','cov2','rel','lexical','concept']
F_CROSS=['en','cov2','lexical','concept']
SCORE_MAP={'missing':0.53,'present':0.75,'full':0.98}  # 109 件留一案：Youden(自身引證 vs 他案引證)=0.535；介於「審查官判未揭露」中位數 0.60 與「已揭露」中位數 0.81 之間取 0.75
def fit(rs,F):
    m=LogisticRegression(C=C,max_iter=4000,class_weight='balanced')
    m.fit([[r[f] for f in F] for r in rs],[r['label'] for r in rs],sample_weight=[r['w'] for r in rs]);return m
def pack(m,F):return {'bias':round(float(m.intercept_[0]),4),'weights':{f:round(float(w),4) for f,w in zip(F,m.coef_[0])}}
def build(rs,tag):
    same=[r for r in rs if r['same']==1];cross=[r for r in rs if r['same']==0]
    return {'version':'precedent-model-1.1'+tag,**pack(fit(same,F_SAME),F_SAME),'cross':pack(fit(cross,F_CROSS),F_CROSS),
            'dense_blend':{'weight':0.25,'floor':0.5},'score_map':SCORE_MAP,
            'trained_on':{'precedent_cases':len(set(r['doc'] for r in rs)),'rows':len(rs),'positive':sum(r['label'] for r in rs),'cross_language_rows':len(cross)}}
docs=sorted(set(r['doc'] for r in rows));ys=[];ps=[]
def predict(M,r):
    P=M['cross'] if r['same']==0 else M
    z=P['bias']+sum(w*r[f] for f,w in P['weights'].items());return 1/(1+np.exp(-z))
for d in docs:
    M=build([r for r in rows if r['doc']!=d],'-fold-'+d)
    json.dump(M,open(f'{outdir}/model_{d}.json','w'))
    for r in rows:
        if r['doc']==d:ys.append(r['label']);ps.append(predict(M,r))
print('LOO row AUC',round(roc_auc_score(ys,ps),3))
full=build(rows,'');json.dump(full,open(f'{outdir}/model_full.json','w'),indent=1);print(json.dumps(full,ensure_ascii=False))
