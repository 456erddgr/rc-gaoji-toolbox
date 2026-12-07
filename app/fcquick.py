# -*- coding: utf-8 -*-
"""简易调参：把飞控参数做成「一点就开 / 一关就关 / 一拉就变」的开关和滑块。

设计原则（认实测，不装神）：
  * 中文名：优先用人工写死的（fc_extras.py / KNOWN_SWITCHES），
    其余交给 fc_names.zh_name 做词表翻译；翻不出来的**原样保留英文**，不瞎猜。
  * 开关的「开值 / 关值」只采用有据可查的（djiparam 的 known_toggles.tsv，
    MIT 项目 lmdegreeds/djiparam，来源标注 ledgps.Feat / fcc）或真表里 min=0/max=1。
  * 数值项一律用参数表给的 min/max 当滑块范围，超出范围直接拒绝。
  * 所有写入都走 fcparam.write 的三重保护（名字核对 → 备份 → 回读）。
  * 「恢复出厂参数」只写参数表里带默认值(def)的项，不碰激活/账号/校准数据。
"""

import json
import os
import sys

import fcparam as FP
import fc_models as FM

try:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
except Exception:
    pass

try:
    import fc_names as FN            # 中文词表（可选依赖，缺了也能跑）
except Exception:
    FN = None
try:
    import fc_extras as FX           # 补全功能项（可选依赖）
except Exception:
    FX = None

# 有据可查的开关（known_toggles.tsv）。
KNOWN_SWITCHES = [
    {"name": "forearm_led_ctrl", "cn": "机臂 LED 灯", "on": 239, "off": 0,
     "note": "239 = 常亮，0 = 关闭", "group": "灯光与定位", "risk": "low"},
    {"name": "gps_enable", "cn": "GPS 模块", "on": 1, "off": 0,
     "note": "1 = 开，0 = 关（关掉会失去定位与返航）", "group": "灯光与定位", "risk": "mid"},
    {"name": "fswitch_selection", "cn": "姿态模式（ATTI）", "on": 3, "off": 12,
     "note": "3 = ATTI 姿态模式，12 = 普通（Cine）", "group": "飞行模式", "risk": "mid"},
    {"name": "vps_func_en", "cn": "下视视觉定位", "on": 1, "off": 0,
     "note": "1 = 开，0 = 关", "group": "灯光与定位", "risk": "low"},
    {"name": "ext_led_ctrl", "cn": "前向 LED（外置）", "on": 1, "off": 0,
     "note": "不同机型开值不同，关值固定 0；写 1 若被拒就说明该机型要别的值",
     "group": "灯光与定位", "risk": "low"},
]

SLIDER_RULES = [
    # (必须包含的关键字们, 必须不含的关键字, 中文名)
    (("horiz_max_speed",), ("tripod",), "最大水平速度"),
    (("go_home_height", "rth_height"), (), "返航高度"),
    (("ascend", "climb"), ("disable", "enable", "limit"), "上升速度"),
    (("descend", "down_speed"), ("disable", "enable", "limit"), "下降速度"),
    (("yaw_rate",), ("disable", "enable"), "偏航角速度上限"),
    (("max_height", "height_limit"), ("enable", "disable", "_en"), "最大高度限制"),
    (("max_distance", "distance_limit"), ("enable", "disable", "_en"), "最大距离限制"),
    (("tilt_limit", "pitch_limit"), ("enable", "disable", "_en"), "云台俯仰限位"),
    (("expo",), ("enable", "disable"), "摇杆 EXP（手感）"),
    (("sensitivity", "sensitivity_fc"), ("enable", "disable", "_en"), "摇杆灵敏度"),
    (("brake",), ("enable", "disable", "_en"), "刹车力度/距离"),
    (("gimbal",), ("enable", "disable", "_en", "middle", "gohome", "when_", "to_center"), "云台速度"),
]

AUTO_SWITCH_LIMIT = 32          # 自动补充的 0/1 开关上限（多了是噪声）
GROUP_ORDER = ["地区与法规", "高度与距离限制", "限飞与新手模式", "返航", "灯光与定位", "飞行模式",
               "避障与视觉", "手感与灵敏度", "云台", "电池", "其他开关", "数值调节"]


def _zh(name, cn=None):
    """取中文名：人工写死的优先，其次词表翻译，翻不出来就保留英文原名。"""
    if cn:
        return cn
    if FN is not None:
        try:
            v = FN.zh_name(name)
            if v:
                return v
        except Exception:
            pass
    return name


def _cat_cn(cat):
    if FN is not None:
        try:
            v = FN.zh_cat(cat)
            if v:
                return v
        except Exception:
            pass
    try:
        return FP.cat_cn(cat)
    except Exception:
        return cat


def _params():
    """当前机型（detect_model 选过之后）的参数表。"""
    return FP._load_table() or []


def _byname():
    out = {}
    for p in _params():
        n = p.get("name") or ""
        if n and n not in out:
            out[n] = p
    return out


def _resolve(name, byname):
    """按名字取该机型的 index/table/type/min/max/def。

    优先用当前生效的机型表（板子 crc/count 选出来的），这样 index 一定对得上；
    当前表里没有这个名字时，如实返回 None（界面灰掉），不借用别的机型索引。
    """
    p = byname.get(name)
    if p:
        return p
    return None


