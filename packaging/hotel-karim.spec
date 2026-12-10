import sys
from pathlib import Path

root = Path(SPECPATH).resolve().parent
frontend = root / 'frontend' / 'dist'
icon = root / 'frontend' / 'public' / 'icon.ico'

analysis = Analysis(
    [str(root / 'app.py')],
    pathex=[str(root)],
    datas=[(str(frontend), 'frontend/dist')],
)
pyz = PYZ(analysis.pure)
exe = EXE(
    pyz,
    analysis.scripts,
    [],
    exclude_binaries=True,
    name='hotel-karim',
    console=True,
    icon=str(icon) if sys.platform == 'win32' else None,
)
bundle = COLLECT(exe, analysis.binaries, analysis.datas, name='hotel-karim')
