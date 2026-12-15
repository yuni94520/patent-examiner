# 判例資料庫與資料品質設計（v2 修訂版，摘要）

來源：審查官 2026-12-15 提供之《專利審查相似度引擎：判例資料庫與資料品質設計文件（v2 修訂版）》，並已套用 v4.5 任務書第 5 節的 16 點修正。
完整 DDL 以程式為準：[`training/db/schema.sql`](../training/db/schema.sql)。本檔不含案號或任何意見書內容。

## 1. 技術選型
SQLite 3（WAL、foreign_keys）＋ FTS5。資料庫單檔 `training/data/precedents.sqlite`，只存本機（gitignore）。
全文檢索雙軌：trigram（3 字以上模糊比對）＋ unicode61／`bigram_tokens`（中文 2 字詞與英文詞）。

## 2. 資料表
| 表 | 職責 |
|---|---|
| patent_family | 專利族（LOFO 與凍結集的最小切分單位） |
| patent_case | 申請案；`legacy_doc_id`（D01…）是下游唯一的 doc 鍵，不得用檔名 |
| source_document | 原始檔；冪等鍵 `(file_sha256, parser_version)`、`is_latest_parse` |
| claim／claim_element | 請求項與技術特徵；`claim_status` 含 `no_reason_found`（≠ allowed） |
| reference／reference_passage | 引證與段落；段落區分 `oa_excerpt`／`fulltext` |
| pair | 特徵↔引證；`passage_id` 可 NULL（無段落負例）；逐筆 `legacy_fmt`、`legacy_seq`、`passage_order` |
| label | A/B/C/X、`reasoning_type`、`suggested_weight`、`is_active` |
| search_log | 檢索命中；`reviewed_flag` 預設 0 |
| embedding／eval_run／validation_log | 向量、評估紀錄、關卡紀錄 |

## 3. 入庫關卡（實作：`training/tools/verify_refs.py`）
1. 殘留標記 `RESIDUAL_CITE_TAG`；2. 申請號↔公開號 `APP_PUB_MISMATCH`；3. 引證存在 `REF_NOT_FOUND`；4. 時序 `DATE_INVERSION`；5. 引文↔全文 `PASSAGE_MISMATCH`／`TOPIC_MISMATCH`。
完全離線：書目只讀審查官匯出的 `bib_cache.csv`；查無書目＝unverified（warning），不得視為通過。
同語言比對先經 `zh-canon.js` 正規化；跨語言偏低只能 warning，不得直接判 X。

## 4. 標註分級
- A：書目、時序驗證且全文比對通過或人工確認。
- B：自動解析、無硬性錯誤但仍 unverified（既有 109 件遷移預設）。
- C：論證擬制、非技術特徵、`no_reason_found_dependent`。
- X：任一硬性錯誤，禁止進入訓練、詞對學習與評估。
權重：論證擬制與非技術特徵 0；`no_reason_found_dependent` 0.3–0.5；申復爭點正例 1.5（是否保留由 LOFO 決定）。

## 5. 負例來源佔比上限（不另做 1:1–1:2 抽樣，避免與 `class_weight='balanced'` 重複校正）
顯式未揭露 100%；`no_reason_found_dependent` ≤30%；同 IPC 他案引證 ≤25%；檢索看過未選主訓練 0%（只進 `eval.js` 候選池，實驗模式 ≤10% 且權重 ≤0.2）。

## 6. 匯出
`{meta, records}`；records 八欄 `doc, claim, dependent, ref, element, label, passages, fmt`，依 `legacy_seq` 排序，無段落輸出 `[]`。只匯出 A/B 級、`direct_disclosure`／`explicit_non_disclosure`、技術特徵。
公開 repo 白名單：`precedent-model.js`、去識別詞對、`eval_run` 數值彙總。K-匿名詞對門檻（≥3 族、≥2 申請人）是遷移後的獨立變更。

## 7. 評估
留一族（LOFO）取代留一案；凍結測試集＝設計定案日起新進、從未進入任何訓練的前 20 案（整族納入）。湊滿前只報 LOFO，並註明 `has_clean_frozen = 0`。

## 8. 與原設計文件的差異（為了 P1 等價核對誤差 0）
- `pair` 兩組部分唯一索引加入 `legacy_seq`（與 `passage_order`）：舊 `precedents.json` 允許同特徵、同引證多筆紀錄。
- 匯出以 `legacy_seq` 分組，不以內容欄位分組：內容相同的兩筆舊紀錄不會被合併。
- 同一案號有兩份意見書（各自一個 D 編號）時，第二份的 `app_no` 加上 `#Dxx` 後綴，並在入庫統計列出。
- `pair.legacy_dependent`：舊解析器對同一請求項號可能給出不同的附屬項旗標，逐筆保留。
- `patent_case.legacy_title` 保存意見書內案名（本機）。
- 尚無書目時每案自成一族；匯入 `bib_cache.csv`（優先權資料）後再歸戶。
