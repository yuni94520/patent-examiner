#!/usr/bin/env bash
# v4.5 P1 等價核對：舊管線（precedents.json）vs 資料庫匯出（precedents_db.json），誤差須為 0。
# 前提：training/data/precedents.json 是 v4.4 基線（或用 v4.4 程式重建的基線）。
# 不會覆蓋 repo 的 precedent-model.js、zh-canon.js、learned-lexicon.js：詞庫與模型都寫到 data/p1/ 底下比對。
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p data/p1/base data/p1/db data/p1/models_base data/p1/models_db
python3 tools/parse_oa.py data/oa data/precedents_raw.json
python3 tools/verify_refs.py data/precedents_raw.json data/p1/precedents_v45.json
rm -f data/p1/precedents.sqlite*
python3 db/precedent_db.py ingest data/precedents_raw.json --db data/p1/precedents.sqlite
python3 db/precedent_db.py export data/p1/precedents_db.json --db data/p1/precedents.sqlite
echo "── 1. 紀錄逐筆核對（DB 匯出 vs 基線）"
python3 db/precedent_db.py parity data/p1/precedents_db.json data/precedents.json
echo "── 2. 詞庫核對"
for v in base db; do
  src=data/precedents.json; [ $v = db ] && src=data/p1/precedents_db.json
  mkdir -p data/p1/$v/repo && cp ../zh-canon.js ../learned-lexicon.js data/p1/$v/repo/ 2>/dev/null || true
  python3 tools/build_lexicon.py $src data/p1/$v/repo >/dev/null
done
cmp data/p1/base/repo/zh-canon.js data/p1/db/repo/zh-canon.js && cmp data/p1/base/repo/learned-lexicon.js data/p1/db/repo/learned-lexicon.js && echo "詞庫相同"
echo "── 3. 特徵列與係數核對（用 repo 現有詞庫，與 v4.4 訓練條件相同）"
node tools/dump_rows.js .. data/precedents.json data/p1/rows_base.json
node tools/dump_rows.js .. data/p1/precedents_db.json data/p1/rows_db.json
cmp data/p1/rows_base.json data/p1/rows_db.json && echo "特徵列相同"
python3 tools/fit_model.py data/p1/rows_base.json data/p1/models_base 1 | tail -1 > data/p1/coef_base.json
python3 tools/fit_model.py data/p1/rows_db.json data/p1/models_db 1 | tail -1 > data/p1/coef_db.json
cmp data/p1/coef_base.json data/p1/coef_db.json && echo "係數相同"
echo "── 4. 留一案排序（DB 匯出 → 各折模型 → pairdump → 摘要向量融合；v4.4 基線 Top-1=74、Top-3=94）"
[ -f data/pairs.json ] && cp data/pairs.json data/p1/pairs_v44_backup.json
mkdir -p models && cp data/p1/models_db/*.json models/
node tools/pairdump.js .. data/p1/precedents_db.json data/pairs.json 30
node tools/vector_eval.js .. data/p1/precedents_db.json
