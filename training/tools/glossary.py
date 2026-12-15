# Terminology tables. All Chinese is written in simplified characters (the canonical matching form).
# GENERAL_*: general patent/technical terminology (not tied to one case).
# JP_VARIANTS: 日文新字體 → 簡體字形（日本引證的漢字與中文請求項對齊）
JP_VARIANTS="値值 処处 図图 変变 発发 単单 実实 広广 圧压 応应 対对 検检 経经 続续 転转 関关 価价 気气 歩步 伝传 収收 帯带 択择 挿插 様样 権权 満满 絵绘 総总 聴听 読读 辺边 険险 隠隐 雑杂 顕显 駆驱 験验 継继 圏圈 拡扩 剤剂 効效 労劳 厳严 営营 帰归 掲揭 撃击 歴历 浄净 縦纵 繊纤 覚觉 観观 訳译 証证 軽轻 遅迟 釈释 録录 隣邻 頼赖 両两 亜亚 仮假 偽伪 囲围 増增 壊坏 層层 従从 拠据 換换 栄荣 楽乐 絶绝 脳脑 衛卫 視视 詳详 頻频 響响 弁办 鋼钢 銭钱 鉄铁 黒黑 乗乘 剰剩 恒恒 昼昼 粋粹 蔵藏 薬药 斉齐 徴征 悪恶 渉涉 焼烧 穏稳 粘粘 隷隶"
# PRECEDENT: term pairs taken from the examiner's own past opinions (tagged by doc so leave-one-case-out can exclude them).
GENERAL_CN2TW = """
信道 通道|沟道 通道|上行链路 上链|下行链路 下链|上行 上链|下行 下链|时隙 时槽
密钥 金钥|消息 讯息|信号 讯号|哈希 杂凑|散列 杂凑|数字签名 数位签章|签名 签章|证书 凭证|鉴权 认证
访问 存取|服务器 伺服器|客户端 用户端|用户设备 使用者设备|终端设备 终端装置|基站 基地台|阈值 临限值|门限值 门槛值|门限 门槛
调度 排程|调制 调变|反馈 回授|测量 量测|检测 侦测|传感器 感测器|感知 感测|带宽 频宽|比特 位元|字节 位元组
数据包 封包|报头 标头|有效载荷 酬载|载荷 酬载|端口 埠|交换机 交换器|网络 网路|互联网 网际网路|移动通信 行动通讯
噪声 杂讯|算法 演算法|程序 程式|代码 程式码|软件 软体|硬件 硬体|固件 韧体|函数 函式|对象 物件|线程 执行绪|缓存 快取
寄存器 暂存器|存储器 记忆体|内存 记忆体|闪存 快闪记忆体|存储 储存|总线 汇流排|接口 介面|界面 介面|信息 资讯|数据 资料
模块 模组|芯片 晶片|集成电路 积体电路|晶体管 电晶体|二极管 二极体|栅极 闸极|漏极 汲极|源漏 源汲|衬底 基板
外延 磊晶|刻蚀 蚀刻|光刻胶 光阻|光刻 微影|硅 矽|纳米 奈米|等离子体 电浆|器件 元件|工艺 制程|鳍状物 鳍状结构
焊盘 接垫|引脚 接脚|管脚 接脚|印制电路板 印刷电路板|时钟 时脉|锁相环 锁相回路|模拟 类比|数字 数位|上变频 升频|下变频 降频
图像 影像|视频 视讯|屏幕 萤幕|默认 预设|质量 品质|支持 支援|禁用 停用|打印 列印|智能合约 智慧合约
神经网络 神经网路|推理 推论|分辨率 解析度|帧 讯框|触摸 触控|傅里叶 傅立叶|多普勒 都卜勒|随机数 乱数|计算机 电脑|介质 媒体
""".strip()
GENERAL_ZH2EN = """
基地台 base station gNB|使用者设备 user equipment UE|收发器 transceiver|临限值 threshold|门槛值 threshold|门槛 threshold
时脉 clock|射频 radio frequency RF|放大器 amplifier|天线 antenna|伺服器 server|用户端 client|讯息 message
私钥 private key|公钥 public key|金钥 key|数位签章 digital signature|签章 signature|区块链 blockchain|杂凑 hash|广播 broadcast
闸极 gate|汲极 drain|源极 source|源/汲极 source drain|源汲极 source drain|基板 substrate|鳍状结构 fin|磊晶 epitaxial
蚀刻停止层 etch stop layer|蚀刻 etch|层间介电层 interlayer dielectric ILD|介电层 dielectric layer|通孔 via|接点 contact|接触件 contact
矽化物 silicide|金属闸极 metal gate|闸极介电 gate dielectric|浅沟槽隔离 shallow trench isolation STI|隔离结构 isolation structure
退火 anneal|电晶体 transistor|晶圆 wafer|接垫 pad|接脚 pin|电容 capacitor|电阻 resistor|上拉 pull-up|下拉 pull-down
讯号线 signal line|传输线 transmission line|连接埠 port|连接器 connector|多工器 multiplexer|开关 switch|讯号 signal
解码 decoding decode|编码 encoding encode|回授 feedback|混频器 mixer|基频 baseband
延迟加法器 delay adder delay circuit|加法器 adder|延迟量 delay amount|延迟 delay|时序裕度 timing margin|裕度 margin|建立时间 setup time|保持时间 hold time
设置及保持 setup and hold|校准 calibration calibrate|微调 fine tuning|相位调整 phase adjustment|相位 phase|时脉资料回复 clock data recovery CDR
重定时器 retimer|中继 relay repeater|等化器 equalizer|锁相回路 phase locked loop PLL|压控振荡器 voltage controlled oscillator VCO|振荡器 oscillator
取样 sampling sample|资料样式 data pattern|训练序列 training sequence|检查讯框 check frame test frame|讯框 frame|周期 period cycle|分时 time division
有线通信 wired communication|有线 wired|无线 wireless|传输 transmission transmit|接收 receive|收发 transceive|串列 serial|并列 parallel
控制器区域网路 controller area network CAN|电子控制单元 electronic control unit ECU|车载 vehicle on-board|共享金钥 shared key common key
讯息鉴别码 message authentication code MAC|鉴别 authentication|计数器 counter|新鲜度 freshness|乱数 random number|真乱数 true random number
秘密分散 secret sharing|分散值 share|门槛 threshold|多项式 polynomial|向量 vector|矩阵 matrix|模数 modulus|杂凑值 hash value
解码器 decoder|编码器 encoder|调变器 modulator|解调变器 demodulator|线性 linear|功率放大器 power amplifier|低杂讯放大器 low noise amplifier LNA
天线阵列 antenna array|波束成形 beamforming|波导 waveguide|太赫兹 terahertz THz|毫米波 millimeter wave|频率 frequency|频宽 bandwidth
本地振荡 local oscillator LO|中频 intermediate frequency IF|正交 quadrature IQ|差动 differential|单端 single-ended|电晶体 transistor
异质接面双极电晶体 heterojunction bipolar transistor HBT|射极 emitter|基极 base|集极 collector|高电子迁移率电晶体 high electron mobility transistor HEMT
氮化镓 gallium nitride GaN|位障层 barrier layer|阻障层 barrier layer|通道层 channel layer|缓冲层 buffer layer|磊晶层 epitaxial layer
蚀刻停止层 etch stop layer|凸耳 ledge|台阶 step mesa|电容 capacitor|金属氧化物半导体电容 MOS capacitor|沟槽 trench|掺杂 doping doped
导电型 conductivity type|第一导电型 first conductivity type|井区 well region|源极 source|汲极 drain|闸极 gate|鳍 fin|奈米片 nanosheet
背侧 backside|前侧 frontside|电源轨 power rail|接点导孔 contact via|导孔 via|内连线 interconnect|记忆体阵列 memory array|周边 peripheral
静态随机存取记忆体 static random access memory SRAM|动态随机存取记忆体 DRAM|快闪 flash|位元线 bit line|字元线 word line|感测放大器 sense amplifier
处理器 processor|控制电路 control circuit|控制单元 control unit|模组 module|伺服器 server|用户端 client|资料库 database|应用程式 application
应用程式介面 application programming interface API|使用者介面 user interface|关键字 keyword|语意 semantic|自然语言 natural language
机器学习 machine learning|神经网路 neural network|模型 model|训练 training|推论 inference|分类 classification classify|特征 feature
警示 alert warning|诈骗 fraud scam|风险 risk|对话 conversation dialogue|讯息 message|通知 notification|授权 authorization authorize
封包 packet|标头 header|路由 routing route|转发 forwarding forward|节点 node|拓扑 topology|负载 load|排程 scheduling|佇列 queue|优先权 priority
""".strip()
PRECEDENT = [
 # (doc, kind, from, to)   kind: cn2tw | zh2en
 ('D20','zh2en','二维码','QR code'),('D20','zh2en','离线','offline'),('D20','zh2en','线上','online'),('D20','zh2en','物理隔离','air-gapped offline'),
 ('D20','zh2en','核准','approval approve'),('D20','zh2en','签核','approval'),('D20','zh2en','交易','transaction'),('D20','zh2en','同态加密','homomorphic encryption'),
 ('D20','zh2en','门槛解密','threshold decryption'),('D20','zh2en','部分解密','partial decryption'),('D20','zh2en','秘密分享','secret sharing'),
 ('D20','zh2en','份额','share'),('D20','zh2en','拉格朗日插值','Lagrange interpolation'),('D20','zh2en','硬体安全模组','hardware security module HSM'),
 ('D20','zh2en','参与者','participant user'),('D20','zh2en','可携式装置','portable device'),('D20','zh2en','零知识证明','zero-knowledge proof'),
 ('D20','zh2en','显示设备','display'),('D20','zh2en','列印设备','printer'),('D20','cn2tw','门限解密','门槛解密'),('D20','cn2tw','秘密共享','秘密分享'),
 ('D23','zh2en','工作周期','duty cycle duty ratio'),('D23','zh2en','工作比','duty ratio'),('D23','zh2en','时脉缓冲器','clock buffer circuit'),
 ('D23','zh2en','正交时脉','quadrature clock LO signal'),('D23','zh2en','上变频器','upconverter mixer'),('D23','zh2en','下变频器','downconverter mixer down-convert'),
 ('D23','zh2en','升频器','upconverter mixer'),('D23','zh2en','降频器','downconverter mixer'),('D23','zh2en','混频','mixing mixer'),
 ('D23','zh2en','复值基频讯号','complex baseband signal IQ'),('D23','zh2en','可变增益','variable gain'),('D23','zh2en','互调失真','intermodulation CIM distortion'),
 ('D23','zh2en','失真分量','distortion CIM'),('D23','zh2en','失真','distortion'),('D23','zh2en','感测网路','measurement receiver path feedback'),('D23','zh2en','单频率','single tone'),
 ('D25','zh2en','胞元排序值','cell ranking'),('D25','zh2en','胞元排序','cell ranking'),('D25','zh2en','胞元选择','cell selection'),('D25','zh2en','服务胞元','serving cell'),
 ('D25','zh2en','胞元','cell'),('D25','zh2en','丛发','burst'),('D25','zh2en','子频带','sub-band'),('D25','zh2en','讯号强度','signal strength RSRP'),
 ('D25','zh2en','上链传输','uplink transmission'),('D25','zh2en','乾净丛发','burst does not overlap'),('D25','zh2en','报告讯息','report'),
 ('D25','zh2en','配置资讯','configuration'),('D25','zh2en','无线传输/接收单元','WTRU'),('D25','zh2en','最高','highest'),
 ('D07','cn2tw','会话密钥','会话金钥'),('D07','cn2tw','共享密钥','共享秘密'),('D07','cn2tw','密钥协商','金钥交换'),('D07','cn2tw','抗量子','后量子'),
 ('D07','zh2en','密码套件','cipher suite'),('D07','zh2en','金钥交换','key exchange'),('D07','zh2en','后量子密码','post-quantum PQC KEM'),
 ('D27','cn2tw','快速傅里叶逆变换','反快速傅立叶转换'),('D27','cn2tw','冲激响应','脉冲响应'),('D27','cn2tw','视距','直视'),('D27','cn2tw','信道估计','通道频率响应'),
 ('D27','cn2tw','感知测量','感测参数'),('D27','zh2en','反快速傅立叶转换','IFFT inverse fast fourier transform'),('D27','zh2en','快速傅立叶转换','FFT fast fourier transform'),
 ('D27','zh2en','脉冲响应','impulse response'),('D27','zh2en','直视','line of sight LOS'),
 ('D24','zh2en','标头码','sync header'),('D24','zh2en','序列集合','ordered set'),('D24','cn2tw','同步头','标头码'),
 ('D26','cn2tw','接垫','接垫'),('D26','zh2en','穿隧','tunneling'),
]
def parse(block):
    out=[]
    for item in block.replace('\n','|').split('|'):
        item=item.strip()
        if not item:continue
        a,b=item.split(' ',1)
        out.append((a.strip(),b.strip()))
    return out
