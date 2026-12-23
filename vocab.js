// ═══════════════════════════════════════════════════════════════
// vocab.js — 詞庫外掛檔（v1.1；EXAMINER teacher-approved domains）
// 主程式 index.html 只做比對運算，所有領域詞彙都在這裡維護。
//
// ┌─ 如何擴充 ──────────────────────────────────────────────┐
// │ 1. 新增中譯英：在對應領域的 ZH_EN_XXX 陣列加一行            │
// │      [/中文詞/g, 'english term'],                          │
// │    ※ 越長的詞放越前面（例：「通道部分」要在「通道」前）      │
// │ 2. 新增英文特徵詞：在 PATS_XXX 對應維度的 regex 加關鍵字     │
// │    （用 | 分隔，\w+ 表示接受字尾變化，如 crystalliz\w+）     │
// │ 3. 新增整個領域：複製一組 ZH_EN_XXX + PATS_XXX，            │
// │    在 ENABLED_DOMAINS 加開關，並在最下方合併區塊加進去        │
// │ 4. 開/關領域：改 ENABLED_DOMAINS 的 true/false 即可          │
// └─────────────────────────────────────────────────────────┘
// ═══════════════════════════════════════════════════════════════

// ── 領域開關 ──────────────────────────────────────────────
const ENABLED_DOMAINS = {
  hevc:          true,   // 視訊編碼（原有詞庫）
  semiconductor: true,   // 半導體 / TFT / 顯示（2026-07 新增，已用實際案例驗證）
  examiner_memory: true, // SRAM / NVM / 冗餘修復（OA 教師標籤驗證）
  examiner_wireless: true, // UWB / 通話移交（OA 教師標籤驗證）
  examiner_crypto: true, // PQC / 雜湊 / 視訊簽章（OA 教師標籤驗證）
  examiner_eda: true,    // IC P/G / IR drop / ML（OA 教師標籤驗證）
  examiner_automotive: true, // 車載 OBD / 機械空間配置（OA 教師標籤驗證）
  telecom:       true,   // 5G / 通訊（2026-11 審查官核可啟用）
  blockchain:    true,   // 區塊鏈（2026-11 審查官核可啟用）
  examiner_general: true, // 跨語言通用詞庫（2026-11 審查官核可）
  abbr:          false,  // 技術縮寫（v4.5 試驗：未載入詞庫時 Top-1 72→73，但載入詞庫時 Top-3 94→93，未達驗收，先關閉）
};

// ═══ 中譯英對照 ═══════════════════════════════════════════

// 通用專利語言（永遠啟用）
const ZH_EN_COMMON = [
  [/包括[：:]?/g,'comprising'],[/包含[：:]?/g,'comprising'],[/其中/g,'wherein'],[/所述/g,'the'],
  [/確定/g,'determining'],[/選擇/g,'selecting'],[/使用/g,'using'],
  [/接收/g,'receiving'],[/傳輸/g,'transmitting'],[/產生/g,'generating'],
];

// HEVC / 視訊編碼（原有）
const ZH_EN_HEVC = [
  [/編碼單元/g,'coding unit CU'],[/編碼樹單元/g,'coding tree unit CTU'],
  [/預測單元/g,'prediction unit PU'],[/轉換單元/g,'transform unit TU'],
  [/四叉樹/g,'quadtree'],[/分割/g,'partition'],
  [/運動向量/g,'motion vector'],[/運動補償/g,'motion compensation inter prediction'],
  [/幀間預測/g,'inter prediction'],[/幀內預測/g,'intra prediction'],
  [/去方塊濾波器?/g,'deblocking filter loop filter'],
  [/取樣自適應偏移/g,'sample adaptive offset SAO'],
  [/熵編碼/g,'entropy coding CABAC'],[/量化參數/g,'quantization parameter QP'],
  [/離散餘弦轉換/g,'discrete cosine transform DCT'],
  [/位元流/g,'bitstream'],[/亮度/g,'luma'],[/色度/g,'chroma'],
  [/像素/g,'pixel sample'],[/解碼/g,'decoding'],[/編碼/g,'encoding'],
];

// 半導體 / TFT / 顯示
const ZH_EN_SEMICONDUCTOR = [
  [/薄膜電晶體/g,'TFT'],[/電晶體/g,'transistor'],
  [/種晶層/g,'seed layer'],[/主動層/g,'active layer'],
  [/閘極電極/g,'gate electrode'],[/閘極/g,'gate'],
  [/源極/g,'source electrode'],[/汲極/g,'drain electrode'],
  [/通道部分/g,'channel portion'],[/通道/g,'channel'],
  [/非晶質結構/g,'amorphous structure'],[/非晶質/g,'amorphous'],[/非晶/g,'amorphous'],
  [/結晶結構/g,'crystalline structure'],[/結晶化/g,'crystallize'],[/結晶/g,'crystalline'],
  [/連接部分/g,'connection portion'],
  [/載子濃度/g,'carrier concentration'],
  [/氧化物半導體/g,'oxide semiconductor'],[/半導體/g,'semiconductor'],
  [/基板/g,'substrate'],[/介電層/g,'dielectric layer'],[/絕緣層/g,'insulating layer'],
  [/緩衝層/g,'buffer layer'],[/遮光層/g,'light blocking layer'],
  [/重疊/g,'overlapping'],[/接觸/g,'contacting contact'],
  [/厚度/g,'thickness'],[/奈米/g,'nm nanometer'],
  [/熱處理/g,'heat treatment anneal'],[/退火/g,'anneal'],
  [/磊晶/g,'epitaxial'],[/蝕刻/g,'etching'],[/沉積/g,'deposition'],
  [/摻雜/g,'doping dopant'],[/離子佈植/g,'ion implantation'],
  [/晶粒尺寸/g,'grain size'],[/晶體/g,'crystal'],[/晶面/g,'crystal plane'],
  [/顯示裝置/g,'display device'],[/平面視角/g,'plan view'],
  [/導通孔/g,'via'],[/通孔/g,'via hole'],
  [/形成/g,'forming'],[/位於/g,'disposed'],[/設置/g,'disposed'],
];

