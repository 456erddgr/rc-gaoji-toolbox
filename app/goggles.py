# -*- coding: utf-8 -*-
"""
RC 搞机工具箱 - 眼镜投屏（把电脑画面送进 DJI 飞行眼镜）

DJI 的眼镜没有 HDMI 输入，所以正常情况没法当显示器用。现在有两个免费开源
的软件把这条路打通了，原理都是「USB 有线 + 硬件编码 H.264 + 眼镜端解码」：

  * Shramko Goggles Link（AGPL-3.0）
      Goggles 3 走 USB-debug root，在眼镜里跑一个接收端，电脑端用 NVENC/AMF/QSV
      编码推流，1080p 大约 100 帧；眼镜的头部姿态按 100Hz 送进 opentrack
      （UDP 4242），所以能戴着眼镜转头飞模拟器。
      Integra 从 1.6.1 起支持（走眼镜自带的 DJI Virtual Flight 界面，没有头部追踪）；
      Goggles 2 还是实验性（同样走 Virtual Flight，需要先在眼镜上打开那个界面）。

  * Goggles Bridge（GPL-3.0）
      Goggles 2（E3T ZV900）和 Integra（E3T ZV901）专用，保持原厂固件，
      在 Virtual Flight 模式下显示。需要 DJI Assistant 2 装的 USB 驱动和 FFmpeg。

这个模块只做三件事：认出插上来的眼镜是哪一个、看看电脑上装没装对应工具、
把官方的下载页和本机已装程序打开。不改眼镜、不碰固件。
"""
import os
import re
import subprocess
import sys
import threading
import time

# DJI 的 USB VID。飞机、遥控器、眼镜都是这家，靠产品名再筛一遍。
DJI_VID = "2CA3"

# 随工具箱一起发布的内置安装包目录（payload_build/goggles）
_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCAL_DIR = os.path.join(_ROOT, "payload_build", "goggles")
VISOR_URL = "https://visor.dji-fpv.com/"

# 认型号用的关键字（USB 产品名 / 型号串里常见的那几段）
MODEL_HINTS = [
    ("goggles3", ["GOGGLES 3", "GOGGLES3", "ZV903", "E3T ZV903", "GL3"]),
    ("goggles2", ["GOGGLES 2", "GOGGLES2", "ZV900", "E3T ZV900"]),
    ("integra",  ["INTEGRA", "ZV901", "E3T ZV901"]),
    ("n3",       ["GOGGLES N3", "ZV90", "N3"]),
]

TOOLS = {
    "shramko": {
        "name": "Shramko Goggles Link",
        "license": "AGPL-3.0",
        "supports": ["goggles3", "integra", "goggles2"],
        "url": "https://drony-bydgoszcz.flyreelstudio.eu/en/dji-goggles/",
        "repo": "https://github.com/AndriiShramko/shramko-goggles-link",
        "exe_names": ["ShramkoGogglesLink", "shramko_goggles_link", "Shramko Goggles Link"],
        "bundle_names": ["shramkogoggleslink", "shramko"],
        "note": "Goggles 3 已验证；1080p 约 100 帧；头部追踪走 opentrack UDP 4242",
    },
    "bridge": {
        "name": "Goggles Bridge",
        "license": "GPL-3.0",
        "supports": ["goggles2", "integra"],
        "url": "https://github.com/Ammaar-Alam/goggles-bridge/releases/latest",
        "repo": "https://github.com/Ammaar-Alam/goggles-bridge",
        "exe_names": ["GogglesBridge", "Goggles Bridge", "goggles_bridge"],
        "bundle_names": ["gogglesbridge", "goggles-bridge"],
        "note": "Goggles 2 / Integra；需要 DJI Assistant 2 的 USB 驱动和 FFmpeg",
    },
}

SEARCH_DIRS = [
    os.environ.get("LOCALAPPDATA", ""),
    os.environ.get("PROGRAMFILES", ""),
    os.environ.get("PROGRAMFILES(X86)", ""),
    os.environ.get("USERPROFILE", ""),
    os.path.join(os.environ.get("USERPROFILE", ""), "Downloads"),
    os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs"),
]


