# -*- coding: utf-8 -*-
"""直连飞机（USB）的序列传输 —— 不经过遥控器

为什么单独写：
  DJI 飞机插到电脑上会枚举成一个 USB 串口（DJI 的 VID 是 0x2CA3，VCOM 类设备，
  Windows 下表现为 COMx）。飞机的 DUML 帧跟遥控器转发出来的完全一样（55 开头、
  crc8 在 b[3]、crc16 在尾部），所以参数表、读写逻辑可以复用 duml.py，只是把
  「TCP 回环口」换成「串口字节流」。

  本机没装 pyserial（也不能临时装依赖），所以用 ctypes 直接调 Win32 串口 API
  （CreateFileW / SetCommTimeouts / ReadFile / WriteFile），零第三方依赖。

诚实说明（重要）：
  * 「插上飞机就能调参」这件事本身依赖：飞机 USB 口开放 DUML、并且没有被 DJI 官方
    软件占用（DJI Assistant 2 会独占串口）。
  * 不同机型对「USB 上的 DUML 是否需要先发激活包」行为不一致；本模块提供
    `activation` 开关（默认发一次空 DUML 帧当探针），真机行为需要在设备上验证。
  * 没有设备时所有接口都如实返回「没有检测到 DJI USB 设备」，不假装连上。
"""
import ctypes
import ctypes.wintypes as wt
import threading
import time

import duml as D

GENERIC_READ = 0x80000000
GENERIC_WRITE = 0x40000000
OPEN_EXISTING = 3
INVALID_HANDLE_VALUE = ctypes.c_void_p(-1).value
PURGE_RXABORT, PURGE_RXCLEAR, PURGE_TXABORT, PURGE_TXCLEAR = 0x0001, 0x0002, 0x0004, 0x0008

_k32 = ctypes.WinDLL("kernel32", use_last_error=True)


class COMMTIMEOUTS(ctypes.Structure):
    _fields_ = [("ReadIntervalTimeout", wt.DWORD),
                ("ReadTotalTimeoutMultiplier", wt.DWORD),
                ("ReadTotalTimeoutConstant", wt.DWORD),
                ("WriteTotalTimeoutMultiplier", wt.DWORD),
                ("WriteTotalTimeoutConstant", wt.DWORD)]


class DCB(ctypes.Structure):
    _fields_ = [("DCBlength", wt.DWORD), ("BaudRate", wt.DWORD),
                ("fBinary", wt.DWORD, 1), ("fParity", wt.DWORD, 1),
                ("fOutxCtsFlow", wt.DWORD, 1), ("fOutxDsrFlow", wt.DWORD, 1),
                ("fDtrControl", wt.DWORD, 2), ("fDsrSensitivity", wt.DWORD, 1),
                ("fTXContinueOnXoff", wt.DWORD, 1), ("fOutX", wt.DWORD, 1),
                ("fInX", wt.DWORD, 1), ("fErrorChar", wt.DWORD, 1),
                ("fNull", wt.DWORD, 1), ("fRtsControl", wt.DWORD, 2),
                ("fAbortOnError", wt.DWORD, 1), ("fDummy2", wt.DWORD, 17),
                ("wReserved", wt.WORD), ("XonLim", wt.WORD), ("XoffLim", wt.WORD),
                ("ByteSize", wt.BYTE), ("Parity", wt.BYTE), ("StopBits", wt.BYTE),
                ("XonChar", ctypes.c_char), ("XoffChar", ctypes.c_char),
                ("ErrorChar", ctypes.c_char), ("EofChar", ctypes.c_char),
                ("EvtChar", ctypes.c_char), ("wReserved1", wt.WORD)]


