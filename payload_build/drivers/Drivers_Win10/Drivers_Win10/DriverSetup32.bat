%windir%\System32\pnputil -i -a "%~dp0fdt\ftdibus.inf"

%windir%\System32\pnputil -i -a "%~dp0fdt\ftdiport.inf"

%windir%\System32\pnputil -i -a "%~dp0VCOM\vcom_driver11.inf"

%windir%\System32\pnputil -i -a "%~dp0Vision\vision_x86\vision_(interface_3).inf"

%windir%\System32\pnputil -i -a "%~dp0BULK_DRIVER\bulk_x86\DEVICE_BULK.inf"
BULK_DRIVER\bulk_x86\devcon.exe -r install BULK_DRIVER\bulk_x86\DEVICE_BULK.inf "USB\VID_2CA3&PID_0020&MI_03"
BULK_DRIVER\bulk_x86\devcon.exe remove "USB\VID_2CA3&PID_0020&MI_03"
BULK_DRIVER\bulk_x86\devcon.exe rescan

%windir%\System32\pnputil -i -a "%~dp0winusb\x86\winusb.inf"

%windir%\System32\pnputil -i -a "%~dp0STM_VCOM\stmcdc.inf"

%windir%\System32\pnputil -i -a "%~dp0rockusb\x86\rockusb.inf"

%windir%\System32\pnputil -i -a "%~dp0CP210x\slabvcp.inf"

@echo off 
echo please reboot your system!

rem shutdown -r