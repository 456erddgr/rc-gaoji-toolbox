# -*- coding: utf-8 -*-
"""fc_models.py —— 多机型飞控参数表：按固件表 CRC/条数自动选型，再按「参数名」解析索引。

为什么需要它（实测，2026-11-03，DJI Mini 4 Pro + DJI RC 2）
----------------------------------------------------------------
飞控参数表的 **index 是每台飞机固件独有的**：同一份开源参数表（djiparam 的
`assets/params_*.json`）里，`forearm_led_ctrl` 在 Lito X1 是 index 23，在
DJI Mini 4 Pro 是 index 1396。我们早期只内置了 Lito X1 一张表（952 条），
所以对着 Mini 4 Pro 读写时 index 全部错位 —— 板子在 index 23 上报的是
`vel_braking_threshold|g_config.control.vel_braking_threshold`，把 LED 当成
刹车阈值去读，轻则读不到、重则改错参数。

板子自己会报「我是谁」：0xE0（GET_TABLE）回包里有 **crc** 和 **count**
两个字段。djiparam 的 `quick_index.json` 就是一张 (crc, count) → 机型表 的
对照表。本模块照搬这套机制：

    crc=0xb9b2b16e count=1433  →  DJI Mini 4 Pro (wa140)  → params_mini4pro.json

实测证据（原始帧，C:\\NewCachePath\\probe_raw.py）：
    GET_INFO 4B idx=1396 → 00 00 00 00 74 05 00 00 ...
        名字（偏移 22）= "forearm_led_ctrl|g_config.misc_cfg.forearm_lamp_ctrl"
        （Mini4Pro 表里 forearm_led_ctrl 正是 1396；LitoX1 是 23 → 错位）

本模块只做数据解析，不做任何写入；读写仍由 fcparam 负责（三重保护不变）。

诚实边界：
  * crc 相同但 count 不同的机型（Lito X1 与 DJI Mini 5 Pro 都是 5f8b2ae1）
    用 count 区分；两者都缺就用 Lito X1 通用表兜底，并在返回值里说清。
  * 表里没有的参数（例如 Mini 4 Pro 表里没有 `fswitch_selection`）
    一律返回 not_found，界面灰掉，**不拿别的机型的 index 凑数**。
  * 表的来源是 djiparam（MIT, lmdegreeds/djiparam），我们只做打包与选型。
"""

import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def _base_dirs():
    """打包后 __file__ 落在 _MEIPASS 根，datas 放在 app/ 下 —— 两个位置都找。"""
    import sys
    out = [os.path.join(HERE, "params"),
           os.path.join(HERE, "app", "params"),
           os.path.join(HERE, "..", "app", "params")]
    mp = getattr(sys, "_MEIPASS", "")
    if mp:
        out += [os.path.join(mp, "app", "params"), os.path.join(mp, "params")]
    return out


def _find(name):
    for d in _base_dirs():
        p = os.path.join(d, name)
        if os.path.isfile(p):
            return p
    return ""


# --------------------------------------------------------------- 机型清单
# 与 djiparam assets/quick_index.json 一致（crc 十六进制、count 条数）。
MODELS = [
    {"name": "Lito X1", "crc": 0x5F8B2AE1, "count": 1593, "catalog": "params.json",
     "codenames": ["wa151"]},
    {"name": "DJI Neo", "crc": 0xFE12E1CE, "count": 1477, "catalog": "params_neo.json",
     "codenames": ["wa521"]},
    {"name": "DJI Neo 2", "crc": 0x2AE1A5AD, "count": 1571, "catalog": "params_neo2.json",
     "codenames": ["wa020"]},
    {"name": "DJI Flip", "crc": 0x3C662A43, "count": 1481, "catalog": "params_flip.json",
     "codenames": ["wa141"]},
    {"name": "DJI Avata 360", "crc": 0x430BD5B7, "count": 1561, "catalog": "params_avata360.json",
     "codenames": ["wa530"]},
    {"name": "DJI Mini 4 Pro", "crc": 0xB9B2B16E, "count": 1433, "catalog": "params_mini4pro.json",
     "codenames": ["wa140"]},
    {"name": "DJI Air 3", "crc": 0, "count": 1463, "catalog": "params_air3.json",
     "codenames": ["wm233"]},
    {"name": "DJI Air 3S", "crc": 0, "count": 1513, "catalog": "params_air3s.json",
     "codenames": ["wa234"]},
    {"name": "DJI Mini 3 Pro", "crc": 0, "count": 1220, "catalog": "params_mini3pro.json",
     "codenames": ["wm162"]},
    {"name": "DJI Mini 5 Pro", "crc": 0x5F8B2AE1, "count": 1557, "catalog": "params_mini5pro.json",
     "codenames": ["wa150"]},
    {"name": "DJI Air 2S", "crc": 0, "count": 1375, "catalog": "params_air2s.json",
     "codenames": ["wm232"]},
    {"name": "DJI Mavic 3", "crc": 0, "count": 1311, "catalog": "params_mavic3.json",
     "codenames": ["wm260"]},
    {"name": "DJI Mavic 3 Pro", "crc": 0, "count": 1415, "catalog": "params_mavic3pro.json",
     "codenames": ["wm261"]},
    {"name": "DJI Mavic 4", "crc": 0xDDB5B586, "count": 1550, "catalog": "params_mavic4.json",
     "codenames": ["wa341"]},
]

FALLBACK = {"name": "Lito X1（通用表）", "crc": 0x5F8B2AE1, "count": 1593,
            "catalog": "params.json", "codenames": ["wa151"]}

