# -*- coding: utf-8 -*-
"""飞控参数中文名 / 分类中文名。

纯 Python，无第三方依赖，UTF-8，LF 换行。供「简易调参」页调用：

    from fc_names import zh_cat, zh_name
    zh_cat("Навигация и GNSS")            # -> "导航与 GNSS"
    zh_name("g_config.flying_limit.max_height")   # -> "飞行限制 · 最大高度"

参数名形如 ``g_config.flying_limit.avoid_ground_and_smart_landing_enable``：
先按 ``.`` 分段，段内按 ``_`` 与驼峰拆词，先查短语表 PHRASES（长串优先），
再查词表 TOKENS。查不到的词**原样保留**，绝不猜测含义；整名兜底返回原名。
"""

SRC = "自建中文词表（英文参数名 → 中文），无外部依赖"

__all__ = ["CAT_ZH", "TOKENS", "zh_cat", "zh_name"]

import re

# ── 分类中文名（原文是俄文，键必须与 dji_params.json 的 cat 字段完全一致）──
CAT_ZH = {
    "IMU, компас, калибровка": "IMU / 罗盘 / 校准",
    "Стабилизация и фильтры": "增稳与滤波",
    "Режимы и управляемость": "飞行模式与操控",
    "Прочие внутренние": "其他内部参数",
    "Навигация и GNSS": "导航与 GNSS",
    "Геометрия датчиков (модель)": "传感器几何（模型）",
    "Калибровка экземпляра / bias": "单体校准 / 零偏",
    "RTH, взлёт, посадка, failsafe": "返航 / 起飞 / 降落 / 失控保护",
    "Ограничения полёта и регуляторные": "飞行限制与法规",
    "Обход препятствий и vision": "避障与视觉",
    "RC, радио, свет, интерфейсы": "遥控 / 射频 / 灯光 / 接口",
    "Моторы, ESC, силовая": "电机 / 电调 / 动力",
    "Батарея и питание": "电池与供电",
    "Диагностика и симулятор": "诊断与模拟器",
    "Подвес и камера": "云台与相机",
}

# ── 多词短语表：键是「小写词元元组」，长串优先吃掉，避免逐词翻出生硬结果 ──
PHRASES = {
    ("avoid", "ground", "and", "smart", "landing"): "贴地避障与智能降落",
    ("fswitch", "selection"): "飞行模式选择",
    ("ce", "country", "type"): "地区/国家类型（FCC/CE）",
    ("support", "unlimit", "height"): "解除高度限制支持",
    ("mx", "speed", "limit"): "最大速度限制",
    ("flying", "limit"): "飞行限制",
    ("max", "radius"): "最大半径",
    ("max", "height"): "最大高度",
    ("min", "height"): "最小高度",
    ("user", "set", "max", "height"): "用户设定最大高度",
    ("radius", "limit", "enabled"): "半径限制开关",
    ("forearm", "led", "ctrl"): "机臂 LED 灯",
    ("ext", "led", "ctrl"): "外接 LED 灯",
    ("led", "ctrl"): "LED 灯",
    ("led", "test", "item", "param"): "LED 测试项参数",
    ("user", "down", "avoid"): "向下避障",
    ("user", "back", "avoid"): "向后避障",
    ("obstacle", "limit", "cfg"): "障碍物限制配置",
    ("fdi", "sensor"): "故障检测传感器",
    ("fdi", "switch"): "故障检测开关",
    ("gyr", "acc"): "陀螺仪加速度计",
    ("gimbal", "pitch"): "云台俯仰",
    ("take", "off"): "起飞",
    ("go", "home"): "返航",
    ("lost", "action"): "失控动作",
    ("rc", "lost"): "遥控失控",
    ("propeller", "push", "hms"): "桨叶安装健康管理",
    ("smart", "landing"): "智能降落",
    ("horizontal", "vel"): "水平速度",
    ("horiz", "vel"): "水平速度",
    ("vert", "vel"): "垂直速度",
    ("low", "pass"): "低通",
    ("dead", "zone"): "死区",
    ("home", "point"): "返航点",
    ("way", "point"): "航点",
    ("area", "id"): "区域ID",
    ("real", "name"): "实名",
    ("near", "gnd"): "近地面",
    ("gnd", "dyn"): "地面动态",
    ("all", "gyr", "acc"): "全部陀螺加速度计",
    ("gyro", "acc"): "陀螺加速度计",
    ("rc", "arm"): "遥控解锁",
    ("arm", "stop"): "解锁停止",
}

