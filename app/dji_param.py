# -*- coding: utf-8 -*-
"""无人机调参（内置 DjiParam 遥控器端 App）

背景（实测）：
  飞控参数读写在「遥控器本体」上做最稳——App 直接连遥控器本地的 DUML 回环端口
  （40007/40008）跟无人机通信，不依赖 PC 侧协议栈。所以这里不去逆向实现 DUML，
  而是把成熟的开源 App（lmdegreeds/djiparam，MIT 风格的第三方开源项目）打进
  安装包，做成「一键装到遥控器 + 一键打开」的入口，并在 PC 端把参数表规模、
  风险说明如实列出来。

诚实边界：
  1) 这是第三方开源工具，不是大疆官方；读写飞控参数有风险（可能触发限飞、
     自检失败、甚至影响保修），程序里不隐藏这条。
  2) 必须遥控器连着无人机、App 才读得到参数；PC 端只负责装和启动。
  3) 参数表来自 App 自带 assets，机型对不上时 App 会走通用表。
"""
import hashlib
import io
import json
import os
import sys
import zipfile

import engine as E

PKG = "com.djiparam"
ACT = "com.djiparam/.MainActivity"


def _base():
    return getattr(sys, "_MEIPASS", os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))


def apk_path():
    p = os.path.join(_base(), "tools", "dji", "DjiParam-v0.16.apk")
    if os.path.isfile(p):
        return p
    alt = os.path.join(_base(), "tools", "dji", "djiparam.apk")
    return alt if os.path.isfile(alt) else ""


def _models_from_apk(path):
    """从 APK 的 assets 里数出各机型参数条数（只读，不解压到磁盘）"""
    out = {}
    try:
        with zipfile.ZipFile(path) as z:
            for n in z.namelist():
                if not (n.startswith("assets/params") and n.endswith(".json")):
                    continue
                key = n.split("/")[-1].replace("params_", "").replace(".json", "")
                key = "通用" if key == "params" else key
                try:
                    d = json.loads(z.read(n).decode("utf-8", "replace"))
                except Exception:
                    continue
                cnt = None
                if isinstance(d, dict):
                    for k in ("params", "parameters", "items", "data"):
                        if isinstance(d.get(k), (list, dict)):
                            cnt = len(d[k])
                            break
                    if cnt is None:
                        cnt = len(d)
                elif isinstance(d, list):
                    cnt = len(d)
                if cnt:
                    out[key] = cnt
    except Exception as e:
        return {"_err": str(e)}
    return out


def info():
    p = apk_path()
    if not p:
        return {"ok": False, "why": "安装包里没有找到 DjiParam.apk（打包时漏了 tools/dji）"}
    h = hashlib.sha256()
    with open(p, "rb") as f:
        while True:
            b = f.read(1 << 20)
            if not b:
                break
            h.update(b)
    return {"ok": True, "apk": os.path.basename(p), "size": os.path.getsize(p),
            "sha256": h.hexdigest().upper(), "pkg": PKG,
            "models": _models_from_apk(p)}


def status():
    r = {"ok": True, "installed": False, "ver": "", "apk": "", "connected": E.is_connected()}
    p = apk_path()
    if p:
        r["apk"] = os.path.basename(p)
        r["apk_size"] = os.path.getsize(p)
    if not r["connected"]:
        r["why"] = "遥控器没连上（USB 连好并在遥控器上允许调试）"
        return r
    try:
        pm = E.adb_shell("pm path %s" % PKG, timeout=20).strip()
    except Exception as e:
        r["why"] = "查询失败：%s" % e
        return r
    r["installed"] = "package:" in pm
    if r["installed"]:
        try:
            d = E.adb_shell("dumpsys package %s" % PKG, timeout=25)
            for line in d.splitlines():
                line = line.strip()
                if line.startswith("versionName="):
                    r["ver"] = line.split("=", 1)[1]
                    break
        except Exception:
            pass
    return r


def install():
    p = apk_path()
    if not p:
        return {"ok": False, "why": "安装包里没有 DjiParam.apk"}
    if not E.is_connected():
        return {"ok": False, "why": "遥控器没连上"}
    try:
        out = E.adb("install", "-r", "--no-incremental", "--abi", "arm64-v8a", p, timeout=300)
    except Exception as e:
        return {"ok": False, "why": "安装失败：%s" % e}
    low = (out or "").lower()
    if "success" in low:
        return {"ok": True, "msg": "已装到遥控器：%s" % PKG}
    if "already exists" in low or "update" in low:
        return {"ok": True, "msg": "已更新：%s" % PKG}
    return {"ok": False, "why": (out or "安装失败").strip()[:400]}


def launch():
    if not E.is_connected():
        return {"ok": False, "why": "遥控器没连上"}
    st = status()
    if not st.get("installed"):
        return {"ok": False, "why": "还没装，先点「一键安装」"}
    try:
        out = E.adb_shell("am start -n %s" % ACT, timeout=30)
    except Exception as e:
        return {"ok": False, "why": "启动失败：%s" % e}
    low = (out or "").lower()
    if "error" in low or "exception" in low:
        return {"ok": False, "why": (out or "").strip()[:300]}
    return {"ok": True, "msg": "已在遥控器上打开「无人机调参」"}


def stop():
    if not E.is_connected():
        return {"ok": False, "why": "遥控器没连上"}
    E.adb_shell("am force-stop %s" % PKG, timeout=20)
    return {"ok": True, "msg": "已关闭"}
