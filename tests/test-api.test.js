const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');
const { startServer } = require('../backend/server');

async function fixture(t) {
  const folder = mkdtempSync(join(tmpdir(), 'hotel-karim-api-'));
  const file = join(folder, 'hotel.db');
  const server = await startServer({ file, port: 0 });
  t.after(async () => {
    await server.close();
    rmSync(folder, { recursive: true, force: true });
  });

  async function request(path, method = 'GET', data) {
    const response = await fetch(`http://127.0.0.1:${server.port}/api${path}`, {
      method,
      ...(data === undefined ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    });
    const content = await response.text();
    return { status: response.status, data: response.headers.get('content-type')?.includes('json') ? JSON.parse(content) : null };
  }

  const initial = await request('/habitaciones');
  const ids = new Map(initial.data.map((room) => [room.numero, room.id]));
  const room = async (number) => (await request('/habitaciones')).data.find(({ numero }) => numero === number);
  const guest = async (dni) => (await request(`/clientes/buscar-dni/${dni}`)).data.cliente;
  const history = async (dni) => (await request(`/clientes/${(await guest(dni)).id}/historial`)).data;
  const checkin = (number, dni, values) => request('/checkin', 'POST', clientData(dni, { habitacion_id: ids.get(number), ...values }));
  return { file, request, room, ids, guest, history, checkin };
}

function clientData(dni, extra) {
  return { dni, nombre: 'Alicia', apellido: 'Ejemplo', empresa: 'Recepción de prueba', ...extra };
}

function dateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return new Intl.DateTimeFormat('sv-SE').format(date);
}

test('alta, búsqueda por DNI, ingreso, salida e historial individual', async (t) => {
  const { request, ids, guest, history } = await fixture(t);
  const dni = '99000101';
  assert.deepEqual((await request(`/clientes/buscar-dni/${dni}`)).data, { found: false });
  const created = await request('/clientes?solo_nuevo=1', 'POST', clientData(dni, { direccion: 'Calle de prueba' }));
  assert.equal(created.status, 201);
  assert.ok(!Object.hasOwn(created.data, 'direccion'));
  const { id } = created.data;
  assert.equal((await guest(dni)).id, id);

  const checkedIn = await request('/checkin', 'POST', { dni, habitacion_id: ids.get(11) });
  assert.equal(checkedIn.status, 201);
  assert.equal(checkedIn.data.cantidad_huespedes, 1);
  assert.equal((await request('/clientes?solo_nuevo=1', 'POST', clientData(dni, { nombre: 'Otro nombre' }))).status, 409);
  assert.equal((await guest(dni)).nombre, 'Alicia');
  assert.equal((await guest(dni)).habitacion_numero, 11);

  const checkout = await request(`/checkout-guest/${id}`, 'POST');
  assert.equal(checkout.data.disponible, true);
  const closed = await history(dni);
  assert.equal(closed.cliente.activo, false);
  assert.equal(closed.total_estadias, 1);
  assert.equal(closed.estadias[0].habitacion_numero, 11);
  assert.deepEqual((await request(`/checkout-guest/${id}`, 'POST')).data, { ok: true });
  assert.equal((await history(dni)).total_estadias, 1);
  assert.equal((await request('/clientes?dni=0101')).data.total, 1);
});

test('las próximas salidas incluyen fechas previstas y salidas registradas', async (t) => {
  const { request, guest, history, checkin } = await fixture(t);
  const upcoming = dateOffset(2);
  const registered = dateOffset(7);
  assert.equal((await checkin(1, '99000111', { hospedaje_hasta: upcoming })).status, 201);
  assert.equal((await checkin(11, '99000112', { hospedaje_hasta: registered })).status, 201);
  assert.equal((await checkin(12, '99000113', { hospedaje_hasta: dateOffset(8) })).status, 201);
  const { id } = await guest('99000112');
  assert.equal((await request(`/checkout-guest/${id}`, 'POST')).status, 200);

  const response = await request('/proximas-salidas');
  assert.equal(response.status, 200);
  assert.deepEqual(response.data.map(({ habitacion_numero, fecha, tipo, registrada }) => [habitacion_numero, fecha, tipo, registrada]), [
    [1, upcoming, 'activa', false],
    [11, registered, 'registrada', true],
  ]);
  const [stay] = (await history('99000112')).estadias;
  assert.equal(stay.hasta, registered);
  assert.equal(stay.salida_real, stay.created_at);
  assert.ok(Math.abs(Date.now() - Date.parse(`${stay.salida_real}Z`)) < 60_000);
});

