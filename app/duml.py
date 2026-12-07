# -*- coding: utf-8 -*-
"""PC 端 DUML 协议实现（移植自 lmdegreeds/djiparam 的 Duml.java，MIT License）

为什么能手写：djiparam 已经在 DJI RC 2（rc331）上把协议跑通了，代码是 MIT，
我们把它移植到 Python，让「电脑」也能调参——不用遥控器上再装 App。

协议要点（来自 Duml.java 的实测注释）：
  * 注入请求：127.0.0.1:40008   读取回包：127.0.0.1:40007
  * 帧：55 <len> <flag> <crc8> <src> <dst> <seq lo> <seq hi> 0x40 <cmdSet> <cmdId> <payload> <crc16 lo hi>
  * cmdSet 0x03 = 飞控；cmdId 0xE0 表属性 / 0xE1 参数信息 / 0xE2 读值 / 0xE3 写值
  * 请求负载：<table u16> 01 00 <index u16> [值]
  * 回包负载：<status u32><index u16><值>（读），status==0 才算成功
  * CRC 表取自 libdrone_hacks_lib.so，已用 55 0E 04 -> 0x66 校验

电脑上怎么连到这两个端口：`adb forward tcp:40007 tcp:40007` 与 `tcp:40008 tcp:40008`
（遥控器本机的回环端口被转发到 PC，DJI Fly 那边的镜像流最好是关掉，否则 40007 很挤）。
"""
import socket
import struct
import threading
import time

SET = 0x03          # cmd_set：飞控
APP = 0x02
FC = 0x03
GET_TABLE = 0xE0
GET_INFO = 0xE1
READ_VAL = 0xE2
WRITE_VAL = 0xE3

PORT_READ = 40007
PORT_INJECT = 40008

CRC8 = bytes([
    0x00,0x5E,0xBC,0xE2,0x61,0x3F,0xDD,0x83,0xC2,0x9C,0x7E,0x20,0xA3,0xFD,0x1F,0x41,
    0x9D,0xC3,0x21,0x7F,0xFC,0xA2,0x40,0x1E,0x5F,0x01,0xE3,0xBD,0x3E,0x60,0x82,0xDC,
    0x23,0x7D,0x9F,0xC1,0x42,0x1C,0xFE,0xA0,0xE1,0xBF,0x5D,0x03,0x80,0xDE,0x3C,0x62,
    0xBE,0xE0,0x02,0x5C,0xDF,0x81,0x63,0x3D,0x7C,0x22,0xC0,0x9E,0x1D,0x43,0xA1,0xFF,
    0x46,0x18,0xFA,0xA4,0x27,0x79,0x9B,0xC5,0x84,0xDA,0x38,0x66,0xE5,0xBB,0x59,0x07,
    0xDB,0x85,0x67,0x39,0xBA,0xE4,0x06,0x58,0x19,0x47,0xA5,0xFB,0x78,0x26,0xC4,0x9A,
    0x65,0x3B,0xD9,0x87,0x04,0x5A,0xB8,0xE6,0xA7,0xF9,0x1B,0x45,0xC6,0x98,0x7A,0x24,
    0xF8,0xA6,0x44,0x1A,0x99,0xC7,0x25,0x7B,0x3A,0x64,0x86,0xD8,0x5B,0x05,0xE7,0xB9,
    0x8C,0xD2,0x30,0x6E,0xED,0xB3,0x51,0x0F,0x4E,0x10,0xF2,0xAC,0x2F,0x71,0x93,0xCD,
    0x11,0x4F,0xAD,0xF3,0x70,0x2E,0xCC,0x92,0xD3,0x8D,0x6F,0x31,0xB2,0xEC,0x0E,0x50,
    0xAF,0xF1,0x13,0x4D,0xCE,0x90,0x72,0x2C,0x6D,0x33,0xD1,0x8F,0x0C,0x52,0xB0,0xEE,
    0x32,0x6C,0x8E,0xD0,0x53,0x0D,0xEF,0xB1,0xF0,0xAE,0x4C,0x12,0x91,0xCF,0x2D,0x73,
    0xCA,0x94,0x76,0x28,0xAB,0xF5,0x17,0x49,0x08,0x56,0xB4,0xEA,0x69,0x37,0xD5,0x8B,
    0x57,0x09,0xEB,0xB5,0x36,0x68,0x8A,0xD4,0x95,0xCB,0x29,0x77,0xF4,0xAA,0x48,0x16,
    0xE9,0xB7,0x55,0x0B,0x88,0xD6,0x34,0x6A,0x2B,0x75,0x97,0xC9,0x4A,0x14,0xF6,0xA8,
    0x74,0x2A,0xC8,0x96,0x15,0x4B,0xA9,0xF7,0xB6,0xE8,0x0A,0x54,0xD7,0x89,0x6B,0x35,
])

