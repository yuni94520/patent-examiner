#!/usr/bin/env bash
# 用審查官過往審查意見書重新訓練相似度模型。
# 用法：把 .docx / .txt 審查意見書放進 training/data/oa/（此資料夾不會上傳 GitHub），然後在 repo 根目錄執行：
#   bash training/retrain.sh
# 需要：python3（python-docx、scikit-learn、numpy、opencc-python-reimplemented）、node 18+
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p data models
python3 tools/parse_oa.py data/oa data/precedents.json
python3 tools/build_lexicon.py data/precedents.json ..
node tools/dump_rows.js .. data/precedents.json data/rows.json
python3 tools/fit_model.py data/rows.json models 1
python3 tools/write_model.py models/model_full.json ../precedent-model.js
echo "── 留一案交叉驗證（每次拿掉一件案子，用其他案子訓練後考它）──"
node tools/eval.js .. data/precedents.json --loo --rows
