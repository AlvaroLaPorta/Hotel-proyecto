const test = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');

async function loadModules() {
  const signals = await import(pathToFileURL(resolve(__dirname, '../frontend/src/screens/habitaciones/roomSignals.js')).href);
  const geometry = await import(pathToFileURL(resolve(__dirname, '../frontend/src/screens/habitaciones/floorGeometry.js')).href);
  return { ...signals, ...geometry };
}

function makeRoom(overrides = {}) {
  return {
    id: 1,
    numero: 1,
    piso: 1,
    tipo: 'normal',
    capacidad: 2,
    asignable: true,
    uso_interno: null,
    disponible: true,
    en_mantenimiento: false,
    limpieza_pendiente_id: null,
    clientes_activos: [],
    cantidad_huespedes: 0,
    ...overrides,
  };
}

test('buildRoomSignals deriva empresas, salidas de hoy/vencidas y llegadas por contrato', async () => {
  const { buildRoomSignals, countRoomsForFilter, formatRoomAriaLabel, roomMatchesFilter } = await loadModules();
  const rooms = [
    makeRoom({
      id: 1,
      numero: 1,
      disponible: false,
      cantidad_huespedes: 2,
      clientes_activos: [
        { id: 10, empresa: 'YPF', hospedaje_hasta: '2026-12-28' },
        { id: 11, empresa: 'ypf', hospedaje_hasta: '2026-12-30' },
      ],
    }),
    makeRoom({
      id: 2,
      numero: 2,
      disponible: false,
      asignable: false,
      uso_interno: 'Almacén',
    }),
    makeRoom({
      id: 3,
      numero: 3,
      tipo: 'grande',
      capacidad: 4,
      disponible: false,
      cantidad_huespedes: 2,
      clientes_activos: [
        { id: 12, empresa: 'PetroSur Energía', hospedaje_hasta: '2026-12-27' },
        { id: 13, empresa: 'Tecpetrol', hospedaje_hasta: '2026-12-29' },
      ],
    }),
    makeRoom({
      id: 5,
      numero: 5,
      disponible: false,
      limpieza_pendiente_id: 'clean-5',
    }),
  ];

  const contracts = [
    {
      id: 100,
      empresa: 'PAE',
      empresa_id: 9,
      desde: '2026-12-28',
      hasta: '2027-01-03',
      habitaciones: [{ id: 1, numero: 1 }, { id: 5, numero: 5 }],
    },
    {
      id: 101,
      empresa: 'Otro día',
      empresa_id: 10,
      desde: '2026-12-29',
      hasta: '2027-01-02',
      habitaciones: [{ id: 3, numero: 3 }],
    },
    {
      id: 102,
      empresa: 'En curso',
      empresa_id: 11,
      desde: '2026-12-26',
      hasta: '2026-12-30',
      habitaciones: [{ id: 3, numero: 3 }],
    },
  ];

  const signals = buildRoomSignals(rooms, contracts, '2026-12-28');

  const s1 = signals.get(1);
  assert.equal(s1.status, 'occupied');
  assert.deepEqual(s1.companies, ['YPF']);
  assert.equal(s1.companyLabel, 'YPF');
  assert.equal(s1.departureAlert, 'today');
  assert.equal(s1.nextDeparture, '2026-12-28');
  assert.equal(s1.hasArrivalToday, true);
  assert.deepEqual(s1.arrivalCompanies, ['PAE']);

  const s3 = signals.get(3);
  assert.deepEqual(s3.companies, ['PetroSur Energía', 'Tecpetrol']);
  assert.match(s3.companyLabel, /\+1$/);
  assert.equal(s3.departureAlert, 'overdue');
  assert.equal(s3.hasArrivalToday, false);

  const s5 = signals.get(5);
  assert.equal(s5.status, 'cleaning');
  assert.equal(s5.hasArrivalToday, true);
  assert.equal(s5.departureAlert, null);

  assert.equal(countRoomsForFilter(rooms, signals, 'departing_today'), 2);
  assert.equal(countRoomsForFilter(rooms, signals, 'arriving_today'), 2);
  assert.equal(countRoomsForFilter(rooms, signals, 'special'), 1);
  assert.equal(roomMatchesFilter(rooms[0], s1, 'departing_today'), true);
  assert.equal(roomMatchesFilter(rooms[3], s5, 'arriving_today'), true);
  assert.equal(roomMatchesFilter(rooms[1], signals.get(2), 'departing_today'), false);

  const label1 = formatRoomAriaLabel(rooms[0], s1);
  assert.match(label1, /^Habitación 01 Ocupada 2\/2 huéspedes/);
  assert.match(label1, /Sale hoy/);
  assert.match(label1, /Llega hoy: PAE/);
});

test('buildRoomSignals degrada de forma segura sin contratos o con fechas inválidas', async () => {
  const { buildRoomSignals } = await loadModules();
  const rooms = [
    makeRoom({
      id: 7,
      numero: 7,
      disponible: false,
      cantidad_huespedes: 1,
      clientes_activos: [{ id: 20, empresa: '', hospedaje_hasta: 'no-es-fecha' }],
    }),
  ];

  const signals = buildRoomSignals(rooms, null, '2026-12-28');
  const s7 = signals.get(7);
  assert.equal(s7.companyLabel, '');
  assert.equal(s7.departureAlert, null);
  assert.equal(s7.nextDeparture, '');
  assert.equal(s7.hasArrivalToday, false);
});

test('computeFloorGeometry alinea ambas filas al ancho total y proyecta 2.5D dentro del viewBox', async () => {
  const { BUILDING, ISO, computeFloorGeometry, isoPoint } = await loadModules();
  const large = new Set([3, 7, 10]);
  const rooms = Array.from({ length: 10 }, (_, idx) => {
    const numero = idx + 1;
    return makeRoom({
      id: numero,
      numero,
      tipo: large.has(numero) ? 'grande' : 'normal',
      capacidad: large.has(numero) ? 4 : 2,
      uso_interno: numero === 2 ? 'Almacén' : numero === 4 ? 'Sala de Termotanque' : null,
    });
  });

  const geo = computeFloorGeometry(rooms);
  assert.equal(geo.top.length, 5);
  assert.equal(geo.bottom.length, 5);

  const topWidth = geo.top.reduce((sum, box) => sum + box.w, 0);
  const bottomWidth = geo.bottom.reduce((sum, box) => sum + box.w, 0);
  assert.equal(topWidth, BUILDING.width);
  assert.equal(bottomWidth, BUILDING.width);

  // Room 03 (grande) must be wider than room 01 (normal) and room 02 (special)
  assert.ok(geo.top[2].w > geo.top[0].w);
  assert.ok(geo.top[0].w > geo.top[1].w);

  // All 8 outer corners of the 2.5D building must fit comfortably inside the SVG viewBox
  const corners = [
    [0, 0, ISO.wallBack],
    [BUILDING.width, 0, ISO.wallBack],
    [0, BUILDING.height, -ISO.plinthDepth],
    [BUILDING.width, BUILDING.height, -ISO.plinthDepth],
  ];
  for (const [x, y, z] of corners) {
    const p = isoPoint(x, y, z);
    assert.ok(p.x >= 0 && p.x <= ISO.viewWidth, `x=${p.x} fuera de viewWidth=${ISO.viewWidth}`);
    assert.ok(p.y >= 0 && p.y <= ISO.viewHeight, `y=${p.y} fuera de viewHeight=${ISO.viewHeight}`);
  }
});