test('la búsqueda normaliza el DNI, conserva ceros e informa duplicados anteriores', async (t) => {
  const { file, request, checkin } = await fixture(t);
  const created = await request('/clientes?solo_nuevo=1', 'POST', clientData('00.12 34'));
  assert.equal(created.status, 201);
  assert.equal(created.data.dni, '001234');
  assert.equal((await request('/clientes/buscar-dni/00.12%2034')).data.cliente.id, created.data.id);
  assert.equal((await request('/clientes/buscar-dni/1234')).data.found, false);

  const legacy = new DatabaseSync(file);
  try {
    const insert = legacy.prepare('INSERT INTO clientes (dni, nombre, apellido, activo) VALUES (?, ?, ?, 0)');
    insert.run('12.345 678', 'Uno', 'Duplicado');
    insert.run('12345678', 'Dos', 'Duplicado');
    insert.run('00.678\t9', 'Tres', 'Anterior');
  } finally {
    legacy.close();
  }

  const duplicate = await request('/clientes/dni-duplicados');
  assert.deepEqual(duplicate.data.clientes.map(({ dni, clientes }) => [dni, clientes.map((guest) => guest.dni)]), [
    ['12345678', ['12.345 678', '12345678']],
  ]);
  assert.equal((await request('/clientes/buscar-dni/12345678')).status, 409);
  assert.equal((await checkin(1, '12.345.678')).status, 409);
  assert.equal((await request('/clientes?dni_exacto=12.345.678')).data.total, 2);
  assert.equal((await request('/clientes?dni=678%209')).data.total, 1);
  assert.equal((await request('/clientes/buscar-dni/006789')).data.cliente.nombre, 'Tres');
  assert.equal((await request(`/clientes/${created.data.id}`, 'PUT', { dni: '00 6789' })).status, 409);
});

test('dos respaldos simultáneos incluyen los cambios de SQLite en WAL', async (t) => {
  const { file, request, checkin } = await fixture(t);
  const writer = new DatabaseSync(file);
  try {
    writer.exec('PRAGMA journal_mode = WAL');
    assert.equal((await checkin(1, '99000121')).status, 201);
    const responses = await Promise.all([request('/respaldo', 'POST'), request('/respaldo', 'POST')]);
    assert.equal(new Set(responses.map(({ data }) => data.ruta)).size, 2);
    for (const { status, data } of responses) {
      assert.equal(status, 200);
      assert.equal(dirname(data.ruta), join(dirname(file), 'RESPALDOS'));
      const copy = new DatabaseSync(data.ruta, { readOnly: true });
      try {
        assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
        assert.equal(copy.prepare('SELECT nombre FROM clientes WHERE dni = ?').get('99000121').nombre, 'Alicia');
      } finally {
        copy.close();
      }
    }
  } finally {
    writer.close();
  }
});

test('el cupo aplica al ingreso, al alta con habitación y a la asignación posterior', async (t) => {
  const { request, room, ids, history, checkin } = await fixture(t);
  const roomId = ids.get(1);
  for (const dni of ['99000201', '99000202']) assert.equal((await checkin(1, dni)).status, 201);
  assert.equal((await checkin(1, '99000203')).status, 400);
  assert.equal((await request('/clientes', 'POST', clientData('99000204', { habitacion_id: roomId }))).status, 400);
  assert.deepEqual((await request('/clientes/buscar-dni/99000204')).data, { found: false });
  const { id } = (await request('/clientes', 'POST', clientData('99000205'))).data;
  assert.equal((await request(`/clientes/${id}`, 'PUT', { habitacion_id: roomId })).status, 400);
  assert.equal((await request(`/habitaciones/${roomId}`, 'PUT', { capacidad: 1 })).status, 400);
  assert.equal((await checkin(1, '99000201')).status, 201);
  assert.equal((await history('99000201')).total_estadias, 0);
  assert.equal((await room(1)).cantidad_huespedes, 2);
});

test('el ingreso grupal conserva al titular y registra solo a quienes se hospedan', async (t) => {
  const { request, room, ids, guest, history } = await fixture(t);
  const holder = (await request('/clientes', 'POST', clientData('99000801'))).data;
  const registered = (await request('/clientes', 'POST', clientData('99000802'))).data;
  const companion = { dni: '99000803', nombre: 'María', apellido: 'Prueba' };
  const from = dateOffset(-1);
  const to = dateOffset(2);
  const roomId = ids.get(1);
  const data = {
    titular_id: holder.id, titular_se_hospeda: true, habitacion_id: roomId,
    hospedaje_desde: from, hospedaje_hasta: to,
    huespedes: [{ dni: registered.dni }, companion],
  };

  assert.equal((await request('/checkin-grupal', 'POST', data)).status, 400);
  assert.deepEqual((await request('/clientes/buscar-dni/99000803')).data, { found: false });
  assert.equal((await room(1)).disponible, true);
  data.titular_se_hospeda = false;
  const response = await request('/checkin-grupal', 'POST', data);
  assert.equal(response.status, 201);
  assert.equal((await guest(holder.dni)).habitacion_id, null);
  const guests = response.data.clientes_activos;
  assert.deepEqual(new Set(guests.map(({ dni }) => dni)), new Set([registered.dni, companion.dni]));
  const booking = guests[0].ingreso;
  assert.equal(booking.dni_titular, holder.dni);
  assert.deepEqual(guests[1].ingreso, booking);
  assert.equal((await request('/checkin-grupal', 'POST', data)).status, 409);

  assert.equal((await request(`/checkout-guest/${registered.id}`, 'POST', { habitacion_id: ids.get(11) })).status, 409);
  assert.equal((await request(`/checkout/${roomId}`, 'POST', { huespedes_ids: [registered.id] })).status, 409);
  assert.equal((await request(`/checkout/${roomId}`, 'POST', { huespedes_ids: guests.map(({ id }) => id) })).status, 200);
  assert.equal((await room(1)).disponible, true);
  for (const { dni } of guests) {
    const closed = await history(dni);
    assert.equal(closed.cliente.ingreso, null);
    assert.equal(closed.total_estadias, 1);
    const stay = closed.estadias[0];
    assert.deepEqual([stay.desde, stay.hasta, stay.habitacion_numero], [from, to, 1]);
    assert.deepEqual(stay.ingreso, booking);
  }
});

