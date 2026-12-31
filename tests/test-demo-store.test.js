const test = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');

async function loadDemoModules() {
  const root = join(__dirname, '..', 'frontend', 'src', 'demo');
  const storeMod = await import(pathToFileURL(join(root, 'store.js')).href);
  const routerMod = await import(pathToFileURL(join(root, 'router.js')).href);
  return { ...storeMod, ...routerMod };
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
    size: () => map.size,
  };
}

test('la semilla demo crea 20 habitaciones con todos los estados, grupos, historial y persistencia', async () => {
  const { createDemoStore } = await loadDemoModules();
  const storage = memoryStorage();
  const fixedNow = () => new Date(2026, 11, 31, 14, 0, 0);

  const store = createDemoStore({ storage, storageKey: 'test-demo', now: fixedNow });
  const rooms = store.listRooms();
  assert.equal(rooms.length, 20);
  assert.equal(rooms.filter((r) => r.piso === 1).length, 10);
  assert.equal(rooms.filter((r) => r.piso === 2).length, 10);
  assert.equal(rooms.filter((r) => r.uso_interno).length, 2);
  assert.ok(rooms.some((r) => r.disponible), 'hay habitaciones libres');
  assert.ok(rooms.some((r) => r.cantidad_huespedes > 0), 'hay habitaciones ocupadas');
  assert.ok(rooms.some((r) => r.cantidad_huespedes >= 2), 'hay check-in grupal');
  assert.ok(rooms.some((r) => r.limpieza_pendiente_id), 'hay limpieza pendiente');
  assert.ok(rooms.some((r) => r.en_mantenimiento), 'hay habitaciones en mantenimiento');
  assert.equal(storage.size(), 1);

  const departures = store.upcomingDepartures();
  assert.ok(departures.some((d) => !d.registrada && d.fecha === '2026-12-31'), 'hay salida pendiente hoy');
  assert.ok(departures.some((d) => d.registrada && d.fecha_registro === '2026-12-31'), 'hay salida registrada hoy');

  const archived = store.listGuests({ archivados: '1' }, 1, 10);
  assert.equal(archived.total, 1);

  const history = store.history(13);
  assert.ok(history.total_estadias >= 3);
  assert.ok(history.estadias.some((stay) => stay.motivo === 'traslado'));
  assert.ok(history.estadias.some((stay) => stay.motivo === 'vencimiento'));
});

test('ampliar estadía detecta superposición con contrato, exige confirmación y bloquea otra empresa', async () => {
  const { createDemoStore, dispatchDemoRequest } = await loadDemoModules();
  const storage = memoryStorage();
  const fixedNow = () => new Date(2026, 11, 31, 14, 0, 0);
  const store = createDemoStore({ storage, storageKey: 'test-conflict', now: fixedNow });

  const scenario = store.prepareConflictScenario();
  assert.ok(scenario);
  assert.equal(scenario.departure.habitacion_numero, 3);
  assert.equal(scenario.suggestedDate, '2027-01-03');

  // 1) Primer intento: mismo cliente/empresa -> devuelve cruces + token sin modificar la estadía.
  const firstTry = dispatchDemoRequest(store, `/estadias/${scenario.departure.id}/ampliar`, {
    method: 'POST',
    body: {
      habitacion_id: scenario.departure.habitacion_id,
      version: scenario.departure.version,
      hasta_actual: scenario.departure.fecha,
      hasta: scenario.suggestedDate,
    },
  });
  assert.ok(Array.isArray(firstTry.cruces) && firstTry.cruces.length === 1);
  assert.equal(firstTry.cruces[0].empresa, 'ENERGIA AUSTRAL S.A.');
  assert.ok(typeof firstTry.confirmacion_cruces === 'string' && firstTry.confirmacion_cruces.length > 0);

  // 2) Confirmación humana con el token -> actualiza la salida y persiste.
  const confirmed = dispatchDemoRequest(store, `/estadias/${scenario.departure.id}/ampliar`, {
    method: 'POST',
    body: {
      habitacion_id: scenario.departure.habitacion_id,
      version: scenario.departure.version,
      hasta_actual: scenario.departure.fecha,
      hasta: scenario.suggestedDate,
      confirmacion_cruces: firstTry.confirmacion_cruces,
    },
  });
  assert.equal(confirmed.cliente.hospedaje_hasta, '2027-01-03');

  // Reabrir desde storage conserva el cambio.
  const reloaded = createDemoStore({ storage, storageKey: 'test-conflict', now: fixedNow });
  assert.equal(reloaded.findGuest('31450812').cliente.hospedaje_hasta, '2027-01-03');

  // 3) Otra empresa (Habitación 06, Sofía Navarro) -> bloqueo estricto 409.
  const sofia = reloaded.findGuest('34219085').cliente;
  assert.throws(
    () => reloaded.extendStay(sofia.id, {
      habitacion_id: sofia.habitacion_id,
      version: sofia.version,
      hasta_actual: sofia.hospedaje_hasta,
      hasta: '2027-01-03',
    }),
    (error) => error.status === 409 && /LOGISTICA DEL SUR/.test(error.message),
  );

  // 4) Reiniciar datos restaura la semilla inicial y prepareConflictScenario funciona incluso tras check-out.
  reloaded.reset();
  assert.equal(reloaded.findGuest('31450812').cliente.hospedaje_hasta, '2026-12-31');

  const martin = reloaded.findGuest('31450812').cliente;
  reloaded.checkoutGuest(martin.id, {
    habitacion_id: martin.habitacion_id,
    version: martin.version,
    hasta_actual: martin.hospedaje_hasta,
  });
  assert.equal(reloaded.findGuest('31450812').cliente.activo, false);

  const recovered = reloaded.prepareConflictScenario();
  assert.equal(recovered.resetPerformed, true);
  assert.equal(recovered.departure.habitacion_numero, 3);
});