def build():
    """返回 {"switches":[...], "sliders":[...], "groups":[...], "meta":{...}}"""
    ps = _params()
    byname = {}
    for p in ps:
        n = p.get("name") or ""
        if n and n not in byname:
            byname[n] = p

    switches = []
    used = set()

    # 1) 补全功能项（fc_extras：FCC 地区、限高/限速、限飞……）
    #    注意：index/table 一律用**当前机型表**里的值（p），不用 fc_extras 里写死的
    #    index —— 那些 index 是 Lito X1 表的，换机型就全错位了。
    dropped = []
    if FX is not None:
        for sw in getattr(FX, "EXTRA_SWITCHES", []) or []:
            n = sw.get("name")
            p = byname.get(n)
            if not p:
                dropped.append({"name": n, "cn": sw.get("cn", ""), "kind": "开关",
                                "why": "本机型参数表里没有这个参数"})
                continue
            if n in used:
                continue
            used.add(n)
            switches.append({
                "name": n, "cn": _zh(n, sw.get("cn")), "note": sw.get("note", ""),
                "on": sw.get("on"), "off": sw.get("off"), "type": sw.get("type") or p.get("type"),
                "def": sw.get("def", p.get("def")),
                "table": p.get("table"), "index": p.get("index"),
                "group": sw.get("group") or "其他开关", "risk": sw.get("risk", "mid"),
                "cat": p.get("cat"), "cat_cn": _cat_cn(p.get("cat")),
                "src": sw.get("src", "fc_extras"),
            })

    # 2) 有据可查的开关
    for sw in KNOWN_SWITCHES:
        p = byname.get(sw["name"])
        if not p or sw["name"] in used:
            continue
        used.add(sw["name"])
        switches.append({
            "name": sw["name"], "cn": _zh(sw["name"], sw.get("cn")), "note": sw["note"],
            "on": sw["on"], "off": sw["off"], "type": p.get("type"),
            "def": p.get("def"),
            "table": p.get("table"), "index": p.get("index"),
            "group": sw.get("group") or "其他开关", "risk": sw.get("risk", "low"),
            "cat": p.get("cat"), "cat_cn": _cat_cn(p.get("cat")),
            "src": "known_toggles（djiparam, MIT）",
        })

    # 3) 参数表里天然的 0/1 开关，最多再补 AUTO_SWITCH_LIMIT 个
    auto = []
    for p in ps:
        n = p.get("name") or ""
        if n in used:
            continue
        try:
            mn, mx = float(p.get("min")), float(p.get("max"))
        except Exception:
            continue
        if mn == 0.0 and mx == 1.0 and str(p.get("type", "")).upper().startswith(
                ("U8", "I8", "U16", "I16", "U32", "I32")):
            score = 0
            if p.get("fav"):
                score += 2
            low = n.lower()
            if any(k in low for k in ("_en", "enable", "_sw", "switch", "func")):
                score += 1
            if any(k in low for k in ("led", "light", "gps", "atti", "fcc", "region",
                                      "limit", "height", "avoid", "vision", "gimbal")):
                score += 1
            auto.append((score, n, p))
    auto.sort(key=lambda x: (-x[0], x[1]))
    for score, n, p in auto[:AUTO_SWITCH_LIMIT]:
        switches.append({
            "name": n, "cn": _zh(n), "note": "0 / 1 开关（按参数表 min/max 判定）",
            "on": 1, "off": 0, "type": p.get("type"),
            "def": p.get("def"),
            "table": p.get("table"), "index": p.get("index"),
            "group": "其他开关", "risk": "mid",
            "cat": p.get("cat"), "cat_cn": _cat_cn(p.get("cat")),
            "src": "params.json（min=0 max=1）",
        })

    # 滑块：先补全项，再按规则挑
    sliders = []
    if FX is not None:
        for sl in getattr(FX, "EXTRA_SLIDERS", []) or []:
            n = sl.get("name")
            p = byname.get(n)
            if not p:
                dropped.append({"name": n, "cn": sl.get("cn", ""), "kind": "滑块",
                                "why": "本机型参数表里没有这个参数"})
                continue
            if n in used:
                continue
            used.add(n)
            sliders.append({
                "name": n, "cn": _zh(n, sl.get("cn")), "type": sl.get("type") or p.get("type"),
                "min": sl.get("min", p.get("min")), "max": sl.get("max", p.get("max")),
                "def": sl.get("def", p.get("def")),
                "table": p.get("table"), "index": p.get("index"),
                "group": sl.get("group") or "数值调节", "note": sl.get("note", ""),
                "cat": p.get("cat"), "cat_cn": _cat_cn(p.get("cat")),
                "src": sl.get("src", "fc_extras"),
                "step": _step(float(sl.get("min", p.get("min") or 0)), float(sl.get("max", p.get("max") or 1)),
                             sl.get("type") or p.get("type")),
            })

    for has, nots, label in SLIDER_RULES:
        for p in ps:
            n = (p.get("name") or "")
            low = n.lower()
            if n in used or not any(h in low for h in has):
                continue
            if any(x in low for x in nots):
                continue
            try:
                mn, mx = float(p.get("min")), float(p.get("max"))
            except Exception:
                continue
            if not (mx > mn):
                continue
            span = mx - mn
            # 过滤掉明显不是「可调量」的 0/1 旗标
            if span <= 1.0 and mx <= 2.0 and str(p.get("type", "")).upper().startswith(("U8", "I8", "U16", "I16")):
                continue
            used.add(n)
            sliders.append({
                "name": n, "cn": _zh(n, label), "type": p.get("type"),
                "min": mn, "max": mx, "def": p.get("def"),
                "table": p.get("table"), "index": p.get("index"),
                "group": "数值调节", "note": p.get("cat") and _cat_cn(p.get("cat")) or "",
                "cat": p.get("cat"), "cat_cn": _cat_cn(p.get("cat")),
                "src": "params.json（范围取参数表 min/max）",
                "step": _step(mn, mx, p.get("type")),
            })
            break
    # 每个中文名只留一个
    uniq, seen_cn = [], set()
    for it in sliders:
        if it["cn"] in seen_cn:
            continue
        seen_cn.add(it["cn"])
        uniq.append(it)
    sliders = [s for s in uniq if s["name"]]

    groups = []
    for it in switches + sliders:
        g = it.get("group") or "其他开关"
        if g not in groups:
            groups.append(g)
    groups.sort(key=lambda g: (GROUP_ORDER.index(g) if g in GROUP_ORDER else 99, g))

    return {
        "switches": switches,
        "sliders": sliders,
        "groups": groups,
        "dropped": dropped,
        "model": FP._active.get("model", ""),
        "catalog": FP._active.get("catalog", ""),
        "model_exact": FP._active.get("exact", False),
        "model_why": FP._active.get("why", ""),
        "meta": {
            "switches": len(switches),
            "sliders": len(sliders),
            "dropped": len(dropped),
            "from_extras": bool(FX is not None),
            "zh_names": bool(FN is not None),
            "src": "djiparam（MIT）参数表 + known_toggles.tsv + fc_extras/fc_names",
        },
    }


