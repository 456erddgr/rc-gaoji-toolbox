"""眼镜推流：自己这边跑采集 + 编码 + USB 传输，不调第三方程序。

G2 / Integra 走 DJI 的 Virtual Flight 通道（和 goggles-bridge 同一套协议，
代码在 app/vendor/goggles_bridge 里，GPL-3.0，已随包带上）。

G3 的原厂固件不接受这条通道，它要眼镜里先有接收端（Shramko 那套是在眼镜上
跑一个收流的服务），所以这里只做"能做的部分"：认型号、查前提、给出明确提示，
等接收端文件放进内置目录后由 _g3_ready() 打开开关。

所有对外函数都返回 dict，带 ok 字段，前端直接照着渲染。
"""

from __future__ import annotations

import os
import shutil
import subprocess
import threading
import time
from pathlib import Path

try:
    import engine as _eng          # main_api 以 app 目录为根导入时
except ImportError:                # 作为包导入时
    from . import engine as _eng

BASE_DIR = Path(__file__).resolve().parent.parent

VENDOR = BASE_DIR / "app" / "vendor"
PAYLOAD = BASE_DIR / "payload_build" / "goggles"

# 进程内单例：同一时间只允许一路推流
_LOCK = threading.Lock()
_STATE = {
    "running": False,
    "engine": None,
    "thread": None,
    "stop": None,
    "started": 0.0,
    "settings": {},
    "last": "",
    "frames": 0,
    "error": "",
}


def _ffmpeg() -> str:
    """找 ffmpeg：先看内置目录，再看 PATH，最后看常见安装位置。"""
    for name in ("ffmpeg.exe", "ffmpeg"):
        p = PAYLOAD / name
        if p.exists():
            return str(p)
    hit = shutil.which("ffmpeg")
    if hit:
        return hit
    for base in (r"C:\ffmpeg\bin", r"C:\Program Files\ffmpeg\bin"):
        p = Path(base) / "ffmpeg.exe"
        if p.exists():
            return str(p)
    return ""


def _usb_dll() -> str:
    """DJI 的 USB 驱动 DLL，装 DJI Assistant 2 之后会在 System32。"""
    p = Path(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "libusb0_device.dll")
    return str(p) if p.exists() else ""


def _vendor_ok() -> tuple[bool, str]:
    """内嵌的推流包是否可用（能 import 才算）。"""
    try:
        import sys

        if str(VENDOR) not in sys.path:
            sys.path.insert(0, str(VENDOR))
        import goggles_bridge.engine  # noqa: F401

        return True, ""
    except Exception as e:  # 缺依赖时给出原因，而不是抛出
        return False, f"{type(e).__name__}: {e}"


def _g3_ready() -> tuple[bool, str]:
    """G3 需要眼镜侧接收端；内置目录里出现对应文件才认为可用。"""
    for pat in ("*receiver*.apk", "*shramko*receiver*", "*ep*.apk"):
        for p in PAYLOAD.glob(pat):
            return True, str(p)
    return False, ""


def precheck() -> dict:
    """能不能推流，缺什么，一次说清。"""
    ff = _ffmpeg()
    dll = _usb_dll()
    vok, verr = _vendor_ok()
    g3ok, g3file = _g3_ready()
    enc = ""
    if vok:
        try:
            import sys

            if str(VENDOR) not in sys.path:
                sys.path.insert(0, str(VENDOR))
            from goggles_bridge.engine import check_encoder, find_program

            enc = check_encoder(find_program(ff)) or ""
        except Exception:
            enc = ""
    return {
        "ok": True,
        "ffmpeg": ff,
        "ffmpeg_ok": bool(ff),
        "dll": dll,
        "dll_ok": bool(dll),
        "vendor_ok": vok,
        "vendor_err": verr,
        "encoder": enc,
        "g3_ready": g3ok,
        "g3_file": g3file,
        "running": _STATE["running"],
        "supported": {"g2": vok and bool(ff) and bool(dll), "g3": g3ok},
    }


def _run(settings, stop_event, log):
    """后台线程：把引擎跑起来，异常兜住，退出时更新状态。"""
    import sys

    if str(VENDOR) not in sys.path:
        sys.path.insert(0, str(VENDOR))
    try:
        from goggles_bridge.engine import BridgeEngine

        engine = BridgeEngine(
            settings,
            log_path=str(PAYLOAD / "stream.log"),
            on_event=lambda kind, data=None: _on_event(kind, data, log),
            stop_event=stop_event,
        )
        with _LOCK:
            _STATE["engine"] = engine
        engine.run()
    except Exception as e:
        msg = f"{type(e).__name__}: {e}"
        log("推流失败：" + msg)
        with _LOCK:
            _STATE["error"] = msg
    finally:
        with _LOCK:
            _STATE["running"] = False
            _STATE["engine"] = None
            _STATE["thread"] = None
            _STATE["stop"] = None
        log("推流结束")


