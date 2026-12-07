%windir%\Sysnative\pnputil -i -a "%~dp0fdt\ftdibus.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0fdt\ftdiport.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0VCOM\dji_vcom_driver11.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0Vision\Vision_(Interface_3).inf"

%windir%\Sysnative\pnputil -i -a "%~dp0DJI_BULK\DJI_BULK.inf"
DJI_BULK\x64\devcon.exe -r install DJI_BULK\DJI_BULK.inf "USB\VID_2CA3&PID_0020&MI_03"
DJI_BULK\x64\devcon.exe remove "USB\VID_2CA3&PID_0020&MI_03"
DJI_BULK\x64\devcon.exe rescan

%windir%\Sysnative\pnputil -i -a "%~dp0winusb\x64\winusb.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0STM_VCOM\stmcdc.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0rockusb\x64\rockusb.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0CP210x\slabvcp.inf"

@echo off 
echo please reboot your system!

rem shutdown -r