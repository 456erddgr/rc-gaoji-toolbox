# -*- coding: utf-8 -*-
"""fc_extras.py —— 简易调参的「补全项」数据表（纯数据，无副作用，可安全 import）。

由 device-engineer 依任务 task-5 编写；只包含数据，不做任何 IO 或写参数动作。
真正的写入/备份/回读仍由 fcparam.write 负责。

数据来源（全部逐条查表，无凭记忆）：
  * dji_params.json  version = "litox1-03.07"，共 952 条，结构
    {name, table, index, type, min, max, def, cat, fav}；
    本文件里每一条的 table / index / type / min / max / def 都是该表中的原值。
  * known_toggles.tsv（djiparam, MIT, lmdegreeds/djiparam）；
    FCC 地区码与灯光/定位/模式几个开关的「开值 / 关值」出自该表。

已知缺口（不隐瞒）：
  * 参数表里没有名为 `max_height` 的条目（952 条全检索，只有
    `g_config.flying_limit.max_height` idx 264 等带前缀的近似项）。
    任务里点名的 `max_height` 因此以 `g_config.flying_limit.max_height` 顶替。
  * `EU_CE_Reg_MxSpeedLimit_Enable` 在参数表里 min=0 / max=0，即表本身
    没有声明可写范围；写 0 是否被固件接受必须回读确认。
  * `ce_country_type` 存的是 ISO 3166-1 数字国家码；改码只改飞控里「记录的地区」，
    FCC 是否真生效取决于固件与飞机自身判定（功率/信道受射频认证硬约束）。
"""

SRC = (
    "djiparam（MIT, lmdegreeds/djiparam）known_toggles.tsv 的 FCC/灯光条目"
    " + dji_params.json（version litox1-03.07，952 条）逐条查表；"
    "table/index/type/min/max/def 均为该表原值"
)

SRC_KNOWN = "known_toggles（djiparam, MIT）"
SRC_TABLE_01 = "dji_params.json（min=0 / max=1）"

# 参数表里「不存在」但被点名的项，写在这里让上层能如实提示用户
MISSING_REQUIRED = [
    "max_height",  # 表中无此名；近似项见 g_config.flying_limit.max_height（idx 264）
]

# ---------------------------------------------------------------- 地区码
# ce_country_type 存 ISO 3166-1 数字国家码。只收录 known_toggles.tsv 里有据可查的值，
# 其余国家码不猜、不编；需要别的地区请自行核对后再写。
FCC_REGIONS = [
    {"cn": "美国（FCC）", "value": 840, "iso": "US"},
    {"cn": "中国香港", "value": 344, "iso": "HK"},
    {"cn": "俄罗斯", "value": 643, "iso": "RU"},
]

