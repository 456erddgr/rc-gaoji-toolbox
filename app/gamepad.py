# -*- coding: utf-8 -*-
"""虚拟手柄：遥控器 →(adb reverse tcp:9999)→ 本机 → ViGEm(虚拟 X360 手柄)

协议（来自 RC2-EdgeTX/docs/next-ai-pc-pad-principles.md）：
  每行一个 JSON：{"ax":[lx,ly,rx,ry,p1,p2]} 或 {"ax":[...],"seq":1}
  值域 0..2047，中点 1024。轴序与 EdgeTX 一致：ax[0]=LV ax[1]=LH ax[2]=RV ax[3]=RH
  输出映射：左摇杆 x=ax[3] y=-ax[2]；右摇杆 x=ax[0] y=-ax[1]
"""
import json
import socket
import threading
import time

_IMPORT_ERR = ""
try:
    import vgamepad as vg
except Exception as _e:  # pragma: no cover
    vg = None
    _IMPORT_ERR = "%s: %s" % (type(_e).__name__, _e)

import engine as E

_LOCK = threading.Lock()
_ST = {
    "srv": None, "sock": None, "conn": None, "thread": None, "tick": None,
    "gp": None, "running": False, "err": "", "port": 9999,
    "axes": [1024] * 6, "snap": None, "t_last": 0.0,
    "hz": 0.0, "hz_t0": 0.0, "hz_n": 0,
    "count": 0, "peer": "", "reverse_ok": False, "axis_names": [],
    "ctrl": [1024.0] * 6, "ctrl_t": 0.0, "age_ms": 0.0,
}


def _now_ms():
    """单调时钟（毫秒）。不用 time.time()：它会被系统校时跳变影响，
    一旦倒跳，插值窗口就会算出负的 u，表现为瞬间回中。"""
    return time.perf_counter() * 1000.0

# ── 平滑口径（照 RC2-EdgeTX 1.42 的 StickSmooth 实测最优版，不是我自己想的）──
# 数据源只有 9~10 Hz（100ms 一拍），要「看起来连续」只有一条正路：
#   ① 在「上一帧 → 最新帧」之间做**线性插值**，窗口 35~90ms 可调，走完就停在最新真值上；
#   ② **不做任何外推**（OpenRC2 在 1.41→1.42 主动把三点外推删了 —— 外推会过冲、
#      冲出后回拉、越推越抖，观感比不推还卡）；
#   ③ 中幅值再来一道三段低通：小于 0.004 当作没动（直通，零滞后）、
#      大于 0.05 认为是真动作（直通，保跟随）、中间小幅才按 0.80 跟随；
#   ④ 三层频率解耦：数据 9.6Hz → 控制环 100Hz(10ms) → 推手柄 250Hz(4ms)，
#      没有任何一处是「来一帧画一帧」。
WIN_MIN = 20.0        # 插值窗口下限 ms
GAP_RESET_MS = 250.0  # 断流超过这个时间就不拿旧历史插值（照 StickSmooth 的 gap 桥接）
CTRL_MS = 10.0        # 控制环 100Hz
PUSH_MS = 4.0         # 推手柄 250Hz（照 PadStream 的 HZ_MS=4）
LP_DEAD = 0.004       # 低通：归一化幅值小于它 → 直通
LP_BIG = 0.05         # 低通：归一化幅值大于它 → 直通（真动作，别拖）
LP_GAIN = 0.80        # 低通：中间幅值的跟随系数
FADE_MS = 300.0       # 彻底断流后回中的时间（渐变，不是瞬间打回）
# 三档：(插值窗口上限 ms, 说明)。没有「过冲系数」了 —— 不外推就没有过冲。
# 窗口是实测挑的（离线对拍 C:\NewCachePath\padbench2.py，源 9.6Hz、4ms 采样、理想轨迹）：
#   窗 35 → 单拍最大跳变 169；45 → 131；60 → 98；75 → 79；90 → 66
#   旧版三点外推 = 539（这就是「非常卡」的量化来源：一步能跳 1/4 个满行程）
PRESETS = {
    "low":  (35.0, "低延迟（窗口 35ms，跟手优先）"),
    "mid":  (60.0, "均衡（窗口 60ms，默认）"),
    "high": (90.0, "高平滑（窗口 90ms，最稳）"),
}
WIN_CAP = 60.0
PRESET = "mid"
_LAST_PUSH_MS = 0.0   # 上一帧推送到手柄的时刻
# 穿越机（FPV）风格调参：死区 / 曲线(EXP) / 油门限位
# 说明：这些是在「电脑这一侧」对摇杆值做整形，不改遥控器、不改飞机。
# 死区 dz：摇杆离中点不到 dz 视为回中（0 ~ 0.20）
# 曲线 ex：指数曲线，越大中点附近越软、两端越陡（-1.0 ~ 1.0，0=线性）
# 油门限位 thr：右摇杆纵向（油门）最大行程比例（0.30 ~ 1.00）
TUNING = {"dz": 0.02, "ex": 0.0, "thr": 1.0}