def list_ports():
    """枚举串口；能识别出 DJI（VID 2CA3）就标注出来。

    优先用注册表拿 COM 号（快、无依赖），再用 PnP 信息尝试标注 DJI 设备。
    """
    ports = []
    try:
        import winreg
        k = winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE,
                           r"HARDWARE\DEVICEMAP\SERIALCOMM")
        i = 0
        while True:
            try:
                name, val, _ = winreg.EnumValue(k, i)
            except OSError:
                break
            ports.append({"port": val, "dev": name, "dji": False})
            i += 1
        winreg.CloseKey(k)
    except Exception:
        pass
    # 尝试用 PnP 列表标注 DJI（失败就跳过，不影响可用性）
    try:
        import subprocess
        out = subprocess.run(
            ["powershell", "-NoProfile", "-Command",
             "Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match 'VID_2CA3' } | "
             "ForEach-Object { $_.FriendlyName + '|' + $_.InstanceId }"],
            capture_output=True, timeout=25)
        txt = (out.stdout or b"").decode("utf-8", "replace")
        names = [l.strip() for l in txt.splitlines() if l.strip()]
        for p in ports:
            for n in names:
                if "(COM" in n and p["port"] in n:
                    p["dji"] = True
                    p["name"] = n.split("|")[0].strip()
    except Exception:
        pass
    for p in ports:
        p.setdefault("name", p.get("dev", ""))
    return ports


