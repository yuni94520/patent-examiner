#!/usr/bin/env bash
# v4.5 P5：外部詞庫留一案驗證。base（只用判例詞庫）vs ext（再加外部詞庫），兩組都用「目前資料」重建判例詞庫，
# 各自重抽特徵、重擬合留一模型、重跑案件排序，只比排名。用法：bash tools/p5_lexicon_eval.sh data/lexicon/external_naer.json
# 第二參數可只跑某一組，例：... external.json ext
# 不覆蓋 repo 的 precedent-model.js、zh-canon.js、learned-lexicon.js；全部輸出在 data/p5/。
set -euo pipefail
cd "$(dirname "$0")/.."
EXT=${1:?外部詞庫 JSON}
DATA=data/precedents.json
for v in ${2:-base ext}; do
  R=data/p5/$v/repo; rm -rf data/p5/$v; mkdir -p $R data/p5/$v/models
  cp ../index.html ../*.js $R/ && cp -r ../rules $R/
  python3 tools/build_lexicon.py $DATA $R >/dev/null
  if [ $v = ext ]; then export PE_EXTERNAL_LEXICON=$PWD/$EXT; else unset PE_EXTERNAL_LEXICON; fi
  echo "── $v"
  node tools/dump_rows.js $R $DATA data/p5/$v/rows.json
  python3 -W ignore tools/fit_model.py data/p5/$v/rows.json data/p5/$v/models 1 | grep -E "AUC" || true
  rm -rf models && mkdir -p models && cp data/p5/$v/models/*.json models/
  node tools/pairdump.js $R $DATA data/pairs.json 30
  node tools/vector_eval.js $R $DATA | tail -3
  cp data/pairs.json data/vector_pairs.json data/p5/$v/
  python3 -W ignore tools/fit_rank.py --data data/p5/$v | head -4
done
unset PE_EXTERNAL_LEXICON