# ---------------------------------------------------------------- 开关
EXTRA_SWITCHES = [
    # ===== 地区与法规 =====
    {
        "name": "ce_country_type", "cn": "FCC 地区（美国 840）",
        "note": "只改飞控里记录的 ISO 国家码（840=US/FCC、344=HK、643=RU）；"
                "FCC 是否真生效取决于固件与飞机自身判定，写完必须回读确认；"
                "改射频地区可能违反当地法规",
        "on": 840, "off": 0, "type": "U32", "table": 0, "index": 239,
        "group": "地区与法规", "risk": "high", "src": SRC_KNOWN,
    },
    {
        "name": "EU_CE_Reg_MxSpeedLimit_Enable", "cn": "欧盟 CE 限速（关＝解除）",
        "note": "1=启用 CE 限速、0=解除；参数表 min=0/max=0 未声明可写范围，"
                "写入可能被固件拒绝，必须回读；解除限速在 EU 区飞行可能不合规",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 1347,
        "group": "地区与法规", "risk": "high",
        "src": "dji_params.json（min=0 / max=0，表内无写入范围）",
    },
    {
        "name": "enable_ce_require_data", "cn": "CE 数据上报要求",
        "note": "1=要求上报（CE 远程识别相关）；关掉只是让飞控不再要求，"
                "不代表飞行合规",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 1308,
        "group": "地区与法规", "risk": "mid", "src": SRC_TABLE_01,
    },
    {
        "name": "EU_CE_enable_c0_rid", "cn": "C0 级远程识别（RID）",
        "note": "1=C0 级无人机要求远程识别；关掉可能被判定不合规",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 1339,
        "group": "地区与法规", "risk": "mid", "src": SRC_TABLE_01,
    },

    # ===== 高度与距离限制 =====
    {
        "name": "support_unlimit_height", "cn": "允许解除限高",
        "note": "1=允许突破高度限制（还要配合 user_set_max_height 才会真正放开）；"
                "超高度飞行属法规项，风险自负",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 1224,
        "group": "高度与距离限制", "risk": "high", "src": SRC_TABLE_01,
    },
    {
        "name": "g_config.flying_limit.radius_limit_enabled", "cn": "半径限制开关",
        "note": "1=启用最大半径限制；关掉后飞行不再被 max_radius 拦截",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 267,
        "group": "高度与距离限制", "risk": "mid", "src": SRC_TABLE_01,
    },
    {
        "name": "g_config.flying_limit.roof_limit_enable", "cn": "顶棚/室内限高",
        "note": "1=启用顶棚限高保护（室内）；关掉后上升不再被顶棚高度拦截，"
                "室内飞行更容易顶到天花板",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 279,
        "group": "高度与距离限制", "risk": "mid", "src": SRC_TABLE_01,
    },

    # ===== 限飞与新手模式 =====
    {
        "name": "SIM_FLY_LIMIT_ENABLE", "cn": "仿真限飞",
        "note": "1=启用仿真限飞判定（配合 cfg_sim_disable_limit）；"
                "真实禁飞区仍可能由固件强制，不能靠它绕过",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 242,
        "group": "限飞与新手模式", "risk": "high", "src": SRC_TABLE_01,
    },
    {
        "name": "cfg_sim_disable_limit", "cn": "禁用限飞判定",
        "note": "1=禁用（名称即语义，表内 def 就是 1）；机场/禁飞区仍可能由固件"
                "硬拦截，改了不等于能飞禁区，法规风险自负",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 243,
        "group": "限飞与新手模式", "risk": "high", "src": SRC_TABLE_01,
    },
    {
        "name": "novice_func_enabled", "cn": "新手模式",
        "note": "1=新手模式（限高限距、手感柔和）；关掉恢复常规性能",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 1182,
        "group": "限飞与新手模式", "risk": "low", "src": SRC_TABLE_01,
    },
    {
        "name": "ap_fl_novice_mode_enable", "cn": "新手模式（应用端强制）",
        "note": "1=App 侧强制新手模式；与 novice_func_enabled 不一致时飞控可能"
                "以其中一个为准",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 1185,
        "group": "限飞与新手模式", "risk": "low", "src": SRC_TABLE_01,
    },

    # ===== 灯光与定位 =====
    {
        "name": "forearm_led_ctrl", "cn": "机臂 LED 灯",
        "note": "239=常亮、0=关闭（known_toggles 有据）",
        "on": 239, "off": 0, "type": "U8", "table": 0, "index": 23,
        "group": "灯光与定位", "risk": "low", "src": SRC_KNOWN,
    },
    {
        "name": "ext_led_ctrl", "cn": "前向/外置 LED",
        "note": "U32 全量程（0~4294967295）；写 1 若被拒说明该机型要别的位掩码，"
                "不同机型开值不同",
        "on": 1, "off": 0, "type": "U32", "table": 0, "index": 22,
        "group": "灯光与定位", "risk": "low", "src": SRC_KNOWN,
    },
    {
        "name": "gps_enable", "cn": "GPS 模块",
        "note": "1=开、0=关；关掉会失去定位、返航与定点悬停（高风险）",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 650,
        "group": "灯光与定位", "risk": "high", "src": SRC_KNOWN,
    },
    {
        "name": "vps_func_en", "cn": "下视视觉定位",
        "note": "1=开、0=关；关掉室内/低空悬停会漂移",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 1314,
        "group": "灯光与定位", "risk": "mid", "src": SRC_KNOWN,
    },

    # ===== 飞行模式 =====
    {
        "name": "fswitch_selection", "cn": "姿态模式（ATTI）",
        "note": "3=ATTI 姿态模式（无 GPS 增稳，纯手动）、12=普通/Cine；"
                "写 3 后飞行手感完全变化，需在有把握时使用",
        "on": 3, "off": 12, "type": "U8", "table": 0, "index": 146,
        "group": "飞行模式", "risk": "mid", "src": SRC_KNOWN,
    },
    {
        "name": "tripod_func_enabled", "cn": "三脚架模式",
        "note": "1=三脚架模式（极慢、极稳，适合贴脸运镜）",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 181,
        "group": "飞行模式", "risk": "low", "src": SRC_TABLE_01,
    },

    # ===== 避障与视觉 =====
    {
        "name": "avoid_enable", "cn": "避障总开关",
        "note": "1=开、0=关；关掉全向避障失效，撞机风险显著上升",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 1323,
        "group": "避障与视觉", "risk": "high", "src": SRC_TABLE_01,
    },
    {
        "name": "g_config.avoid_obstacle_limit_cfg.avoid_obstacle_enable",
        "cn": "避障限速（避障生效时限速）",
        "note": "1=避障触发时限制速度、0=不限制；关掉后避障只警告不减速",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 199,
        "group": "避障与视觉", "risk": "mid", "src": SRC_TABLE_01,
    },
    {
        "name": "enable_horizontal_obstacle_avoidance", "cn": "水平避障",
        "note": "1=开、0=关；关掉侧向/前向障碍不再自动刹停",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 295,
        "group": "避障与视觉", "risk": "high", "src": SRC_TABLE_01,
    },
    {
        "name": "enable_downward_vision_position_and_avoidance",
        "cn": "下视视觉定位+避障",
        "note": "1=开、0=关；关掉低空/室内定位与下视避障同时失效",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 293,
        "group": "避障与视觉", "risk": "mid", "src": SRC_TABLE_01,
    },
    {
        "name": "enable_avoid_ground_protection", "cn": "对地保护",
        "note": "1=开、0=关；关掉后贴地飞行不再自动抬高",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 294,
        "group": "避障与视觉", "risk": "mid", "src": SRC_TABLE_01,
    },
    {
        "name": "g_config.flying_limit.avoid_ground_and_smart_landing_enable",
        "cn": "避地与智能降落",
        "note": "1=开、0=关；关掉后下降/降落不再做避地保护",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 272,
        "group": "避障与视觉", "risk": "mid", "src": SRC_TABLE_01,
    },

    # ===== 返航 =====
    {
        "name": "go_home_heading", "cn": "返航机头朝向",
        "note": "1=返航时保持当前机头朝向、0=转向返航点；影响返航途中图传画面方向",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 1321,
        "group": "返航", "risk": "low", "src": SRC_TABLE_01,
    },
    {
        "name": "sdr_lost_radius_limit_enable", "cn": "图传丢失半径限制",
        "note": "1=图传中断时按半径限制行为、0=不限制；具体动作由固件决定",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 290,
        "group": "返航", "risk": "mid", "src": SRC_TABLE_01,
    },

    # ===== 手感与其它 =====
    {
        "name": "dynamic_brake_atti_enable", "cn": "ATTI 动态刹车",
        "note": "1=姿态模式下启用动态刹车；影响松杆后的滑行距离",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 175,
        "group": "手感与灵敏度", "risk": "mid", "src": SRC_TABLE_01,
    },
    {
        "name": "gnss_source_permanent_beidou", "cn": "强制北斗定位源",
        "note": "1=只用北斗；多系统机型上未必被固件接受，写完回读，"
                "接受后卫星数可能明显变化",
        "on": 1, "off": 0, "type": "U8", "table": 0, "index": 680,
        "group": "灯光与定位", "risk": "mid", "src": SRC_TABLE_01,
    },
]

