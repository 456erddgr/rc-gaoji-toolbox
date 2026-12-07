# RC 搞机工具箱

Windows 上用的一个小工具。插一根 USB 线，DJI 遥控器就当安卓机使。

能看分区、把 14 个分区挨个备份出来、原样刷回去、投屏上点着操作、读无人机的飞控参数，
还能把电脑画面直接推进 DJI 眼镜（G2 / Integra）——推流在自己这页里跑，不借用别人的程序。

[![release](https://img.shields.io/github/v/release/456erddgr/rc-gaoji-toolbox?label=release&color=2f81f7)](https://github.com/456erddgr/rc-gaoji-toolbox/releases/latest)
[![downloads](https://img.shields.io/github/downloads/456erddgr/rc-gaoji-toolbox/total?color=3fb950)](https://github.com/456erddgr/rc-gaoji-toolbox/releases)
[![stars](https://img.shields.io/github/stars/456erddgr/rc-gaoji-toolbox?color=f0b400)](https://github.com/456erddgr/rc-gaoji-toolbox/stargazers)
[![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078d4)](#)
[![license](https://img.shields.io/github/license/456erddgr/rc-gaoji-toolbox)](LICENSE)

root 怎么来的不在这儿，在另一个仓库：[rc2-unlock-toolkit](https://github.com/456erddgr/rc2-unlock-toolkit)。
这边只管一件事：你已经能进 root 了，接下来想干什么。

**[下最新版本](https://github.com/456erddgr/rc-gaoji-toolbox/releases/latest)** · [旧版本](https://github.com/456erddgr/rc-gaoji-toolbox/releases) · [提 issue](https://github.com/456erddgr/rc-gaoji-toolbox/issues) · [支持哪些遥控器](#机型支持) · [图文教程](#图文教程)

## 动手之前

这软件手里有 adb 和 root。它能改 CPU/GPU 频率、改温控、动 zram 和 swap、往分区里写镜像、
刷 Magisk 模块、换开机动画、改飞控参数。任何一项搞错，遥控器都可能黑屏、变砖、丢数据，保修也没了。

不是吓唬你，这几个坑我们都踩过：

- 有一次把背光的 pwm 通道 unexport 了，屏幕当场黑掉，最后靠 `fix_screen.sh` 救回来。那之后这条写死在代码注释里：**pwmchip0 别碰**。
- swap 文件要是在开机时重建，2046MB 得写 89 秒，而这机器撑到 56 秒就死机了。所以现在只在开机后建。
- 我以为 `input tap` 能点屏幕，试了两天，rc 返回 0、截图 diff 全是 0。这机器的触摸得直接往 `/dev/input/event2` 写事件。

所以顺序是：先「分区备份」，14 个分区拉下来，再动别的。每个会写系统的按钮旁边都写了后果，别不看。

有三件事我们不干，也不假装干：**改固件、去限飞、改发射功率**。DJI 的固件包是签过名的，重签不了。

## 界面长什么样

界面是真 `backdrop-filter` 的液态玻璃，壁纸能透出来。几个主要页面：

![总览](docs/screens/overview.jpg)

![原厂恢复](docs/screens/restore.jpg)

![飞控调参](docs/screens/dji.jpg)

![虚拟手柄](docs/screens/pad.jpg)

![眼镜投屏](docs/screens/goggles.jpg)

更多的页面图都在 [docs/screens/](docs/screens/) 里，一共 17 张，跟软件里一格不差。

## 下载

新版本先发 GitHub：

| 文件 | 大小 |
| --- | --- |
| [`RCGaojiToolbox-Setup-<版本>.exe`](https://github.com/456erddgr/rc-gaoji-toolbox/releases/latest) | 96 MB | 安装程序。ViGEmBus 和 DJI 的 USB 驱动都在里面，装完就能用 |
| [`RCGaojiToolbox-<版本>.exe`](https://github.com/456erddgr/rc-gaoji-toolbox/releases/latest) | 32 MB | 绿色版。不写注册表，但驱动得自己装 |
| [`RC2-RemoteToolbox-2.28.apk`](https://github.com/456erddgr/rc-gaoji-toolbox/releases/download/v6.16/RC2-RemoteToolbox-2.28.apk) | 398 KB | 遥控器版，`adb install` 进遥控器 |

连不上 GitHub 就用网盘：**[123 云盘](https://1843626542.share.123pan.cn/123pan/VX07Td-v8SoA?pwd=nRmH#)**，提取码 `nRmH`。同一批文件，免登录不限速。
网盘会比 GitHub 慢一两天，新版本一般先在这儿发。

## 机型支持

| 机型 | 型号 | 平台 | 识别 | adb 备份/直刷 | fastboot 刷写 |
| --- | --- | --- | --- | --- | --- |
| DJI RC 2 | rc331 | 骁龙 778G (lahaina) | ✅ | ✅（有 root 时） | ✅（BL 已解锁） |
| DJI RC Pro | RM510 | 骁龙 865 (kona) | ✅ | 需先有 root | BL 通常锁定，只能 getvar |
| DJI RC | RM520/RM500 | 骁龙 845 | ✅ | 需先有 root | ✅（BL 已解锁） |
| DJI RC Plus | RM700/RM701 | 骁龙 865 | ✅ | 需先有 root | BL 通常锁定 |
| DJI RC Pro 2 | RM510B/RM530 | 骁龙 8 Gen1 | ✅ | 需先有 root | BL 通常锁定 |

所有机型都是**先探测再下结论**：分区目录、root 在不在、BL 锁没锁，全在运行时实测。
某个能力不具备时，软件会直接告诉你中文原因，不会给你一个空列表假装「功能坏了」。

## 最近改了什么

**v6.27 眼镜投屏自己做** — 之前这页只是「帮你打开别人的安装包」，现在推流就在页面上：选帧率码率，点开始，眼镜进 Virtual Flight 就有画面。采集、编码、USB 传输全在本地跑，推流协议内嵌在包里。G3 原厂固件不认这条通道，得配眼镜侧接收端，那一栏里写了。


每次改完都会记在 [CHANGELOG.md](CHANGELOG.md)，那边是逐条的，这边只挑几句说：

- **眼镜投屏（新）**：把电脑画面送进 DJI 眼镜。G2 和 Integra 直接在这页推（选用哪块屏、帧率、码率，点开始就行）；G3 要眼镜侧接收端，页面上单列一栏说明。两种都不碰固件。
- **原厂恢复**：把系统设置、谷歌套件、导航条小白条这三样做成一键还原/安装。遥控器被阉割过设置的，这页能帮你把东西补回来。
- **界面能自己调了**：背景通透度、玻璃磨砂、面板暗度、壁纸亮度四个滑杆，调完存浏览器里，下次打开还是你的样子。标题栏右上角那个 **◐** 就是入口。
- **虚拟手柄能用了**：以前连上了但一动不动，是监听线程被 `socket.timeout` 悄悄弄死。修好后推流 227Hz，单拍最大跳变从 539 降到 70 左右。
- **飞控参数能对了**：内置 14 张机型表，连上先读机型的 CRC 和条数，对上了才用，查不到的项如实列出来，不猜。

## 两个基础功能

### 分区备份

- 按机型列出真实分区表，带每个分区的字节数
- 单分区下载：`dd bs=4096 count=<精确块数>` → 校验大小 → `sha256sum` → `adb pull` → 本地再校验一次
- 每个镜像旁边生成同名 `.sha256`，以后随时能验有没有坏
- 批量时只备份该机型的关键分区（RC2 有 `dji_apk`，RC Pro 没有）

### ADB 直刷

需要 root。流程是：自动备份原分区 → 校验镜像大小必须等于分区大小 → `dd conv=fsync` 写入 → 回读 sha256 比对 →
不一致就自动刷回备份。大小对不上直接拒绝，不会写一半。

其它页面：总览、性能、内存与虚拟内存、风扇温度、Root 与模块、应用管理、刷机恢复（Fastboot + Magisk 刷 Root 四步）、
原厂恢复、投屏与点击、命令终端、实用工具。

## 为什么投屏只有一两帧

DJI 的 ROM 从 SELinux 那层就把 `app_process` 拦了，scrcpy 的服务端起不来。
实测连 `app_process /system/bin T` 都跑不出任何输出，不是配置问题，是硬堵。

所以 RC2 只能 `adb exec-out screencap -p` 逐帧推 PNG，0.5~1 秒一帧。看着卡，但**点击和滑动是真的**：
直接往 `/dev/input/event2`（himax-touchscreen）写 `sendevent`，坐标映射 `tx = y_disp, ty = 1919 - x_disp`。
这是试出来的唯一正确映射，`input tap` 在这机器上被静默吞掉。

## 图文教程

### 一、分区备份

![分区备份](docs/screens/backup.jpg)

1. USB 连上遥控器，确认「设备状态」显示已连接、有 root
2. 进「分区备份」页，会按机型自动列出分区（带大小）
3. 点某个分区的「备份」，写到遥控器 `/data/local/tmp/rc2part/`，再用「下载」拉到电脑
4. 每个备份都会生成同名 `.sha256`

### 二、ADB 直刷

同一个分区行点「刷入」，选镜像。工具会先自动备份，校验「镜像大小 == 分区大小」，写入，回读 sha256，不一致就刷回备份。

### 三、投屏

![投屏](docs/screens/screen.jpg)

- **scrcpy 真视频流**：RC Pro / RC Pro 2 / RC Plus / RC1 能用（这些机型不拦 `app_process`）
- **截图推流**：RC2 只能这个，1~2 帧/秒，但点击滑动是真注入
- 「自动」模式会先探测，能 scrcpy 就用 scrcpy，不能就退回来

### 四、虚拟手柄

![虚拟手柄](docs/screens/pad.jpg)

1. 装 ViGEmBus（安装程序会检测，没有会给下载地址）
2. 点「开始」，自动 `adb reverse tcp:9999 tcp:9999` 并监听 `127.0.0.1:9999`
3. 遥控器端把摇杆流指向 `127.0.0.1:9999`，每行一个 JSON：`{"ax":[1024,1024,1024,1024,1024,1024]}`
4. 电脑上多出一个 Xbox 360 手柄，游戏里直接用
5. 延迟档位 LOW / MID / HIGH，源是 9~10Hz 的 DUML 摇杆帧，一拍约 100ms

### 五、原厂恢复

![原厂恢复](docs/screens/restore.jpg)

- **系统设置**：遥控器上的设置被阉割过、只剩精简版的话，一键切回完整版，也能再切回来。切之前会先告诉你现在是哪版。
- **谷歌套件**：一键装 Google 服务三件套（GSF → GmsCore → Phonesky，按顺序装），也能看当前装了什么、什么版本。
- **导航条小白条**：看当前是手势还是按键导航、白条多高，一键调（覆盖的是 `/vendor/overlay` 里的 RRO，不动系统分区）。

### 六、ADB Root

「Root/模块」页的「ADB Root」卡。开启后把 `adbd-root` 和注入脚本推到 `/data/adb-persist/rc-adbroot` 执行，
让 adbd 以 root 身份跑（`--root_seclabel=u:r:su:s0`）。不动 boot、dji_apk、super 任何一个分区，「恢复」一键回原状。

### 七、眼镜投屏（G2 / Integra 直接推）

以前这一页是「帮你打开别人的安装包」。v6.27 起不用了——推流就在这页里跑。

1. 眼镜先关机，插 USB-C，再开机（先插后开会停在手机模式，电脑认不到）。
2. 页面上点「刷新状态」，五行自检会告诉你差什么：
   - **USB 驱动**：装了 DJI Assistant 2 就有 `libusb0_device.dll`；
   - **ffmpeg**：把 `ffmpeg.exe` 丢进内置目录，或者装一个进 PATH；
   - **推流组件**：随包自带，正常显示「已内嵌」。
3. 选帧率（60/75/90/100）、码率（8–40 Mbps），点「开始推流」。眼镜那边进 `More → DJI Virtual Flight` 就能看到桌面。
4. 想停就点「停止」，日志在「运行日志」里。

**G3 不一样**：原厂固件不认这条虚拟飞行通道，得在眼镜里跑一个接收端（下面那张卡写着）。
接收端放内置目录后，这页的 `goggles_g3_push` 会把它推进眼镜再装。

## 代码结构

```
app/           引擎与功能（engine / devices / partops / features / fcparam / fcquick / fc_models / duml / restore）
main_api.py    给界面的 HTTP API
server.py      本地 HTTP 服务（只监听 127.0.0.1）
run_app.py     启动器：tkinter 无边框宿主 + Edge --app 内嵌（去标题栏/白边）
ui/            HTML/CSS/JS 界面（真 backdrop-filter 液态玻璃）
tools/         截图脚本 ui_shot.py（headless Edge 直接截程序，出高清图）
installer/     安装程序（纯 tkinter，不依赖浏览器）
build_v4.spec  主程序打包配置
build_installer.spec  安装包配置
```

## 自己编译

```bat
python -m PyInstaller build_v4.spec --noconfirm
copy dist\RC搞机工具箱.exe payload_build\RCGaojiToolbox.exe
python -m PyInstaller build_installer.spec --noconfirm
```

Python 3.12 + PyInstaller 6.x。跑起来要 Microsoft Edge（Win10/11 自带）。

界面截图想自己重出一遍，服务起着的情况下跑：

```bat
python tools\ui_shot.py --all --height 1250
```

## 已知限制

- 投屏是截图推流，不是 60fps。原因见上面，不是没优化
- 没有 root 又锁了 BL 的机型（比如没解锁的 RC Pro）只能查询，不能备份和刷写。这是设备限制
- RC 系列 fastboot 基本只写不读（`fetch` / `oem dump` / `get_staged` 全 unknown command），抽不了镜像
- 飞机 USB 直连（libusb bulk）还没跑通，暂时只能走经遥控器的 DUML 回环口
- 不提供「回锁 BL」。DJI 遥控器回锁直接变砖，这个功能我们主动删了

## 许可

代码是 MIT，见 [LICENSE](LICENSE)。改、发、商用都行，出问题自己扛。

安装包里塞了两个别人的东西：

- **ViGEmBus**：BSD-3-Clause，Nefarius 写的。虚拟手柄全靠它
- **DJI 的 USB 驱动**：大疆的，原样附带，一个字节没改

固件仓库里下的固件包也是大疆的。我们只负责下下来、对一下 SHA256，不重签、不改包。

第三方的东西有异议，提 issue，拿掉就是。

---

## 免责声明