# ── 词表（英文词元 → 中文），键一律小写 ──
TOKENS = {
    # 数据/结构
    "g": "配置", "config": "配置", "cfg": "配置", "param": "参数",
    "params": "参数", "parameter": "参数", "para": "参数", "data": "数据",
    "info": "信息", "status": "状态", "state": "状态", "stat": "状态",
    "index": "索引", "idx": "索引", "item": "项", "type": "类型",
    "version": "版本", "id": "ID", "uid": "用户ID", "sys": "系统",
    "system": "系统", "module": "模块", "interface": "接口", "port": "端口",
    "source": "来源", "option": "选项", "method": "方法", "topology": "拓扑",
    "graph": "图", "line": "线", "point": "点", "table": "表",
    "raw": "原始", "std": "标准", "output": "输出", "out": "输出",
    "record": "记录", "timer": "计时器", "tick": "计时",
    "counter": "计数器", "duration": "时长", "period": "周期",
    "dt": "时间步长", "times": "次数", "time": "时间", "date": "日期",
    "phase": "相位", "step": "步进",
    # 校准 / 传感器
    "cali": "校准", "calibration": "校准", "imu": "IMU", "gyro": "陀螺仪",
    "gyr": "陀螺仪", "acc": "加速度计", "accel": "加速度计",
    "mag": "磁力计", "compass": "罗盘", "baro": "气压计",
    "gnss": "GNSS", "gps": "GPS", "rtk": "RTK", "rtks": "RTK",
    "beidou": "北斗", "sat": "卫星", "satellite": "卫星", "hdop": "HDOP",
    "pdop": "PDOP", "sensor": "传感器", "tof": "激光测距",
    "lidar": "激光雷达", "lida": "激光雷达", "radar": "雷达",
    "ultrasonic": "超声波", "uwb": "UWB", "vision": "视觉",
    "vps": "VPS", "vo": "视觉里程计", "fov": "视场角",
    "perception": "感知", "gyracc": "陀螺加速度计", "fusion": "融合",
    "bias": "零偏", "offset": "偏移", "drift": "漂移", "noise": "噪声",
    "sensitivity": "灵敏度", "sensitive": "灵敏", "vib": "振动",
    "temperature": "温度", "temp": "温度", "temper": "温度",
    "press": "压力", "humidity": "湿度",
    # 故障检测
    "fdi": "故障检测", "open": "断路", "abrupt": "突变", "stuck": "卡死",
    "disconnect": "断开", "disconnected": "已断开", "connected": "已连接",
    "busy": "忙", "invalid": "无效", "exception": "异常", "error": "错误",
    "err": "错误", "warning": "告警", "warnning": "告警", "fail": "失败",
    "success": "成功", "ready": "就绪", "mismatch": "不匹配",
    "match": "匹配", "verify": "校验", "check": "检查", "confirm": "确认",
    "signature": "签名",
    # 增益/滤波/控制
    "gain": "增益", "filter": "滤波", "fltr": "滤波", "lpf": "低通滤波",
    "lowpass": "低通滤波", "notch": "陷波", "freq": "频率",
    "frequency": "频率", "fstart": "起始频率", "fstop": "终止频率",
    "fref": "参考频率", "fcross": "穿越频率", "bw": "带宽", "bwx": "带宽X",
    "bwy": "带宽Y", "bwz": "带宽Z", "fn": "固有频率", "fnx": "固有频率X",
    "fny": "固有频率Y", "fnz": "固有频率Z", "amp": "幅值", "ampx": "幅值X",
    "ampy": "幅值Y", "ampz": "幅值Z", "scale": "比例", "scaler": "缩放系数",
    "sacle": "比例", "ratio": "比例", "percentage": "百分比",
    "perc": "百分比", "slope": "斜率", "threshold": "阈值",
    "thres": "阈值", "thr": "阈值", "th": "阈值", "tol": "容差",
    "exp": "指数", "expo": "指数", "comp": "补偿", "boost": "提升",
    "damp": "阻尼", "stb": "稳定", "stability": "稳定性",
    "envelope": "包络", "overshot": "超调", "ffwd": "前馈",
    "feedfwd": "前馈", "ffg": "前馈增益", "lead": "超前", "dot": "微分",
    "dot2": "二阶微分", "prbs": "伪随机序列", "sweep": "扫频",
    "plant": "被控对象", "pid": "PID", "pi": "PI", "cmp": "比较",
    "mixer": "混控", "int": "整数", "float": "浮点",
    "increment": "增量", "increase": "增加", "decrease": "减少",
    "adj": "调整", "tuning": "调参", "adapt": "自适应", "norm": "归一",
    "static": "静态", "dynamic": "动态", "dyn": "动态", "gentle": "柔和",
    "actual": "实际", "statistical": "统计", "default": "默认",
    "initial": "初始", "init": "初始化", "factory": "出厂", "fixed": "固定",
    "fix": "固定", "new": "新", "old": "旧", "all": "全部", "multi": "多",
    "multiple": "多个", "single": "单", "first": "第一", "second": "第二",
    "last": "最后", "middle": "中间", "mid": "中间", "center": "中心",
    "total": "总", "sub": "子", "minor": "次要", "large": "大",
    "small": "小", "high": "高", "low": "低",
    # 姿态 / 运动
    "x": "X 轴", "y": "Y 轴", "z": "Z 轴", "roll": "横滚",
    "pitch": "俯仰", "yaw": "偏航", "throttle": "油门", "tilt": "倾斜",
    "tiltx": "倾斜X", "tilty": "倾斜Y", "ang": "角度", "angle": "角度",
    "theta": "角度", "eular": "欧拉", "head": "航向", "heading": "航向",
    "coord": "坐标", "pos": "位置", "position": "位置", "dir": "方向",
    "direction": "方向", "vel": "速度", "velocity": "速度",
    "speed": "速度", "horiz": "水平", "horizontal": "水平",
    "vert": "垂直", "vertical": "垂直", "up": "上", "down": "下",
    "upward": "向上", "downward": "向下", "fwd": "前", "bac": "后",
    "back": "后", "left": "左", "right": "右", "side": "侧",
    "near": "近", "far": "远", "distance": "距离", "dist": "距离",
    "radius": "半径", "height": "高度", "altitude": "高度",
    "alti": "高度", "level": "水平", "ground": "地面", "gnd": "地面",
    "horizon": "地平", "motion": "运动", "move": "移动",
    "moving": "移动", "rotate": "旋转", "rot": "旋转", "turn": "转向",
    "around": "环绕", "spin": "旋转", "plateau": "平台", "station": "站",
    "base": "基站", "tripod": "三脚架", "walk": "步行", "indoor": "室内",
    "wind": "风", "brake": "刹车", "braking": "刹车", "quick": "快速",
    "assist": "辅助", "balance": "平衡", "unbalance": "不平衡",
    "dead": "死区", "zone": "区域", "areaid": "区域ID", "region": "地区",
    "china": "中国", "beijing": "北京", "country": "国家", "eu": "欧盟",
    "ce": "CE", "fcc": "FCC", "reg": "法规", "regulatory": "法规",
    "enforce": "强制执行", "conformity": "符合性", "nfz": "禁飞区",
    "geo": "地理",
    # 飞行模式 / 操控
    "mode": "模式", "normal": "普通", "sport": "运动", "cine": "电影",
    "atti": "姿态(ATTI)", "manual": "手动", "auto": "自动",
    "smart": "智能", "novice": "新手", "fpv": "FPV", "trip": "行程",
    "fancy": "花式", "fance": "花式", "se3": "SE3", "omni": "全向",
    "homing": "返航", "gohome": "返航", "home": "返程",
    "homepoint": "返航点", "takeoff": "起飞", "landing": "降落",
    "land": "降落", "flying": "飞行", "fly": "飞行", "flight": "飞行",
    "rc": "遥控", "radio": "射频", "antenna": "天线", "sbus": "SBUS",
    "sdr": "SDR", "tpa": "TPA", "fswitch": "飞行模式开关",
    "selection": "选择", "arm": "解锁", "armkey": "解锁键",
    "idle": "怠速", "wheel": "轮", "mouse": "鼠标", "thrust": "推力",
    "propeller": "螺旋桨", "lift": "升力", "tor": "扭矩", "tors": "扭矩",
    "motor": "电机", "esc": "电调", "pwm": "PWM", "gov": "调速器",
    "gear": "挡位", "tether": "系留", "payload": "载荷", "load": "负载",
    "mount": "挂载", "gimbal": "云台", "camera": "相机", "pano": "全景",
    "capture": "拍摄", "video": "视频",
    # 电池 / 电源
    "battery": "电池", "bat": "电池", "batt": "电池", "voltage": "电压",
    "current": "电流", "cur": "电流", "power": "电源",
    "powerup": "上电", "charge": "充电", "soc": "电量", "cap": "容量",
    "remain": "剩余", "resi": "残差", "res": "资源", "heat": "加热",
    "overheat": "过热", "overtemp": "过热", "cold": "低温",
    "overload": "过载", "mosfet": "MOS 管", "ppm": "PPM", "can": "CAN",
    "wifi": "WiFi",
    # 功能开关 / 行为
    "enable": "启用", "enabled": "已启用", "disable": "禁用",
    "dis": "禁用", "switch": "开关", "flag": "标志", "en": "使能",
    "exist": "存在", "hide": "隐藏", "hidden": "隐藏",
    "display": "显示", "shown": "显示", "support": "支持",
    "unsupport": "不支持", "unlimit": "解除限制", "unlock": "解锁",
    "locked": "已锁定", "lock": "锁定", "inhibit": "抑制",
    "forbid": "禁止", "allowed": "允许", "allow": "允许",
    "require": "需要", "req": "要求", "need": "需要", "has": "有",
    "able": "可用", "prevent": "防止", "protect": "保护",
    "protection": "保护", "safe": "安全", "safety": "安全",
    "bypass": "旁路", "block": "阻塞", "blocked": "被阻塞",
    "pause": "暂停", "cancelable": "可取消", "priority": "优先级",
    "trigger": "触发", "action": "动作", "cmd": "指令",
    "cmder": "命令器", "query": "查询", "code": "代码", "exit": "退出",
    "close": "关闭", "clear": "清除", "set": "设置", "change": "变更",
    "add": "添加", "adding": "添加", "plus": "加", "push": "推送",
    "send": "发送", "recv": "接收", "packet": "数据包", "frame": "帧",
    "link": "链路", "online": "在线", "offline": "离线",
    "lost": "丢失", "crash": "坠机", "emergency": "紧急",
    "emerg": "紧急", "failsafe": "失控保护", "mission": "任务",
    "plan": "规划", "planning": "规划", "navi": "导航",
    "transwp": "航点切换", "wp": "航点", "waypoint": "航点",
    "beacon": "信标", "follow": "跟随", "obstacle": "障碍物",
    "avoid": "避障", "avoidance": "避障", "oa": "避障", "app": "APP",
    "ui": "界面", "cloud": "云", "cloudctrl": "云控制",
    "remote": "远程", "realname": "实名", "rid": "远程识别",
    "spoof": "欺骗", "jam": "干扰", "jamming": "干扰",
    "interfere": "干扰", "inter": "内部", "env": "环境", "meter": "米",
    "per": "每", "square": "平方", "model": "模型", "product": "产品",
    "platform": "平台", "chip": "芯片", "upgrade": "升级",
    "boot": "启动", "dirty": "脏", "loading": "加载", "miss": "缺失",
    "reminder": "提醒", "intel": "智能", "mate": "配对",
    "align": "对准", "finish": "完成", "presice": "精确",
    "accuracy": "精度", "poor": "差", "uncer": "不确定",
    "consist": "一致性", "fit": "拟合", "echo": "回波", "inj": "注入",
    "sense": "感知", "in": "以", "and": "与", "or": "或",
    "with": "带", "without": "无", "for": "用于", "by": "由",
    "to": "到", "when": "当", "after": "之后", "before": "之前",
    "over": "超过", "is": "为", "not": "非", "no": "无",
    "never": "从不", "if": "如果", "use": "使用", "using": "使用",
    "of": "的", "on": "开启", "off": "关闭", "function": "功能",
    "func": "功能", "fdbk": "反馈", "hw": "硬件", "vol": "电压",
    "seq": "序列", "scan": "扫描", "scanrate": "扫描速率",
    "sn": "序列号", "hp": "返航点", "permanent": "永久",
    "degrade": "降级", "hms": "健康管理", "osdk": "OSDK",
    "deadzone": "死区",
}


