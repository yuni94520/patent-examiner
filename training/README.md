# 判例訓練（v4.2）

用審查官過往審查意見書訓練相似度引擎。報告與前後對照見 `docs/PRECEDENT-TRAINING-REPORT.md`。

## 一鍵重訓
1. 把審查意見書（.docx 或 .txt，需為 TIPO 格式：「已揭露：「技術特徵【段落 引證原文 — 中譯】…」」）放進 `training/data/oa/`。
2. 在 repo 根目錄執行：`bash training/retrain.sh`
3. 看最後印出的留一案驗證表，確認「引證1 排第一」與 AUC 沒有變差，再提交產生的三個檔：`precedent-model.js`、`zh-canon.js`、`learned-lexicon.js`。

需要：python3（python-docx、scikit-learn、numpy、opencc-python-reimplemented、jieba 非必要）、node 18+。

## 隱私
`training/data/`、`training/models/` 與所有 json 都在 .gitignore；上傳到 GitHub 的只有係數、詞對與程式。詞對不含案號。請勿把意見書原文放到其他資料夾。

## 檔案
| 檔案 | 作用 |
|---|---|
| `tools/parse_oa.py` | 意見書 → 特徵／段落配對（正例、未揭露負例） |
| `tools/glossary.py` | 一般術語表＋判例詞對（以匿名編號（D01…）標註來源案件，供留一案排除） |
| `tools/build_lexicon.py` | 產生 `zh-canon.js`、`learned-lexicon.js` |
| `tools/dump_rows.js` | 用網頁同一份程式碼算特徵 |
| `tools/fit_model.py` | 擬合係數（同語言／跨語言兩組），輸出各折與全量模型 |
| `tools/write_model.py` | 產生 `precedent-model.js` |
| `tools/eval.js` | 評估；`--loo` 為留一案交叉驗證 |
| `tools/engine.js` | 在 Node 中載入 index.html 的打分程式（只供評估） |