// 5G / 通訊（草稿，預設關閉）
const ZH_EN_TELECOM = [
  [/基地台/g,'base station'],[/用戶設備/g,'user equipment UE'],
  [/波束成形/g,'beamforming'],[/波束/g,'beam'],
  [/參考訊號/g,'reference signal'],[/資源區塊/g,'resource block'],
  [/天線陣列/g,'antenna array'],[/載波/g,'carrier'],
  [/通道狀態資訊/g,'channel state information CSI'],
  [/同步訊號/g,'synchronization signal'],
];

// 區塊鏈（草稿，預設關閉）
const ZH_EN_BLOCKCHAIN = [
  [/區塊鏈/g,'blockchain'],[/分散式帳本/g,'distributed ledger'],
  [/共識機制/g,'consensus'],[/共識/g,'consensus'],
  [/數位簽章/g,'digital signature'],[/智能合約/g,'smart contract'],
  [/雜湊/g,'hash'],[/哈希/g,'hash'],[/節點/g,'node'],
  [/交易/g,'transaction'],[/礦工/g,'miner'],[/錢包/g,'wallet'],
];

// EXAMINER 審查經驗詞庫：只放詞彙正規化；有向等效與法律推論由 v4 規則引擎處理。
const ZH_EN_EXAMINER_MEMORY = [
  [/行線選擇電路/g,'column line selection circuit'],[/修復控制電路/g,'repair control circuit'],
  [/列解碼器/g,'column decoder'],[/冗餘位元線/g,'redundancy bit-line'],[/冗餘記憶塊/g,'redundancy block'],
  [/複製位元線/g,'replica bitline'],[/虛設位元線/g,'dummy bit-line'],[/追蹤電路/g,'tracking circuit'],
  [/靜態隨機存取記憶體/g,'SRAM'],[/非揮發性記憶體/g,'nonvolatile memory NVM'],
  [/頁面緩衝器/g,'page buffer'],[/緩衝器子集/g,'buffer subset'],[/傳輸閘/g,'transmission gate'],
  [/差動對/g,'differential pair'],[/互補/g,'complementary'],[/寫入埠/g,'write port'],[/讀取埠/g,'read port'],
];
const ZH_EN_EXAMINER_WIRELESS = [
  [/超寬頻/g,'ultra-wideband UWB'],[/通話移交/g,'call handoff'],[/通話轉移/g,'call transfer'],
  [/來源裝置識別符/g,'source device identifier'],[/目的裝置識別符/g,'destination device identifier'],
  [/鄰近偵測/g,'proximity discovery'],[/憑證/g,'credential'],
];
const ZH_EN_EXAMINER_CRYPTO = [
  [/後量子密碼學/g,'post-quantum cryptography PQC'],[/格基密碼/g,'lattice-based cryptography'],
  [/質數模數/g,'prime modulus'],[/二的冪模數/g,'power-of-two modulus'],[/約簡器/g,'reducer'],
  [/加鹽雜湊/g,'salted hash'],[/鹽值/g,'salt value'],[/視訊指紋/g,'video fingerprint'],
  [/子簽章/g,'subsignature'],[/私有路徑/g,'private path'],
];
const ZH_EN_EXAMINER_EDA = [
  [/電源接地網路/g,'power ground network P/G network'],[/電源網路/g,'power grid'],[/接地網路/g,'ground grid'],
  [/壓降/g,'IR drop'],[/配線擁塞/g,'routing congestion'],[/密度圖/g,'density map'],
  [/特徵提取器/g,'feature extractor'],[/機器學習模型/g,'machine learning model'],[/預訓練/g,'pretrained'],
];
const ZH_EN_EXAMINER_AUTOMOTIVE = [
  [/車載診斷接頭/g,'OBD connector'],[/通信耦合器單元/g,'communication coupler unit'],
  [/通信耦合器/g,'communication coupler'],[/電子控制單元/g,'electronic control unit ECU'],
  [/電瓶蓋/g,'battery cover'],[/置物箱/g,'storage box'],[/接納單元/g,'reception unit'],
  [/橋接件/g,'bridge member'],[/固定件/g,'fixing member retainer'],[/卡合部/g,'engaging portion snap-fit'],
  [/支撐桿/g,'support rod'],[/滑動槽/g,'sliding groove'],[/鉸鏈/g,'hinge'],
  [/可拆卸地附接/g,'removably attached detachable attachment'],
  [/隔室/g,'compartment'],[/機車/g,'motorcycle'],[/車輛/g,'vehicle'],[/開口/g,'opening'],[/槽/g,'slot'],
];