def zh_cat(cat):
    """俄文分类名 → 中文；未命中返回原字符串，绝不抛异常。"""
    try:
        return CAT_ZH.get(cat, cat)
    except TypeError:          # cat 不是 str（如 None）
        return cat


# ── 拆词 / 翻译 ───────────────────────────────────────────
_CAMEL_LOWER = re.compile(r"([a-z0-9])([A-Z])")
_CAMEL_UPPER = re.compile(r"([A-Z]+)([A-Z][a-z])")
_BRACKET = re.compile(r"\[\d+\]")

_NS_TOKENS = {"g", "cfg", "config", "param", "params"}   # 命名空间前缀
_ENABLE_TAIL = {"enable", "en", "sw", "flag", "switch", "enabled"}
_MAX_PHRASE = 5


def _pieces(seg):
    """一段（不含 "."）拆成词元列表，数组下标 [n] 单独成元并原样保留。"""
    out = []
    for word in seg.split("_"):
        if not word:
            continue
        word = _CAMEL_LOWER.sub(r"\1 \2", word)
        word = _CAMEL_UPPER.sub(r"\1 \2", word)
        for part in word.split():
            idx = _BRACKET.findall(part)
            body = _BRACKET.sub("", part)
            if body:
                out.append(body)
            out.extend(idx)
    return out


