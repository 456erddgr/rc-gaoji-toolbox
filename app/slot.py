# -*- coding: utf-8 -*-
"""系统槽位（A/B）切换。

背景（为什么要有这一页）：
  这台遥控器是 A/B 双槽设备（current-slot = b，同时存在 boot_a / boot_b）。
  A/B 的本意是 OTA 失败回滚，但同样的机制可以拿来「装第二个系统」：
  Android 留在 b，另一个系统（比如鸿蒙移植包）放 a，切槽就等于切系统。

两条红线（都是实测出来的，不是猜的）：
  1. Android 系统里没有 bootctl（`/system/bin/sh: bootctl: inaccessible or not found`），
     所以「在系统里点一下切槽」做不到。
  2. misc 分区偏移 2048 的 AOSP 字段 slot_suffix 在这台机器上是空的，
     高通 ABL 不读它，往里写不会切槽（试过，无效）。

  因此唯一可靠的路是 fastboot：reboot bootloader → `fastboot set_active a|b` → reboot。
  好消息是切槽写坏也不会变砖：实测「a 槽里放一个起不来的镜像」，ABL 试完会自己回退到 b。
"""
import time

import engine as E

SLOTS = ("a", "b")


def _suffix():
    """当前槽位后缀，返回 'a' / 'b' / ''"""
    s = (E._getprop("ro.boot.slot_suffix") or "").strip()
    if not s:
        s = (E._getprop("ro.boot.slot") or "").strip()
    return s.lstrip("_")


def _other(slot):
    return "b" if slot == "a" else "a"


def _fastboot_ready():
    """fastboot 里有没有设备（用极短的超时，避免界面卡住）"""
    try:
        r = E._run([E.FASTBOOT, "devices"], timeout=8)
        lines = [x for x in (r.text() or "").splitlines() if x.strip()]
        return bool(lines), (lines[0] if lines else "")
    except Exception:
        return False, ""


def _read_slot_fb():
    try:
        r2 = E._run([E.FASTBOOT, "getvar", "current-slot"], timeout=10)
        for line in (r2.text() or "").splitlines():
            if line.lower().startswith("current-slot:"):
                return line.split(":", 1)[1].strip().lstrip("_")
    except Exception:
        pass
    return ""


def status():
    """当前槽位 / 另一个槽 / 连接模式 / BL 状态。任何一项读不到都如实说明。"""
    d = {"ok": True, "slots": list(SLOTS)}
    adb_on = E.is_connected()
    fb_on, fb_dev = _fastboot_ready()
    mode = "fastboot" if fb_on else ("adb" if adb_on else "none")
    d["mode"] = mode
    d["fastboot_dev"] = fb_dev if fb_on else ""

    cur = _suffix() if adb_on else ""
    if not cur and fb_on:
        cur = _read_slot_fb()

    d["current"] = cur
    d["other"] = _other(cur) if cur else ""
    d["verified"] = (E._getprop("ro.boot.verifiedbootstate") or "").strip() if adb_on else ""
    d["locked"] = (E._getprop("ro.boot.flash.locked") or "").strip() if adb_on else ""

    if mode == "none":
        d["why"] = "没有检测到设备：插 USB 并在遥控器上允许调试（或先进 fastboot）。"
    elif mode == "adb" and not cur:
        d["why"] = "已连上系统，但读不到槽位属性（这台 ROM 可能没导出 ro.boot.slot_suffix）。"
    else:
        d["why"] = ""
    return d


