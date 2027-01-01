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

test('computeFloorGeometry modela PB y PA reales con baños apareados, áreas comunes y cámara 3D', async () => {
  const { BUILDING, CAMERA_LIMITS, WORLD, cameraPresetPose, computeFloorGeometry, roomFocusPose } = await loadModules();
  const large = new Set([3, 7, 10, 13, 17, 20]);
  const floor1Rooms = Array.from({ length: 10 }, (_, idx) => {
    const numero = idx + 1;
    return makeRoom({
      id: numero,
      numero,
      piso: 1,
      tipo: large.has(numero) ? 'grande' : 'normal',
      capacidad: large.has(numero) ? 4 : 2,
      uso_interno: numero === 2 ? 'Almacén' : numero === 4 ? 'Sala de Termotanque' : null,
    });
  });
  const floor2Rooms = Array.from({ length: 10 }, (_, idx) => {
    const numero = idx + 11;
    return makeRoom({
      id: numero,
      numero,
      piso: 2,
      tipo: large.has(numero) ? 'grande' : 'normal',
      capacidad: large.has(numero) ? 4 : 2,
    });
  });

  const geo1 = computeFloorGeometry(floor1Rooms, 1);
  const geo2 = computeFloorGeometry(floor2Rooms, 2);

  assert.equal(geo1.top.length, 5);
  assert.equal(geo1.bottom.length, 5);
  assert.equal(geo1.top.reduce((sum, box) => sum + box.w, 0), BUILDING.width);
  assert.equal(geo1.bottom.reduce((sum, box) => sum + box.w, 0), BUILDING.width);

  // Room 03 (grande) > 01 (normal) > 02 (uso interno)
  assert.ok(geo1.top[2].w > geo1.top[0].w);
  assert.ok(geo1.top[0].w > geo1.top[1].w);

  // Baños apareados reales y espacios internos sin baño en PB
  assert.equal(geo1.top[0].hasBath, true);
  assert.equal(geo1.top[0].bathSide, 'right');
  assert.equal(geo1.top[1].hasBath, false); // Almacén
  assert.equal(geo1.top[3].hasBath, false); // Sala de Termotanque
  assert.equal(geo1.bottom[0].bathSide, 'right');
  assert.equal(geo1.bottom[1].bathSide, 'left');
  assert.equal(geo1.bottom[2].bathSide, 'right');
  assert.equal(geo1.bottom[3].bathSide, 'left');
  assert.equal(geo1.bottom[4].bathSide, 'left');

  // En Planta Alta todas las unidades son habitaciones con baño apareado
  assert.equal(geo2.top[1].hasBath, true);
  assert.equal(geo2.top[1].bathSide, 'left');
  assert.equal(geo2.top[3].hasBath, true);
  assert.equal(geo2.top[3].bathSide, 'left');

  // Ventanas nunca se superponen con el baño y no se dibujan en uso interno
  assert.equal(geo1.top[1].windowRect, null);
  for (const box of [...geo1.all, ...geo2.all]) {
    if (!box.hasBath || !box.windowRect) continue;
    const winLeft = box.windowRect.x;
    const winRight = winLeft + box.windowRect.w;
    const bathLeft = box.bathRect.x;
    const bathRight = bathLeft + box.bathRect.w;
    assert.ok(winRight <= bathLeft || winLeft >= bathRight, `Ventana de hab ${box.room.numero} cruza con baño`);
  }

  // Superficie PB > PA (Comedor/Recepción en PB; PA arranca en Escalera/Sala de pool)
  assert.ok(geo1.common.footprint.w > geo2.common.footprint.w);
  assert.ok(geo1.common.areas.some((a) => a.label === 'Recepción'));
  assert.ok(geo1.common.areas.some((a) => a.label === 'Comedor'));
  assert.ok(geo2.common.areas.some((a) => a.label === 'Sala de pool'));

  // Escalera alineada verticalmente entre PB y PA
  const stairsPB = geo1.common.areas.find((a) => a.kind === 'stairs');
  const stairsPA = geo2.common.areas.find((a) => a.kind === 'stairs');
  assert.equal(stairsPB.x, stairsPA.x);
  assert.equal(stairsPB.w, stairsPA.w);

  // Presets de cámara y foco en TODAS las habitaciones respetan estrictamente CAMERA_LIMITS (evita bucles en frameloop="demand")
  function assertPoseWithinLimits(label, pose) {
    assert.equal(pose.position.length, 3, label);
    assert.equal(pose.target.length, 3, label);
    const [px, py, pz] = pose.position;
    const [tx, ty, tz] = pose.target;
    const { minPolarAngle, maxPolarAngle, minDistance, maxDistance, targetBounds } = CAMERA_LIMITS;
    assert.ok(tx >= targetBounds.minX && tx <= targetBounds.maxX, `${label}: target.x=${tx} fuera de rango`);
    assert.ok(ty >= targetBounds.minY && ty <= targetBounds.maxY, `${label}: target.y=${ty} fuera de rango`);
    assert.ok(tz >= targetBounds.minZ && tz <= targetBounds.maxZ, `${label}: target.z=${tz} fuera de rango`);
    const dx = px - tx;
    const dy = py - ty;
    const dz = pz - tz;
    const dist = Math.hypot(dx, dy, dz);
    const polar = Math.atan2(Math.hypot(dx, dz), dy);
    assert.ok(dist >= minDistance && dist <= maxDistance, `${label}: dist=${dist} fuera de [${minDistance}, ${maxDistance}]`);
    assert.ok(
      polar >= minPolarAngle && polar <= maxPolarAngle,
      `${label}: polar=${polar.toFixed(4)} fuera de [${minPolarAngle}, ${maxPolarAngle}]`,
    );
  }

  for (const preset of ['isometric', 'top']) {
    for (const opts of [{ floor: 1 }, { floor: 2 }, { twoFloors: true }]) {
      assertPoseWithinLimits(`${preset} ${JSON.stringify(opts)}`, cameraPresetPose(preset, opts));
    }
  }
  for (const box of [...geo1.all, ...geo2.all]) {
    assertPoseWithinLimits(`focus single hab ${box.room.numero}`, roomFocusPose(box, { twoFloors: false }));
    assertPoseWithinLimits(`focus 2-floors hab ${box.room.numero}`, roomFocusPose(box, { twoFloors: true }));
  }
  const focusPA = roomFocusPose(geo2.top[0], { twoFloors: true });
  assert.ok(focusPA.target[1] > WORLD.floorExplodedY);
});