test('dos ingresos simultáneos respetan la última plaza disponible', async (t) => {
  const { request, room, ids, checkin } = await fixture(t);
  await request(`/habitaciones/${ids.get(1)}`, 'PUT', { capacidad: 1 });
  const responses = await Promise.all([checkin(1, '99000301'), checkin(1, '99000302')]);
  assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 400]);
  assert.equal((await room(1)).cantidad_huespedes, 1);
});

test('las habitaciones en mantenimiento y los espacios internos excluyen nuevas asignaciones', async (t) => {
  const { request, ids, checkin } = await fixture(t);
  assert.equal((await checkin(2, '99000401')).status, 400);
  assert.equal((await checkin(4, '99000401')).status, 400);
  assert.equal((await checkin(1, '99000401')).status, 201);
  const id = ids.get(1);
  await request(`/habitaciones/${id}`, 'PUT', { en_mantenimiento: true });
  assert.equal((await checkin(1, '99000402')).status, 400);
  const { data: closed } = await request(`/checkout/${id}`, 'POST');
  assert.equal(closed.disponible, false);
  assert.equal(closed.en_mantenimiento, true);
  assert.equal(closed.cantidad_huespedes, 0);
  const available = (await request('/habitaciones/disponibles')).data.map(({ numero }) => numero);
  for (const number of [1, 2, 4]) assert.ok(!available.includes(number));
  assert.equal((await request(`/habitaciones/${id}`, 'PUT', { en_mantenimiento: false })).data.disponible, true);
});

test('el cierre automático es idempotente y mantiene a los demás huéspedes', async (t) => {
  const { room, history, checkin } = await fixture(t);
  await checkin(1, '99000501', { hospedaje_desde: dateOffset(-1), hospedaje_hasta: dateOffset(0) });
  await checkin(1, '99000502', { hospedaje_desde: dateOffset(0) });
  assert.equal((await room(1)).cantidad_huespedes, 1);
  assert.equal((await room(1)).disponible, false);
  assert.equal((await history('99000501')).total_estadias, 1);
  assert.equal((await history('99000502')).total_estadias, 0);
  assert.equal((await history('99000501')).total_estadias, 1);
});

test('el cierre masivo guarda las estadías de ambos pisos y respeta mantenimiento', async (t) => {
  const { request, room, ids, checkin, history } = await fixture(t);
  await checkin(1, '99000601');
  await checkin(11, '99000602');
  await request(`/habitaciones/${ids.get(12)}`, 'PUT', { en_mantenimiento: true });
  assert.deepEqual((await request('/reset-all', 'POST')).data, { ok: true, liberadas: 19 });
  assert.equal((await room(1)).disponible, true);
  assert.equal((await room(11)).disponible, true);
  assert.equal((await room(12)).disponible, false);
  for (const dni of ['99000601', '99000602']) assert.equal((await history(dni)).total_estadias, 1);
});

test('el traslado conserva las fechas anteriores y la eliminación libera la habitación actual', async (t) => {
  const { request, room, ids, guest, history, checkin } = await fixture(t);
  const dni = '99000701';
  const firstStart = dateOffset(1);
  await checkin(1, dni, { hospedaje_desde: firstStart });
  const { id } = await guest(dni);
  assert.equal((await request(`/clientes/${id}`, 'PUT', {
    habitacion_id: ids.get(11), hospedaje_desde: dateOffset(2),
  })).status, 200);
  assert.equal((await room(1)).disponible, true);
  assert.equal((await room(11)).disponible, false);
  const [stay] = (await history(dni)).estadias;
  assert.equal(stay.habitacion_numero, 1);
  assert.equal(stay.desde, firstStart);
  assert.equal((await request(`/clientes/${id}`, 'DELETE')).status, 200);
  assert.equal((await room(11)).disponible, true);
  assert.equal((await request(`/clientes/${id}/historial`)).status, 404);
});