def _on_event(kind, data, log):
    """引擎事件：只挑有用的写进日志和计数。"""
    text = str(kind)
    if data:
        try:
            text += " " + str(data)[:160]
        except Exception:
            pass
    with _LOCK:
        _STATE["last"] = text
        if "frame" in text.lower():
            _STATE["frames"] += 1
    if any(k in text.lower() for k in ("error", "fail", "lost", "disconnect")):
        log(text)


def start(display: int = 0, fps: int = 90, bitrate: int = 24,
          show_cursor: bool = True, encoder: str = "") -> dict:
    """开始推流。参数做范围收敛，避免把眼镜喂炸。"""
    with _LOCK:
        if _STATE["running"]:
            return {"ok": False, "msg": "已经在推流了"}

    chk = precheck()
    if not chk["ffmpeg_ok"]:
        return {"ok": False, "msg": "没找到 ffmpeg，把 ffmpeg.exe 放到内置目录或装进 PATH"}
    if not chk["dll_ok"]:
        return {"ok": False, "msg": "缺少 DJI 的 USB 驱动（libusb0_device.dll），装一次 DJI Assistant 2 就有了"}
    if not chk["vendor_ok"]:
        return {"ok": False, "msg": "推流组件没加载起来：" + chk["vendor_err"]}

    import sys

    if str(VENDOR) not in sys.path:
        sys.path.insert(0, str(VENDOR))
    from goggles_bridge.engine import BridgeSettings

    fps = max(30, min(120, int(fps or 90)))
    bitrate = max(6, min(60, int(bitrate or 24)))
    settings = BridgeSettings(
        dll=Path(chk["dll"]),
        ffmpeg=Path(chk["ffmpeg"]),
        fps=fps,
        bitrate_mbps=bitrate,
        display_index=max(0, int(display or 0)),
        show_cursor=bool(show_cursor),
        encoder=(encoder or None),
    )

    stop_event = threading.Event()
    logs: list[str] = []

    def log(msg: str):
        logs.append(msg)
        del logs[:-40]
        with _LOCK:
            _STATE["last"] = msg

    t = threading.Thread(target=_run, args=(settings, stop_event, log), daemon=True,
                         name="goggles-stream")
    with _LOCK:
        _STATE.update(
            running=True, thread=t, stop=stop_event, error="", frames=0,
            started=time.time(),
            settings={"display": settings.display_index, "fps": fps, "bitrate": bitrate,
                      "cursor": bool(show_cursor), "encoder": settings.encoder},
        )
    t.start()
    return {"ok": True, "msg": f"开始推流 {fps}fps / {bitrate}Mbps", "settings": _STATE["settings"]}


def stop() -> dict:
    with _LOCK:
        ev = _STATE.get("stop")
        if not ev:
            return {"ok": False, "msg": "当前没有在推流"}
        ev.set()
    return {"ok": True, "msg": "已通知停止"}


def status() -> dict:
    with _LOCK:
        st = {
            "ok": True,
            "running": _STATE["running"],
            "frames": _STATE["frames"],
            "last": _STATE["last"],
            "error": _STATE["error"],
            "settings": dict(_STATE["settings"]),
            "uptime": int(time.time() - _STATE["started"]) if _STATE["running"] else 0,
        }
    st.update({k: v for k, v in precheck().items() if k not in ("ok", "running")})
    return st


# ---------- G3：眼镜侧接收端 ----------

def g3_push(payload_file: str = "") -> dict:
    """把眼镜侧接收端推进 G3 并启动。

    眼镜要先用 USB 连上、开了 ADB；推完再起服务。没有接收端文件就直接说要它。
    """
    E = _eng

    ok, f = _g3_ready()
    if payload_file and Path(payload_file).exists():
        f, ok = payload_file, True
    if not ok:
        return {"ok": False, "msg": "还没有 G3 的接收端文件，放到内置目录（*receiver*.apk）就能用这一步"}

    serial = E.device_serial()
    if not serial:
        return {"ok": False, "msg": "没认到眼镜（USB 连上并开 ADB 调试）"}

    out = []
    r = E.adb("-s", serial, "push", f, "/data/local/tmp/goggles_rx.apk")
    out.append((r.stdout or "") + (r.stderr or ""))
    r2 = E.adb_shell("-s %s pm install -r /data/local/tmp/goggles_rx.apk" % serial)
    out.append((r2.stdout or "") + (r2.stderr or ""))
    return {"ok": True, "msg": "已推送接收端", "detail": "\n".join(out)[-800:], "file": f}


# ---------------- G3（USB 网卡 + UDP 实时画面，自实现） ----------------
_G3 = {"proc": None, "stop": None, "th": None, "frames": 0, "bytes": 0,
       "err": "", "adapter": "", "started": 0.0, "running": False}


