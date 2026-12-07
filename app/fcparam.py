# -*- coding: utf-8 -*-
"""电脑端飞控调参（PC 侧 DUML 调参）

链路：PC -> adb forward -> 遥控器本机回环 DUML（40007 读 / 40008 注入）-> 无人机飞控

为什么这么做：遥控器上的 DJI Fly 与各种 DUML 工具都是连这两个回环口，飞机只认遥控器
转发出去的 DUML。用 `adb forward tcp:40007 tcp:40007` 把这两个口映射到电脑，
电脑上就能用同一套协议直接读写飞控参数，不必在遥控器上装 App。

安全设计（都是刻意的）：
  * 写之前先 get_info 核对「板子在这个索引上报告的名字」与我们表里的名字，不一致就拒绝写
    （避免不同固件/机型下索引错位，把不相干的参数改掉）。
  * 写入前把原值读出来存到 out/fcparam/orig.json，支持一键还原。
  * 每次写都返回 DUML 状态码，0 才算成功；没有回包就是 -1（不假装成功）。
  * 表 CRC 与条数（0xE0）会读出来显示，机型不匹配时用户能看出来。
"""
import json
import os
import threading
import time

import duml as D
import duml_usb as DU
import engine as E
import fc_models as FM

HERE = os.path.dirname(os.path.abspath(__file__))


def _find_table():
    """打包后 __file__ 落在 _MEIPASS 根，datas 却放在 app/ 下 —— 两个位置都找。"""
    import sys
    cands = [
        os.path.join(HERE, "dji_params.json"),
        os.path.join(HERE, "app", "dji_params.json"),
        os.path.join(HERE, "..", "app", "dji_params.json"),
    ]
    mp = getattr(sys, "_MEIPASS", "")
    if mp:
        cands += [os.path.join(mp, "dji_params.json"), os.path.join(mp, "app", "dji_params.json")]
    for c in cands:
        if os.path.isfile(c):
            return os.path.abspath(c)
    return cands[0]


TABLE_FILE = _find_table()

_lock = threading.Lock()
_client = None
_params = None

# 当前生效的机型表（由 detect_model() 按板子报的 crc/count 选定）
_active = {"model": "", "catalog": "", "crc": 0, "count": 0, "exact": False,
           "why": "", "params": [], "by_name": {}}


def _pick_active(crc=None, count=None):
    """按 (crc, count) 选机型表，缓存到 _active。"""
    global _active
    r = FM.pick(crc=crc, count=count)
    _active = {"model": r["model"].get("name", ""), "catalog": r["catalog"],
               "crc": int(r["model"].get("crc", 0) or 0),
               "count": int(r["model"].get("count", 0) or 0),
               "exact": bool(r.get("exact")), "why": r.get("why", ""),
               "params": r.get("params") or [], "by_name": r.get("by_name") or {}}
    return _active


def model_info():
    """当前机型 + 可选机型清单（给界面显示）。"""
    a = _active
    return {"ok": True, "model": a["model"], "catalog": a["catalog"],
            "crc": "%08x" % (a["crc"] or 0), "count": a["count"],
            "exact": a["exact"], "why": a["why"],
            "params": len(a["params"]) or 0,
            "detected": FM.detected(),
            "models": FM.models()}



# 参数分类中文名（djiparam 的分类名是俄文，这里对照成中文，界面全中文）
CAT_CN = {
    "IMU, компас, калибровка": "IMU / 罗盘 / 校准",
    "Стабилизация и фильтры": "增稳与滤波",
    "Режимы и управляемость": "飞行模式与操控",
    "Прочие внутренние": "其他内部参数",
    "Навигация и GNSS": "导航与 GNSS",
    "Геометрия датчиков (модель)": "传感器几何（模型）",
    "Калибровка экземпляра / bias": "单体校准 / 零偏",
    "RTH, взлёт, посадка, failsafe": "返航 / 起降 / 失控保护",
    "Ограничения полёта и регуляторные": "飞行限制与法规",
    "Обход препятствий и vision": "避障与视觉",
    "RC, радио, свет, интерфейсы": "遥控 / 射频 / 灯 / 接口",
    "Моторы, ESC, силовая": "电机 / 电调 / 动力",
    "Батарея и питание": "电池与供电",
    "Диагностика и симулятор": "诊断与仿真",
}


