# RC 搞机工具箱

**为 DJI RC 遥控器做的一站式桌面工具**　分区备份 · 刷机救砖 · 原厂恢复 · 调参 · 投屏 · 手柄

[![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11-0078D4?logo=windows)](https://github.com/456erddgr/rc-gaoji-toolbox/releases/latest)
[![Device](https://img.shields.io/badge/device-DJI%20RC%20%2F%20RC%202-000000?logo=dji)](https://github.com/456erddgr/rc-gaoji-toolbox)
[![Version](https://img.shields.io/badge/version-6.28-2ea44f)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-see%20LICENSE-lightgrey)](LICENSE)

DJI RC / RC 2 是一台运行 Android 11 的遥控器。它被裁掉了很多系统能力，也没有官方的桌面工具。
这个项目把它当成一台普通的 Android 设备来管理：可视化备份每一个分区、按需刷回、恢复被删掉的
系统设置与谷歌套件、读飞控参数、把电脑画面推进飞行眼镜、把手柄映射到模拟器。

所有操作都在本地完成，不经过服务器，不上传设备数据。

![总览](docs/screens/overview.jpg)

## 功能

| 模块 | 能做什么 |
| --- | --- |
| **总览** | 一屏看设备型号、内存、CPU/GPU 频率、电池、调度策略与实时日志 |
| **性能 / 内存** | 调度策略切换、频率上下限、swap / zram、进程内存排行 |
| **风扇 / 温度** | 转速与温度曲线、手动占空比 |
| **Root / 模块** | KernelSU / APatch / Magisk 状态识别，模块启停与日志 |
| **应用管理** | 列表、停用、拉取 APK、安装（自动绕过 ABI 覆盖限制） |
| **分区备份** | 逐分区导出到电脑，支持仅备份有变化的分区 |
| **刷机 / 恢复** | 分区直刷、slot A/B 切换、fastboot 流程 |
| **原厂恢复** | 完整设置 / 谷歌套件 / 导航条 三件套一键还原 |
| **调参 · 固件** | 飞控与图传参数读写、固件仓库与版本比对 |
| **投屏 / 截图** | scrcpy 投屏、单帧截图、录制 |
| **眼镜投屏** | G2 / Integra 走 USB 直推；G3 走 USB 网口实时画面 |
| **虚拟手柄** | 遥控器 → 虚拟手柄，供模拟器直接识别 |

## 界面

| 原厂恢复 | 调参 |
| --- | --- |
| ![原厂恢复](docs/screens/restore.jpg) | ![调参](docs/screens/tune.jpg) |

| 眼镜投屏 | 分区备份 |
| --- | --- |
| ![眼镜投屏](docs/screens/goggles.jpg) | ![分区备份](docs/screens/backup.jpg) |

其余页面见 [`docs/screens/`](docs/screens)。

## 下载与运行

1. 到 [Releases](https://github.com/456erddgr/rc-gaoji-toolbox/releases/latest) 下载最新安装包。
2. 安装后直接打开；也可以从源码运行：

```bash
pip install -r requirements.txt   # 如无此文件，仅需标准库 + PySide6
python run_app.py
```

3. 遥控器用 USB 连电脑，打开「USB 调试」，在「总览」点「扫描设备」。

首次运行会在本地生成数据目录，之后的截图、备份、日志都放在里面。

## 机型支持

| 机型 | 状态 |
| --- | --- |
| DJI RC（RM330） | 已验证 |
| DJI RC 2（rc331） | 已验证 |

其它基于 Android 的 DJI 带屏遥控器可以尝试，功能按实际权限降级。

## 常见问题

**连接后识别不到设备？**
确认已装 DJI 的 USB 驱动，且遥控器弹窗里点了「允许 USB 调试」。Windows 下可用
`adb devices` 自查；若显示 `unauthorized`，在遥控器上重新确认授权。

**备份要多久？**
取决于分区大小与 UFS 速度。备份是流式的，不会先落盘到遥控器内部，因此不会因为空间不足失败。

**刷机失败怎么办？**
优先用「刷机 / 恢复」里的 slot 切换回到另一个槽位；仍无法启动时，用之前的分区备份逐个刷回。
**请务必在动手前先做一次完整备份。**

**投屏只有一两帧？**
这不是工具的问题，是编码与 USB 带宽的取舍。把分辨率降到 1280×720、帧率 30、码率 6 Mbps，
通常可以稳定在可用范围。

**眼镜投屏支持哪些型号？**
Goggles 2 / Integra 通过 USB 直推；Goggles 3 通过 USB 网口取实时画面。两条路径都不修改眼镜固件。

## 技术说明

- 后端：Python 标准库 + `adb` / `fastboot` 子进程；设备侧只用官方提供的接口。
- 前端：单页应用（原生 JS + CSS），由本地 HTTP 服务提供，运行在本程序的窗口内。
- 数据：全部在本地目录，不上传。
- 眼镜投屏：G2 / Integra 使用内嵌的开源推流管线；G3 使用自实现的 USB 网口收流（握手、分片重组、ACK）。

## 目录结构

```
app/            设备引擎、功能实现、原厂恢复、眼镜投屏
  vendor/       内嵌的第三方组件（各自保留原许可）
ui/             前端页面与资源
docs/screens/   界面截图
installer/      安装器
tools/          维护脚本（截图、构建）
main_api.py     前后端接口层
server.py       本地 HTTP 服务
run_app.py      启动入口
```

## 参与

- 问题与建议走 [Issues](https://github.com/456erddgr/rc-gaoji-toolbox/issues)。
- 提交代码前请先开 Issue 说明改动范围；涉及刷机流程的改动需要附复现步骤。

## 许可

见 [LICENSE](LICENSE)。内嵌的第三方组件（如眼镜推流管线）保留其原始许可，详见 `app/vendor/`。

## 免责声明

本工具会读写设备分区与系统设置，操作不当可能导致设备无法启动。**使用前请完整备份**，
并在理解每一步作用的前提下操作。作者不对任何数据丢失或设备损坏承担责任。
