@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title RC2 搞机工具箱 - 安装程序
color 0B

echo.
echo  ================================================================
echo                    RC2 搞机工具箱  v3.0
echo                       作者：软糖布丁
echo  ================================================================
echo.
echo  本程序会把工具箱安装到你的电脑，并创建桌面快捷方式。
echo.
echo  【免责声明】
echo    本软件为第三方工具，非大疆官方软件。会通过 adb/root 修改
echo    设备底层参数，可能导致设备过热、卡死、黑屏甚至变砖，
echo    也可能使设备失去官方保修。作者不承担任何责任。
echo    请确认你了解风险并已备份重要数据。
echo.
echo  ================================================================
echo.
set /p AGREE=  输入 Y 同意并继续安装，其他键退出: 
if /i not "%AGREE%"=="Y" (
    echo.
    echo  已取消安装。
    pause
    exit /b 1
)

echo.
set "DEST=%LOCALAPPDATA%\RC2DeviceToolbox"
echo  安装目录: %DEST%
echo.
if exist "%DEST%" (
    echo  检测到已安装旧版本，将覆盖更新...
    timeout /t 2 >nul
)
mkdir "%DEST%" 2>nul

echo  正在复制程序文件...
copy /y "%~dp0RC2搞机工具箱.exe" "%DEST%\" >nul
if errorlevel 1 (
    echo  [失败] 复制 exe 失败，请检查权限。
    pause
    exit /b 1
)
echo   [OK] 主程序已复制

echo  正在创建桌面快捷方式...
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath(Desktop)+\RC2搞机工具箱.lnk);$s.TargetPath=%DEST%\RC2搞机工具箱.exe;$s.WorkingDirectory=%DEST%;$s.Description=RC2 搞机工具箱 - 作者 软糖布丁;$s.Save()" >nul 2>&1
if exist "%USERPROFILE%\Desktop\RC2搞机工具箱.lnk" (
    echo   [OK] 桌面快捷方式已创建
) else (
    echo   [警告] 快捷方式创建失败，可直接运行 %DEST%\RC2搞机工具箱.exe
)

echo  正在创建开始菜单项...
mkdir "%APPDATA%\Microsoft\Windows\Start Menu\Programs\RC2搞机工具箱" 2>nul
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut(%APPDATA%\Microsoft\Windows\Start Menu\Programs\RC2搞机工具箱\RC2搞机工具箱.lnk);$s.TargetPath=%DEST%\RC2搞机工具箱.exe;$s.WorkingDirectory=%DEST%;$s.Save()" >nul 2>&1
echo   [OK] 开始菜单已创建

echo.
echo  ================================================================
echo    安装完成！
echo.
echo    安装位置: %DEST%
echo    桌面已创建快捷方式「RC2搞机工具箱」
echo.
echo    使用前请:
echo      1. 用 USB 连接遥控器
echo      2. 在遥控器上开启「USB 调试」
echo      3. 双击桌面图标启动
echo.
echo    首次启动会显示免责声明，同意后不再询问。
echo  ================================================================
echo.
set /p RUN=  是否立即运行？(Y/N): 
if /i "%RUN%"=="Y" start "" "%DEST%\RC2搞机工具箱.exe"

echo.
pause