def cat_cn(c):
    return CAT_CN.get(c, c)


def _load_table():
    """当前生效的机型参数表（detect_model() 选过之后就是该机型的那张）。"""
    global _params
    if _active["params"]:
        return _active["params"]
    if _params is None:
        try:
            d = json.load(open(TABLE_FILE, encoding="utf-8"))
            _params = d.get("params", [])
        except Exception:
            _params = []
    return _params


def table_meta():
    a = _active
    if a["params"]:
        return {"version": FM._load_catalog(a["catalog"]).get("version", "") if
                FM._load_catalog(a["catalog"]) else "",
                "count": len(a["params"]), "src": a["catalog"],
                "model": a["model"], "exact": a["exact"]}
    try:
        d = json.load(open(TABLE_FILE, encoding="utf-8"))
        return {"version": d.get("version"), "count": len(d.get("params", [])),
                "src": d.get("src", ""), "model": "", "exact": False}
    except Exception as e:
        return {"version": "", "count": 0, "src": "参数表读取失败：%s" % e,
                "model": "", "exact": False}


def detect_model():
    """读板子的表属性（0xE0）→ 选出对应机型的参数表。

    这是「显示未识别到飞机」的核心修复：板子报的 crc/count 唯一确定机型，
    之前我们一直用 Lito X1 的表，index 全错位。
    """
    c = client()
    if not c.running and not c.start():
        return {"ok": False, "why": c.last_err or "DUML 没连上（先点「连接」）"}
    time.sleep(0.3)
    ti = c.table_info(0)
    if not ti:
        return {"ok": False, "why": "飞机没回表属性（0xE0）——飞机没连上遥控器、"
                                     "或 DJI Fly 正占用 DUML 通道。"}
    FM.remember(ti.get("crc"), ti.get("count"))
    a = _pick_active(ti.get("crc"), ti.get("count"))
    return {"ok": True, "crc": "%08x" % (ti.get("crc") or 0), "count": ti.get("count"),
            "model": a["model"], "catalog": a["catalog"], "exact": a["exact"],
            "why": a["why"], "params": len(a["params"])}


def ensure_forward():
    """把遥控器的 40007/40008 转发到电脑（没设备就如实返回）"""
    if not E.is_connected():
        return {"ok": False, "why": "遥控器没连上（USB 连好并在遥控器上允许调试）"}
    out = []
    for p in (D.PORT_READ, D.PORT_INJECT):
        try:
            r = E.adb("forward", "tcp:%d" % p, "tcp:%d" % p, timeout=30)
            txt = (getattr(r, "out", "") or "").strip()[:80]
            if txt:
                out.append("tcp:%d %s" % (p, txt))
        except Exception as e:
            return {"ok": False, "why": "adb forward tcp:%d 失败：%s" % (p, e)}
    return {"ok": True, "msg": " / ".join(out)}


def drop_forward():
    for p in (D.PORT_READ, D.PORT_INJECT):
        try:
            E.adb("forward", "--remove", "tcp:%d" % p, timeout=20)
        except Exception:
            pass
    return {"ok": True}


_mode = "rc"          # rc = 经遥控器回环口；usb = 直连飞机串口


def mode():
    return _mode


def ports():
    """列出电脑上的串口，标注哪些是 DJI（VID 2CA3）"""
    try:
        ps = DU.list_ports()
        return {"ok": True, "items": ps, "dji": [p["port"] for p in ps if p.get("dji")]}
    except Exception as e:
        return {"ok": False, "why": "枚举串口失败：%s" % e}