def set_tuning(dz=None, ex=None, thr=None):
    try:
        if dz is not None:
            TUNING["dz"] = max(0.0, min(0.20, float(dz)))
        if ex is not None:
            TUNING["ex"] = max(-1.0, min(1.0, float(ex)))
        if thr is not None:
            TUNING["thr"] = max(0.30, min(1.00, float(thr)))
        return {"ok": True, "tuning": dict(TUNING)}
    except Exception as e:
        return {"ok": False, "why": "参数不合法：%s" % e}


def _shape(v):
    """v 是 -1..1：先死区、再 EXP 曲线"""
    dz = TUNING["dz"]
    a = abs(v)
    if a <= dz:
        return 0.0
    # 死区外重新铺满 0..1
    a = (a - dz) / (1.0 - dz) if dz < 1.0 else a
    if a > 1.0:
        a = 1.0
    ex = TUNING["ex"]
    if ex:
        a = a * (1.0 - ex) + (a ** 3) * ex
    return a if v >= 0 else -a


LAT_MS = 0.0          # 收到样本 -> 推送出手柄 的平均耗时（本工具自身延迟）


def set_preset(name):
    """切换延迟档位，返回 (ok, 当前档位)。"""
    global WIN_CAP, PRESET
    if name not in PRESETS:
        return False, PRESET
    WIN_CAP = PRESETS[name][0]
    PRESET = name
    return True, PRESET


def presets():
    return [{"id": k, "cap_ms": v[0], "over": 1.0, "desc": v[1]} for k, v in PRESETS.items()]


def available():
    return {"vgamepad": vg is not None, "err": ("" if vg is not None else "没装 vgamepad 库")}


def _n(v):
    v = max(0.0, min(2047.0, float(v)))
    return (v - 1024.0) / 1023.0


def _clamp(x):
    return max(-1.0, min(1.0, x))


def _open_pad():
    if vg is None:
        return None, "没装 vgamepad"
    try:
        gp = vg.VX360Gamepad()
        gp.reset()
        gp.update()
        return gp, ""
    except Exception as e:
        return None, "创建虚拟手柄失败: %s（ViGEmBus 驱动没装？）" % e


def _apply(gp, ax):
    # 左摇杆 <- ax[3] / -ax[2]；右摇杆 <- ax[0] / -ax[1]
    lx = _shape(_clamp(_n(ax[3])))
    ly = _shape(_clamp(-_n(ax[2])))
    rx = _shape(_clamp(_n(ax[0])))
    ry = _shape(_clamp(-_n(ax[1]))) * TUNING["thr"]
    gp.left_joystick_float(x_value_float=lx, y_value_float=ly)
    gp.right_joystick_float(x_value_float=rx, y_value_float=ry)
    gp.update()


def _timer_res(ms=1):
    """把 Windows 定时器精度提到 1ms。不提的话 time.sleep(4) 实际睡 15.6ms，
    「250Hz 推流」根本跑不到，手感就是一顿一顿的。"""
    try:
        import ctypes
        return bool(ctypes.windll.winmm.timeBeginPeriod(int(ms)) == 0)
    except Exception:
        return False


def _timer_res_off(ms=1):
    try:
        import ctypes
        ctypes.windll.winmm.timeEndPeriod(int(ms))
    except Exception:
        pass


