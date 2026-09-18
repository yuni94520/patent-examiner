# patent-examiner

本 repo 已加入 Codex/Claude 長期協作制度包。未來模型進入 repo 後，先讀 [CLAUDE.md](./CLAUDE.md)，再依任務讀取 [harness-kit/README.md](./harness-kit/README.md)。

核心內容：

- `harness-kit/00-DIAGNOSIS.md`：目前 harness 最容易漏 token、失焦、出錯的前三名與修法。
- `harness-kit/governance/02-DISPATCH.md`：模型調度、subagent 派工、驗收與升降級守則。
- `harness-kit/governance/03-RUBRIC.md`：弱模型可執行的完成判準、停止條件、品質底線。
- `harness-kit/evidence/SECURITY-REVIEW.md`：v3.10 程式碼安全審查，含最大漏洞與修補驗收條件。
- `harness-kit/evidence/PUBLIC-API.md`：可用 public API 與整合限制。

原 README 已備份於 `harness-kit/backups/github-main-20260906/README.md`。


## v3.11 語意比對與 AI 檢索式

- 瀏覽器離線模式：直接開啟 `index.html`，可使用本地詞彙比對與備用 prompt。
- 語意與 OpenAI 相容服務：依 [`docs/OPTIMIZATION-v3.11.md`](docs/OPTIMIZATION-v3.11.md) 啟動 `server/app.py`。
- 檢索式頁面的「AI 直接產生四式」會呼叫 `/search-formula`；API key 僅存於服務端環境變數。
- 測試：`node --test tests/pipeline.test.cjs` 與 `python -m unittest discover -s tests -p 'test_*.py' -v`。