# ---------------------------------------------------------------- USB 枚举

def _run_ps(script, timeout=25):
    """跑一段 PowerShell，强制 UTF-8 输出，避免中文系统下 GBK 乱码"""
    if sys.platform != "win32":
        return ""
    cmd = [
        "powershell", "-NoProfile", "-NonInteractive", "-Command",
        "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; " + script,
    ]
    try:
        r = subprocess.run(cmd, capture_output=True, timeout=timeout,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except Exception:
        return ""
    out = r.stdout or b""
    for enc in ("utf-8", "gbk", "latin-1"):
        try:
            return out.decode(enc)
        except Exception:
            continue
    return out.decode("utf-8", "replace")


def _usb_devices():
    """列出所有 USB 设备里的 DJI 条目：[(name, device_id, status), ...]"""
    ps = (
        "Get-CimInstance Win32_PnPEntity -ErrorAction SilentlyContinue | "
        "Where-Object { $_.DeviceID -like '*VID_%s*' -or $_.Name -match 'Goggles|DJI' } | "
        "ForEach-Object { ($_.Name, $_.DeviceID, $_.Status) -join \"`t\" }" % DJI_VID
    )
    text = _run_ps(ps)
    rows = []
    for line in text.splitlines():
        line = line.strip()
        if not line or "\t" not in line:
            continue
        parts = line.split("\t")
        if len(parts) < 2:
            continue
        rows.append((parts[0], parts[1], parts[2] if len(parts) > 2 else ""))
    return rows


def _guess_model(name, device_id=""):
    blob = (name + " " + device_id).upper()
    for key, hints in MODEL_HINTS:
        for h in hints:
            if h.upper() in blob:
                return key
    # VID 对上了但型号认不出：当成未知眼镜
    if DJI_VID.upper() in blob:
        return "unknown"
    return ""


def detect():
    """返回 {'found': bool, 'items': [...], 'model': 'goggles3'|..., 'raw': [...]}"""
    rows = _usb_devices()
    items = []
    best = ""
    for name, devid, status in rows:
        model = _guess_model(name, devid)
        # 只保留像是眼镜的条目（VID 命中但明显是飞机/遥控器的跳过）
        if not model:
            continue
        low = name.lower()
        if any(k in low for k in ("rc ", "remote", "aircraft", "camera", "storage",
                                  "mtp", "composite", "serial")):
            continue
        items.append({"name": name, "device_id": devid, "status": status, "model": model})
        if model != "unknown" and not best:
            best = model

    return {
        "found": bool(items),
        "items": items,
        "model": best,
        "raw": [{"name": r[0], "device_id": r[1]} for r in rows],
        "platform": sys.platform,
    }


# ---------------------------------------------------------------- 本机工具

def _iter_candidates(names):
    for d in SEARCH_DIRS:
        if not d or not os.path.isdir(d):
            continue
        try:
            entries = os.listdir(d)
        except Exception:
            continue
        for e in entries:
            low = e.lower()
            if not any(n.lower() in low for n in names):
                continue
            p = os.path.join(d, e)
            if os.path.isfile(p) and p.lower().endswith(".exe"):
                yield p
            elif os.path.isdir(p):
                # 目录里再找一层
                try:
                    for sub in os.listdir(p):
                        if sub.lower().endswith(".exe") and any(
                                n.lower() in sub.lower() for n in names):
                            yield os.path.join(p, sub)
                except Exception:
                    pass


def find_local(key):
    """内置安装包（随工具箱一起发）里有没有这个工具，有就返回路径"""
    info = TOOLS.get(key, {})
    names = [n.lower() for n in info.get("bundle_names", [])]
    if not names or not os.path.isdir(LOCAL_DIR):
        return ""
    try:
        for e in sorted(os.listdir(LOCAL_DIR)):
            low = e.lower()
            if not low.endswith(".exe"):
                continue
            if any(n in low for n in names):
                return os.path.join(LOCAL_DIR, e)
    except Exception:
        pass
    return ""


def find_tool(key):
    """找本机有没有装这个工具，返回 exe 路径或空串"""
    info = TOOLS.get(key, {})
    seen = set()
    for p in _iter_candidates(info.get("exe_names", [])):
        if p in seen:
            continue
        seen.add(p)
        # 过滤掉卸载程序
        if re.search(r"unins|uninstall|setup", os.path.basename(p), re.I):
            continue
        return p
    return ""


_LOCK = threading.Lock()
_CACHE = {"t": 0.0, "data": None}
_TTL = 10.0          # 秒。USB 枚举要 PowerShell，第一次很慢，缓存住


def _status_uncached():
    det = detect()
    tools = []
    for key, info in TOOLS.items():
        exe = find_tool(key)
        bun = find_local(key)
        tools.append({
            "key": key,
            "name": info["name"],
            "license": info["license"],
            "url": info["url"],
            "repo": info["repo"],
            "note": info["note"],
            "supports": info["supports"],
            "installed": bool(exe),
            "exe": exe,
            "bundled": bool(bun),
            "bundle": bun,
            "bundle_mb": round(os.path.getsize(bun) / 1048576.0, 1) if bun else 0,
            "applies": bool(det["model"]) and det["model"] in info["supports"],
        })
    return {"ok": True, "goggles": det, "tools": tools}


def status(force=False):
    """带缓存的 status。首次调用会等 PowerShell 起来，之后 10 秒内直接返回。"""
    now = time.time()
    with _LOCK:
        if not force and _CACHE["data"] is not None and now - _CACHE["t"] < _TTL:
            return _CACHE["data"]
    data = _status_uncached()
    with _LOCK:
        _CACHE["t"] = time.time()
        _CACHE["data"] = data
    return data


def prewarm():
    """后台预热，避免第一屏卡在「读取中」"""
    def _run():
        try:
            status(force=True)
        except Exception:
            pass
    th = threading.Thread(target=_run, daemon=True)
    th.start()
    return {"ok": True, "msg": "预热中"}


# ---------------------------------------------------------------- 动作

def open_url(url):
    try:
        os.startfile(url)          # noqa: S606 - 打开系统默认浏览器
        return {"ok": True, "msg": "已用默认浏览器打开"}
    except Exception as e:
        return {"ok": False, "msg": "打不开浏览器：%s" % e}


def install(key):
    """跑内置的安装包（不联网、不需要用户去找下载页）"""
    bun = find_local(key)
    if not bun:
        return {"ok": False, "msg": "工具箱里没有内置 %s 的安装包" % TOOLS.get(key, {}).get("name", key)}
    try:
        subprocess.Popen([bun], cwd=os.path.dirname(bun),
                         creationflags=getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0))
        return {"ok": True, "msg": "已开始安装：%s" % os.path.basename(bun)}
    except Exception as e:
        return {"ok": False, "msg": "安装包启动失败：%s" % e}


