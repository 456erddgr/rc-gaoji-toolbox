# -*- coding: utf-8 -*-
"""直接截程序的高清界面图（headless Edge，像素级，不受遮挡影响）。

用法：
  python tools/ui_shot.py restore overview app_perf
  python tools/ui_shot.py --all
  python tools/ui_shot.py --url "http://127.0.0.1:47800/ui/index.html?page=restore" shot

输出：tools/shots/<page>.png（2 倍缩放，1600x1000 逻辑像素 → 3200x2000）
"""
import io
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, "shots")

# 与 run_app.py 里 PAGES 的 id 对齐
DEFAULT_PAGES = [
    "overview", "perf", "memory", "fan", "root", "apps",
    "backup", "flash", "tune", "dji", "fw", "screen",
    "pad", "term", "goggles", "restore", "about",
]


def find_edge():
    cands = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for c in cands:
        if os.path.isfile(c):
            return c
    try:
        import winreg
        k = winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE,
                           r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe")
        p = winreg.QueryValueEx(k, None)[0]
        if p and os.path.isfile(p):
            return p
    except Exception:
        pass
    return None


def server_port():
    """从 run.log 里取 server on PORT，取不到就试 47800。"""
    log = os.path.join(ROOT, "run.log")
    try:
        with io.open(log, encoding="utf-8", errors="ignore") as f:
            for line in f:
                if "server on " in line:
                    try:
                        return int(line.split("server on ")[1].split()[0])
                    except Exception:
                        pass
    except Exception:
        pass
    return 47800


def wait_server(port, timeout=20):
    url = "http://127.0.0.1:%d/index.html" % port
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            urllib.request.urlopen(url, timeout=2).read(64)
            return True
        except urllib.error.HTTPError:
            return True
        except Exception:
            time.sleep(0.5)
    return False


def shot(edge, url, path, size="1600,1000", scale="2"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.isfile(path):
        try:
            os.remove(path)
        except Exception:
            pass
    prof = os.path.join(HERE, ".shot-profile")
    os.makedirs(prof, exist_ok=True)
    args = [
        edge,
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --disable-features=CalculateNativeWinOcclusion",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--disable-background-networking",
        "--user-data-dir=" + prof,
        "--window-size=" + size,
        "--force-device-scale-factor=" + scale,
        "--virtual-time-budget=15000",
        "--screenshot=" + path,
        url,
    ]
    subprocess.run(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
    ok = os.path.isfile(path) and os.path.getsize(path) > 2000
    return ok, (os.path.getsize(path) if os.path.isfile(path) else 0)


def main():
    import argparse
    ap=argparse.ArgumentParser()
    ap.add_argument('pages', nargs='*')
    ap.add_argument('--all', action='store_true')
    ap.add_argument('--height', type=int, default=1000)
    ap.add_argument('--size', default='1600x1000')
    a=ap.parse_args()
    size=f'1600x{a.height}'
    global SIZE
    SIZE=size

    edge = find_edge()
    if not edge:
        print("找不到 msedge.exe")
        return 2
    port = server_port()
    if not wait_server(port):
        print("本地服务没起来（端口 %d），先 python run_app.py" % port)
        return 3
    os.makedirs(OUT, exist_ok=True)

    targets = list(a.pages)
    if a.all:
        targets = list(DEFAULT_PAGES)
    if not targets:
        targets = ["restore"]

    base = "http://127.0.0.1:%d/index.html" % port
    fail = 0
    for t in targets:
        if t.startswith("http"):
            url, name = t, "shot"
        else:
            url, name = base + "?page=" + t + "&shot=1&theme=dark", t
        path = os.path.join(OUT, name + ".png")
        ok, n = shot(edge, url, path, SIZE)
        print("%-12s %s  %d bytes" % (name, "OK" if ok else "FAIL", n))
        if not ok:
            fail += 1
    print("输出目录: " + OUT)
    return 0 if fail == 0 else 1


if __name__ == "__main__":
    sys.exit(main())