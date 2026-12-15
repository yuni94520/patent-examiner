#!/usr/bin/env bash
# 用審查官過往審查意見書重新訓練相似度模型。
# 用法：把 .docx / .txt 審查意見書放進 training/data/oa/（此資料夾不會上傳 GitHub），然後在 repo 根目錄執行：
#   bash training/retrain.sh
# 需要：python3（python-docx、scikit-learn、numpy、opencc-python-reimplemented）、node 18+
# 書目、排除名單、引證全文（皆可選）：data/bib_cache.csv、data/qa/exclusions.csv、data/fulltext/<公開號>.txt
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p data models
python3 tools/parse_oa.py data/oa data/precedents_raw.json        # 匿名編號見 data/doc_registry.csv
python3 tools/verify_refs.py data/precedents_raw.json data/precedents.json   # 資料品質關卡；fail（X）不進後續任何步驟，明細見 data/qa/qa_report.json
python3 tools/build_lexicon.py data/precedents.json ..
node tools/dump_rows.js .. data/precedents.json data/rows.json
python3 tools/fit_model.py data/rows.json models 1
python3 tools/write_model.py models/model_full.json ../precedent-model.js
echo "── 留一案交叉驗證（每次拿掉一件案子，用其他案子訓練後考它）──"
node tools/eval.js .. data/precedents.json --loo --rows