def _is_digits(s):
    return bool(s) and s.isdigit()


def _tr_pieces(pieces):
    """词元列表 → 中文片段列表（未命中保留原样）。"""
    low = [p.lower() for p in pieces]
    n = len(low)
    if n == 0:
        return []
    # 去掉命名空间前缀（g / cfg / config / param），至少留一个词
    while n > 1 and low[0] in _NS_TOKENS:
        low.pop(0)
        pieces = pieces[1:]
        n -= 1

    out = []
    i = 0
    while i < n:
        hit = 0
        for ln in range(min(_MAX_PHRASE, n - i), 1, -1):
            key = tuple(low[i:i + ln])
            if key in PHRASES:
                out.append(PHRASES[key])
                hit = ln
                break
        if hit:
            i += hit
            continue
        tok = low[i]
        if _is_digits(pieces[i]) or _BRACKET.fullmatch(pieces[i]):
            out.append(pieces[i])
        elif tok in TOKENS:
            val = TOKENS[tok]
            # 结尾的 enable/en/sw/flag/switch → 「开关」
            if i == n - 1 and tok in _ENABLE_TAIL and n > 1:
                val = "开关"
            out.append(val)
        else:
            out.append(pieces[i])
        i += 1

    # support_xxx → xxx 支持
    if len(out) > 1 and low[0] == "support" and out[0] == "支持":
        out = out[1:] + ["支持"]
    return out