def set_slot(target, on_log=None):
    """把活动槽切到 target（'a' / 'b'）。必须在 fastboot 里执行。"""
    d = {"target": target}
    t = (target or "").strip().lower().lstrip("_")
    if t not in SLOTS:
        return False, "槽位只能是 a 或 b（收到：%r）" % (target,), d

    fb_on, fb_dev = _fastboot_ready()
    if not fb_on:
        return (False,
                "现在不在 Fastboot 模式，切不了槽。先点「进入 Fastboot」"
                "（系统里没有 bootctl，只能靠 fastboot 写）。", d)
    d["fastboot_dev"] = fb_dev

    if on_log:
        on_log("把活动槽切到 %s …" % t)
    r = E._run([E.FASTBOOT, "set_active", t], timeout=30)
    out = (r.text() or "").strip()
    d["set_active"] = out
    if not r.ok or "OKAY" not in out.upper():
        return False, "set_active %s 失败：%s" % (t, out[-200:] or "无输出"), d

    cur = _read_slot_fb()
    d["readback"] = cur
    if cur and cur != t:
        return False, "写是返回 OKAY，但回读是 %s（请重启后确认）" % cur, d

    if on_log:
        on_log("已切到 %s 槽。点「重启」才会真正生效。" % t)
    return True, "已把活动槽切到 %s。重启后生效。" % t, d


def to_fastboot(on_log=None):
    """从系统重启进 fastboot"""
    if not E.is_connected():
        return False, "没有检测到设备（adb 不在线）。", {}
    if on_log:
        on_log("重启到 Fastboot …")
    r = E.adb("reboot", "bootloader", timeout=30)
    return r.ok, ("已下发重启；等 10~20 秒后点「刷新状态」。" if r.ok else (r.text() or "")[-200:]), {}


def reboot_system(on_log=None):
    """从 fastboot 重启回系统"""
    fb_on, _ = _fastboot_ready()
    if not fb_on:
        return False, "现在不在 Fastboot 模式。", {}
    if on_log:
        on_log("重启回系统 …")
    r = E._run([E.FASTBOOT, "reboot"], timeout=30)
    return r.ok, ("已下发重启，等 40~60 秒。" if r.ok else (r.text() or "")[-200:]), {}


def switch_and_reboot(target, on_log=None, wait_s=90):
    """一键：重启进 fastboot → set_active target → 重启。

    wait_s 是等 fastboot 设备出现的最长秒数（实测进 fastboot 约 25 秒）。
    全程只走 fastboot，不写任何系统分区；目标槽起不来时 ABL 会自己回退。
    """
    t = (target or "").strip().lower().lstrip("_")
    d = {"target": t, "steps": []}
    if t not in SLOTS:
        return False, "槽位只能是 a 或 b（收到：%r）" % (target,), d

    def step(msg):
        d["steps"].append(msg)
        if on_log:
            on_log(msg)

    adb_on = E.is_connected()
    fb_on, _ = _fastboot_ready()

    if not adb_on and not fb_on:
        return False, "没有检测到设备（adb / fastboot 都不在线）。", d

    if adb_on and not fb_on:
        step("① 重启到 Fastboot …")
        r = E.adb("reboot", "bootloader", timeout=30)
        if not r.ok:
            return False, "下发 reboot bootloader 失败：%s" % (r.text() or "")[-160:], d
        step("② 等 fastboot 出现（最多 %d 秒）…" % wait_s)
        deadline = time.time() + wait_s
        got = False
        while time.time() < deadline:
            if _fastboot_ready()[0]:
                got = True
                break
            time.sleep(3)
        if not got:
            return False, "等了 %d 秒还没进 fastboot。检查线是不是被拔了／是否停在开机画面。" % wait_s, d
    else:
        step("① 已经在 Fastboot，跳过重启。")

    ok, msg, det = set_slot(t, on_log=lambda m: step("③ " + m))
    d["set_slot"] = det
    if not ok:
        return False, msg, d

    step("④ 从 Fastboot 重启回系统 …")
    r = E._run([E.FASTBOOT, "reboot"], timeout=30)
    if not r.ok:
        return False, "fastboot reboot 失败：%s（槽已经切好了，手动开机即可）" % (r.text() or "")[-160:], d

    step("完成。目标槽起不来的话，ABL 会自己回退到能用的槽。")
    return True, "已切到 %s 槽并重启。等 40~90 秒设备自己起来。" % t, d
