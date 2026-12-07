%windir%\System32\pnputil -i -a "%~dp0fdt\ftdibus.inf"

%windir%\System32\pnputil -i -a "%~dp0fdt\ftdiport.inf"

%windir%\System32\pnputil -i -a "%~dp0VCOM\dji_vcom_driver11.inf"

%windir%\System32\pnputil -i -a "%~dp0Vision\Vision_(Interface_3).inf"

%windir%\System32\pnputil -i -a "%~dp0DJI_BULK\DJI_BULK.inf"
DJI_BULK\x86\devcon.exe -r install DJI_BULK\DJI_BULK.inf "USB\VID_2CA3&PID_0020&MI_03"
DJI_BULK\x86\devcon.exe remove "USB\VID_2CA3&PID_0020&MI_03"
DJI_BULK\x86\devcon.exe rescan

%windir%\System32\pnputil -i -a "%~dp0winusb\x86\winusb.inf"

%windir%\System32\pnputil -i -a "%~dp0STM_VCOM\stmcdc.inf"

%windir%\System32\pnputil -i -a "%~dp0rockusb\x86\rockusb.inf"

%windir%\System32\pnputil -i -a "%~dp0CP210x\slabvcp.inf"

@echo off 
echo please reboot your system!

rem shutdown -r