// 通用結構語言（在領域詞之後、CJK 清除之前套用，避免搶先拆掉「種晶層」等長詞）
const ZH_EN_STRUCTURAL = [
  [/至少/g,'at least'],[/第一/g,'first'],[/第二/g,'second'],[/第三/g,'third'],
  [/複數個/g,'plurality'],[/多個/g,'plurality'],
  [/上表面/g,'upper surface'],[/側表面/g,'side surface'],[/表面/g,'surface'],
  [/部分/g,'portion'],[/方向/g,'direction'],[/長度/g,'length'],[/寬度/g,'width'],
];

// CJK 清除（必須永遠放在 ZH_EN 最後一項）
// ═══ 2026-12 審查官核可：技術英文縮寫（中文全名 → 英文全名＋縮寫），讓中文請求項對上英文引證的縮寫（v4.5）═══
const ZH_EN_ABBR = [
  [/相位內插器/g,"phase interpolator PI"],
  [/相位插值器/g,"phase interpolator PI"],
  [/時脈與資料回復/g,"clock data recovery CDR"],
  [/同步訊號區塊/g,"synchronization signal block SSB"],
  [/正交分頻多工/g,"orthogonal frequency division multiplexing OFDM"],
  [/類比數位轉換器/g,"analog to digital converter ADC"],
  [/數位類比轉換器/g,"digital to analog converter DAC"],
  [/接觸蝕刻停止層/g,"contact etch stop layer CESL"],
  [/目標喚醒時間/g,"target wake time TWT"],
  [/互斥或/g,"exclusive or XOR"],
  [/反及閘/g,"NAND"],
  [/反或閘/g,"NOR"],
  [/先進先出緩衝器/g,"first in first out FIFO buffer"],
  [/先進先出/g,"first in first out FIFO"],
  [/全環繞閘極/g,"gate all around GAA"],
  [/場效電晶體/g,"field effect transistor FET"],
  [/化學氣相沉積/g,"chemical vapor deposition CVD"],
  [/物理氣相沉積/g,"physical vapor deposition PVD"],
  [/原子層沉積/g,"atomic layer deposition ALD"],
  [/電漿增強原子層沉積/g,"plasma enhanced atomic layer deposition PEALD"],
  [/查找表/g,"look up table LUT"],
  [/查表/g,"look up table LUT"],
  [/轉阻放大器/g,"transimpedance amplifier TIA"],
  [/多輸入多輸出/g,"multiple input multiple output MIMO"],
  [/前段製程/g,"front end of line FEOL"],
  [/中段製程/g,"middle of line MOL"],
  [/參考訊號接收功率/g,"reference signal received power RSRP"],
  [/跨鏈路干擾/g,"cross link interference CLI"],
  [/子頻全雙工/g,"subband full duplex SBFD"],
  [/連續時間線性等化器/g,"continuous time linear equalizer CTLE"],
  [/下行控制資訊/g,"downlink control information DCI"],
  [/高介電金屬閘極/g,"high k metal gate HKMG"],
  [/化學機械平坦化/g,"chemical mechanical planarization CMP"],
  [/絕緣體上矽/g,"silicon on insulator SOI"],
  [/金屬間介電層/g,"intermetal dielectric IMD"],
  [/虛擬私人網路/g,"virtual private network VPN"],
  [/混合自動重傳請求/g,"hybrid automatic repeat request HARQ"],
  [/實體下行控制通道/g,"physical downlink control channel PDCCH"],
  [/實體下行共享通道/g,"physical downlink shared channel PDSCH"],
  [/區域網路/g,"local area network LAN"],
  [/金屬氧化物半導體場效電晶體/g,"metal oxide semiconductor field effect transistor MOSFET"],
  [/物理不可複製函數/g,"physical unclonable function PUF"],
  [/確認應答/g,"acknowledgement ACK"],
  [/不連續接收/g,"discontinuous reception DRX"],
  [/輕摻雜汲極/g,"lightly doped drain LDD"],
  [/擴增實境/g,"augmented reality AR"],
  [/接收訊號強度指標/g,"received signal strength indicator RSSI"],
  [/實體隨機存取通道/g,"physical random access channel PRACH"],
  [/系統單晶片/g,"system on chip SoC"],
  [/預共享金鑰/g,"pre shared key PSK"],
  [/傳輸控制協定/g,"transmission control protocol TCP"],
  [/電吸收調變器/g,"electro absorption modulator EAM"],
  [/前向錯誤更正/g,"forward error correction FEC"],
  [/最高有效位元/g,"most significant bit MSB"],
  [/最低有效位元/g,"least significant bit LSB"],
  [/有機金屬化學氣相沉積/g,"metal organic chemical vapor deposition MOCVD"],
  [/橫向擴散金屬氧化物半導體/g,"laterally diffused metal oxide semiconductor LDMOS"],
  [/近場通訊/g,"near field communication NFC"],
  [/訊噪比/g,"signal to noise ratio SNR"],
  [/信噪比/g,"signal to noise ratio SNR"],
  [/頻寬部分/g,"bandwidth part BWP"],
  [/印刷電路板/g,"printed circuit board PCB"],
  [/金屬氧化物半導體/g,"metal oxide semiconductor MOS"],
  [/圖形使用者介面/g,"graphical user interface GUI"],
  [/軟體定義網路/g,"software defined network SDN"],
  [/虛擬私有雲/g,"virtual private cloud VPC"],
  [/進階加密標準/g,"advanced encryption standard AES"],
  [/晶片上系統/g,"system on chip SoC"],
];
const ZH_EN_CATCHALL = [
  [/[\u4e00-\u9fff\uff00-\uffef（）【】、，。：；！？「」]+/g,' '],
];


