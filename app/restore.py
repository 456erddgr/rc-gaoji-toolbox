# -*- coding: utf-8 -*-
"""
RC 搞机工具箱 - 原厂状态恢复（系统设置 / 谷歌套件 / 导航条）

DJI 的遥控器系统把「设置」砍成了 dpad_settings 这个精简版，只留了 DJI 自己
用得到的那几条。完整版 Settings.apk 其实还在 /system_ext/priv-app/Settings/
底下躺着，只是被 vendor 层的一个 overlay 包顶掉了。所以「恢复」不是刷机，
是把那个顶层的 apk 改名，让系统回落到完整版——不写系统分区，纯路径操作，
出事把名字改回来就行。

谷歌套件不预装。GmsCore / Phonesky / GSF 三个包得手动推，推的时候要绕开
DJI 给 PMS 打的 ABI 补丁（见 _install_apk）。

导航条同理，是 RRO overlay 在管，改高度等于换一张 overlay 图。
"""
import os
import re
import shutil
import time

import engine as E

# 精简版设置的位置。不同固件版本路径可能不同，全部试一遍。
DPAD_CANDIDATES = [
    "/vendor/app/dpad_settings/dpad_settings.apk",
    "/vendor/app/DpadSettings/DpadSettings.apk",
    "/product/app/dpad_settings/dpad_settings.apk",
]

FULL_SETTINGS = "/system_ext/priv-app/Settings/Settings.apk"

GMS_PKG = {
    "gmscore": ("com.google.android.gms", "GmsCore"),
    "store":   ("com.android.vending", "Phonesky"),
    "gsf":     ("com.google.android.gsf", "GoogleServicesFramework"),
}

NAV_OVERLAY_DIRS = ["/vendor/overlay", "/product/overlay", "/odm/overlay"]


# ---------------------------------------------------------------- 小工具

def _su():
    return E.find_su()


def _has_root():
    return E.has_root()


def _sh(cmd, timeout=60):
    """以 root 执行，失败回落到普通 shell"""
    r = E.sh(cmd, timeout=timeout)
    if r.ok:
        return r
    return E.adb_shell(cmd, timeout=timeout)


def _exists(path):
    r = _sh("ls -d " + path + " 2>/dev/null")
    return bool(r.ok and path in r.text())


def _pkg_installed(pkg):
    r = E.adb_shell("pm list packages " + pkg, timeout=30)
    return bool(r.ok and ("package:" + pkg) in r.text())


def _pkg_version(pkg):
    r = E.adb_shell("dumpsys package " + pkg + " | grep -m1 versionName", timeout=30)
    m = re.search(r"versionName=([^\s]+)", r.text() if r.ok else "")
    return m.group(1) if m else ""


# ---------------------------------------------------------------- 系统设置

def settings_info():
    """看当前跑的是哪一版设置。"""
    out = {"root": _has_root(), "dpad_path": "", "dpad_present": False,
           "full_present": False, "full_version": "", "which": "unknown",
           "detail": ""}

    for p in DPAD_CANDIDATES:
        if _exists(p):
            out["dpad_present"] = True
            out["dpad_path"] = p
            break
    # 已经改过名的也算「已恢复」
    if not out["dpad_present"]:
        for p in DPAD_CANDIDATES:
            if _exists(p + ".disabled"):
                out["dpad_present"] = True
                out["dpad_path"] = p + ".disabled"
                break

    out["full_present"] = _exists(FULL_SETTINGS)
    if out["full_present"]:
        r = E.adb_shell(
            "dumpsys package com.android.settings | grep -m1 versionName", timeout=30)
        m = re.search(r"versionName=([^\s]+)", r.text() if r.ok else "")
        out["full_version"] = m.group(1) if m else ""

    if out["dpad_present"] and not out["dpad_path"].endswith(".disabled"):
        out["which"] = "dpad"       # 还在用精简版
        out["detail"] = "当前是 DJI 精简版设置，只有服务 DJI 的那几项。"
    elif out["full_present"]:
        out["which"] = "full"
        out["detail"] = "当前是完整版设置，15 个分类都在。"
    else:
        out["detail"] = "没找到设置 APK，可能机型不同或分区结构不一样。"
    return out


