# MANIFEST
| 原路徑 | source sha | 原因 |
|---|---|---|
| learned-lexicon.js | d563b55c91eefa6df1b4f21e25f4c0e1d59d8c66 | P5 可插拔外部詞庫（addEntries）；不改打分公式 |
| training/tools/build_lexicon.py | e50ff549b4c6539a762e9fd479f5245a7e3648fb | P5 可插拔外部詞庫（addEntries）；不改打分公式 |
| training/tools/engine.js | 361fc8e52d8c8560dd516e48a7878292abc1a7d1 | P5 可插拔外部詞庫（addEntries）；不改打分公式 |
| training/tools/pool.js | 87d7016ad3a6e49527272e65752e5b1ec2698e9f | P4 --negatives=seen（同案看過沒選）；預設行為不變 |
| training/tools/pairdump.js | 8f557ab358e286b58009ac6a1e402502e4765913 | P4 --negatives=seen（同案看過沒選）；預設行為不變 |
| sw.js | 774aafd12d10369d66559697219785540d1c1cbe | 快取版本號改為 v4.5，確保新版 learned-lexicon.js 生效 |
