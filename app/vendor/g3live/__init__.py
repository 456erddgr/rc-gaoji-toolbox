"""G3 实时画面接收（自实现，协议来自 goggle-3-liveview 的公开描述，MIT）。"""
import os, random, socket, struct, subprocess, sys, threading, time

LOCAL_IP = "192.168.60.1"
GOGGLES_IP = "192.168.60.2"
LOCAL_PORT = 12346
PEER_PORT = 9003


def _xor(b):
    r = 0
    for i in range(7):
        r ^= b[i]
    return r


class Protocol:
    def __init__(self, session=None):
        self.session = session if session is not None else random.randint(0, 0xFFFF)
        self.units = {}
        self.order = []
        self.video_bytes = 0

    def handshake(self):
        b = bytearray([
            0x30, 0x80, 0, 0, 0, 0, 0, 0, 0xd0, 0xe9, 0x64, 0, 0x64, 0, 0xc0, 0x05,
            0x14, 0, 0, 0x0a, 0, 0x64, 0, 0x64, 0, 0xc0, 0x05, 0x14, 0, 0, 0x64, 0,
            0x14, 0x64, 0, 0xc0, 0x05, 0x14, 0, 0, 0x64, 0, 1, 1, 4, 0x0a, 2])
        struct.pack_into("<H", b, 2, self.session)
        b[7] = _xor(b)
        return bytes(b)

    def ack(self, seq):
        b = bytearray([0x1e, 0x80, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0xd0, 0xe9,
                       0xd0, 0xe9, 0, 0, 0xd0, 0xe9, 0xd8, 0xe9, 0, 0, 0, 0, 0, 0])
        struct.pack_into("<H", b, 2, self.session)
        struct.pack_into("<H", b, 8, seq)
        struct.pack_into("<H", b, 10, seq)
        b[7] = _xor(b)
        return bytes(b)

    def accept(self, m):
        """返回 (frame|None, ack|None, handshake_ok)"""
        if len(m) < 8:
            return None, None, False
        if (struct.unpack_from("<H", m, 0)[0] & 0x7FFF) != len(m):
            return None, None, False
        if struct.unpack_from("<H", m, 2)[0] != self.session:
            return None, None, False
        if m[7] != _xor(m):
            return None, None, False
        if m[6] == 0:
            return None, None, True
        if m[6] != 2 or len(m) < 20:
            return None, None, False
        count = m[17] & 0x7F
        part = (m[17] >> 7) | (m[18] << 1) | (m[19] << 9)
        if count == 0 or part >= count:
            return None, None, False
        seq = struct.unpack_from("<H", m, 4)[0]
        key = ((seq & 0xFFF8) - part * 8) & 0xFFFF
        if key not in self.units:
            if len(self.units) >= 32:
                self.units.pop(self.order.pop(0), None)
            self.units[key] = {"parts": [None] * count, "got": 0, "done": False}
            self.order.append(key)
        u = self.units[key]
        a = self.ack(seq) if part + 1 == count else None
        if u["done"] or u["parts"][part] is not None or len(u["parts"]) != count:
            return None, a, False
        u["parts"][part] = bytes(m[20:])
        self.video_bytes += len(m) - 20
        u["got"] += 1
        if u["got"] != count:
            return None, a, False
        frame = b"".join(u["parts"])
        u["parts"] = None
        u["done"] = True
        return frame, a, False


def find_goggles_adapter():
    """返回 USB RNDIS 适配器名字（VID_2CA3）。"""
    ps = ("Get-NetAdapter | Where-Object { $_.InterfaceDescription -match 'RNDIS|Remote NDIS' } "
          "| Select-Object -ExpandProperty Name")
    try:
        out = subprocess.run(["powershell", "-NoProfile", "-Command", ps],
                             capture_output=True, text=True, timeout=25)
        names = [l.strip() for l in out.stdout.splitlines() if l.strip()]
        return names[0] if names else ""
    except Exception:
        return ""


def ensure_ip(adapter):
    """把适配器设成 192.168.60.1/24。"""
    if not adapter:
        return False, "没找到眼镜的 USB 网卡（先关眼镜再插线开机）"
    try:
        subprocess.run(["netsh", "interface", "ip", "set", "address",
                        'name=%s' % adapter, "static", LOCAL_IP, "255.255.255.0"],
                       capture_output=True, text=True, timeout=25)
        return True, adapter
    except Exception as e:
        return False, str(e)[:60]