def connect_usb(port=None, baud=115200):
    """直连飞机：打开串口并握手（读一次表属性）。不经过遥控器。"""
    global _client, _mode
    with _lock:
        if _client is not None:
            try:
                _client.stop()
            except Exception:
                pass
        if not port:
            try:
                dji_ports = [q for q in DU.list_ports() if q.get("dji")]
            except Exception:
                dji_ports = []
            if not dji_ports:
                return {"ok": False, "mode": "usb",
                        "why": "没有检测到 DJI 飞机串口（VID 2CA3）。请把飞机用 USB 线直接插到"
                               "电脑上（不要插遥控器），确认 DJI 驱动已装，再点「扫描串口」。"}
            port = dji_ports[0]["port"]
        c = DU.DumlUsb(port=port, baud=int(baud or 115200))
        if not c.open():
            return {"ok": False, "why": c.last_err or "打不开串口"}
        _client = c
        _mode = "usb"
    c = client()
    if not c.start():
        return {"ok": False, "why": c.last_err or "串口已打开但读取线程没起来"}
    import time as _t
    _t.sleep(0.5)
    ti = c.table_info(0)
    st = c.status()
    if not ti:
        return {"ok": False, "mode": "usb", "port": st.get("port"),
                "why": "串口 %s 已打开，但飞机没回表属性（0xE0）。可能：飞机没开机 / "
                       "该 USB 口不开放 DUML / DJI Assistant 2 正占用串口 / 需要先在飞机上"
                       "进入调参模式。" % st.get("port"),
                "status": st}
    return {"ok": True, "mode": "usb", "port": st.get("port"), "table0": ti, "status": st,
            "msg": "已直连飞机 %s · 表 CRC=%s · 条数=%s" % (st.get("port"), ti[0], ti[1])}


def connect_rc():
    """回到「经遥控器」的传输"""
    global _client, _mode
    with _lock:
        if _client is not None:
            try:
                _client.stop()
            except Exception:
                pass
        _client = None
        _mode = "rc"
    return {"ok": True, "mode": "rc"}


def client():
    global _client
    with _lock:
        if _client is None:
            _client = DU.DumlUsb() if _mode == "usb" else D.Duml()
        return _client


def disconnect():
    global _client
    with _lock:
        if _client is not None:
            _client.stop()
            _client = None
    drop_forward()
    return {"ok": True}


def status():
    """当前链路状态。

    link: "usb" = USB 直连飞机（纯电脑链路）；"rc" = 经遥控器 DUML 回环口；
    "none" = 没连上。usb 模式下**不需要遥控器**，adb 连没连都无所谓。
    """
    c = client()
    try:
        rc_connected = bool(E.is_connected())
    except Exception:
        rc_connected = False
    link = "none"
    if _mode == "usb":
        if c.running and getattr(c, "port", None):
            link = "usb"
    else:
        if c.running and rc_connected:
            link = "rc"
    r = {"ok": True, "mode": _mode, "link": link, "running": c.running,
         "connected": link != "none", "rc_connected": rc_connected,
         "table": table_meta(), "codes": [], "serial": "", "err": c.last_err,
         "model": _active["model"], "catalog": _active["catalog"],
         "model_exact": _active["exact"], "model_why": _active["why"]}
    if c.running:
        st = c.status()
        r["replies"] = st["replies"]
        if st.get("port"):
            r["port"] = st["port"]
    return r


def auto_connect(port=None, baud=115200):
    """一键连接：优先 USB 直连飞机（纯电脑，不依赖遥控器）；失败再回退经遥控器回环口。

    诚实边界：USB 直连失败时会把两种尝试的结果都如实报出来，不假装成功。
    """
    tried = []
    r = connect_usb(port, baud)
    tried.append({"mode": "usb", "ok": bool(r.get("ok")), "why": r.get("why", "")})
    if r.get("ok"):
        return {"ok": True, "link": "usb", "mode": "usb", "port": r.get("port"),
                "msg": r.get("msg") or "已直连飞机", "tried": tried}
    usb_why = r.get("why") or "未知原因"
    try:
        rc_present = bool(E.is_connected())
    except Exception:
        rc_present = False
    if rc_present:
        r2 = probe()
        tried.append({"mode": "rc", "ok": bool(r2.get("ok")), "why": r2.get("why", "")})
        if r2.get("ok"):
            return {"ok": True, "link": "rc", "mode": "rc",
                    "model": r2.get("model"), "catalog": r2.get("catalog"),
                    "msg": r2.get("msg") or "已回退到「经遥控器」链路", "tried": tried}
        pf = r2.get("preflight") or {}
        return {"ok": False, "preflight": pf,
                "why": "USB 直连飞机失败：%s；经遥控器也没成：%s"
                       % (usb_why, r2.get("why") or "未知原因"), "tried": tried}
    return {"ok": False,
            "why": "没连上飞机。USB 直连失败：%s。当前没插遥控器，也没有别的可用链路。"
                   % usb_why, "tried": tried}