CRC16 = [
    0x0000,0x1189,0x2312,0x329B,0x4624,0x57AD,0x6536,0x74BF,
    0x8C48,0x9DC1,0xAF5A,0xBED3,0xCA6C,0xDBE5,0xE97E,0xF8F7,
    0x1081,0x0108,0x3393,0x221A,0x56A5,0x472C,0x75B7,0x643E,
    0x9CC9,0x8D40,0xBFDB,0xAE52,0xDAED,0xCB64,0xF9FF,0xE876,
    0x2102,0x308B,0x0210,0x1399,0x6726,0x76AF,0x4434,0x55BD,
    0xAD4A,0xBCC3,0x8E58,0x9FD1,0xEB6E,0xFAE7,0xC87C,0xD9F5,
    0x3183,0x200A,0x1291,0x0318,0x77A7,0x662E,0x54B5,0x453C,
    0xBDCB,0xAC42,0x9ED9,0x8F50,0xFBEF,0xEA66,0xD8FD,0xC974,
    0x4204,0x538D,0x6116,0x709F,0x0420,0x15A9,0x2732,0x36BB,
    0xCE4C,0xDFC5,0xED5E,0xFCD7,0x8868,0x99E1,0xAB7A,0xBAF3,
    0x5285,0x430C,0x7197,0x601E,0x14A1,0x0528,0x37B3,0x263A,
    0xDECD,0xCF44,0xFDDF,0xEC56,0x98E9,0x8960,0xBBFB,0xAA72,
    0x6306,0x728F,0x4014,0x519D,0x2522,0x34AB,0x0630,0x17B9,
    0xEF4E,0xFEC7,0xCC5C,0xDDD5,0xA96A,0xB8E3,0x8A78,0x9BF1,
    0x7387,0x620E,0x5095,0x411C,0x35A3,0x242A,0x16B1,0x0738,
    0xFFCF,0xEE46,0xDCDD,0xCD54,0xB9EB,0xA862,0x9AF9,0x8B70,
    0x8408,0x9581,0xA71A,0xB693,0xC22C,0xD3A5,0xE13E,0xF0B7,
    0x0840,0x19C9,0x2B52,0x3ADB,0x4E64,0x5FED,0x6D76,0x7CFF,
    0x9489,0x8500,0xB79B,0xA612,0xD2AD,0xC324,0xF1BF,0xE036,
    0x18C1,0x0948,0x3BD3,0x2A5A,0x5EE5,0x4F6C,0x7DF7,0x6C7E,
    0xA50A,0xB483,0x8618,0x9791,0xE32E,0xF2A7,0xC03C,0xD1B5,
    0x2942,0x38CB,0x0A50,0x1BD9,0x6F66,0x7EEF,0x4C74,0x5DFD,
    0xB58B,0xA402,0x9699,0x8710,0xF3AF,0xE226,0xD0BD,0xC134,
    0x39C3,0x284A,0x1AD1,0x0B58,0x7FE7,0x6E6E,0x5CF5,0x4D7C,
    0xC60C,0xD785,0xE51E,0xF497,0x8028,0x91A1,0xA33A,0xB2B3,
    0x4A44,0x5BCD,0x6956,0x78DF,0x0C60,0x1DE9,0x2F72,0x3EFB,
    0xD68D,0xC704,0xF59F,0xE416,0x90A9,0x8120,0xB3BB,0xA232,
    0x5AC5,0x4B4C,0x79D7,0x685E,0x1CE1,0x0D68,0x3FF3,0x2E7A,
    0xE70E,0xF687,0xC41C,0xD595,0xA12A,0xB0A3,0x8238,0x93B1,
    0x6B46,0x7ACF,0x4854,0x59DD,0x2D62,0x3CEB,0x0E70,0x1FF9,
    0xF78F,0xE606,0xD49D,0xC514,0xB1AB,0xA022,0x92B9,0x8330,
    0x7BC7,0x6A4E,0x58D5,0x495C,0x3DE3,0x2C6A,0x1EF1,0x0F78,
]


def crc8(data, off=0, length=None):
    if length is None:
        length = len(data) - off
    c = 0x77
    for i in range(off, off + length):
        c = CRC8[(c ^ (data[i] & 0xFF)) & 0xFF]
    return c


def crc16(data, off=0, length=None):
    if length is None:
        length = len(data) - off
    c = 0x3692
    for i in range(off, off + length):
        c = (CRC16[(c ^ (data[i] & 0xFF)) & 0xFF] ^ (c >> 8)) & 0xFFFF
    return c