def _value(now_ms):
    """当前应显示的值（0..2047，可能带小数）。
    在「上一帧 → 最新帧」之间线性插值；窗口最多 WIN_CAP 毫秒，走完就停在最新真值上。
    源很快（间隔 < 25ms）时窗口 = 间隔本身 → 直通，不再人为滞后。"""
    snap = _ST["snap"]
    if snap is None:
        return None
    tp, yp, tl, yl = snap
    iv = tl - tp
    if iv < 8.0:
        iv = 8.0
    win = iv if iv < WIN_CAP else WIN_CAP
    if win < WIN_MIN and iv >= WIN_MIN:
        win = WIN_MIN
    u = (now_ms - tl) / win
    if u < 0.0:
        u = 0.0
    elif u > 1.0:
        u = 1.0
    if u >= 1.0:
        return yl
    return [yp[i] + (yl[i] - yp[i]) * u for i in range(6)]


def _lowpass(target, cur):
    """三段低通（照 StickSmooth:183-188）：小抖动直通、大动作直通、中间才平滑。
    这样既不会让中位附近的细微走动被抹平，也不会让快速打杆被拖慢。"""
    out = []
    for i in range(6):
        t = target[i]
        c = cur[i]
        d = (t - c) / 1024.0
        ad = d if d >= 0 else -d
        if ad < LP_DEAD or ad > LP_BIG:
            out.append(t)
        else:
            out.append(c + LP_GAIN * (t - c))
    return out


def _fade_to_center(cur, dt_ms):
    """彻底断流后渐变回中，别瞬间打回（瞬间打回本身就是一次「抽搐」）。"""
    k = dt_ms / FADE_MS
    if k > 1.0:
        k = 1.0
    return [c + (1024.0 - c) * k for c in cur]


def _feed(raw_axes, t):
    """收一帧。整帧换引用（原子发布），读侧永远拿到同一帧的 6 个轴，
    不会出现「一半新一半旧」的抽搐。"""
    st = _ST
    y = [float(x) for x in raw_axes]
    snap = st["snap"]
    if snap is None or (t - snap[2]) > GAP_RESET_MS:
        st["snap"] = (t, y, t, y)
    else:
        st["snap"] = (snap[2], snap[3], t, y)
    st["axes"] = list(raw_axes)
    st["t_last"] = t
    st["count"] += 1
    # 速率统计：500ms 一个窗口，按真实帧数算，不再用「每 10 帧」那种错口径
    if not st["hz_t0"]:
        st["hz_t0"] = t
        st["hz_n"] = 0
    st["hz_n"] += 1
    span = t - st["hz_t0"]
    if span >= 500.0:
        st["hz"] = round(st["hz_n"] * 1000.0 / span, 2)
        st["hz_t0"] = t
        st["hz_n"] = 0


def _parse_line(line):
    line = line.strip()
    if not line:
        return None
    try:
        j = json.loads(line)
    except Exception:
        # 兜底：ax:1,2,3,4,5,6
        if line.startswith("ax:"):
            try:
                return [int(x) for x in line[3:].split(",")[:6]]
            except Exception:
                return None
        return None
    ax = j.get("ax") if isinstance(j, dict) else None
    if isinstance(ax, list) and len(ax) >= 4:
        ax = list(ax[:6]) + [1024] * (6 - len(ax[:6]))
        return [int(x) for x in ax]
    return None


def _reader(conn):
    st = _ST
    buf = b""
    conn.settimeout(0.5)
    while st["running"]:
        try:
            data = conn.recv(4096)
        except socket.timeout:
            continue
        except Exception:
            break
        if not data:
            break
        buf += data
        while b"\n" in buf:
            line, buf = buf.split(b"\n", 1)
            try:
                txt = line.decode("utf-8", "replace")
            except Exception:
                continue
            ax = _parse_line(txt)
            if ax:
                _feed(ax, _now_ms())
    try:
        conn.close()
    except Exception:
        pass
    # 只有当前这条连接还属于自己时才清状态：遥控器端可能探活/重连，
    # 旧连接的 reader 退出时不能把新连接的 peer/conn 抹掉。
    if st["conn"] is conn:
        st["conn"] = None
        st["peer"] = ""


