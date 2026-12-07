# -*- mode: python ; coding: utf-8 -*-
import os
ROOT = os.path.abspath('.')

a = Analysis(
    ['app/gui.py'],
    pathex=[os.path.join(ROOT, 'app')],
    binaries=[],
    datas=[
        ('tools/platform-tools', 'tools/platform-tools'),
        ('tools/scrcpy', 'tools/scrcpy'),
    ],
    hiddenimports=[],
    hookspath=[],
    runtime_hooks=[],
    excludes=['numpy', 'pandas', 'matplotlib', 'PIL', 'scipy', 'PyQt5', 'PySide2'],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz, a.scripts, a.binaries, a.datas, [],
    name='RC2搞机工具箱',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    icon=None,
)
