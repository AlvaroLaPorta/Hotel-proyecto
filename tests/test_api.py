from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier
from unittest import TestCase

from app import create_app
from backend.database import db


class ReceptionTest(TestCase):
    def setUp(self):
        folder = self.enterContext(TemporaryDirectory())
        self.app = create_app({'TESTING': True, 'DATABASE_PATH': Path(folder) / 'recepcion.db'})
        with self.app.app_context():
            self.addCleanup(db.engine.dispose)
        self.client = self.app.test_client()
        rooms = self.client.get('/api/habitaciones').get_json()
        self.rooms = {room['numero']: room['id'] for room in rooms}

    def payload(self, dni, **overrides):
        return {'dni': dni, 'nombre': 'Alicia', 'apellido': 'Ejemplo',
                'empresa': 'Recepción de prueba', **overrides}

    def checkin(self, number, dni, **overrides):
        return self.client.post('/api/checkin', json=self.payload(dni, habitacion_id=self.rooms[number], **overrides))

    def guest(self, dni):
        return self.client.get(f'/api/clientes/buscar-dni/{dni}').get_json()['cliente']

    def history(self, dni):
        return self.client.get(f'/api/clientes/{self.guest(dni)["id"]}/historial').get_json()

    def room(self, number):
        rooms = self.client.get('/api/habitaciones').get_json()
        return next(room for room in rooms if room['numero'] == number)

    def test_reception_guest_lookup_checkin_checkout_and_history(self):
        dni = '99000101'
        self.assertEqual(self.client.get(f'/api/clientes/buscar-dni/{dni}').get_json(), {'found': False})
        created = self.client.post('/api/clientes', json=self.payload(dni))
        self.assertEqual(created.status_code, 201)
        guest_id = created.get_json()['id']
        self.assertEqual(self.guest(dni)['id'], guest_id)
        checked_in = self.client.post('/api/checkin', json={'dni': dni, 'habitacion_id': self.rooms[11]})
        self.assertEqual(checked_in.status_code, 201)
        self.assertEqual(checked_in.get_json()['cantidad_huespedes'], 1)
        self.assertEqual(self.guest(dni)['habitacion_numero'], 11)
        checkout = self.client.post(f'/api/checkout-guest/{guest_id}')
        self.assertTrue(checkout.get_json()['disponible'])
        history = self.history(dni)
        self.assertFalse(history['cliente']['activo'])
        self.assertEqual(history['total_estadias'], 1)
        self.assertEqual(history['estadias'][0]['habitacion_numero'], 11)
        self.assertEqual(self.client.post(f'/api/checkout-guest/{guest_id}').get_json(), {'ok': True})
        self.assertEqual(self.history(dni)['total_estadias'], 1)
        self.assertEqual(self.client.get('/api/clientes?dni=0101').get_json()['total'], 1)

    def test_capacity_applies_to_checkin_creation_and_assignment(self):
        room_id = self.rooms[1]
        for dni in ('99000201', '99000202'):
            self.assertEqual(self.checkin(1, dni).status_code, 201)
        self.assertEqual(self.checkin(1, '99000203').status_code, 400)
        self.assertEqual(self.client.post('/api/clientes', json=self.payload('99000204', habitacion_id=room_id)).status_code, 400)
        client_id = self.client.post('/api/clientes', json=self.payload('99000205')).get_json()['id']
        self.assertEqual(self.client.put(f'/api/clientes/{client_id}', json={'habitacion_id': room_id}).status_code, 400)
        self.assertEqual(self.client.put(f'/api/habitaciones/{room_id}', json={'capacidad': 1}).status_code, 400)
        self.assertEqual(self.checkin(1, '99000201').status_code, 201)
        self.assertEqual(self.history('99000201')['total_estadias'], 0)
        self.assertEqual(self.room(1)['cantidad_huespedes'], 2)

    def test_concurrent_checkins_do_not_overbook(self):
        room_id = self.rooms[1]
        self.client.put(f'/api/habitaciones/{room_id}', json={'capacidad': 1})
        barrier = Barrier(2, timeout=10)

        def checkin(dni):
            with self.app.test_client() as client:
                barrier.wait()
                return client.post('/api/checkin', json=self.payload(dni, habitacion_id=room_id)).status_code

        with ThreadPoolExecutor(max_workers=2) as workers:
            self.assertEqual(sorted(workers.map(checkin, ['99000301', '99000302'])), [201, 400])
        self.assertEqual(self.room(1)['cantidad_huespedes'], 1)

    def test_maintenance_and_special_rooms(self):
        self.assertEqual(self.checkin(2, '99000401').status_code, 400)
        self.assertEqual(self.checkin(4, '99000401').status_code, 400)
        room_id = self.rooms[1]
        self.assertEqual(self.checkin(1, '99000401').status_code, 201)
        self.client.put(f'/api/habitaciones/{room_id}', json={'en_mantenimiento': True})
        self.assertEqual(self.checkin(1, '99000402').status_code, 400)
        room = self.client.post(f'/api/checkout/{room_id}').get_json()
        self.assertFalse(room['disponible'])
        self.assertTrue(room['en_mantenimiento'])
        self.assertEqual(room['cantidad_huespedes'], 0)
        available = self.client.get('/api/habitaciones/disponibles').get_json()
        self.assertTrue({1, 2, 4}.isdisjoint(room['numero'] for room in available))
        self.assertTrue(self.client.put(f'/api/habitaciones/{room_id}', json={'en_mantenimiento': False}).get_json()['disponible'])

    def test_automatic_checkout_leaves_other_guests_and_runs_once(self):
        today = date.today()
        yesterday = today - timedelta(days=1)
        self.checkin(1, '99000501', hospedaje_desde=yesterday.isoformat(), hospedaje_hasta=today.isoformat())
        self.checkin(1, '99000502', hospedaje_desde=today.isoformat())
        self.assertEqual(self.room(1)['cantidad_huespedes'], 1)
        self.assertFalse(self.room(1)['disponible'])
        self.assertEqual(self.history('99000501')['total_estadias'], 1)
        self.assertEqual(self.history('99000502')['total_estadias'], 0)
        self.assertEqual(self.history('99000501')['total_estadias'], 1)

    def test_bulk_checkout_records_both_floors_and_preserves_maintenance(self):
        self.checkin(1, '99000601')
        self.checkin(11, '99000602')
        self.client.put(f'/api/habitaciones/{self.rooms[12]}', json={'en_mantenimiento': True})
        self.assertEqual(self.client.post('/api/reset-all').get_json(), {'ok': True, 'liberadas': 19})
        self.assertTrue(self.room(1)['disponible'])
        self.assertTrue(self.room(11)['disponible'])
        self.assertFalse(self.room(12)['disponible'])
        self.assertEqual(self.history('99000601')['total_estadias'], 1)
        self.assertEqual(self.history('99000602')['total_estadias'], 1)

    def test_moving_guest_preserves_previous_dates_and_releases_room(self):
        future_start = date.today() + timedelta(days=1)
        self.checkin(1, '99000701', hospedaje_desde=future_start.isoformat())
        guest_id = self.guest('99000701')['id']
        response = self.client.put(f'/api/clientes/{guest_id}', json={
            'habitacion_id': self.rooms[11],
            'hospedaje_desde': (future_start + timedelta(days=1)).isoformat(),
        })
        self.assertEqual(response.status_code, 200)
        self.assertTrue(self.room(1)['disponible'])
        self.assertFalse(self.room(11)['disponible'])
        stay = self.history('99000701')['estadias'][0]
        self.assertEqual(stay['habitacion_numero'], 1)
        self.assertEqual(stay['desde'], future_start.isoformat())
        self.assertEqual(self.client.delete(f'/api/clientes/{guest_id}').status_code, 200)
        self.assertTrue(self.room(11)['disponible'])
        self.assertEqual(self.client.get(f'/api/clientes/{guest_id}/historial').status_code, 404)