def _accept_loop(srv):
    st = _ST
    while st["running"]:
        try:
            conn, addr = srv.accept()
        except socket.timeout:
            # srv.settimeout(0.5)：没连接就是超时，必须 continue，
            # 以前这里写 except Exception: break —— 半秒没人连就把监听线程退了，
            # 之后内核照样完成三次握手（backlog 里躺着），但永远没人读，
            # 表现就是「虚拟手柄连上了却一动不动 / 收不到数据」。
            continue
        except Exception:
            break
        st["conn"] = conn
        st["peer"] = "%s:%d" % (addr[0], addr[1])
        threading.Thread(target=_reader, args=(conn,), daemon=True).start()


def _tick_loop():
    """控制环 100Hz 算平滑值，推流环 250Hz 发手柄 —— 两条节拍分开，
    不把「发包」塞进「算值」里（原作者注释：塞一起会跟着 10ms 抖动走，模拟器觉得卡）。"""
    st = _ST
    gp = st["gp"]
    global LAT_MS
    _timer_res(1)
    next_ctrl = 0.0
    next_push = 0.0
    ctrl = [1024.0] * 6
    try:
        while st["running"]:
            now = _now_ms()
            fresh = _value(now)
            if now >= next_ctrl:
                dt_c = CTRL_MS if not st["ctrl_t"] else max(1.0, min(80.0, now - st["ctrl_t"]))
                st["ctrl_t"] = now
                next_ctrl = now + CTRL_MS
                if fresh is None:
                    ctrl = _fade_to_center(ctrl, dt_c)
                else:
                    ctrl = _lowpass(fresh, ctrl)
                st["ctrl"] = list(ctrl)
            if now >= next_push:
                next_push = now + PUSH_MS
                if fresh is None and not st["t_last"]:
                    pass  # 一次都还没收到，别乱推
                else:
                    try:
                        _apply(gp, ctrl)
                    except Exception as e:
                        st["err"] = "推送失败: %s" % e
                        break
                    age = (now - st["t_last"]) if st["t_last"] else 0.0
                    LAT_MS = age if not LAT_MS else (LAT_MS * 0.9 + age * 0.1)
                    st["age_ms"] = age
                    st["push_n"] = st.get("push_n", 0) + 1
                    if not st.get("push_t0"):
                        st["push_t0"] = now
                    elif now - st["push_t0"] >= 1000.0:
                        st["push_hz"] = round(st["push_n"] * 1000.0 / (now - st["push_t0"]), 1)
                        st["push_n"] = 0
                        st["push_t0"] = now
            dl = next_ctrl if next_ctrl < next_push else next_push
            d = (dl - _now_ms()) / 1000.0
            if d > 0.0004:
                time.sleep(d)
    finally:
        _timer_res_off(1)


def start(port=9999, reverse=True):
    st = _ST
    if st["running"]:
        return {"ok": True, "msg": "虚拟手柄已经在跑", "port": st["port"]}
    gp, err = _open_pad()
    if gp is None:
        return {"ok": False, "err": err}
    ser = E.device_serial()
    rev = False
    if reverse and ser:
        r = E._run([E.ADB, "reverse", "tcp:%d" % int(port), "tcp:%d" % int(port)], timeout=10)
        rev = bool(r.ok and "tcp:%d" % int(port) in (r.out or ""))
        if not rev:
            r2 = E._run([E.ADB, "reverse", "tcp:%d" % int(port), "tcp:%d" % int(port)], timeout=10)
            rev = bool(r2.ok)
    try:
        srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        srv.bind(("127.0.0.1", int(port)))
        srv.listen(4)
        srv.settimeout(0.5)
    except Exception as e:
        try:
            gp.reset()
            gp.update()
        except Exception:
            pass
        why = "监听 %d 端口失败: %s" % (int(port), e)
        if int(port) == 9999:
            why += "。9999 被别的程序占了 —— 最常见是 OpenRC2-Pad（EdgeTX 那套手柄）还在跑，" \
                   "先把它的窗口关掉再点开始；占着端口的程序不会自动让位。"
        return {"ok": False, "err": why}
    st.update({"srv": srv, "gp": gp, "running": True, "err": "", "port": int(port),
               "reverse_ok": rev, "count": 0, "hz": 0.0, "hz_t0": 0.0, "hz_n": 0,
               "t_last": 0.0, "axes": [1024] * 6, "snap": None,
               "ctrl": [1024.0] * 6, "ctrl_t": 0.0, "age_ms": 0.0})
    st["thread"] = threading.Thread(target=_accept_loop, args=(srv,), daemon=True)
    st["thread"].start()
    st["tick"] = threading.Thread(target=_tick_loop, daemon=True)
    st["tick"].start()
    return {"ok": True, "port": int(port), "reverse": rev,
            "msg": "已开始收流（%s）。遥控器上需要把摇杆流发到 127.0.0.1:%d" %
                   ("adb reverse 已建" if rev else "没建 reverse（无线调试时手动填 IP）", int(port))}