def probe():
    """连上并读一次表属性，验证链路真的通；顺便按 crc/count 选出机型表。"""
    f = ensure_forward()
    if not f.get("ok"):
        return f
    c = client()
    if not c.start():
        return {"ok": False, "why": c.last_err or "DUML 连接失败"}
    time.sleep(0.4)
    ti = c.table_info(0)
    if not ti:
        return {"ok": False, "running": True, "preflight": preflight(),
                "why": "端口连上了但没读到表属性（0xE0 没有回包）。"
                       "常见原因：遥控器没连无人机 / DJI Fly 正占用 DUML / 飞机未开机对频。"}
    FM.remember(ti.get("crc"), ti.get("count"))
    a = _pick_active(ti.get("crc"), ti.get("count"))
    return {"ok": True, "running": True, "table0": ti, "meta": table_meta(),
            "model": a["model"], "catalog": a["catalog"], "exact": a["exact"],
            "why": a["why"], "params": len(a["params"]),
            "msg": "已连上飞控：机型 %s（表 %s，%d 条参数）"
                   % (a["model"], a["catalog"], len(a["params"]))}


def preflight():
    """调参前的环境体检：把已知的「会挡住调参」的因素查出来并如实说明。

    已知三个常见挡路点（都是实测出来的，不是猜）：
      1. com.rc2.etx（EdgeTX）占着 40007 读口 → 读回来的包不完整
      2. DJI Fly（dji.go.v5）没开 → 飞控没有会话，0xE0 不回包
      3. 飞机没跟遥控器连上 → 40007 只有遥控器自己的遥测，没有飞控
    """
    out = {"ok": True, "items": []}
    try:
        rc = bool(E.is_connected())
    except Exception:
        rc = False
    out["rc_connected"] = rc
    if not rc:
        out["items"].append({"level": "bad", "what": "遥控器",
                             "why": "adb 没连上遥控器（USB 没插好或没允许调试）——"
                                    "经遥控器调参这条路现在走不通"})
    # 设备端进程体检
    procs = {}
    try:
        ps = getattr(E.adb("shell", "ps -A -o NAME", timeout=20), "out", "") or ""
        for ln in ps.splitlines():
            n = ln.strip()
            if n:
                procs[n] = procs.get(n, 0) + 1
    except Exception:
        pass
    fly = "dji.go.v5" in procs
    etx = "com.rc2.etx" in procs
    out["fly_running"] = fly
    out["etx_running"] = etx
    if rc and not fly:
        out["items"].append({"level": "bad", "what": "DJI Fly",
                             "why": "DJI Fly（dji.go.v5）没运行——飞控会话不在，"
                                    "0xE0 不会回包。请在遥控器上打开 DJI Fly 并连上飞机"})
    if rc and etx:
        out["items"].append({"level": "warn", "what": "EdgeTX",
                             "why": "com.rc2.etx（EdgeTX 遥控器界面）正在占用 40007 读口，"
                                    "会让我们读回来的包不完整。调参前请把 EdgeTX 关掉"})
    return out


def categories():
    ps = _load_table()
    seen = {}
    for p in ps:
        c = p.get("cat") or "未分类"
        seen[c] = seen.get(c, 0) + 1
    items = [{"cat": k, "cn": cat_cn(k), "n": v} for k, v in sorted(seen.items(), key=lambda x: -x[1])]
    return {"ok": True, "items": items, "total": len(ps), "meta": table_meta()}


def search(kw="", cat="", limit=400):
    ps = _load_table()
    kw = (kw or "").strip().lower()
    out = []
    for p in ps:
        if cat and (p.get("cat") or "") != cat:
            continue
        if kw and kw not in (p.get("name") or "").lower():
            continue
        out.append({"name": p.get("name"), "table": p.get("table"), "index": p.get("index"),
                    "type": p.get("type"), "min": p.get("min"), "max": p.get("max"),
                    "def": p.get("def"), "cat": p.get("cat"), "cat_cn": cat_cn(p.get("cat")),
                    "fav": p.get("fav")})
        if len(out) >= limit:
            break
    return {"ok": True, "items": out, "total": len(out), "truncated": len(out) >= limit}