# ---------------------------------------------------------------- 滑块
# 数值一律取参数表原值（F32 表里带 float32 噪声，如 0.009999999776482582，属原样保留）。
EXTRA_SLIDERS = [
    # ===== 高度与距离限制（法规风险）=====
    {
        "name": "g_config.flying_limit.max_height", "cn": "最大高度限制",
        "min": 20, "max": 500, "def": 120, "type": "U16", "table": 0, "index": 264,
        "group": "高度与距离限制",
        "note": "单位米（按 DJI 常规），表内范围 20~500；超过法定高度属违规，"
                "且改了未必被固件接受，务必回读",
        "src": "dji_params.json 原值",
    },
    {
        "name": "g_config.flying_limit.user_set_max_height", "cn": "用户设定限高",
        "min": 20, "max": 65535, "def": 120, "type": "U16", "table": 0, "index": 266,
        "group": "高度与距离限制",
        "note": "表内上限 65535 只是类型上限，不代表飞机真能飞到；"
                "需 support_unlimit_height=1 才可能生效，法规风险高",
        "src": "dji_params.json 原值",
    },
    {
        "name": "g_config.flying_limit.max_radius", "cn": "最大飞行半径",
        "min": 15, "max": 8000, "def": 5000, "type": "U16", "table": 0, "index": 263,
        "group": "高度与距离限制",
        "note": "单位米，需 radius_limit_enabled=1 才拦截；超视距飞行违法风险自负",
        "src": "dji_params.json 原值",
    },

    # ===== 返航 =====
    {
        "name": "go_home_height", "cn": "返航高度",
        "min": 20, "max": 1500, "def": 100, "type": "U16", "table": 0, "index": 1320,
        "group": "返航",
        "note": "单位米；低于障碍物高度会撞，高于限高可能被拒写",
        "src": "dji_params.json 原值",
    },
    {
        "name": "gohome_idle_vel", "cn": "返航巡航速度",
        "min": 1, "max": 15, "def": 6, "type": "F32", "table": 0, "index": 1324,
        "group": "返航",
        "note": "单位 m/s（按名称推测），范围 1~15；表内未写单位，改动前记录原值",
        "src": "dji_params.json 原值",
    },
    {
        "name": "go_home_finish_radius", "cn": "返航完成判定半径",
        "min": 0.009999999776482582, "max": 10, "def": 1, "type": "F32",
        "table": 0, "index": 1329, "group": "返航",
        "note": "单位米；太小会导致返航反复修正，太大提前判定到位",
        "src": "dji_params.json 原值（min 带 float32 噪声，原样保留）",
    },

    # ===== 飞行模式：速度与倾角 =====
    {
        "name": "g_config.mode_normal_cfg.horiz_max_speed", "cn": "普通模式最大水平速度",
        "min": 2, "max": 12, "def": 12, "type": "F32", "table": 0, "index": 1402,
        "group": "飞行模式",
        "note": "单位 m/s，范围 2~12；调高会明显削弱避障冗余",
        "src": "dji_params.json 原值",
    },
    {
        "name": "g_config.mode_sport_cfg.horiz_max_speed", "cn": "运动模式最大水平速度",
        "min": 2, "max": 18, "def": 18, "type": "F32", "table": 0, "index": 1425,
        "group": "飞行模式",
        "note": "单位 m/s，范围 2~18；运动模式通常不启用避障，超速风险高",
        "src": "dji_params.json 原值",
    },
    {
        "name": "g_config.mode_tripod_cfg.horiz_max_speed", "cn": "三脚架模式水平速度",
        "min": 2, "max": 12, "def": 12, "type": "F32", "table": 0, "index": 1379,
        "group": "飞行模式",
        "note": "单位 m/s，范围 2~12；三脚架模式给稳画面用，调高失去意义",
        "src": "dji_params.json 原值",
    },
    {
        "name": "g_config.mode_normal_cfg.tilt_atti_range", "cn": "普通模式最大倾角",
        "min": 5, "max": 40, "def": 35, "type": "F32", "table": 0, "index": 1389,
        "group": "飞行模式",
        "note": "单位度，范围 5~40；倾角越大加速越快、画面越斜",
        "src": "dji_params.json 原值",
    },
    {
        "name": "g_config.mode_sport_cfg.tilt_atti_range", "cn": "运动模式最大倾角",
        "min": 10, "max": 45, "def": 35, "type": "F32", "table": 0, "index": 1412,
        "group": "飞行模式",
        "note": "单位度，范围 10~45",
        "src": "dji_params.json 原值",
    },

    # ===== 手感与灵敏度 =====
    {
        "name": "g_config.mode_normal_cfg.brake_sensitivity", "cn": "刹车灵敏度（普通）",
        "min": 10, "max": 150, "def": 100, "type": "U16", "table": 0, "index": 1406,
        "group": "手感与灵敏度",
        "note": "相对值（100=默认），范围 10~150；调高刹得更猛",
        "src": "dji_params.json 原值",
    },
    {
        "name": "g_config.mode_sport_cfg.brake_sensitivity", "cn": "刹车灵敏度（运动）",
        "min": 10, "max": 150, "def": 100, "type": "U16", "table": 0, "index": 1429,
        "group": "手感与灵敏度",
        "note": "相对值（100=默认），范围 10~150",
        "src": "dji_params.json 原值",
    },
    {
        "name": "brake_sensitive_fc", "cn": "飞控刹车灵敏度",
        "min": 0, "max": 80, "def": 0.6000000238418579, "type": "F32",
        "table": 0, "index": 153, "group": "手感与灵敏度",
        "note": "量纲不明（def≈0.6、上限 80），改动前记录原值；异常值可能让刹车主控不适",
        "src": "dji_params.json 原值（def 带 float32 噪声，原样保留）",
    },
    {
        "name": "rc_throttle_sensitivity", "cn": "油门杆灵敏度",
        "min": 1, "max": 500, "def": 100, "type": "U16", "table": 0, "index": 1111,
        "group": "手感与灵敏度",
        "note": "相对值（100=默认），范围 1~500；过高容易出现升降突跳",
        "src": "dji_params.json 原值",
    },
    {
        "name": "tilt_sensitive_gain", "cn": "俯仰杆灵敏度",
        "min": 1, "max": 500, "def": 100, "type": "U16", "table": 0, "index": 1109,
        "group": "手感与灵敏度",
        "note": "相对值（100=默认），范围 1~500；过高容易过冲",
        "src": "dji_params.json 原值",
    },

    # ===== 电池与返航联动 =====
    {
        "name": "level1_smart_battery_gohome", "cn": "一级低电自动返航电量",
        "min": 0, "max": 100, "def": 13, "type": "U8", "table": 0, "index": 91,
        "group": "电池",
        "note": "百分比；调太低会导致电量不足以返航，属安全项",
        "src": "dji_params.json 原值",
    },

    # ===== 云台 =====
    {
        "name": "gimbal_fixed_angle", "cn": "云台固定俯仰角",
        "min": -90, "max": 90, "def": -45, "type": "F32", "table": 0, "index": 74,
        "group": "云台",
        "note": "单位度，-90=垂直向下、0=水平；仅在固定角度模式下生效",
        "src": "dji_params.json 原值",
    },
]
