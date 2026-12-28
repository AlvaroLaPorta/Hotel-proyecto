const assert = require('node:assert/strict');
const test = require('node:test');

const today = '2026-12-28';
const vacant = {
  asignable: true, disponible: true, cantidad_huespedes: 0, clientes_activos: [],
  en_mantenimiento: false, limpieza_pendiente_id: null, piso: 1,
};
const occupied = (empresa_id) => ({
  disponible: false, cantidad_huespedes: 1, clientes_activos: [{ empresa_id }],
});

test('prepara solo las entradas de hoy, distingue empresas y no da por ingresado a nadie', async () => {
  const { prepareArrivals } = await import('../frontend/src/screens/inicio/arrivals.js');
  const rooms = [
    {}, occupied(9), occupied(12), occupied(null),
    { disponible: false, limpieza_pendiente_id: 'sale-5' },
    { disponible: false, en_mantenimiento: true },
    { disponible: false }, { disponible: undefined }, { cantidad_huespedes: 1 },
  ].map((overrides, index) => ({ ...vacant, ...overrides, id: index + 40, numero: index + 1 }));
  const period = {
    id: 1, empresa_id: 9, empresa: 'Empresa A', desde: today, hasta: '2026-12-30',
    habitaciones: rooms.map(({ id, numero }) => ({ id, numero })).concat({ id: 100, numero: 10 }),
  };
  const periods = [
    { ...period, id: 2, desde: '2026-12-23', hasta: today },
    period, { ...period, id: 3, desde: '2026-12-29' },
  ];
  const entries = prepareArrivals(periods, rooms, today);
  assert.equal(entries.length, 10);
  assert.equal(entries.at(-1).numero, 1);
  assert.deepEqual(entries.toSorted((a, b) => a.numero - b.numero).map(({ status }) => status),
    ['available', 'sameCompany', 'otherCompany', 'occupied', 'cleaning', 'maintenance', 'unknown', 'unknown', 'occupied', 'unknown']);
  assert.equal(entries.find(({ numero }) => numero === 10).room, undefined);
  assert.deepEqual(prepareArrivals([], rooms, today), []);
});

test('en un recambio cuenta solo el contrato entrante y conserva la revisión si hay ocupación mixta', async () => {
  const { prepareArrivals } = await import('../frontend/src/screens/inicio/arrivals.js');
  const rooms = [{ ...vacant, id: 4, numero: 12, piso: 2, cantidad_huespedes: 2,
    disponible: false, clientes_activos: [{ empresa_id: 1 }, { empresa_id: 2 }] }];
  const habitaciones = [{ id: 4, numero: 12 }];
  const periods = [
    { id: 1, empresa_id: 1, empresa: 'A', desde: '2026-12-25', hasta: today, habitaciones },
    { id: 2, empresa_id: 2, empresa: 'B', desde: today, hasta: '2026-12-31', habitaciones },
  ];
  const entries = prepareArrivals(periods, rooms, today);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].empresa, 'B');
  assert.equal(entries[0].status, 'otherCompany');
  assert.equal(entries[0].room.piso, 2);
});

test('no ofrece disponibilidad ni enlaces ambiguos si falta el piso, se repite un ID o los datos están incompletos', async () => {
  const { prepareArrivals } = await import('../frontend/src/screens/inicio/arrivals.js');
  const rooms = [
    { ...vacant, id: 1, numero: 1, disponible: 'false' },
    { ...vacant, id: 2, numero: 3, piso: undefined },
    { ...vacant, id: 3, numero: 5 }, { ...vacant, id: 3, numero: 6 },
    { ...vacant, id: 4, numero: 7, clientes_activos: undefined },
  ];
  const periods = [{ desde: today, empresa_id: 1, empresa: 'A', habitaciones: [
    { id: 1, numero: 1 }, { id: 2, numero: 3 }, { id: 3, numero: 5 }, { id: 4, numero: 7 },
  ] }];
  const entries = prepareArrivals(periods, rooms, today);
  assert.equal(entries.length, 4);
  assert.ok(entries.every((item) => item.status === 'unknown'));
  assert.ok(entries.filter((item) => item.id !== 1).every((item) => !item.room));
});