def read(table, index, ptype="U16"):
    c = client()
    if not c.running and not c.start():
        return {"ok": False, "why": c.last_err or "DUML 没连上（先点「连接」）"}
    v = c.read_param(int(table), int(index), ptype)
    if v is None:
        return {"ok": False, "why": "没读到值（没有回包或状态码非 0）"}
    return {"ok": True, "value": v, "type": ptype}


def read_batch(items, limit=40):
    """按前端给的 [{table,index,type,name}] 顺序读，带节流（每个约 20~60ms）"""
    c = client()
    if not c.running and not c.start():
        return {"ok": False, "why": c.last_err or "DUML 没连上（先点「连接」）"}
    out = []
    for it in list(items)[:limit]:
        v = c.read_param(int(it.get("table", 0)), int(it.get("index", 0)), it.get("type", "U16"))
        out.append({"name": it.get("name"), "table": it.get("table"), "index": it.get("index"),
                    "type": it.get("type"), "value": v, "ok": v is not None})
        time.sleep(0.02)
    return {"ok": True, "items": out}


def _orig_path():
    E.ensure_out()
    d = os.path.join(E.OUT, "fcparam")
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, "orig.json")


def _norm_name(s):
    """板子回报的名字是「短名|全名」格式，比对时只取 | 前面的短名。"""
    if not s:
        return ""
    s = str(s).strip()
    if "|" in s:
        s = s.split("|", 1)[0]
    return s.strip().lower()


def write(table, index, ptype, value, name=""):
    c = client()
    if not c.running and not c.start():
        return {"ok": False, "why": c.last_err or "DUML 没连上（先点「连接」）"}
    table, index = int(table), int(index)
    # 1) 名字核对：板子报的名字和我们表里的不一致就拒绝（空名/无回包不算不一致，但会记下来）
    on_board = c.get_info_name(table, index)
    warn = ""
    if on_board is None:
        warn = "该索引没有回 get_info（板子可能不支持按名核对），已按表内信息写入"
    elif on_board and name and _norm_name(on_board) != _norm_name(name):
        return {"ok": False, "why": "名字不一致：板子在索引 %d 上报的是「%s」，而表里是「%s」——"
                                    "为避免改错参数，本次写入已拒绝。" % (index, on_board, name)}
    # 2) 存原值
    old = c.read_param(table, index, ptype)
    try:
        p = _orig_path()
        rec = json.load(open(p, encoding="utf-8")) if os.path.isfile(p) else {}
    except Exception:
        rec = {}
    rec["%d:%d" % (table, index)] = {"table": table, "index": index, "type": ptype,
                                     "name": name, "orig": old, "at": time.strftime("%Y-%m-%d %H:%M:%S")}
    try:
        json.dump(rec, open(_orig_path(), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    except Exception:
        pass
    # 3) 写
    st = c.write_param(table, index, ptype, value)
    if st == -1:
        return {"ok": False, "why": "写入没有回包（DUML 超时）——值可能没生效，请重新读取确认。"}
    if st != 0:
        return {"ok": False, "why": "飞控拒绝：DUML 状态码 %d" % st}
    back = c.read_param(table, index, ptype)
    return {"ok": True, "status": st, "orig": old, "readback": back, "warn": warn,
            "msg": "已写入（原值 %s → 现在 %s）" % (old, back)}


def restore():
    try:
        p = _orig_path()
        if not os.path.isfile(p):
            return {"ok": False, "why": "还没有写过参数，没有可还原的记录"}
        rec = json.load(open(p, encoding="utf-8"))
    except Exception as e:
        return {"ok": False, "why": "读还原记录失败：%s" % e}
    c = client()
    if not c.running and not c.start():
        return {"ok": False, "why": c.last_err or "DUML 没连上"}
    done, fail = [], []
    for k, v in rec.items():
        if v.get("orig") is None:
            fail.append(k + "（没有原值）")
            continue
        st = c.write_param(v["table"], v["index"], v["type"], v["orig"])
        (done if st == 0 else fail).append(k)
    return {"ok": True, "restored": done, "failed": fail,
            "msg": "已还原 %d 项，失败 %d 项" % (len(done), len(fail))}
