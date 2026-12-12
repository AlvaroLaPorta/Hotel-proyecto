from contextlib import closing
import os
from pathlib import Path
import sqlite3
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from app import create_app
from backend.database import database_path, db


class DatabaseStartupTest(TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(TemporaryDirectory()))

    def test_uses_preexisting_installed_database(self):
        installed = self.folder / 'Hotel Karim' / 'BASE DE DATOS - NO TOCAR' / 'hotel.db'
        previous = create_app({'TESTING': True, 'DATABASE_PATH': installed})
        with previous.app_context():
            self.addCleanup(db.engine.dispose)
        client = previous.test_client()
        client.post('/api/checkin', json={
            'habitacion_id': 1, 'dni': '99001000', 'nombre': 'Luz', 'apellido': 'Sintética',
        })
        client.post('/api/checkout/1')
        client.put('/api/habitaciones/11', json={'en_mantenimiento': True})
        client.post('/api/checkin', json={
            'habitacion_id': 12, 'dni': '99001001', 'nombre': 'Huésped', 'apellido': 'Sintético',
        })
        with closing(sqlite3.connect(installed)) as conn, conn:
            # The old check-in endpoint could leave a vacated room marked unavailable after a move.
            conn.execute('UPDATE habitaciones SET disponible = 0 WHERE numero = 13')
            conn.execute("UPDATE clientes SET direccion = 'Dirección anterior' WHERE dni = '99001000'")
        with patch.dict(os.environ, {'APPDATA': str(self.folder), 'HOTEL_DB_PATH': ''}), patch.object(sys, 'frozen', True, create=True):
            self.assertEqual(database_path(), installed)
            updated_app = create_app({'TESTING': True})
        with updated_app.app_context():
            self.addCleanup(db.engine.dispose)
        updated = updated_app.test_client()
        guest = updated.get('/api/clientes/buscar-dni/99001000').get_json()['cliente']
        self.assertNotIn('direccion', guest)
        updated_guest = updated.put(f'/api/clientes/{guest["id"]}', json={
            'telefono': '555-0100', 'direccion': 'Dirección nueva',
        })
        self.assertEqual(updated_guest.get_json()['telefono'], '555-0100')
        with closing(sqlite3.connect(installed)) as conn:
            address = conn.execute('SELECT direccion FROM clientes WHERE id = ?', (guest['id'],)).fetchone()
        self.assertEqual(address, ('Dirección anterior',))
        history = updated.get(f'/api/clientes/{guest["id"]}/historial').get_json()
        self.assertEqual(history['estadias'][0]['habitacion_numero'], 1)
        rooms = {room['numero']: room for room in updated.get('/api/habitaciones?piso=2').get_json()}
        self.assertTrue(rooms[11]['en_mantenimiento'])
        self.assertTrue(rooms[13]['disponible'])
        available = updated.get('/api/habitaciones/disponibles').get_json()
        self.assertIn(13, [room['numero'] for room in available])
        self.assertEqual(rooms[12]['clientes_activos'][0]['dni'], '99001001')

    def test_rejects_incompatible_schema_without_writing_to_it(self):
        path = self.folder / 'legacy.db'
        with closing(sqlite3.connect(path)) as conn, conn:
            conn.executescript('CREATE TABLE clientes (id INTEGER PRIMARY KEY, nombre TEXT);')
        before = path.read_bytes()
        with self.assertRaisesRegex(RuntimeError, 'Base de datos incompatible.*Faltan columnas en clientes'):
            create_app({'DATABASE_PATH': path})
        self.assertEqual(path.read_bytes(), before)

    def test_migrates_estadia_actual_checkout_column(self):
        path = self.folder / 'recepcion.db'
        app = create_app({'TESTING': True, 'DATABASE_PATH': path})
        with app.app_context():
            db.engine.dispose()
        with closing(sqlite3.connect(path)) as conn, conn:
            conn.execute('ALTER TABLE estadias DROP COLUMN salida_real')

        updated = create_app({'TESTING': True, 'DATABASE_PATH': path})
        with updated.app_context():
            db.engine.dispose()
        with closing(sqlite3.connect(path)) as conn:
            columns = {row[1] for row in conn.execute('PRAGMA table_info(estadias)')}
        self.assertIn('salida_real', columns)
