# -*- coding: utf-8 -*-
"""遥控器调参 + 固件信息（DJI Assistant 2 里能做的事，做成我们自己的实现）

设计原则：
1. 只做「真的能验证」的功能：参数读写走 Android settings / wm / cmd，全部可回读确认。
2. 不伪造固件能力：DJI 固件是签名包，任何第三方都刷不进去。
   我们只做「读版本 / 读机型 / 打开官方下载页 / 校验本地包 / 记录升级入口」，
   并在界面上把「为什么不能替你刷」写清楚。
3. 所有写操作都带「原值备份」，能一键还原。
"""
import json
import os
import re

import engine as E

STATE_FILE = None  # 延迟初始化，避免 import 时就写盘


def _state_path():
    global STATE_FILE
    if STATE_FILE is None:
        try:
            base = E.OUT
        except Exception:
            base = os.path.expanduser("~")
        d = os.path.join(base, "rctune")
        try:
            os.makedirs(d, exist_ok=True)
        except Exception:
            d = base
        STATE_FILE = os.path.join(d, "orig.json")
    return STATE_FILE


def _load_orig():
    p = _state_path()
    try:
        with open(p, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def _save_orig(d):
    try:
        with open(_state_path(), "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False, indent=2)
    except Exception:
        pass


# key -> (读取命令, 写入模板, 说明, 值域)
ITEMS = {
    "brightness": (
        "settings get system screen_brightness",
        "settings put system screen_brightness %s",
        "屏幕亮度（0-255）",
        (0, 255),
    ),
    "brightness_mode": (
        "settings get system screen_brightness_mode",
        "settings put system screen_brightness_mode %s",
        "亮度模式（0=手动 1=自动）",
        (0, 1),
    ),
    "screen_timeout": (
        "settings get system screen_off_timeout",
        "settings put system screen_off_timeout %s",
        "息屏时间（毫秒，-1=永不）",
        (-1, 1800000),
    ),
    "anim_scale": (
        "settings get global window_animation_scale",
        "settings put global window_animation_scale %s; "
        "settings put global transition_animation_scale %s; "
        "settings put global animator_duration_scale %s",
        "动画缩放（0=关闭 1=正常 0.5=更快）",
        (0, 10),
    ),
    "haptic": (
        "settings get system haptic_feedback_enabled",
        "settings put system haptic_feedback_enabled %s",
        "触摸震动（0/1）",
        (0, 1),
    ),
    "adb_wifi": (
        "settings get global adb_wifi_enabled",
        "settings put global adb_wifi_enabled %s",
        "无线调试开关（0/1）",
        (0, 1),
    ),
    "stay_awake": (
        "settings get global stay_on_while_plugged_in",
        "settings put global stay_on_while_plugged_in %s",
        "充电时不休眠（0/3=USB+AC）",
        (0, 7),
    ),
    "density": ("wm density", "wm density %s", "屏幕密度 DPI", (120, 640)),
    "size": ("wm size", "wm size %s", "分辨率（如 1920x1080）", None),
}


def _get_raw(item):
    r = E.sh(ITEMS[item][0], timeout=20)
    txt = (r.out or "").strip()
    if not txt:
        return None, r
    if item == "anim_scale":
        try:
            return float(txt), r
        except Exception:
            return None, r
    if item in ("density", "size"):
        # "Physical density: 320" / "Physical size: 1920x1080"
        m = re.search(r"(?:Override|Physical)\s+\w+:\s*(\S+)", txt)
        return (m.group(1) if m else txt), r
    try:
        return int(txt), r
    except Exception:
        return txt, r


def status():
    """读全部调参项当前值 + 是否记录过原值。"""
    ok = E.device_serial() is not None
    if not ok:
        return {"ok": False, "why": "没有检测到设备", "items": []}
    orig = _load_orig()
    items = []
    for k in ITEMS:
        cur, r = _get_raw(k)
        items.append({
            "key": k,
            "desc": ITEMS[k][2],
            "value": cur,
            "range": list(ITEMS[k][3]) if ITEMS[k][3] else None,
            "has_orig": k in orig,
            "err": None if r.ok else (r.err or "")[:160],
        })
    return {"ok": True, "items": items}


def set_value(key, value):
    if key not in ITEMS:
        return {"ok": False, "why": "不支持的参数：%s" % key}
    if E.device_serial() is None:
        return {"ok": False, "why": "没有检测到设备"}
    if not E.find_su():
        return {"ok": False, "why": "需要 root（这些参数在系统设置库里，普通权限改不动）"}

    cur, _r = _get_raw(key)
    orig = _load_orig()
    if key not in orig:
        orig[key] = cur
        _save_orig(orig)

    tmpl = ITEMS[key][1]
    n = tmpl.count("%s")
    cmd = tmpl % tuple([value] * n) if n else tmpl
    r1 = E.sh(cmd, timeout=30)
    after, r2 = _get_raw(key)
    ok = bool(r2.ok) and (str(after) == str(value) or str(after).startswith(str(value)))
    return {"ok": ok, "key": key, "before": cur, "after": after,
            "out": (r1.out or r1.err or "")[:300], "why": "" if ok else "写入后回读不一致"}


def restore():
    orig = _load_orig()
    if not orig:
        return {"ok": False, "why": "还没有记录过原值"}
    done = []
    for k, v in list(orig.items()):
        if k not in ITEMS or v is None:
            continue
        tmpl = ITEMS[k][1]
        n = tmpl.count("%s")
        cmd = tmpl % tuple(["%s" % v] * n) if n else tmpl
        E.sh(cmd, timeout=30)
        now, _ = _get_raw(k)
        done.append({"key": k, "want": v, "now": now, "ok": str(now) == str(v)})
    return {"ok": all(d["ok"] for d in done), "restored": done}


# ---------------- 固件信息 ----------------

FW_PROPS = [
    "ro.build.display.id",
    "ro.build.version.incremental",
    "ro.build.version.release",
    "ro.build.version.security_patch",
    "ro.build.fingerprint",
    "ro.product.device",
    "ro.product.model",
    "ro.board.platform",
    "ro.boot.slot_suffix",
    "ro.boot.verifiedbootstate",
    "ro.boot.flash.locked",
]


def _props():
    out = {}
    if E.device_serial() is None:
        return out
    r = E.adb("shell", "; ".join("getprop %s" % p for p in FW_PROPS), timeout=25)
    lines = [x.strip() for x in (r.out or "").splitlines() if x.strip()]
    for p, v in zip(FW_PROPS, lines):
        out[p] = v
    return out


def fw_info():
    """固件/机型信息 + 能否升级的诚实结论。"""
    if E.device_serial() is None:
        return {"ok": False, "why": "没有检测到设备"}
    props = _props()
    model = props.get("ro.product.model", "")
    device = props.get("ro.product.device", "")
    ver = props.get("ro.build.display.id", "") or props.get("ro.build.version.incremental", "")
    return {
        "ok": True,
        "model": model,
        "device": device,
        "platform": props.get("ro.board.platform", ""),
        "android": props.get("ro.build.version.release", ""),
        "firmware": ver,
        "incremental": props.get("ro.build.version.incremental", ""),
        "security_patch": props.get("ro.build.version.security_patch", ""),
        "fingerprint": props.get("ro.build.fingerprint", ""),
        "slot": props.get("ro.boot.slot_suffix", ""),
        "verifiedboot": props.get("ro.boot.verifiedbootstate", ""),
        "flash_locked": props.get("ro.boot.flash.locked", ""),
        "official_page": "https://www.dji.com/cn/downloads/products/%s" % _slug(model),
        "note": ("固件是 DJI 签名的包：可以用官方通道升级，第三方无法签名，所以本工具"
                 "不做「代刷固件」。这里给你看的是当前版本、可下载的官方页面，"
                 "以及本地固件包的校验结果。"),
    }


_SLUG = {
    "DJI RC 2": "dji-rc-2",
    "DJI RC Pro": "dji-rc-pro",
    "DJI RC Pro 2": "dji-rc-pro-2",
    "DJI RC": "dji-rc",
    "DJI RC Plus": "dji-rc-plus",
}


def _slug(model):
    m = (model or "").strip()
    if m in _SLUG:
        return _SLUG[m]
    return re.sub(r"[^a-z0-9]+", "-", m.lower()).strip("-") or "dji-rc-2"


def fw_check_local(path):
    """校验本地固件包：只做只读的头部/大小/哈希校验，不写入设备。"""
    if not path or not os.path.isfile(path):
        return {"ok": False, "why": "文件不存在：%s" % path}
    size = os.path.getsize(path)
    head = b""
    try:
        with open(path, "rb") as f:
            head = f.read(64)
    except Exception as e:
        return {"ok": False, "why": "读不了文件：%s" % e}
    import hashlib
    h = hashlib.sha256()
    try:
        with open(path, "rb") as f:
            for chunk in iter(lambda: f.read(1 << 20), b""):
                h.update(chunk)
    except Exception as e:
        return {"ok": False, "why": "算哈希失败：%s" % e}
    magic = head[:4]
    kind = "未知"
    if magic in (b"ANDROID!",):
        kind = "Android boot 镜像"
    elif magic[:2] == b"PK":
        kind = "zip 压缩包"
    elif magic[:4] == b"\x7fELF":
        kind = "ELF"
    return {
        "ok": True, "path": path, "size": size, "sha256": h.hexdigest(),
        "magic": magic.hex(), "kind": kind,
        "note": "只读校验。要装到遥控器上请走官方升级流程；本工具不会替你写固件。",
    }