def _step(mn, mx, ptype=None):
    """滑块步长：范围 / 100 太粗（例如 0~80 → 0.8 一格，刹车力度 0.6 会被量化坏）。
    改成 0.01 一格起步，范围大时按 0.05/0.1 递增，最细 0.01、最粗 1。
    整数类型（U8/I8/U16/I16/U32/I32）步长至少 1，避免拖出小数。"""
    span = mx - mn
    if span <= 0:
        return 1
    t = (ptype or "").upper()
    integer = t.startswith(("U8", "I8", "U16", "I16", "U32", "I32", "U64", "I64"))
    for st in (0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1.0):
        if integer and st < 1.0:
            continue
        if span / st <= 2000:
            return st
    return 1.0


def factory_restore():
    """一键恢复出厂参数：把带默认值(def)的开关/滑块写回参数表默认值。

    诚实边界：只恢复参数表里带 def 的项；不重置激活状态、账号、校准数据、
    也不动我们没在页面上暴露的参数。当前值已等于默认值的项直接跳过（不写）。
    """
    c = FP.client()
    if not c.running and not c.start():
        return {"ok": False, "why": c.last_err or "DUML 没连上（先点「连接」）"}

    b = build()
    byname = _byname()
    plan = []
    skipped = []
    for kind in ("switches", "sliders"):
        for it in b[kind]:
            p = byname.get(it["name"]) or {}
            d = p.get("def")
            if d is None:
                skipped.append({"name": it["name"], "why": "参数表没给默认值"})
                continue
            plan.append({"kind": kind, "item": it, "def": d})

    done, failed = [], []
    for row in plan:
        it = row["item"]
        try:
            cur = c.read_param(int(it["table"]), int(it["index"]), it.get("type") or "U16")
        except Exception:
            cur = None
        if cur is not None and float(cur) == float(row["def"]):
            done.append({"name": it["name"], "cn": it["cn"], "value": row["def"], "action": "已是默认值"})
            continue
        r = FP.write(it["table"], it["index"], it.get("type") or "U16", row["def"], name=it["name"])
        if r.get("ok"):
            done.append({"name": it["name"], "cn": it["cn"], "value": row["def"], "action": "已写回默认"})
        else:
            failed.append({"name": it["name"], "cn": it["cn"], "why": r.get("why") or "写入失败"})

    return {
        "ok": not failed,
        "restored": len([d for d in done if d["action"] == "已写回默认"]),
        "already": len([d for d in done if d["action"] == "已是默认值"]),
        "failed": len(failed),
        "skipped": len(skipped),
        "items": done,
        "fails": failed[:10],
        "skips": skipped[:10],
        "msg": "恢复出厂参数：写回 %d 项，%d 项本来就是默认值，%d 项失败，%d 项无默认值跳过"
               % (len([d for d in done if d["action"] == "已写回默认"]),
                  len([d for d in done if d["action"] == "已是默认值"]),
                  len(failed), len(skipped)),
    }
