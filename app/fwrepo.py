# -*- coding: utf-8 -*-
"""固件仓库（DankDroneDownloader 数据源的中文原生实现）

为什么要这个模块：
  DJI 官方固件接口 firmware-dl.djicorp.com 在多数网络下 DNS 直接不存在（实测
  Non-existent domain），但 DankDroneDownloader 的 Web 端（www.dankdronedownloader.com）
  仍然提供「原始固件」的目录与下载，且覆盖到遥控器本体：
  rm330=DJI RC、rc331=DJI RC 2、rm510=RC Pro、rm510b=RC Pro Enterprise、
  rm700=RC Plus、rc520=RC Pro 2、rm500=Smart Controller。
  本模块把它的目录与下载流程做成我们自己的中文接口：
    目录页 -> 三个内联 JSON（品牌/机型、机型/版本、机型版本/类别）
    预览   -> POST download/preview  拿 SHA256、Anti-Rollback、更新说明
    下载   -> POST download/start    带 dl_sha256，返回 application/octet-stream
  全部用标准库 urllib，不引第三方依赖，装完即用。

注意（诚实边界）：
  1) 这是第三方归档源，不是大疆官方；文件是否原厂、能否被你的机型接受，取决于
     机型的安全校验（Anti-Rollback / 签名）。我们不承诺「刷了就好」。
  2) 下载只做「拿到文件 + 校验 SHA256」，写盘/刷写仍由用户自己决定。
  3) 官方域名不可达时本模块会失败，失败信息原样带出，不假装成功。
"""
import html as _htmlmod
import io
import json
import os
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = "https://www.dankdronedownloader.com/DDD2/app"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0 Safari/537.36 RC-Toolbox")

try:
    import engine as _E
    _BASE_OUT = _E.OUT
except Exception:
    _BASE_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out")
OUT = os.path.join(_BASE_OUT, "fwrepo")
CACHE = os.path.join(OUT, "catalog.json")
CACHE_TTL = 12 * 3600

# 中文名（遥控器优先，其余按需覆盖；没有的就用原名）
CN = {
    "rm330": "DJI RC（一代遥控器）",
    "rc331": "DJI RC 2（本条机型的遥控器）",
    "rm510": "RC Pro",
    "rm510b": "RC Pro 企业版",
    "rm510bv": "RC Pro 企业版(v)",
    "rm700": "RC Plus",
    "rm700_enterprise": "RC Plus 企业版",
    "rc520": "RC Pro 2",
    "rc701": "企业遥控器 Enterprise RC",
    "rm500": "Smart Controller 带屏遥控器",
    "rc151": "RC-N2",
    "rc151b-wa150": "RC-N3",
    "rc-n1c-wa1617": "RC-N1（Mini 4K）",
}

_CT = {"v": None, "t": 0.0}
_DL = {"running": False, "code": "", "ver": "", "done": 0, "total": 0,
       "path": "", "err": "", "cancel": False, "speed": 0.0, "t0": 0.0}


def _hdr(extra=None):
    h = {"User-Agent": UA, "Accept": "*/*", "Accept-Language": "zh-CN,zh;q=0.9"}
    if extra:
        h.update(extra)
    return h


def _get(url, timeout=12):
    r = urllib.request.Request(url, headers=_hdr())
    with urllib.request.urlopen(r, timeout=timeout) as resp:
        return resp.read()


def _post(url, data, timeout=20):
    body = urllib.parse.urlencode(data).encode()
    h = _hdr({"Content-Type": "application/x-www-form-urlencoded"})
    r = urllib.request.Request(url, data=body, headers=h, method="POST")
    with urllib.request.urlopen(r, timeout=timeout) as resp:
        return resp.read()


def _grab(html, name):
    m = re.search(r"const %s = (\{.*?\});" % name, html, re.S)
    if not m:
        raise ValueError("目录页里没找到 %s（站点结构可能变了）" % name)
    return json.loads(m.group(1))


OFFLINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fw_catalog.json")


def _offline_catalog():
    try:
        return json.load(io.open(OFFLINE, encoding="utf-8"))
    except Exception:
        return None


def catalog(force=False):
    """返回 {models:{brand:{code:name}}, versions:{brand-code:{ver:True}}, cats:{brand-code-ver:{cat:True}}, ts}"""
    now = time.time()
    if not force and _CT["v"] is not None and now - _CT["t"] < CACHE_TTL:
        return _CT["v"]
    if not force and os.path.isfile(CACHE):
        try:
            d = json.load(io.open(CACHE, encoding="utf-8"))
            if now - float(d.get("ts", 0)) < CACHE_TTL:
                _CT["v"], _CT["t"] = d, float(d.get("ts", now))
                return d
        except Exception:
            pass
    try:
        html = _get(BASE + "/", timeout=12).decode("utf-8", "replace")
    except Exception as e:
        off = _offline_catalog()
        if off:
            off = dict(off)
            off["src"] = "offline"
            _CT["v"], _CT["t"] = off, now
            return off
        raise RuntimeError("连不上固件源：%s" % e)
    d = {
        "models": _grab(html, "wmOptions"),
        "versions": _grab(html, "versionOptions"),
        "cats": _grab(html, "categoryOptions"),
        "ts": now,
        "src": "live",
    }
    try:
        os.makedirs(OUT, exist_ok=True)
        io.open(CACHE, "w", encoding="utf-8").write(json.dumps(d, ensure_ascii=False))
    except Exception:
        pass
    _CT["v"], _CT["t"] = d, now
    return d


def _ver_key(v):
    return [int(x) if x.isdigit() else 0 for x in re.split(r"[.\-]", v)]


def models(brand="DJI", rc_only=False):
    d = catalog()
    mp = d["models"].get(brand, {})
    out = []
    for code, name in mp.items():
        n = len(d["versions"].get("%s-%s" % (brand, code), {}))
        if rc_only and not (str(code).lower().startswith("rc") or str(code).lower().startswith("rm")):
            continue
        out.append({"code": code, "name": name, "cn": CN.get(code, name), "versions": n})
    out.sort(key=lambda x: (0 if x["code"] in CN else 1, -x["versions"], x["name"]))
    return {"ok": True, "brand": brand, "items": out}


def versions(code, brand="DJI"):
    d = catalog()
    vs = d["versions"].get("%s-%s" % (brand, code), {})
    lst = sorted(vs.keys(), key=_ver_key, reverse=True)
    return {"ok": True, "code": code, "items": lst}


def categories(code, ver, brand="DJI"):
    d = catalog()
    c = d["cats"].get("%s-%s-%s" % (brand, code, ver), {})
    return {"ok": True, "items": sorted(c.keys())}


def preview(code, ver, cat="", brand="DJI"):
    if not cat:
        cs = categories(code, ver, brand)["items"]
        if not cs:
            return {"ok": False, "why": "这个版本没有可用类别"}
        cat = cs[0]
    try:
        html = _post(BASE + "/download/preview",
                     {"brand": brand, "model": code, "version": ver, "category": cat}).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return {"ok": False, "why": "预览失败：HTTP %s" % e.code}
    except Exception as e:
        return {"ok": False, "why": "预览失败（网络不通或站点变了）：%s" % e}

    def pick(label):
        m = re.search(label + r"\s*</span>\s*<[^>]*>\s*([^<]{1,120})", html)
        return (m.group(1).strip() if m else "")

    sha = ""
    m = re.search(r'name="dl_sha256" value="([0-9A-Fa-f]{64})"', html)
    if m:
        sha = m.group(1).upper()
    txt = re.sub(r"<[^>]+>", " ", html)
    txt = re.sub(r"\s+", " ", txt)
    ar = ""
    m = re.search(r"Anti-Rollback ([\d\.]+)", txt)
    if m:
        ar = m.group(1)
    notes = ""
    m = re.search(r"Release Notes (.{0,600}?) DankDroneDownloader is not affiliated", txt)
    if m:
        notes = m.group(1).strip()
    else:
        m = re.search(r"Release Notes (.{0,400})", txt)
        notes = m.group(1).strip() if m else ""
    if not sha:
        return {"ok": False, "why": "没解析到 SHA256（站点结构可能变了）", "raw": txt[:300]}
    return {"ok": True, "code": code, "ver": ver, "category": cat, "sha256": sha,
            "anti_rollback": ar, "notes": _htmlmod.unescape(notes)[:600],
            "cn": CN.get(code, code), "brand": brand}


