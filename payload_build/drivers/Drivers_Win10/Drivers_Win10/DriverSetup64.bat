%windir%\Sysnative\pnputil -i -a "%~dp0fdt\ftdibus.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0fdt\ftdiport.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0VCOM\vcom_driver11.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0Vision\vision_amd64\Vision_(Interface_3).inf"

%windir%\Sysnative\pnputil -i -a "%~dp0BULK_DRIVER\bulk_amd64\DEVICE_BULK.inf"
BULK_DRIVER\bulk_amd64\devcon.exe -r install BULK_DRIVER\bulk_amd64\DEVICE_BULK.inf "USB\VID_2CA3&PID_0020&MI_03"
BULK_DRIVER\bulk_amd64\devcon.exe remove "USB\VID_2CA3&PID_0020&MI_03"
BULK_DRIVER\bulk_amd64\devcon.exe rescan

%windir%\Sysnative\pnputil -i -a "%~dp0winusb\x64\winusb.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0STM_VCOM\stmcdc.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0rockusb\x64\rockusb.inf"

%windir%\Sysnative\pnputil -i -a "%~dp0CP210x\slabvcp.inf"

@echo off 
echo please reboot your system!

rem shutdown -r
pause