def _is_ascii_char(ch):
    return ord(ch) < 128


def _join(pieces):
    """片段拼成一句：中文之间不空格，中英之间空格，[n] 直接贴住前文。"""
    s = ""
    for p in pieces:
        if not p:
            continue
        if not s:
            s = p
            continue
        if p[0] == "[":
            s += p
            continue
        a = s[-1]
        b = p[0]
        if _is_ascii_char(a) and _is_ascii_char(b):
            s += " " + p
        elif _is_ascii_char(a) != _is_ascii_char(b):
            s += " " + p
        else:
            s += p
    return s


def zh_name(name):
    """参数名 → 中文名。未识别词原样保留；整体无有效结果时返回原名。"""
    if not isinstance(name, str) or not name.strip():
        return name
    raw = name.strip()
    segs = []
    for seg in raw.split("."):
        if not seg:
            continue
        txt = _join(_tr_pieces(_pieces(seg)))
        if txt and txt not in (u"配置", u"参数"):
            segs.append(txt)
    if not segs:
        return raw
    return " · ".join(segs)


# —— 词表补充（Lead 追加：补掉实测里残留的英文词）——
TOKENS.update({
    "limit": u"限制", "limits": u"限制", "max": u"最大", "maximum": u"最大",
    "min": u"最小", "minimum": u"最小", "sim": u"模拟", "simu": u"模拟",
    "cfg": u"配置", "conf": u"配置", "reg": u"法规", "regs": u"法规",
    "fly": u"飞行", "flying": u"飞行", "pwr": u"功率", "power": u"功率",
    "bat": u"电池", "rssi": u"信号强度", "snr": u"信噪比",
    "ang": u"角度", "att": u"姿态", "atti": u"姿态", "vel": u"速度",
    "acc": u"加速度", "pos": u"位置", "alt": u"高度", "alti": u"高度",
    "gim": u"云台", "cam": u"相机", "th": u"阈值", "thr": u"阈值",
    "cmd": u"指令", "set": u"设置", "ch": u"通道", "ver": u"版本",
    "hw": u"硬件", "fw": u"固件", "sw": u"软件", "num": u"数量",
    "val": u"值", "cnt": u"计数", "pct": u"百分比", "dur": u"时长",
    "ms": u"毫秒", "us": u"微秒", "hz": u"频率", "kbps": u"速率",
    "level": u"等级", "mode": u"模式", "modes": u"模式",
})
__all__.append("TOKENS")


# —— 词表补充（Lead 追加：清掉 v6.13 实测残留的英文名）——
TOKENS.update({
    "ledctrl": u"LED 灯", "led": u"LED 灯", "ctrl": u"控制",
    "arm": u"解锁", "stop": u"急停", "emergency": u"紧急",
    "check": u"检查", "app": u"应用端", "ascending": u"上升",
    "cap": u"容量", "protect": u"保护", "fancy": u"花式",
    "force": u"强制", "brc": u"穿越机", "overheat": u"过热",
    "hidden": u"隐藏", "second": u"二次", "landing": u"降落",
    "batt": u"电池", "enable2": u"启用", "cap1": u"容量1", "cap2": u"容量2",
    "ap": u"应用端", "ot": u"过热",
})
