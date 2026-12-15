# 判例訓練（v4.5）

用審查官過往審查意見書訓練相似度引擎。報告與前後對照見 `docs/PRECEDENT-TRAINING-REPORT.md`。

## 一鍵重訓
1. 把審查意見書（.docx 或 .txt，需為 TIPO 格式：「已揭露：「技術特徵【段落 引證原文 — 中譯】…」」）放進 `training/data/oa/`。同名的 .txt 與 .docx 同時存在時只讀 .txt。
   - 條列式比對（「【特徵】對應於【段落】「原文」」）會被解析、標 `fmt='L'`，但目前**不進訓練與評估**（放在 `records_list_fmt`）。
   - 新進一批意見書前，先跑去重：`python3 training/tools/dedupe_oa.py <新進資料夾> training/data/oa`（只出報告，不搬檔）。
   - 可選的品質關卡輸入：`training/data/bib_cache.csv`（申請號、公開號、名稱、申請日、優先權日、公開日、IPC）、`training/data/qa/exclusions.csv`（case,ref,reason：審查官確認排除的引證）、`training/data/fulltext/<公開號>.txt`（引證全文，可加 `<公開號>.zh.txt` 中譯）。沒有時關卡記 warning（unverified），不會當成通過。
2. 在 repo 根目錄執行：`bash training/retrain.sh`
3. 看最後印出的留一案驗證表，確認「引證1 排第一」與 AUC 沒有變差，再提交產生的三個檔：`precedent-model.js`、`zh-canon.js`、`learned-lexicon.js`。

需要：python3（python-docx、scikit-learn、numpy、opencc-python-reimplemented、jieba 非必要）、node 18+。

## 匿名編號與品質關卡（v4.5）
- 匿名編號（D01…）由 `training/data/doc_registry.csv` 依檔案 sha256 固定，新增檔案只會接在最後，不會讓舊案編號位移。第一次執行時依舊版規則（*.txt 依檔名排序）建立，所以既有編號不變。**不要刪除這個檔**，刪了會重新依排序編號。
- `verify_refs.py` 對每筆加 `qa_status`（pass／warn／fail），明細在 `training/data/qa/qa_report.json`。fail（X 級）不會進入詞對學習、訓練與評估。

## 隱私
`training/data/`、`training/models/` 與所有 json 都在 .gitignore；上傳到 GitHub 的只有係數、詞對與程式。詞對不含案號。請勿把意見書原文放到其他資料夾。

## 檔案
| 檔案 | 作用 |
|---|---|
| `tools/parse_oa.py` | 意見書（.txt／.docx）→ 特徵／段落配對（正例、未揭露負例） |
| `tools/doc_registry.py` | 依檔案 sha256 指派固定匿名編號 |
| `tools/verify_refs.py` | 資料品質關卡（殘留標記、案號↔公開號、引證存在、時序、引文↔全文） |
| `tools/dedupe_oa.py` | 新進意見書與既有檔去重報告 |
| `tools/import_fulltext.py` | 匯入引證全文（PDF／TXT）到 `data/fulltext/` |
| `tools/pool.js` | 評估候選池：`--pool=cited`（引用段落）或 `--pool=full`（引證全文） |
| `db/precedent_db.py`、`db/p1_parity.sh` | SQLite 判例資料庫入庫／匯出與等價核對 |
| `tools/glossary.py` | 一般術語表＋判例詞對（以匿名編號（D01…）標註來源案件，供留一案排除） |
| `tools/build_lexicon.py` | 產生 `zh-canon.js`、`learned-lexicon.js` |
| `tools/dump_rows.js` | 用網頁同一份程式碼算特徵 |
| `tools/fit_model.py` | 擬合係數（同語言／跨語言兩組），輸出各折與全量模型 |
| `tools/write_model.py` | 產生 `precedent-model.js` |
| `tools/eval.js` | 評估；`--loo` 為留一案交叉驗證 |
| `tools/engine.js` | 在 Node 中載入 index.html 的打分程式（只供評估） |