def frame(cmd_set, cmd_id, payload, dst=FC, src=APP, seq=0):
    payload = bytes(payload)
    n = 13 + len(payload)
    b = bytearray(n)
    b[0] = 0x55
    b[1] = n & 0xFF
    b[2] = (1 << 2) | ((n >> 8) & 3)
    b[3] = crc8(b, 0, 3)
    b[4] = src
    b[5] = dst
    b[6] = seq & 0xFF
    b[7] = (seq >> 8) & 0xFF
    b[8] = 0x40
    b[9] = cmd_set & 0xFF
    b[10] = cmd_id & 0xFF
    b[11:11 + len(payload)] = payload
    c = crc16(b, 0, n - 2)
    b[n - 2] = c & 0xFF
    b[n - 1] = (c >> 8) & 0xFF
    return bytes(b)


def req_payload(table, index, value=None):
    v = bytes(value) if value else b""
    return struct.pack("<H", table) + b"\x01\x00" + struct.pack("<H", index) + v


def u32(p, off=0):
    return struct.unpack_from("<I", p, off)[0]


def width(t):
    return {"U8": 1, "I8": 1, "U16": 2, "I16": 2, "U32": 4, "I32": 4,
            "U64": 8, "I64": 8, "F32": 4, "F64": 8}.get(t, 2)


def decode_num(p, off, t):
    if t in ("F32", "F64"):
        return struct.unpack_from("<f" if t == "F32" else "<d", p, off)[0]
    w = width(t)
    v = int.from_bytes(p[off:off + w], "little", signed=False)
    if t.startswith("I"):
        bits = w * 8
        if v >= (1 << (bits - 1)):
            v -= (1 << bits)
    return v


def encode_num(t, value):
    if t in ("F32", "F64"):
        return struct.pack("<f" if t == "F32" else "<d", float(value))
    return int(value).to_bytes(width(t), "little", signed=t.startswith("I"))