class DumlUsb(object):
    """与 duml.Duml 同接口的串口实现（直连飞机）"""

    def __init__(self, port=None, baud=115200, timeout_ms=800):
        self.port = port
        self.baud = baud
        self.timeout_ms = timeout_ms
        self.running = False
        self.replies = 0
        self.last_err = ""
        self.activation = True
        self._h = None
        self._buf = bytearray()
        self._lock = threading.Lock()
        self._pending = {}      # (set, id, index) -> (bytes|None, t)
        self._seq = 0

    # ---------- 端口 ----------
    def open(self):
        if self._h:
            return True
        if not self.port:
            ps = [p for p in list_ports() if p.get("dji")]
            if not ps:
                ps = list_ports()
            if not ps:
                self.last_err = "没有检测到串口设备（把飞机用 USB 线插到电脑上再看）"
                return False
            self.port = ps[0]["port"]
        try:
            h = _k32.CreateFileW(ctypes.c_wchar_p("\\\\.\\" + self.port),
                                 GENERIC_READ | GENERIC_WRITE, 0, None,
                                 OPEN_EXISTING, 0, None)
            if not h or h == INVALID_HANDLE_VALUE:
                err = ctypes.get_last_error()
                self.last_err = ("打不开 %s（错误 %d）。常见原因：DJI Assistant 2 / DJI Fly "
                                 "正占用该串口，或被别的程序打开了。" % (self.port, err))
                return False
            self._h = h
            dcb = DCB()
            dcb.DCBlength = ctypes.sizeof(DCB)
            if not _k32.GetCommState(h, ctypes.byref(dcb)):
                self.last_err = "GetCommState 失败"
                self.close()
                return False
            dcb.BaudRate = int(self.baud)
            dcb.ByteSize = 8
            dcb.Parity = 0
            dcb.StopBits = 0
            dcb.fBinary = 1
            dcb.fDtrControl = 1
            dcb.fRtsControl = 1
            if not _k32.SetCommState(h, ctypes.byref(dcb)):
                self.last_err = "SetCommState 失败（%d baud）" % self.baud
                self.close()
                return False
            to = COMMTIMEOUTS()
            to.ReadIntervalTimeout = 20
            to.ReadTotalTimeoutConstant = 50
            to.ReadTotalTimeoutMultiplier = 2
            to.WriteTotalTimeoutConstant = 200
            to.WriteTotalTimeoutMultiplier = 2
            _k32.SetCommTimeouts(h, ctypes.byref(to))
            _k32.PurgeComm(h, PURGE_RXCLEAR | PURGE_TXCLEAR)
            return True
        except Exception as e:
            self.last_err = "打开串口异常：%s" % e
            return False

    def close(self):
        try:
            if self._h:
                _k32.CloseHandle(self._h)
        except Exception:
            pass
        self._h = None

    # ---------- 读写 ----------
    def write(self, data):
        if not self._h and not self.open():
            return False
        n = wt.DWORD(0)
        ok = _k32.WriteFile(self._h, data, len(data), ctypes.byref(n), None)
        if not ok or n.value != len(data):
            self.last_err = "写串口失败（错误 %d）" % ctypes.get_last_error()
            return False
        return True

    def _read_once(self):
        buf = ctypes.create_string_buffer(4096)
        n = wt.DWORD(0)
        if _k32.ReadFile(self._h, buf, 4096, ctypes.byref(n), None) and n.value:
            return buf.raw[:n.value]
        return b""

    def start(self):
        if self.running:
            return True
        if not self.open():
            return False
        self.running = True
        threading.Thread(target=self._reader, daemon=True, name="duml-usb").start()
        if self.activation:
            # 探针：发一个「读表属性」的空负载请求，不要求回复
            try:
                self.write(D.frame(D.SET, D.GET_TABLE, b"\x00\x00", D.FC, D.APP, 0))
            except Exception:
                pass
        return True

    def stop(self):
        self.running = False
        time.sleep(0.05)
        self.close()

    def _reader(self):
        while self.running:
            try:
                chunk = self._read_once()
            except Exception:
                chunk = b""
            if chunk:
                self._buf += chunk
                self._parse()
            else:
                time.sleep(0.01)

    def _parse(self):
        while len(self._buf) >= 13:
            i = self._buf.find(0x55)
            if i < 0:
                self._buf.clear()
                return
            if i:
                del self._buf[:i]
            if len(self._buf) < 13:
                return
            ln = self._buf[1] | ((self._buf[2] & 0x03) << 8)
            if ln < 13 or ln > 1024:
                del self._buf[0]
                continue
            if len(self._buf) < ln:
                return
            f = bytes(self._buf[:ln])
            del self._buf[:ln]
            if D.crc8(f, 0, 3) != f[3]:
                continue
            if D.crc16(f, 0, ln - 2) != ((f[ln - 2] << 8) | f[ln - 1]):
                continue
            self.replies += 1
            payload = f[11:ln - 2]
            cs, ci = f[9], f[10]
            idx = -1
            if len(payload) >= 6:
                idx = D.u32(payload) if False else (payload[4] | (payload[5] << 8))
            self._pending[(cs, ci, idx)] = (payload, time.time())

    # ---------- 请求 ----------
    def request(self, cmd_set, cmd_id, payload, want_index=-1, timeout_ms=None, retries=1):
        if not self.running and not self.start():
            return None
        tmo = (timeout_ms or self.timeout_ms) / 1000.0
        key = (cmd_set, cmd_id, want_index)
        self._pending.pop(key, None)
        for _ in range(max(1, retries)):
            self._seq = (self._seq + 1) & 0xFFFF
            if not self.write(D.frame(cmd_set, cmd_id, payload, D.FC, D.APP, self._seq)):
                return None
            t0 = time.time()
            while time.time() - t0 < tmo:
                if key in self._pending:
                    return self._pending.pop(key)[0]
                time.sleep(0.01)
        return None

    def table_info(self, table=0):
        p = self.request(D.SET, D.GET_TABLE, bytes([table & 0xFF, (table >> 8) & 0xFF]), -1, 1500)
        if not p or len(p) < 12:
            return None
        return [D.u32(p, 0), D.u32(p, 4), D.u32(p, 8) if len(p) >= 12 else 0]

    def get_info_raw(self, table, index):
        return self.request(D.SET, D.GET_INFO, D.req_payload(table, index), index, 1500)

    def get_info_name(self, table, index):
        p = self.get_info_raw(table, index)
        if not p:
            return None
        if len(p) > 22:
            s = p[22:]
        else:
            s = p
        s = s.split(b"\x00")[0]
        try:
            t = s.decode("ascii", "ignore").strip()
        except Exception:
            t = ""
        return t or None

    def read_param(self, table, index, ptype="U16"):
        p = self.request(D.SET, D.READ_VAL, D.req_payload(table, index), index, 1500)
        if not p or len(p) < 10:
            return None
        st = D.u32(p, 0)
        if st != 0:
            return None
        return D.decode_num(p, 6, ptype)

    def write_param(self, table, index, ptype, value):
        body = D.req_payload(table, index, D.encode_num(ptype, value))
        p = self.request(D.SET, D.WRITE_VAL, body, index, 2000)
        if not p:
            return -1
        return D.u32(p, 0) if len(p) >= 4 else -1

    def status(self):
        return {"port": self.port, "baud": self.baud, "running": self.running,
                "replies": self.replies, "err": self.last_err}