_cache = {}          # catalog -> {"params": [...], "by_name": {...}}
_models_cache = None
_detected = None     # 最近一次从板子读到的 (crc, count)


def _load_models():
    """优先读 djiparam 的 quick_index.json（权威），读不到就用内置 MODELS。"""
    global _models_cache
    if _models_cache is not None:
        return _models_cache
    p = _find("_models.json")
    if p:
        try:
            d = json.load(open(p, encoding="utf-8"))
            out = []
            for m in d.get("models", []):
                try:
                    crc = int(str(m.get("crc", "0")), 16)
                except Exception:
                    crc = 0
                out.append({"name": m.get("name", ""), "crc": crc,
                            "count": int(m.get("count", 0) or 0),
                            "catalog": m.get("catalog", "params.json"),
                            "codenames": m.get("codenames", []) or []})
            if out:
                _models_cache = out
                return _models_cache
        except Exception:
            pass
    _models_cache = list(MODELS)
    return _models_cache


def _load_catalog(catalog):
    if catalog in _cache:
        return _cache[catalog]
    p = _find(catalog)
    if not p:
        _cache[catalog] = None
        return None
    try:
        d = json.load(open(p, encoding="utf-8"))
        ps = d.get("params", [])
    except Exception:
        _cache[catalog] = None
        return None
    by = {}
    for it in ps:
        n = it.get("name") or ""
        if n and n not in by:
            by[n] = it
    ent = {"params": ps, "by_name": by, "version": d.get("version", ""),
           "path": p, "count": len(ps)}
    _cache[catalog] = ent
    return ent


def models():
    """可用机型清单（供界面显示）。"""
    out = []
    for m in _load_models():
        cat = _load_catalog(m["catalog"])
        out.append({"name": m["name"], "crc": "%08x" % m["crc"], "count": m["count"],
                    "catalog": m["catalog"], "codenames": m["codenames"],
                    "params": len(cat["params"]) if cat else 0,
                    "available": bool(cat)})
    return out


def remember(crc=None, count=None):
    """记住板子报的 (crc, count)，供 pick() 在没连上时也能用上次的表。"""
    global _detected
    if crc or count:
        _detected = {"crc": int(crc or 0), "count": int(count or 0)}
    return _detected


def detected():
    return dict(_detected) if _detected else None


def pick(crc=None, count=None):
    """按板子报的 (crc, count) 选机型表。

    返回 {"model": {...}, "catalog": "params_xxx.json", "params": [...],
          "by_name": {...}, "exact": bool, "why": str}
    exact=False 表示没精确命中，用了兜底表（界面必须如实说明）。
    """
    if crc is None and count is None and _detected:
        crc = _detected.get("crc")
        count = _detected.get("count")
    ms = _load_models()
    cand = None
    if crc:
        hits = [m for m in ms if m["crc"] and m["crc"] == (crc & 0xFFFFFFFF)]
        if len(hits) == 1:
            cand = hits[0]
        elif len(hits) > 1 and count:
            for m in hits:
                if m["count"] == count:
                    cand = m
                    break
            if cand is None:
                cand = hits[0]
        elif len(hits) > 1:
            cand = hits[0]
    if cand is None and count:
        hits = [m for m in ms if m["count"] == count]
        if len(hits) == 1:
            cand = hits[0]
    why = ""
    if cand is None:
        cand = FALLBACK
        why = "板子的 (crc=%s, count=%s) 没在已知机型表里命中，先用通用表（Lito X1）；" \
              "该表的 index 不保证对得上，只读没问题，写入前会逐条核对板子回报的名字。" % (
                  ("%08x" % crc) if crc else "?", count or "?")
    cat = _load_catalog(cand["catalog"])
    if cat is None:
        cat = _load_catalog(FALLBACK["catalog"])
        cand = dict(cand)
        cand["catalog"] = FALLBACK["catalog"]
        why = (why + " ") if why else ""
        why += "该机型的表文件没打包，退回通用表。"
    return {"model": cand, "catalog": cand["catalog"], "params": cat["params"],
            "by_name": cat["by_name"], "version": cat.get("version", ""),
            "exact": not why, "why": why}


def resolve(name, catalog="", by_name=None):
    """按参数名解析 index/type/min/max/def。

    返回 {"ok":True, "name":..., "table":..., "index":..., "type":..., "min":..., "max":...,
           "def":..., "cat":...}
    或 {"ok":False, "why":"本机型参数表里没有 <name>"}（不猜、不借用别的机型索引）
    """
    if by_name is None:
        by_name = {}
        if catalog:
            ent = _load_catalog(catalog)
            if ent:
                by_name = ent["by_name"]
        if not by_name:
            ent = _load_catalog(FALLBACK["catalog"])
            by_name = ent["by_name"] if ent else {}
    it = by_name.get(name)
    if not it:
        return {"ok": False, "why": "本机型参数表里没有「%s」这个参数（不同机型的参数集合不一样）" % name}
    return {"ok": True, "name": name, "table": it.get("table", 0), "index": it.get("index"),
            "type": it.get("type"), "min": it.get("min"), "max": it.get("max"),
            "def": it.get("def"), "cat": it.get("cat"), "fav": it.get("fav"),
            "full": it.get("full", "")}


def resolve_many(names, catalog="", by_name=None):
    """批量解析，返回 {name: result}。"""
    out = {}
    for n in names:
        out[n] = resolve(n, catalog=catalog, by_name=by_name)
    return out