// ═══ 2026-11 審查官核可擴充：跨語言比對（中文請求項 ↔ 英文引證）═══════════
// 1) 申請人在請求項括號內附的英文原文，直接取用（例：等價多路徑(Equal-Cost Multi-Path，ECMP)）
const ZH_EN_PAREN = [
  [/[一-鿿]{1,16}\s*[（(]\s*([A-Za-z][A-Za-z0-9 .,，\-\/+]{1,60}?)\s*[)）]/g,' $1 '],
];
// 2) 流程與關係用語：讓 8D 的步驟／流程／順序／位置維度在中文請求項也能被偵測
const ZH_EN_PROCESS = [
  [/響應於/g,'in response to'],[/回應於/g,'in response to'],[/根據/g,'according to'],[/依據/g,'according to'],[/基於/g,'based on'],
  [/以便/g,'such that'],[/使得/g,'such that'],[/藉由/g,'by'],[/透過/g,'via'],[/經由/g,'via'],[/通過/g,'via'],
  [/之後/g,'after'],[/之前/g,'before'],[/接著/g,'then'],[/隨後/g,'subsequently'],[/同時/g,'simultaneously'],
  [/當([^，。；,;]{1,40}?)時/g,'when $1'],[/若/g,'if'],[/如果/g,'if'],[/否則/g,'else'],[/直到/g,'until'],
  [/大於/g,'greater than'],[/小於/g,'less than'],[/等於/g,'equal to'],[/超過/g,'exceeds greater than'],[/低於/g,'below less than'],
  [/門檻值?/g,'threshold'],[/閾值/g,'threshold'],[/臨界值/g,'threshold'],[/比例/g,'ratio'],[/數量/g,'number count'],
  [/判斷是否/g,'determining whether'],[/判斷/g,'determining'],[/決定/g,'determining'],[/計算/g,'calculating'],[/估算/g,'estimating'],
  [/比較/g,'comparing'],[/偵測/g,'detecting'],[/檢測/g,'detecting'],[/監控/g,'monitoring'],[/監測/g,'monitoring'],
  [/設定/g,'configuring setting'],[/配置/g,'configuring'],[/調整/g,'adjusting'],[/更新/g,'updating'],[/儲存/g,'storing'],
  [/讀取/g,'reading'],[/寫入/g,'writing'],[/輸出/g,'output outputting'],[/輸入/g,'input'],[/發送/g,'transmitting sending'],
  [/傳送/g,'transmitting'],[/轉發/g,'forwarding'],[/轉送/g,'forwarding'],[/取得/g,'obtaining'],[/獲取/g,'obtaining'],
  [/生成/g,'generating'],[/建立/g,'establishing'],[/執行/g,'performing executing'],[/啟動/g,'activating'],[/停止/g,'stopping'],
  [/切換/g,'switching'],[/選取/g,'selecting'],[/分配/g,'allocating'],[/排程/g,'scheduling'],[/對應/g,'corresponding'],
  [/相鄰/g,'adjacent'],[/之間/g,'between'],[/上方/g,'above over'],[/下方/g,'below under'],[/位於/g,'located disposed'],
  [/側壁/g,'sidewall'],[/頂面/g,'top surface'],[/底面/g,'bottom surface'],[/水平/g,'horizontal'],[/垂直/g,'vertical'],
  [/連接/g,'connected connecting'],[/耦接/g,'coupled'],[/電性連接/g,'electrically connected'],[/設置於/g,'disposed on'],[/設置/g,'disposed'],
  [/環繞/g,'surrounding'],[/覆蓋/g,'covering'],[/延伸/g,'extending'],[/接觸/g,'contacting'],[/重疊/g,'overlapping'],
  [/步驟/g,'step'],[/方法/g,'method'],[/流程/g,'process'],[/順序/g,'order sequence'],[/週期/g,'period cycle'],
];
// 3) 通訊／網路／記憶體／半導體製程／運算／資安 常用詞（長詞在前）
const ZH_EN_EXAMINER_GENERAL = [
  // 網路與通訊
  [/實體編碼子層/g,'physical coding sublayer PCS'],[/同步標頭/g,'synchronization header sync header'],[/區塊類型/g,'block type'],
  [/有序集/g,'ordered set'],[/低功耗閒置/g,'low power idle LPI'],[/本地故障/g,'local fault'],[/遠端故障/g,'remote fault'],
  [/控制器區域網路/g,'controller area network CAN'],[/乙太網路供電/g,'power over ethernet PoE'],[/乙太網路/g,'ethernet'],[/乙太網/g,'ethernet'],
  [/時間敏感網路/g,'time sensitive networking TSN'],[/封包/g,'packet'],[/訊框/g,'frame'],[/標頭/g,'header'],[/酬載/g,'payload'],
  [/佇列/g,'queue'],[/隊列/g,'queue'],[/中斷/g,'interrupt'],[/重傳/g,'retransmission'],[/確認/g,'acknowledgement'],
  [/混合自動重複請求/g,'hybrid automatic repeat request HARQ'],[/路由/g,'routing route'],[/路徑/g,'path route'],
  [/交換器/g,'switch'],[/路由器/g,'router'],[/閘道器?/g,'gateway'],[/伺服器/g,'server'],[/客戶端/g,'client'],[/用戶端/g,'client'],
  [/終端裝置/g,'terminal device'],[/終端/g,'terminal'],[/網路設備/g,'network device'],[/網路側/g,'network side'],
  [/用戶設備/g,'user equipment UE'],[/使用者設備/g,'user equipment UE'],[/基地台/g,'base station'],[/存取點/g,'access point AP'],
  [/無線區域網路/g,'wireless local area network WLAN'],[/無線網路/g,'wireless network'],[/通訊系統/g,'communication system'],
  [/參考訊號/g,'reference signal'],[/參考信號/g,'reference signal'],[/前導碼/g,'preamble'],[/路徑損耗/g,'path loss'],
  [/波束成形/g,'beamforming'],[/波束/g,'beam'],[/載波/g,'carrier'],[/頻寬/g,'bandwidth'],[/頻段/g,'frequency band'],
  [/通道狀態資訊/g,'channel state information CSI'],[/上行鏈路/g,'uplink'],[/下行鏈路/g,'downlink'],[/鏈路/g,'link'],
  [/控制資訊/g,'control information'],[/資源單元/g,'resource unit RU'],[/資源區塊/g,'resource block'],[/傳呼/g,'paging'],
  [/長訓練欄位/g,'long training field LTF'],[/訓練欄位/g,'training field'],[/碼字/g,'codeword'],[/密碼本/g,'codebook'],
  [/調變/g,'modulation'],[/解調/g,'demodulation'],[/編碼器/g,'encoder'],[/解碼器/g,'decoder'],[/收發器/g,'transceiver'],
  [/接收器/g,'receiver'],[/發射器/g,'transmitter'],[/天線/g,'antenna'],[/時戳/g,'timestamp'],[/時間戳/g,'timestamp'],
  [/時間同步/g,'time synchronization'],[/同步/g,'synchronization'],[/時脈/g,'clock'],[/時序/g,'timing'],[/延遲/g,'delay latency'],
  [/流量/g,'traffic flow'],[/壅塞/g,'congestion'],[/頻率/g,'frequency'],[/訊號/g,'signal'],[/信號/g,'signal'],
  [/位元錯誤率/g,'bit error rate BER'],[/錯誤率/g,'error rate'],[/虛擬位址/g,'virtual address'],[/位址/g,'address'],
  [/媒體存取控制/g,'media access control MAC'],[/通訊協定/g,'protocol'],[/協定/g,'protocol'],
  // 運算與軟體
  [/處理器/g,'processor'],[/控制器/g,'controller'],[/微控制器/g,'microcontroller MCU'],[/記憶體/g,'memory'],[/儲存媒體/g,'storage medium'],
  [/電腦可讀/g,'computer-readable'],[/作業系統/g,'operating system'],[/應用程式/g,'application'],[/虛擬機/g,'virtual machine'],
  [/容器/g,'container'],[/雲端/g,'cloud'],[/邊緣運算/g,'edge computing'],[/負載/g,'load'],[/資源/g,'resource'],[/排程器/g,'scheduler'],
  [/資料庫/g,'database'],[/資料/g,'data'],[/數據/g,'data'],[/資訊/g,'information'],[/訊息/g,'message'],[/指令/g,'instruction command'],
  [/模組/g,'module'],[/單元/g,'unit'],[/介面/g,'interface'],[/使用者/g,'user'],[/帳號/g,'account'],[/識別碼/g,'identifier ID'],[/識別符/g,'identifier'],
  [/類神經網路/g,'neural network'],[/神經網路/g,'neural network'],[/機器學習/g,'machine learning'],[/深度學習/g,'deep learning'],
  [/人工智慧/g,'artificial intelligence AI'],[/強化學習/g,'reinforcement learning'],[/訓練/g,'training'],[/推論/g,'inference'],
  [/特徵/g,'feature'],[/分類/g,'classification'],[/影像辨識/g,'image recognition'],[/影像/g,'image'],[/模型/g,'model'],
  // 資安
  [/數位簽章/g,'digital signature'],[/簽章/g,'signature'],[/金鑰/g,'key'],[/公鑰/g,'public key'],[/私鑰/g,'private key'],
  [/加密/g,'encryption encrypt'],[/解密/g,'decryption decrypt'],[/認證/g,'authentication'],[/驗證/g,'verification authentication'],
  [/授權/g,'authorization'],[/憑證/g,'certificate credential'],[/雜湊/g,'hash'],[/一次性密碼/g,'one-time password OTP'],[/區塊鏈/g,'blockchain'],
  // 記憶體
  [/動態隨機存取記憶體/g,'DRAM'],[/快閃記憶體/g,'flash memory'],[/高頻寬記憶體/g,'high bandwidth memory HBM'],[/記憶胞/g,'memory cell'],
  [/記憶單元/g,'memory cell'],[/字元線/g,'word line'],[/位元線/g,'bit line'],[/源極線/g,'source line'],[/感測放大器/g,'sense amplifier'],
  [/擦除/g,'erase'],[/抹除/g,'erase'],[/編程/g,'program'],[/程式化/g,'program'],[/讀取電壓/g,'read voltage'],[/臨界電壓/g,'threshold voltage'],
  [/錯誤更正/g,'error correction ECC'],[/錯誤校正/g,'error correction ECC'],[/脈衝寬度/g,'pulse width'],[/脈衝/g,'pulse'],
  // 半導體結構與製程
  [/修整/g,'trim trimming'],[/回凹/g,'recess etch back'],[/回蝕/g,'etch back'],[/製程/g,'process'],[/標頭碼/g,'header code'],[/類型碼/g,'type code'],[/內容碼/g,'content code'],
  [/環繞式閘極/g,'gate all around GAA'],[/奈米片/g,'nanosheet'],[/鰭狀/g,'fin'],[/鰭片/g,'fin'],[/內部間隔物/g,'inner spacer'],
  [/間隔物/g,'spacer'],[/犧牲層/g,'sacrificial layer'],[/磊晶/g,'epitaxial epitaxy'],[/源極\/汲極/g,'source/drain S/D'],
  [/高電子遷移率電晶體/g,'high electron mobility transistor HEMT'],[/異質接面雙極電晶體/g,'heterojunction bipolar transistor HBT'],
  [/電位障壁層/g,'barrier layer'],[/障壁層/g,'barrier layer'],[/阻擋層/g,'barrier layer blocking layer'],[/通道層/g,'channel layer'],
  [/氮化鎵/g,'gallium nitride GaN'],[/氮化鋁鎵/g,'AlGaN'],[/氮化物/g,'nitride'],[/氮化矽/g,'silicon nitride'],[/氧化矽/g,'silicon oxide'],
  [/矽鍺/g,'silicon germanium SiGe'],[/絕緣層上覆矽/g,'silicon on insulator SOI'],[/富陷阱層/g,'trap rich layer'],
  [/金屬-絕緣體-金屬/g,'metal insulator metal MIM'],[/電容器/g,'capacitor'],[/電容/g,'capacitor capacitance'],[/電阻/g,'resistor resistance'],
  [/二極體/g,'diode'],[/二極管/g,'diode'],[/電晶體/g,'transistor'],[/基板/g,'substrate'],[/基材/g,'substrate'],[/晶圓/g,'wafer'],
  [/晶片/g,'chip die'],[/晶粒/g,'die'],[/封裝/g,'package packaging'],[/中介層/g,'interposer'],[/重佈線/g,'redistribution layer RDL'],
  [/再分配結構/g,'redistribution structure'],[/通孔/g,'via'],[/導通孔/g,'via'],[/貫孔/g,'through via'],[/凸塊/g,'bump'],[/焊墊/g,'pad'],[/接墊/g,'pad'],
  [/金屬線/g,'metal line'],[/導線/g,'conductive line wire'],[/導電/g,'conductive'],[/絕緣/g,'insulating dielectric'],[/介電/g,'dielectric'],
  [/硬遮罩/g,'hard mask'],[/遮罩/g,'mask'],[/光阻/g,'photoresist'],[/蝕刻/g,'etching etch'],[/沉積/g,'depositing deposition'],
  [/退火/g,'annealing'],[/摻雜/g,'doping doped'],[/佈植/g,'implantation'],[/研磨/g,'grinding polishing'],[/化學機械研磨/g,'chemical mechanical polishing CMP'],
  [/電鍍/g,'electroplating'],[/凹部/g,'recess'],[/凹槽/g,'recess groove'],[/開口/g,'opening'],[/溝槽/g,'trench'],[/空腔/g,'cavity'],
  [/堆疊/g,'stack stacked'],[/薄膜/g,'thin film'],[/厚度/g,'thickness'],[/層/g,' layer '],[/電極/g,'electrode'],[/端子/g,'terminal'],
  [/玻璃/g,'glass'],[/陶瓷/g,'ceramic'],[/電漿/g,'plasma'],[/腔室/g,'chamber'],[/靜電放電/g,'electrostatic discharge ESD'],
  // 電力與控制
  [/受電設備/g,'powered device PD'],[/供電設備/g,'power sourcing equipment PSE'],[/電源/g,'power supply'],[/電壓/g,'voltage'],
  [/電流/g,'current'],[/功率/g,'power'],[/節能/g,'energy saving power saving'],[/耗電/g,'power consumption'],[/電池/g,'battery'],
  [/感測器/g,'sensor'],[/感測/g,'sensing'],[/控制訊號/g,'control signal'],[/開關/g,'switch'],[/繼電器/g,'relay'],
];

