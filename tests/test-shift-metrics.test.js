const test = require('node:test');
const assert = require('node:assert/strict');

async function loadMetrics() {
  return import('../frontend/src/screens/inicio/shiftMetrics.js');
}

test('calcula ocupación de habitaciones asignables, plazas y desglose por piso excluyendo uso interno', async () => {
  const { computeShiftMetrics } = await loadMetrics();
  const rooms = [
    { id: 1, numero: 1, piso: 1, capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 2 },
    { id: 2, numero: 2, piso: 1, capacidad: 2, uso_interno: 'Almacén', en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 0 },
    { id: 3, numero: 3, piso: 1, capacidad: 4, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: 'abc', cantidad_huespedes: 0 },
    { id: 4, numero: 4, piso: 1, capacidad: 2, uso_interno: 'Sala de Termotanque', en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 0 },
    { id: 5, numero: 5, piso: 1, capacidad: 2, uso_interno: null, en_mantenimiento: true, limpieza_pendiente_id: null, cantidad_huespedes: 0 },
    { id: 11, numero: 11, piso: 2, capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 1 },
    { id: 12, numero: 12, piso: 2, capacidad: 4, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 0 },
  ];
  const departures = [
    { id: 10, habitacion_numero: 1, nombre: 'Ana', apellido: 'Luz', fecha: '2026-12-28', registrada: false },
    { id: 11, habitacion_numero: 11, nombre: 'Juan', apellido: 'Paz', fecha: '2026-12-29', registrada: false },
    { id: 12, habitacion_numero: 3, nombre: 'Eva', apellido: 'Sol', fecha: '2026-12-28', fecha_registro: '2026-12-28', registrada: true },
  ];

  const metrics = computeShiftMetrics(rooms, departures, { today: '2026-12-28', departuresState: 'ready' });

  assert.equal(metrics.assignableRooms, 5);
  assert.equal(metrics.internalRooms, 2);
  assert.equal(metrics.counts.occupied, 2);
  assert.equal(metrics.counts.available, 1);
  assert.equal(metrics.counts.cleaning, 1);
  assert.equal(metrics.counts.maintenance, 1);
  assert.equal(metrics.occupancyRate, 40);

  assert.equal(metrics.hasCapacityData, true);
  assert.equal(metrics.occupiedBeds, 3);
  assert.equal(metrics.totalCapacity, 14);
  assert.equal(metrics.availableBeds, 5);
  assert.equal(metrics.blockedBeds, 6);
  assert.equal(metrics.bedOccupancyRate, 21);

  assert.equal(metrics.floors.length, 2);
  assert.deepEqual(metrics.floors[0], {
    floor: 1,
    assignable: 3,
    internal: 2,
    occupied: 1,
    available: 0,
    cleaning: 1,
    maintenance: 1,
    occupancyRate: 33,
    occupiedBeds: 2,
    totalCapacity: 8,
    availableBeds: 0,
    hasCapacityData: true,
  });
  assert.deepEqual(metrics.floors[1], {
    floor: 2,
    assignable: 2,
    internal: 0,
    occupied: 1,
    available: 1,
    cleaning: 0,
    maintenance: 0,
    occupancyRate: 50,
    occupiedBeds: 1,
    totalCapacity: 6,
    availableBeds: 5,
    hasCapacityData: true,
  });

  assert.equal(metrics.todayDepartures.pendingCount, 1);
  assert.equal(metrics.todayDepartures.registeredCount, 1);
  assert.deepEqual(metrics.alerts.map((item) => item.id), ['departures-today', 'cleaning-pending']);
  assert.equal(metrics.alerts[0].actionType, 'agenda');
  assert.equal(metrics.alerts[1].floor, 1);
  assert.match(metrics.alerts[1].detail, /Habitación 03/);
});

test('degrada sin NaN con payloads parciales y genera alertas de ocupación anómala o sin libres', async () => {
  const { computeShiftMetrics } = await loadMetrics();
  const rooms = [
    { numero: 5, cantidad_huespedes: 2, en_mantenimiento: true },
  ];

  const metrics = computeShiftMetrics(rooms, null, { today: '2026-12-28', departuresState: 'error' });

  assert.equal(metrics.assignableRooms, 1);
  assert.equal(metrics.counts.occupied, 1);
  assert.equal(metrics.counts.maintenance, 1);
  assert.equal(metrics.occupancyRate, 100);
  assert.equal(metrics.hasCapacityData, false);
  assert.equal(metrics.occupiedBeds, 2);
  assert.equal(metrics.floors.length, 0);
  assert.deepEqual(metrics.alerts.map((item) => item.id), [
    'occupied-maintenance',
    'no-available-rooms',
    'departures-unavailable',
  ]);
  assert.equal(metrics.alerts[0].severity, 'danger');
  assert.equal(metrics.alerts[1].severity, 'warning');
});

test('no genera alertas operativas cuando hay habitaciones libres y cero pendientes hoy', async () => {
  const { computeShiftMetrics } = await loadMetrics();
  const rooms = [
    { id: 1, numero: 1, piso: 1, capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 0 },
    { id: 11, numero: 11, piso: 2, capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 0 },
  ];

  const metrics = computeShiftMetrics(rooms, [], { today: '2026-12-28', departuresState: 'ready' });

  assert.equal(metrics.occupancyRate, 0);
  assert.equal(metrics.bedOccupancyRate, 0);
  assert.equal(metrics.availableBeds, 4);
  assert.deepEqual(metrics.alerts, []);
});

test('resume listas largas, respeta pluralización, maneja datos desactualizados y tolera cantidad_huespedes omitida', async () => {
  const { computeShiftMetrics } = await loadMetrics();
  const rooms = [
    { id: 1, numero: 1, piso: 1, capacidad: 1, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: 'c1' },
    { id: 3, numero: 3, piso: 1, capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: 'c3', cantidad_huespedes: 0 },
    { id: 5, numero: 5, piso: 1, capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: 'c5', cantidad_huespedes: 0 },
    { id: 6, numero: 6, piso: 1, capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: 'c6', cantidad_huespedes: 0 },
    { id: 7, numero: 7, piso: 1, capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: 'c7', cantidad_huespedes: 0 },
  ];

  const metrics = computeShiftMetrics(rooms, [], { today: '2026-12-28', departuresState: 'stale' });

  assert.equal(Number.isFinite(metrics.occupiedBeds), true);
  assert.equal(metrics.occupiedBeds, 0);
  assert.equal(metrics.blockedBeds, 9);
  assert.deepEqual(metrics.alerts.map((item) => item.id), ['cleaning-pending', 'no-available-rooms', 'departures-stale']);
  assert.match(metrics.alerts[0].detail, /Habitaciones 01, 03, 05 y 2 más/);
  assert.match(metrics.alerts[1].detail, /5 habitaciones pendientes de limpieza que se pueden liberar/);
});