def state():
    d = dict(_DL)
    if d["running"] and d["t0"]:
        el = max(0.001, time.time() - d["t0"])
        d["speed"] = round(d["done"] / el / 1048576.0, 2)
    return d


def cancel():
    _DL["cancel"] = True
    return {"ok": True}


def _run_download(code, ver, cat, brand, dest_dir, expect_sha):
    url = BASE + "/download/start"
    body = urllib.parse.urlencode({"dl_sha256": expect_sha, "client_id": ""}).encode()
    h = _hdr({"Content-Type": "application/x-www-form-urlencoded"})
    req = urllib.request.Request(url, data=body, headers=h, method="POST")
    os.makedirs(dest_dir, exist_ok=True)
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            name = "firmware.bin"
            cd = resp.headers.get("content-disposition", "")
            m = re.search(r'filename="?([^";]+)"?', cd)
            if m:
                name = m.group(1)
            total = int(resp.headers.get("content-length") or 0)
            path = os.path.join(dest_dir, name)
            _DL.update({"running": True, "code": code, "ver": ver, "done": 0,
                        "total": total, "path": path, "err": "", "t0": time.time()})
            tmp = path + ".part"
            with open(tmp, "wb") as f:
                while True:
                    if _DL["cancel"]:
                        _DL["err"] = "已取消"
                        break
                    chunk = resp.read(262144)
                    if not chunk:
                        break
                    f.write(chunk)
                    _DL["done"] += len(chunk)
            if _DL["cancel"]:
                try:
                    os.remove(tmp)
                except Exception:
                    pass
            else:
                os.replace(tmp, path)
    except Exception as e:
        _DL["err"] = "下载失败：%s" % e
    finally:
        _DL["running"] = False


def download(code, ver, cat="", brand="DJI", dest_dir=None):
    if _DL["running"]:
        return {"ok": False, "why": "已经有任务在下载，先取消或等它结束"}
    p = preview(code, ver, cat, brand)
    if not p.get("ok"):
        return p
    if not dest_dir:
        dest_dir = os.path.join(OUT, "files", code)
    _DL.update({"running": True, "code": code, "ver": ver, "done": 0, "total": 0,
                "path": "", "err": "", "cancel": False, "t0": time.time(), "speed": 0.0})
    t = threading.Thread(target=_run_download,
                         args=(code, ver, p["category"], brand, dest_dir, p["sha256"]),
                         daemon=True)
    t.start()
    return {"ok": True, "sha256": p["sha256"], "category": p["category"], "dest": dest_dir}


def verify(path, expect_sha256):
    """下完自己再核一遍，不一致就算失败（不给假成功）"""
    import hashlib
    if not os.path.isfile(path):
        return {"ok": False, "why": "文件不存在：%s" % path}
    h = hashlib.sha256()
    size = 0
    with open(path, "rb") as f:
        while True:
            b = f.read(1 << 20)
            if not b:
                break
            h.update(b)
            size += len(b)
    got = h.hexdigest().upper()
    ok = (got == (expect_sha256 or "").upper())
    return {"ok": ok, "size": size, "sha256": got,
            "why": "" if ok else "SHA256 不一致：可能是下载中断或被替换，请重新下载"}