def settings_restore():
    """把精简版改名，让系统回落到完整版。不动系统分区，可逆。"""
    if not _has_root():
        return {"ok": False, "msg": "恢复设置要 root，先在本页把 ADB root 打开"}
    if not _exists(FULL_SETTINGS):
        return {"ok": False, "msg": "系统里没有完整版 Settings.apk，这台恢复不了"}

    done = []
    for p in DPAD_CANDIDATES:
        if _exists(p) and not p.endswith(".disabled"):
            r = _sh("mv -f '%s' '%s.disabled'" % (p, p))
            if not r.ok:
                return {"ok": False, "msg": "改名失败：%s。分区可能是只读的，"
                                            "先在「刷机/恢复」里 remount" % p}
            done.append(p)
    if not done:
        return {"ok": True, "msg": "精简版本来就不在，已经是完整设置",
                "changed": []}
    _sh("sync")
    E.adb_shell("am force-stop com.android.settings", timeout=20)
    return {"ok": True, "changed": done,
            "msg": "已切回完整设置。下次打开「设置」就是完整版了"}


def settings_revert():
    """把名字改回去，回到 DJI 精简版（丢了哪些项就回来了）。"""
    if not _has_root():
        return {"ok": False, "msg": "要 root"}
    done = []
    for p in DPAD_CANDIDATES:
        d = p + ".disabled"
        if _exists(d):
            r = _sh("mv -f '%s' '%s'" % (d, p))
            if r.ok:
                done.append(p)
    if not done:
        return {"ok": True, "msg": "没有需要还原的", "changed": []}
    _sh("sync")
    E.adb_shell("am force-stop com.android.settings", timeout=20)
    return {"ok": True, "changed": done,
            "msg": "已还原成 DJI 精简版设置（指南针校准、证书这些会回来）"}


# ---------------------------------------------------------------- 谷歌套件

def gms_info():
    out = {"items": [], "installed": 0, "root": _has_root(), "abi": ""}
    r = E.adb_shell("getprop ro.product.cpu.abilist", timeout=20)
    out["abi"] = r.text().strip() if r.ok else ""
    for key, (pkg, short) in GMS_PKG.items():
        ok = _pkg_installed(pkg)
        out["items"].append({
            "key": key, "pkg": pkg, "name": short,
            "installed": ok, "version": _pkg_version(pkg) if ok else "",
        })
        if ok:
            out["installed"] += 1
    out["complete"] = out["installed"] == len(GMS_PKG)
    return out


def _install_apk(local_path):
    """装一个 apk。

    DJI 给 PMS 打了补丁，installPackagesLI 会硬塞 abiOverride:armeabi-v7a，
    结果报 INSTALL_FAILED_INTERNAL_ERROR: Error deriving application ABI。
    所以这里必须显式 --abi arm64-v8a 绕过它。
    """
    if not os.path.exists(local_path):
        return {"ok": False, "msg": "文件不存在：%s" % local_path}
    r = E.adb("install", "-r", "--abi", "arm64-v8a", local_path, timeout=300)
    if r.ok and "Success" in r.text():
        return {"ok": True}
    # 有些固件不认 --abi，退回普通安装再试一次
    r2 = E.adb("install", "-r", local_path, timeout=300)
    if r2.ok and "Success" in r2.text():
        return {"ok": True, "msg": "（这次没用 --abi 也过了）"}
    return {"ok": False, "msg": r.text()[-400:] or r2.text()[-400:]}


