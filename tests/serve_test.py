"""Run the compiled frontend on a fresh database for browser tests."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from app import main

if __name__ == '__main__':
    with TemporaryDirectory(prefix='hotel-karim-browser-') as folder:
        os.environ['HOTEL_DB_PATH'] = str(Path(folder) / 'recepcion.db')
        main()