def g3_ffplay():
    """不再依赖 ffplay：用 ffmpeg 解码成 MJPEG，页面直接贴帧。"""
    return _ffmpeg()


def g3_status():
    from vendor.g3live import find_goggles_adapter as _find   # 延迟导入
    ad = _G3.get("adapter") or ""
    return {"ok": True, "running": bool(_G3["running"]), "adapter": ad,
            "ffplay_ok": bool(g3_ffplay()), "frames": _G3["frames"],
            "mb": round(_G3["bytes"] / 1048576.0, 1), "err": _G3["err"],
            "uptime": int(time.time() - _G3["started"]) if _G3["started"] else 0}


def g3_start():
    from vendor.g3live import Protocol, find_goggles_adapter, ensure_ip, LOCAL_IP, PEER_PORT, LOCAL_PORT, GOGGLES_IP
    if _G3["running"]:
        return {"ok": True, "msg": "已经在接收了"}
    ffplay = g3_ffplay()
    if not ffplay:
        return {"ok": False, "msg": "缺 ffplay.exe（放一个到内置目录，跟 ffmpeg 一起）"}
    ad = find_goggles_adapter()
    okip, info = ensure_ip(ad)
    if not okip:
        return {"ok": False, "msg": info}
    _G3.update({"adapter": ad, "err": "", "frames": 0, "bytes": 0,
                "started": time.time(), "running": True, "stop": threading.Event()})

    def run():
        import socket as _s
        proto = Protocol()
        try:
            play = subprocess.Popen([ffplay, "-hide_banner", "-loglevel", "error",
                                     "-fflags", "nobuffer", "-flags", "low_delay",
                                     "-framerate", "90", "-f", "h264", "-i", "pipe:0",
                                     "-vf", "scale=1280:-2", "-r", "20",
                                     "-f", "mjpeg", "-q:v", "6", "pipe:1"],
                                    stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                    stderr=subprocess.DEVNULL, creationflags=0x08000000)
        except Exception as e:
            _G3["err"] = "起播放器失败: %s" % str(e)[:60]; _G3["running"] = False; return
        _G3["proc"] = play
        so = _s.socket(_s.AF_INET, _s.SOCK_DGRAM)
        so.setsockopt(_s.SOL_SOCKET, _s.SO_RCVBUF, 4 * 1024 * 1024)
        so.bind((LOCAL_IP, LOCAL_PORT))
        so.connect((GOGGLES_IP, PEER_PORT))
        so.settimeout(0.5)
        last_hs = 0.0
        try:
            while not _G3["stop"].is_set():
                now = time.time()
                if now - last_hs >= 1.0:
                    so.send(proto.handshake()); last_hs = now
                try:
                    msg = so.recv(65535)
                except _s.timeout:
                    continue
                frame, ack, _ = proto.accept(msg)
                if ack:
                    so.send(ack)
                if frame:
                    _G3["frames"] += 1; _G3["bytes"] += len(frame)
                    try:
                        play.stdin.write(frame); play.stdin.flush()
                    except Exception:
                        break
                _pump_jpeg(play)
        except Exception as e:
            _G3["err"] = str(e)[:80]
        finally:
            try: so.close()
            except Exception: pass
            try: play.stdin.close()
            except Exception: pass
            try: play.terminate()
            except Exception: pass
            _G3["running"] = False

    _G3["th"] = threading.Thread(target=run, daemon=True); _G3["th"].start()
    return {"ok": True, "msg": "开始接收 G3 画面（%s）" % ad}


def g3_stop():
    if _G3.get("stop"): _G3["stop"].set()
    p = _G3.get("proc")
    if p:
        try: p.terminate()
        except Exception: pass
    _G3["running"] = False
    return {"ok": True, "msg": "已停止"}


_JPEG = {"data": b"", "buf": b""}


def _pump_jpeg(proc):
    """从 ffmpeg 的 mjpeg 输出里切出一帧（SOI..EOI）。"""
    try:
        chunk = proc.stdout.read1(65536) if hasattr(proc.stdout, "read1") else proc.stdout.read(65536)
    except Exception:
        return
    if not chunk:
        return
    buf = _JPEG["buf"] + chunk
    a = buf.rfind(b"\xff\xd8")
    b = buf.rfind(b"\xff\xd9")
    if a != -1 and b > a:
        _JPEG["data"] = buf[a:b + 2]
        buf = buf[b + 2:]
    _JPEG["buf"] = buf[-200000:]


def g3_frame():
    import base64
    if not _JPEG["data"]:
        return {"ok": True, "jpeg": ""}
    return {"ok": True, "jpeg": base64.b64encode(_JPEG["data"]).decode(), "frames": _G3["frames"]}