// ═══ 英文同義詞正規化（SYN）═══════════════════════════════
const SYN_HEVC = [
  [/\bFIR\b/gi,'interp-filter FIR'],[/\bDCT\b/gi,'discrete cosine transform DCT'],
  [/\bCABAC\b/gi,'context-adaptive binary arithmetic coding CABAC'],
  [/\bMVD\b/gi,'motion vector difference'],[/\bMVP\b/gi,'motion vector predictor AMVP'],
  [/\bsub-?pixel\b/gi,'fractional sample'],[/\bmacroblock\b/gi,'coding unit CU'],
  [/\bdeblocking filter\b/gi,'deblocking filter loop filter'],
  [/\bSAO\b/gi,'sample adaptive offset SAO'],
  [/\breference frame\b/gi,'reference picture'],
  [/\bmotion compensat\w+/gi,'motion compensation inter prediction'],
  [/\bcandidate list\b/gi,'merge candidate list MVP candidate'],
  [/\bfilter tap[s]?\b/gi,'interp-filter tap coefficient'],
  [/\bhalf-?pixel\b/gi,'half-pel fractional sample'],
  [/\bquarter-?pixel\b/gi,'1/4-pel fractional sample'],
  [/\bMPM\b/gi,'most probable mode MPM intra prediction'],
  [/\bprediction error\b/gi,'prediction residual'],
];
const SYN_SEMICONDUCTOR = [
  [/\bTFT\b/g,'thin film transistor TFT'],
  [/\ba-?Si\b/g,'amorphous silicon'],
  [/\bpoly-?Si\b/gi,'polycrystalline silicon polysilicon'],
  [/\bIGZO\b/g,'InGaZnO oxide semiconductor'],
  [/\bLTPS\b/g,'low temperature polysilicon'],
];
const SYN_EXAMINER = [
  [/\bspare column\b/gi,'redundancy column'],[/\breplica BL\b/gi,'replica bitline'],
  [/\bdummy BL\b/gi,'dummy bit-line'],[/\bNVM\b/g,'nonvolatile memory NVM'],
  [/\bUWB\b/g,'ultra-wideband UWB'],[/\bML model\b/gi,'machine learning model'],
  [/\bP\/G\b/gi,'power ground network'],[/\bvoltage drop\b/gi,'IR drop'],
];