def launch(key):
    exe = find_tool(key)
    if not exe:
        bun = find_local(key)
        if bun:
            return install(key)
        return {"ok": False, "msg": "本机没找到 %s，工具箱里也没内置" % TOOLS.get(key, {}).get("name", key)}
    try:
        subprocess.Popen([exe], cwd=os.path.dirname(exe),
                         creationflags=getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0))
        return {"ok": True, "msg": "已启动：%s" % os.path.basename(exe)}
    except Exception as e:
        return {"ok": False, "msg": "启动失败：%s" % e}


def open_tool_dir(key):
    exe = find_tool(key)
    if not exe:
        return {"ok": False, "msg": "本机没找到这个工具"}
    try:
        subprocess.Popen(["explorer", "/select,", exe])
        return {"ok": True, "msg": "已打开所在文件夹"}
    except Exception as e:
        return {"ok": False, "msg": "打开失败：%s" % e}


def open_payload():
    """打开内置安装包目录，方便往里放自己下的安装包"""
    try:
        if not os.path.isdir(LOCAL_DIR):
            os.makedirs(LOCAL_DIR, exist_ok=True)
        os.startfile(LOCAL_DIR)          # noqa: S606
        return {"ok": True, "msg": "已打开内置目录"}
    except Exception as e:
        return {"ok": False, "msg": "打不开目录：%s" % e}


def visor():
    """G3 改模拟那个项目（Visor）的官网"""
    return open_url(VISOR_URL)