class Duml(object):
    """一个常驻 40007 读线程 + 每次注入 40008；请求按 (set,id,index) 匹配回包。"""

    def __init__(self, host="127.0.0.1", timeout_ms=800):
        self.host = host
        self.timeout_ms = timeout_ms
        self.replies = []
        self.lock = threading.Lock()
        self._seq = 0
        self._frames = 0
        self.running = False
        self._th = None
        self.last_err = ""
        self.serial = ""
        self.codes = []

    # ---------- 生命周期 ----------
    def start(self):
        if self.running:
            return True
        try:
            s = socket.create_connection((self.host, PORT_READ), timeout=3)
        except Exception as e:
            self.last_err = "连不上遥控器的 DUML 读取口 %d：%s（要先 adb forward）" % (PORT_READ, e)
            return False
        self._rsock = s
        self.running = True
        self._th = threading.Thread(target=self._reader, args=(s,), daemon=True)
        self._th.start()
        return True

    def stop(self):
        self.running = False
        try:
            self._rsock.close()
        except Exception:
            pass

    def _reader(self, s):
        buf = bytearray()
        s.settimeout(1.0)
        while self.running:
            try:
                chunk = s.recv(4096)
            except socket.timeout:
                continue
            except Exception:
                break
            if not chunk:
                break
            buf += chunk
            i = 0
            while i < len(buf):
                if buf[i] != 0x55:
                    i += 1
                    continue
                if i + 4 > len(buf):
                    break
                n = buf[i + 1] | ((buf[i + 2] & 3) << 8)
                if n < 13 or i + n > len(buf):
                    if i + n > len(buf) and n >= 13:
                        break
                    i += 1
                    continue
                if crc8(buf, i, 3) != buf[i + 3]:
                    i += 1
                    continue
                exp = buf[i + n - 2] | (buf[i + n - 1] << 8)
                if crc16(buf, i, n - 2) != exp:
                    i += 1
                    continue
                src = buf[i + 4]
                typ = buf[i + 8]
                cmd_set = buf[i + 9]
                cmd_id = buf[i + 10]
                pl = bytes(buf[i + 11:i + n - 2])
                idx = -1
                if cmd_set == SET and cmd_id in (GET_INFO, READ_VAL, WRITE_VAL) and len(pl) >= 6:
                    idx = pl[4] | (pl[5] << 8)
                with self.lock:
                    self._seq += 1
                    # 回包识别：djiparam（实测可用）只认 b[8] 置了 0x80 的帧。
                    # 但我们再兜一层：源地址是 FC(0x03) 的帧也当候选，
                    # 免得个别固件不置标志位就把真回包全过滤掉。
                    is_reply = bool(typ & 0x80)
                    is_fc = (src == FC)
                    if is_reply or is_fc:
                        self.replies.append((self._seq, cmd_set, cmd_id, idx, pl, src,
                                             is_reply))
                        if len(self.replies) > 4096:
                            del self.replies[:1024]
                    self._frames += 1
                    # 被动抓机型代号：cmd_set 0x00 的版本广播里有 rc331/wa151 这类代号
                    if cmd_set == 0x00:
                        self._scan_codes(pl)
                    if cmd_set == 0x51 or (src == FC and cmd_set == 0x00 and cmd_id == 0x01):
                        s = self._ascii_run(pl, 8)
                        if len(s) > len(self.serial):
                            self.serial = s
                i += n
            del buf[:i]

    @staticmethod
    def _ascii_run(p, minlen=4):
        best = ""
        cur = ""
        for b in p:
            if 0x30 <= b <= 0x39 or 0x41 <= b <= 0x5A or 0x61 <= b <= 0x7A:
                cur += chr(b)
                if len(cur) > len(best):
                    best = cur
            else:
                cur = ""
        return best if len(best) >= minlen else ""

    def _scan_codes(self, pl):
        """从版本广播里认机型代号：4~7 位「两个字母 + 数字」。"""
        try:
            txt = pl.decode("latin-1")
        except Exception:
            return
        import re as _re
        for m in _re.finditer(r"[A-Za-z]{2}[0-9]{2,5}", txt):
            c = m.group(0).lower()
            if 4 <= len(c) <= 7 and c not in self.codes:
                self.codes.append(c)
                if len(self.codes) > 16:
                    del self.codes[:-16]

    # ---------- 请求 ----------
    def request(self, cmd_set, cmd_id, payload, want_index=-1, timeout_ms=None, retries=1):
        """注入一次并等回包。回包按 (set, id, index) 匹配，倒序扫最新的那条。

        读操作（GET_*/READ_VAL）默认重试一次并用自适应超时，避免偶发丢包直接判失败。
        """
        tmo = (timeout_ms or self.timeout_ms) / 1000.0
        if not self.running and not self.start():
            return None
        for attempt in range(retries + 1):
            if attempt:
                time.sleep(0.18)
            with self.lock:
                mark = self._seq
            pkt = frame(cmd_set, cmd_id, payload)
            try:
                s = socket.create_connection((self.host, PORT_INJECT), timeout=2)
                s.sendall(pkt)
                s.close()
            except Exception as e:
                self.last_err = "注入失败（端口 %d）：%s" % (PORT_INJECT, e)
                return None
            t0 = time.time()
            while time.time() - t0 < tmo:
                with self.lock:
                    items = list(self.replies)
                for seq, cs, ci, idx, pl, src, is_reply in reversed(items):
                    if seq <= mark:
                        break
                    if cs == cmd_set and ci == cmd_id and (want_index < 0 or idx == want_index):
                        return pl
                time.sleep(0.01)
        return None

    # ---------- 高层 ----------
    def table_info(self, table):
        pl = self.request(SET, GET_TABLE, struct.pack("<H", table), -1, retries=1)
        if not pl or len(pl) < 12:
            return None
        status = pl[0] | (pl[1] << 8)
        if status != 0:
            return None
        return {"crc": u32(pl, 4), "count": u32(pl, 8)}

    def get_info_raw(self, table, index):
        return self.request(SET, GET_INFO, struct.pack("<HH", table, index), index)

    def get_info_name(self, table, index):
        pl = self.get_info_raw(table, index)
        if not pl:
            return None
        if u32(pl, 0) != 0:
            return ""
        end = len(pl)
        while end > 0 and pl[end - 1] == 0:
            end -= 1
        start = end
        while start > 0 and 0x20 <= pl[start - 1] < 0x7F:
            start -= 1
        return pl[start:end].decode("ascii", "replace")

    def read_param(self, table, index, ptype="U16"):
        pl = self.request(SET, READ_VAL, req_payload(table, index), index, retries=1)
        if not pl or len(pl) < 6:
            return None
        if u32(pl, 0) != 0:
            return None
        try:
            return decode_num(pl, 6, ptype)
        except Exception:
            return None

    def write_param(self, table, index, ptype, value):
        pl = self.request(SET, WRITE_VAL, req_payload(table, index, encode_num(ptype, value)), index,
                          timeout_ms=max(1200, self.timeout_ms), retries=2)
        if not pl:
            return -1
        return u32(pl, 0)

    def status(self):
        return {"running": self.running, "replies": len(self.replies),
                "frames": self._frames, "codes": list(self.codes),
                "serial": self.serial, "err": self.last_err,
                "serial": self.serial, "codes": list(self.codes)[:12]}
