# Terminology tables. All Chinese is written in simplified characters (the canonical matching form).
# GENERAL_*: general patent/technical terminology (not tied to one case).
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
""".strip()
PRECEDENT = [
 # (doc, kind, from, to)   kind: cn2tw | zh2en
 ('D02','zh2en','二维码','QR code'),('D02','zh2en','离线','offline'),('D02','zh2en','线上','online'),('D02','zh2en','物理隔离','air-gapped offline'),
 ('D02','zh2en','核准','approval approve'),('D02','zh2en','签核','approval'),('D02','zh2en','交易','transaction'),('D02','zh2en','同态加密','homomorphic encryption'),
 ('D02','zh2en','门槛解密','threshold decryption'),('D02','zh2en','部分解密','partial decryption'),('D02','zh2en','秘密分享','secret sharing'),
 ('D02','zh2en','份额','share'),('D02','zh2en','拉格朗日插值','Lagrange interpolation'),('D02','zh2en','硬体安全模组','hardware security module HSM'),
 ('D02','zh2en','参与者','participant user'),('D02','zh2en','可携式装置','portable device'),('D02','zh2en','零知识证明','zero-knowledge proof'),
 ('D02','zh2en','显示设备','display'),('D02','zh2en','列印设备','printer'),('D02','cn2tw','门限解密','门槛解密'),('D02','cn2tw','秘密共享','秘密分享'),
 ('D07','zh2en','工作周期','duty cycle duty ratio'),('D07','zh2en','工作比','duty ratio'),('D07','zh2en','时脉缓冲器','clock buffer circuit'),
 ('D07','zh2en','正交时脉','quadrature clock LO signal'),('D07','zh2en','上变频器','upconverter mixer'),('D07','zh2en','下变频器','downconverter mixer down-convert'),
 ('D07','zh2en','升频器','upconverter mixer'),('D07','zh2en','降频器','downconverter mixer'),('D07','zh2en','混频','mixing mixer'),
 ('D07','zh2en','复值基频讯号','complex baseband signal IQ'),('D07','zh2en','可变增益','variable gain'),('D07','zh2en','互调失真','intermodulation CIM distortion'),
 ('D07','zh2en','失真分量','distortion CIM'),('D07','zh2en','失真','distortion'),('D07','zh2en','感测网路','measurement receiver path feedback'),('D07','zh2en','单频率','single tone'),
 ('D09','zh2en','胞元排序值','cell ranking'),('D09','zh2en','胞元排序','cell ranking'),('D09','zh2en','胞元选择','cell selection'),('D09','zh2en','服务胞元','serving cell'),
 ('D09','zh2en','胞元','cell'),('D09','zh2en','丛发','burst'),('D09','zh2en','子频带','sub-band'),('D09','zh2en','讯号强度','signal strength RSRP'),
 ('D09','zh2en','上链传输','uplink transmission'),('D09','zh2en','乾净丛发','burst does not overlap'),('D09','zh2en','报告讯息','report'),
 ('D09','zh2en','配置资讯','configuration'),('D09','zh2en','无线传输/接收单元','WTRU'),('D09','zh2en','最高','highest'),
 ('D03','cn2tw','会话密钥','会话金钥'),('D03','cn2tw','共享密钥','共享秘密'),('D03','cn2tw','密钥协商','金钥交换'),('D03','cn2tw','抗量子','后量子'),
 ('D03','zh2en','密码套件','cipher suite'),('D03','zh2en','金钥交换','key exchange'),('D03','zh2en','后量子密码','post-quantum PQC KEM'),
 ('D11','cn2tw','快速傅里叶逆变换','反快速傅立叶转换'),('D11','cn2tw','冲激响应','脉冲响应'),('D11','cn2tw','视距','直视'),('D11','cn2tw','信道估计','通道频率响应'),
 ('D11','cn2tw','感知测量','感测参数'),('D11','zh2en','反快速傅立叶转换','IFFT inverse fast fourier transform'),('D11','zh2en','快速傅立叶转换','FFT fast fourier transform'),
 ('D11','zh2en','脉冲响应','impulse response'),('D11','zh2en','直视','line of sight LOS'),
 ('D08','zh2en','标头码','sync header'),('D08','zh2en','序列集合','ordered set'),('D08','cn2tw','同步头','标头码'),
 ('D10','cn2tw','接垫','接垫'),('D10','zh2en','穿隧','tunneling'),
]
def parse(block):
    out=[]
    for item in block.replace('\n','|').split('|'):
        item=item.strip()
        if not item:continue
        a,b=item.split(' ',1)
        out.append((a.strip(),b.strip()))
    return out