test('operaciones demo mantienen atomicidad, limpieza, contratos y respaldos sin expirar estadías', async () => {
  const { createDemoStore, dispatchDemoRequest } = await loadDemoModules();
  const storage = memoryStorage();
  const fixedNow = () => new Date(2026, 11, 31, 14, 0, 0);
  const store = createDemoStore({ storage, storageKey: 'test-ops', now: fixedNow });

  // Limpieza pendiente en Habitación 05 -> completar habilita disponibilidad.
  const room5Before = store.listRooms(1).find((r) => r.numero === 5);
  assert.ok(room5Before.limpieza_pendiente_id);
  const room5After = dispatchDemoRequest(store, `/habitaciones/${room5Before.id}/limpieza`, {
    method: 'PUT',
    body: { limpieza_pendiente_id: room5Before.limpieza_pendiente_id },
  });
  assert.equal(room5After.disponible, true);
  assert.equal(room5After.limpieza_pendiente_id, null);

  // Contrato superpuesto sobre Habitación 03 en fechas ya reservadas -> 409.
  assert.throws(
    () => dispatchDemoRequest(store, '/calendario-contratos', {
      method: 'POST',
      body: { empresa_id: 2, desde: '2027-01-02', hasta: '2027-01-04', habitaciones_ids: [3] },
    }),
    (error) => error.status === 409 && /comprometida/.test(error.message),
  );

  // Check-in grupal fallido (titular que no se hospeda repetido como acompañante) no deja altas parciales.
  const totalBefore = store.listGuests({ incluir_archivados: '1' }, 1, 100).total;
  const hernan = store.findGuest('27654321').cliente;
  assert.throws(
    () => store.checkinGroup({
      titular_id: hernan.id,
      titular_version: hernan.version,
      titular_se_hospeda: false,
      habitacion_id: 20,
      hospedaje_desde: '2026-12-31',
      hospedaje_hasta: '2027-01-02',
      huespedes: [
        { dni: '99112233', nombre: 'Nuevo', apellido: 'Uno', cliente_id: null, version: null, empresa_id: 1 },
        { dni: '27.654.321', nombre: 'Hernán', apellido: 'Villalba', cliente_id: hernan.id, version: hernan.version, empresa_id: 1 },
      ],
    }),
    (error) => /mismo DNI/.test(error.message),
  );
  assert.equal(store.listGuests({ incluir_archivados: '1' }, 1, 100).total, totalBefore);

  // Respaldo demo devuelve descriptor JSON seguro.
  const backup = dispatchDemoRequest(store, '/respaldo', { method: 'POST' });
  assert.equal(backup.demo, true);
  assert.match(backup.filename, /^hotel-demo-.*\.json$/);
});