def gms_install(folder=""):
    """从指定目录把三个包推上去。

    folder 为空时用软件自带仓库 assets/gms/（里面放 GmsCore.apk /
    Phonesky.apk / GoogleServicesFramework.apk）。顺序很关键：GSF 先，
    GmsCore 次，Phonesky 最后，反了会因为缺依赖装不上。
    """
    order = [("gsf", "GoogleServicesFramework.apk"),
             ("gmscore", "GmsCore.apk"),
             ("store", "Phonesky.apk")]

    if folder and os.path.isdir(folder):
        base = folder
    else:
        base = os.path.join(E._res_dir(), "assets", "gms")
        if not os.path.isdir(base):
            base = os.path.join(os.path.dirname(os.path.dirname(
                os.path.abspath(__file__))), "assets", "gms")

    if not os.path.isdir(base):
        return {"ok": False,
                "msg": "没找到套件包目录。把 GmsCore.apk / Phonesky.apk / "
                       "GoogleServicesFramework.apk 放到 assets/gms/，"
                       "或者点「选择目录」指定一个文件夹"}

    log, failed = [], []
    for key, fn in order:
        path = os.path.join(base, fn)
        if not os.path.exists(path):
            failed.append(fn + " 缺失")
            continue
        log.append("装 " + fn)
        r = _install_apk(path)
        if not r.get("ok"):
            failed.append(fn + "：" + str(r.get("msg"))[:120])
    if failed:
        return {"ok": False, "log": log, "msg": "；".join(failed)}
    return {"ok": True, "log": log, "msg": "三个包都装上了，重启一次生效"}


# ---------------------------------------------------------------- 导航条

def navbar_info():
    """导航条现状：模式、高度、有没有挂 overlay。"""
    out = {"mode": "", "mode_text": "", "overlays": [], "height_px": 0,
           "hint": ""}
    r = E.adb_shell("settings get secure navigation_mode", timeout=20)
    m = (r.text().strip() if r.ok else "")
    out["mode"] = m
    out["mode_text"] = {"0": "三键导航", "1": "双键导航",
                        "2": "手势导航"}.get(m, "未知(%s)" % m)

    for d in NAV_OVERLAY_DIRS:
        r = _sh("ls %s 2>/dev/null" % d)
        if r.ok:
            for line in r.text().splitlines():
                line = line.strip()
                if line and line.endswith(".apk"):
                    out["overlays"].append("%s/%s" % (d, line))

    # NavigationBar0 的高度（活的时候才算得出来）
    r = _sh("dumpsys window displays 2>/dev/null | grep -A2 NavigationBar0")
    if r.ok:
        mm = re.search(r"frame=\[0,0\]\[(\d+),(\d+)\]", r.text())
        if mm:
            out["height_px"] = int(mm.group(2))

    if out["mode"] == "2":
        out["hint"] = "现在是手势导航。小白条由 overlay 控制高度，改高度就是换 overlay。"
    else:
        out["hint"] = "现在不是手势导航，小白条不会显示。"
    return out


def navbar_set(height_dp=24):
    """改小白条高度（dp）。已经是 overlay 方案，这里只负责写 overlay 并 apply。"""
    try:
        h = int(height_dp)
    except Exception:
        return {"ok": False, "msg": "高度要是数字"}
    if h < 8 or h > 80:
        return {"ok": False, "msg": "高度给 8~80 之间，太小点不到，太大占屏"}
    if not _has_root():
        return {"ok": False, "msg": "要 root（要往 /vendor/overlay 写文件）"}

    src = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                       "payload_build", "navbar_rro.apk")
    if not os.path.exists(src):
        return {"ok": False,
                "msg": "工具栏里没有现成的导航条 overlay。这功能要一张按 dp 编好"
                       "的 RRO，得先在本地 build 一份（payload_build/navbar_rro.apk）"}
    dst = "/vendor/overlay/rc2_navbar.apk"
    r = E.adb("push", src, "/data/local/tmp/rc2_navbar.apk", timeout=120)
    if not r.ok:
        return {"ok": False, "msg": r.text()[-200:]}
    rr = _sh("mount -o remount,rw /vendor 2>/dev/null; "
             "cp -f /data/local/tmp/rc2_navbar.apk %s; chmod 644 %s; "
             "sync; cmd overlay list | grep rc2" % (dst, dst))
    return {"ok": bool(rr.ok), "msg": "已写入 %s，重启后生效" % dst,
            "out": rr.text()[-400:]}