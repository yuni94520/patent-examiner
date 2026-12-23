# 內建詞庫來源與授權

## tipo-glossary.tsv

- 內容：中華民國專利技術名詞中英對照，每行「中文詞彙<TAB>英文詞彙」，共 421,886 詞（原資料集中出現 2 次以上的中文詞，同一中文詞取最常見的英文）。
- 原始資料：經濟部智慧財產局（TIPO）編纂之專利技術名詞中英對照詞庫。
- 取得來源：Hugging Face 資料集 `lianghsun/chinese-english-technical-patent-glossary`
  （https://huggingface.co/datasets/lianghsun/chinese-english-technical-patent-glossary）。
- 授權：Apache License 2.0，全文見同目錄 `LICENSE-Apache-2.0.txt`。
- 本專案的修改：轉為 TSV、只保留出現 ≥2 次的詞、每個中文詞保留一個英文對照。

本專案不內建國家教育研究院學術名詞與 CC-CEDICT（CC BY-SA 4.0）；需要時由使用者在網頁「同義詞詞庫」自行載入。
