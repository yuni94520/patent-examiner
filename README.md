# 專利相似度比對工具

線上使用：https://yuni94520.github.io/patent-examiner/

- 文字比對在瀏覽器進行，請求項、引證與案號不會送到計分伺服器；伺服器只收到數值特徵並回傳分數。
- 若自行開啟「語意比對」，請求項元件與候選段落會送到 Google 取向量，未公開案件請先確認符合局內資安規定。
- 計分需要連網。
- 詞庫來源與授權見 `lexicon/NOTICE.md`。

## 函式庫

程式分成多個函式庫，各有版本號，登記在 `lib/manifest.js`。要更新或退回其中一個：

1. 修改（或換回）該庫的檔案，在 `lib/manifest.js` 調高該庫的 `ver`。
2. `npm i --no-save acorn acorn-walk`，再執行 `node tools/libs.js update` 與 `node tools/libs.js check`。

離線快取版本由清單自動算出，不需要手動改 `sw.js`。檔頭註明「分數」或「排序」的庫，更新前須先跑意見書比對。