def stop():
    st = _ST
    st["running"] = False
    for k in ("sock", "conn"):
        try:
            if st.get(k):
                st[k].close()
        except Exception:
            pass
    try:
        if st["srv"]:
            st["srv"].close()
    except Exception:
        pass
    try:
        if st["gp"]:
            st["gp"].reset()
            st["gp"].update()
    except Exception:
        pass
    st.update({"srv": None, "conn": None, "gp": None, "peer": "", "hz": 0.0})
    if E.device_serial():
        try:
            E._run([E.ADB, "reverse", "--remove", "tcp:%d" % int(st["port"])], timeout=8)
        except Exception:
            pass
    return {"ok": True, "msg": "已停止"}


def state():
    st = _ST
    return {"ok": True, "running": bool(st["running"]), "port": st["port"],
            "peer": st["peer"], "hz": st["hz"], "count": st["count"],
            "axes": list(st["axes"]), "reverse": st["reverse_ok"],
            "preset": PRESET,
            "presets": presets(),
            "lat_ms": round(LAT_MS, 1),
            "age_ms": round(st["age_ms"], 1),
            "push_hz": st.get("push_hz", 0.0),
            "smooth": {"win_ms": WIN_CAP, "ctrl_hz": int(1000 / CTRL_MS),
                       "push_hz": int(1000 / PUSH_MS),
                       "note": "帧间插值 %dms + 三段低通，不外推" % int(WIN_CAP)},
            "tuning": dict(TUNING),
            "vgamepad": vg is not None, "err": st["err"]}



def selftest():
    """一键自检：驱动 / 端口 / 数据 / 轴范围 / 延迟，逐项给结论"""
    r = []
    ok_v = available()
    r.append({"item": "ViGEmBus 驱动 + vgamepad", "ok": bool(ok_v),
              "detail": "就绪" if ok_v else "缺失：装 ViGEmBus 后重启本工具"})
    st = state()
    r.append({"item": "监听端口", "ok": bool(st.get("running")),
              "detail": ("端口 %s 运行中" % st.get("port")) if st.get("running") else "未开始：点「开始」"})
    r.append({"item": "遥控器连接", "ok": bool(st.get("peer")),
              "detail": st.get("peer") or "无连接：确认 adb reverse 与遥控器端已指向 127.0.0.1:9999"})
    hz = st.get("hz") or 0
    r.append({"item": "数据速率", "ok": hz >= 5,
              "detail": "%s Hz（遥控器 DUML 侧上限约 9~10 Hz，属物理限制）" % hz})
    ph = st.get("push_hz") or 0
    r.append({"item": "推流帧率", "ok": ph >= 200,
              "detail": "%s Hz（目标 250Hz；低于 200 说明系统定时器精度没提上来）" % (ph or "测量中")})
    sm = st.get("smooth") or {}
    r.append({"item": "平滑算法", "ok": True,
              "detail": "帧间插值 %s ms + 三段低通，不外推（控制环 %s Hz / 推流 %s Hz）"
                        % (sm.get("win_ms"), sm.get("ctrl_hz"), sm.get("push_hz"))})
    cnt = st.get("count") or 0
    r.append({"item": "样本数", "ok": cnt > 30, "detail": "%s 个" % cnt})
    lat = st.get("lat_ms") or 0
    r.append({"item": "平滑滞后", "ok": lat < 160,
              "detail": "%s ms（最新样本到推出手柄的时间；源 100ms 一拍，这个值必然在 0~100ms 之间摆）" % lat})
    r.append({"item": "调参生效", "ok": True,
              "detail": "死区 %.3f · 曲线 %.2f · 油门限位 %.2f" % (TUNING["dz"], TUNING["ex"], TUNING["thr"])})
    return {"ok": True, "items": r, "pass": all(i["ok"] for i in r)}