// ═══ 8 維度特徵詞（PATS）═══════════════════════════════════
// 每個維度是「regex 陣列」，新增領域＝往陣列 push 新的 regex，
// 注意：新 regex 的字不要跟既有 regex 重複，避免重複計分。

// 基底（原有，通用+HEVC）
const PATS_BASE = {
  components:[/\b(filter|unit|block|module|encoder|decoder|buffer|coefficient|parameter|flag|index|value|mode|frame|slice|CTU|CU|PU|TU|luma|chroma|pixel|sample|bit|rate|level|signal|output|input|reference|candidate|list|vector|transform|quantiz\w+|predict\w+|interpolat\w+|motion|intra|inter|deblock\w+|SAO|CABAC|entropy|syntax|partition|codeword|bitstream|structure|layer)\b/gi],
  steps:[/\b(determin\w+|calculat\w+|comput\w+|deriv\w+|generat\w+|select\w+|apply\w+|perform\w+|obtain\w+|process\w+|encod\w+|decod\w+|estimat\w+|initializ\w+|predict\w+|reconstruct\w+|transform\w+|quantiz\w+|filter\w+|signal\w+|receiv\w+|transmit\w+|convert\w+)\b/gi],
  process_flow:[/\b(first|then|next|after|before|when|if|else|while|until|based on|according to|in order to|such that|wherein|whereby|step|phase|stage|procedure|process|method|algorithm|equal to|greater than|less than|corresponds|disabled|enabled|subsequently|prior to)\b/gi],
  math_formula:[/([A-Z][a-z]?\s*[=<>≤≥]\s*[\w\s\+\-\*\/\(\)\.]+)|(\b\d+[\-\/]\w+\b)|(\b(formula|equation|threshold|coefficient|ratio|offset|QP|lambda|alpha|beta|delta|max|min|abs|log|floor|ceil|clip|shift|round)\b)/gi],
  pseudocode:[/\b(if\s*\(|for\s*\(|while\s*\(|else\b|return\b|true|false|bool|int|flag|syntax|condition|loop|iterate|assign|\w+\[\w+\]|pStateIdx|valMps|enabled_flag|disabled|partMode|predMode)\b/gi],
  relative_position:[/\b(left|right|above|below|top|bottom|adjacent|neighbor\w*|boundary|inside|outside|between|within|upper|lower|horizontal|vertical|diagonal|position\w*|spatial|region|area|edge|corner|center|collocat\w*)\b/gi],
  sequence:[/\b(first|second|third|1st|2nd|3rd|\d+th|initial\w*|final\w*|last|previous|next|current|prior|subsequent|following|order|sequen\w*|consecutive|successive|temporal|timing|earlier|later)\b/gi],
  relevance:[/\b(depend\w*|based on|correlat\w*|associat\w*|relat\w*|connect\w*|function\w*|correspond\w*|affect\w*|contribut\w*|enable\w*|allow\w*|support\w*|requir\w*|link\w*|interact\w*)\b/gi],
};

// 半導體 / TFT 擴充
const PATS_SEMICONDUCTOR = {
  components:[/\b(transistor|TFT|substrate|channel|gate|electrode|seed|amorphous|crystall\w+|semiconductor|oxide|dopant|carrier|concentration|grain|source|drain|dielectric|insulat\w+|portion|pattern|via|thickness|silicon|capacitor|pixel\s*circuit)\b/gi],
  steps:[/\b(form\w+|deposit\w+|anneal\w+|crystalliz\w+|dop\w+|implant\w+|etch\w+|pattern\w+|overlap\w+|contact\w+|dispos\w+|fabricat\w+|grow\w+|sputter\w+|polish\w+)\b/gi],
  math_formula:[/\b(nm|nanometer|angstrom|at%|atomic\s*percent|°C|degrees?\s*C|mobility|cm2\/?[Vv]?\W?s)\b/g],
  relative_position:[/\b(overlying|underlying|stack\w*|sidewall|surface|planar|cross[- ]section\w*)\b/gi],
};

// 5G / 通訊擴充（草稿）
const PATS_TELECOM = {
  components:[/\b(base\s*station|user\s*equipment|UE|gNB|eNB|antenna|beam(?:forming)?|subframe|resource\s*block|synchronization|network\s*node|core\s*network|transceiver|codebook|MIMO|waveform|spectrum|CSI)\b/gi],
  steps:[/\b(handover\w*|schedul\w+|allocat\w+|measur\w+|report\w+|configur\w+|synchroniz\w+)\b/gi],
};

// 區塊鏈擴充（草稿）
const PATS_BLOCKCHAIN = {
  components:[/\b(blockchain|ledger|node|transaction|smart\s*contract|consensus|hash|Merkle|wallet|public\s*key|private\s*key|signature|token|miner|validator|peer|nonce)\b/gi],
  steps:[/\b(broadcast\w+|validat\w+|verify\w*|verif\w+|sign\w+|hash\w+|min\w+e|append\w+|propagat\w+)\b/gi],
};

const PATS_EXAMINER = {
  components:[/\b(SRAM|nonvolatile memory|page buffer|column decoder|repair control circuit|redundancy (?:bit-line|block|column)|replica bitline|dummy bit-line|transmission gate|write port|read port|differential pair|UWB|credential|prime modulus|power-of-two modulus|reducer|salt(?:ed)? hash|fingerprint|subsignature|power grid|ground grid|density map|feature extractor|machine learning model|vehicle|motorcycle|storage box|compartment|OBD connector|communication coupler|ECU|battery cover|bridge member|retainer|snap-fit|support rod|sliding groove|hinge)\b/gi],
  steps:[/\b(repair\w*|substitut\w*|remap\w*|track\w*|handoff|transfer\w*|reduc\w*|hash\w*|sign\w*|normaliz\w*|classif\w*|extract\w*|remov\w*|attach\w*|engag\w*|retain\w*|cover\w*)\b/gi],
  relevance:[/\b(redundan\w*|replica\w*|complement\w*|differential\w*|proximity|credential|pretrain\w*|determin\w*|identif\w*|detach\w*|spatial|coupl\w*)\b/gi],
};

// ═══ 合併（依 ENABLED_DOMAINS 組裝，勿改動此區塊順序）═══════
function _mergePats(base, extra){
  const out = {};
  for (const k of Object.keys(base)) out[k] = base[k].slice();
  for (const [k, arr] of Object.entries(extra || {})) {
    if (!out[k]) out[k] = [];
    out[k].push(...arr);
  }
  return out;
}

let _zh = [...ZH_EN_PAREN, ...ZH_EN_COMMON];
let _syn = [];
let _pats = _mergePats(PATS_BASE, null);

if (ENABLED_DOMAINS.hevc)          { _zh.push(...ZH_EN_HEVC); _syn.push(...SYN_HEVC); }
if (ENABLED_DOMAINS.semiconductor) { _zh.push(...ZH_EN_SEMICONDUCTOR); _syn.push(...SYN_SEMICONDUCTOR); _pats = _mergePats(_pats, PATS_SEMICONDUCTOR); }
if (ENABLED_DOMAINS.telecom)       { _zh.push(...ZH_EN_TELECOM); _pats = _mergePats(_pats, PATS_TELECOM); }
if (ENABLED_DOMAINS.blockchain)    { _zh.push(...ZH_EN_BLOCKCHAIN); _pats = _mergePats(_pats, PATS_BLOCKCHAIN); }
if (ENABLED_DOMAINS.examiner_memory)   { _zh.push(...ZH_EN_EXAMINER_MEMORY); }
if (ENABLED_DOMAINS.examiner_wireless) { _zh.push(...ZH_EN_EXAMINER_WIRELESS); }
if (ENABLED_DOMAINS.examiner_crypto)   { _zh.push(...ZH_EN_EXAMINER_CRYPTO); }
if (ENABLED_DOMAINS.examiner_eda)      { _zh.push(...ZH_EN_EXAMINER_EDA); }
if (ENABLED_DOMAINS.examiner_automotive) { _zh.push(...ZH_EN_EXAMINER_AUTOMOTIVE); }
if (ENABLED_DOMAINS.examiner_memory||ENABLED_DOMAINS.examiner_wireless||ENABLED_DOMAINS.examiner_crypto||ENABLED_DOMAINS.examiner_eda||ENABLED_DOMAINS.examiner_automotive) {
  _syn.push(...SYN_EXAMINER); _pats = _mergePats(_pats, PATS_EXAMINER);
}

if (ENABLED_DOMAINS.examiner_general) { _zh.push(...ZH_EN_EXAMINER_GENERAL, ...ZH_EN_PROCESS); }
if (ENABLED_DOMAINS.abbr) { _zh.push(...ZH_EN_ABBR); } // v4.5 技術縮寫（預設關閉）
_zh.push(...ZH_EN_STRUCTURAL); // 通用結構語言（域內長詞優先於此）
_zh.push(...ZH_EN_CATCHALL); // CJK 清除永遠最後

// 最長詞優先：避免「奈米片」先被「奈米」拆掉。括號英文最先、CJK 清除最後，其餘依中文字數由長到短（同長維持原順序）。
const _cjkLen = re => (re.source.match(/[\u4e00-\u9fff]/g) || []).length;
const _head = _zh.filter(x => ZH_EN_PAREN.includes(x)), _tail = _zh.filter(x => ZH_EN_CATCHALL.includes(x));
const _mid = _zh.filter(x => !_head.includes(x) && !_tail.includes(x)).map((x, i) => [x, i]).sort((a, b) => _cjkLen(b[0][0]) - _cjkLen(a[0][0]) || a[1] - b[1]).map(x => x[0]);
_zh = [..._head, ..._mid, ..._tail];

const VOCAB = { ZH_EN: _zh, SYN: _syn, PATS: _pats, ENABLED_DOMAINS, RULE_ENGINE_VERSION:'v4.0.0-shadow.2' };

// 瀏覽器 / Node 雙環境輸出
if (typeof module !== 'undefined' && module.exports) module.exports = VOCAB;
else if (typeof window !== 'undefined') window.VOCAB = VOCAB;
