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

test('las empresas del catálogo se reutilizan por ID o por nombre y los huéspedes se buscan sin importar mayúsculas ni tildes', async (t) => {
  const { request, ids } = await fixture(t);
  const newCompany = await request('/empresas', 'POST', { nombre: ' ypf ' });
  assert.equal(newCompany.status, 201);
  const { id } = newCompany.data;
  assert.equal(newCompany.data.nombre, 'YPF');
  assert.equal((await request('/empresas', 'POST', { nombre: 'ypf' })).status, 409);

  const first = await request('/clientes?solo_nuevo=1', 'POST', {
    dni: '99008001', nombre: 'álvaro', apellido: ' pérez ', empresa_id: id,
  });
  assert.equal(first.status, 201);
  assert.equal(first.data.nombre, 'Álvaro');
  assert.equal(first.data.apellido, 'Pérez');
  assert.equal(first.data.empresa, 'YPF');
  const second = await request('/clientes?solo_nuevo=1', 'POST', {
    dni: '99008002', nombre: 'Alvaro', apellido: 'Perez', empresa: 'yPf',
  });
  assert.equal(second.data.empresa_id, id);
  assert.notEqual(first.data.id, second.data.id);
  assert.equal((await request('/clientes?nombre=ALVARO%20PEREZ&empresa=ypf')).data.total, 2);
  assert.equal((await request(`/clientes?empresa_id=${id}`)).data.total, 2);
  assert.equal((await request('/clientes?empresa_id=999')).data.total, 0);
  assert.deepEqual((await request('/empresas')).data, [newCompany.data]);

  const contract = await request('/calendario-contratos', 'POST', {
    empresa_id: id, desde: '2030-12-14', hasta: '2030-12-16', habitaciones_ids: [ids.get(1)],
  });
  assert.equal(contract.status, 201);
  assert.equal(contract.data.empresa, 'YPF');
  const edited = await request(`/empresas/${id}`, 'PUT', { nombre: 'YPF S.A.' });
  assert.equal(edited.status, 200);
  assert.equal((await request('/clientes?empresa=ypf%20s.a.')).data.total, 2);
  const [updated] = (await request('/calendario-contratos?desde=2030-12-14&hasta=2030-12-16')).data;
  assert.equal(updated.empresa, 'YPF S.A.');
  assert.equal(updated.empresa_id, id);

  const cleared = await request(`/clientes/${first.data.id}`, 'PUT', { empresa_id: null });
  assert.equal(cleared.data.empresa_id, null);
  assert.equal(cleared.data.empresa, '');
});

test('los ingresos y traslados a una habitación reservada requieren la empresa de cada huésped', async (t) => {
  const { request, ids, room } = await fixture(t);
  const { data: ypf } = await request('/empresas', 'POST', { nombre: 'ypf' });
  const { data: otra } = await request('/empresas', 'POST', { nombre: 'otra empresa' });
  const today = dateOffset(0);
  const tomorrow = dateOffset(1);
  const reserved = ids.get(3);
  const contract = await request('/calendario-contratos', 'POST', {
    empresa_id: ypf.id, desde: today, hasta: tomorrow, habitaciones_ids: [reserved],
  });
  assert.equal(contract.status, 201);

  const holder = (await request('/clientes', 'POST', clientData('99008011', { empresa_id: ypf.id }))).data;
  const outsider = (await request('/clientes', 'POST', clientData('99008012', { empresa_id: otra.id }))).data;
  const endAfterContract = { hospedaje_desde: today, hospedaje_hasta: dateOffset(2) };
  const group = {
    titular_id: holder.id, titular_se_hospeda: true, habitacion_id: reserved,
    huespedes: [{ dni: outsider.dni }], ...endAfterContract,
  };
  const blocked = await request('/checkin-grupal', 'POST', group);
  assert.equal(blocked.status, 409);
  assert.match(blocked.data.error, /reservada para YPF/);
  assert.equal((await room(3)).cantidad_huespedes, 0);
  assert.equal((await request('/checkin', 'POST', { dni: outsider.dni, habitacion_id: reserved })).status, 409);
  assert.equal((await request(`/clientes/${outsider.id}`, 'PUT', { habitacion_id: reserved, ...endAfterContract })).status, 409);
  assert.equal((await request('/checkin', 'POST', { dni: outsider.dni, habitacion_id: ids.get(1), ...endAfterContract })).status, 201);
  assert.equal((await request('/checkin-grupal', 'POST', {
    ...group, huespedes: [{ nombre: 'María', apellido: 'Prueba', empresa_id: ypf.id }],
  })).status, 201);
  assert.equal((await room(3)).cantidad_huespedes, 2);
  assert.equal((await request(`/clientes/${holder.id}`, 'PUT', { empresa_id: otra.id })).status, 409);
});

test('el calendario guarda períodos, detecta cruces y permite recambio el día de salida', async (t) => {
  const { request, ids, file } = await fixture(t);
  const path = '/calendario-contratos';
  const week = `${path}?desde=2030-12-16&hasta=2030-12-22`;
  const period = { empresa: 'Empresa A', desde: '2030-12-14', hasta: '2030-12-16', habitaciones_ids: [ids.get(1), ids.get(11)] };

  assert.equal((await request(`${path}?desde=2030-02-30&hasta=2030-12-22`)).status, 400);
  assert.equal((await request(path, 'POST', { ...period, habitaciones_ids: [ids.get(2), ids.get(4)] })).status, 400);
  assert.equal((await request(path, 'POST', { ...period, hasta: period.desde })).status, 400);

  const attempts = await Promise.all([request(path, 'POST', period), request(path, 'POST', period)]);
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409]);
  const { data: saved } = attempts.find(({ status }) => status === 201);
  assert.deepEqual(saved.habitaciones.map(({ numero }) => numero), [1, 11]);

  const next = { empresa: 'Empresa B', desde: period.hasta, hasta: '2030-12-20', habitaciones_ids: [ids.get(1)] };
  const { status, data: turnover } = await request(path, 'POST', next);
  assert.equal(status, 201);
  assert.deepEqual((await request(week)).data, [saved, turnover]);

  const conflict = await request(`${path}/${saved.id}`, 'PUT', { ...period, hasta: '2030-12-17' });
  assert.equal(conflict.status, 409);
  assert.match(conflict.data.error, /01.*Empresa B/);
  assert.deepEqual((await request(week)).data, [saved, turnover]);

  const edited = await request(`${path}/${saved.id}`, 'PUT', { ...period, habitaciones_ids: [ids.get(11)] });
  assert.equal(edited.status, 200);
  const persisted = new DatabaseSync(file);
  try {
    assert.deepEqual(persisted.prepare('SELECT habitacion_id FROM habitaciones_contrato WHERE periodo_id = ?')
      .all(saved.id).map(({ habitacion_id }) => habitacion_id), [ids.get(11)]);
  } finally {
    persisted.close();
  }

  assert.equal((await request(`${path}/${saved.id}`, 'DELETE')).status, 200);
  assert.equal((await request(`${path}/${saved.id}`, 'DELETE')).status, 200);
  assert.deepEqual((await request(week)).data, [turnover]);
  assert.equal((await request(path, 'POST', period)).status, 201);
});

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
  assert.equal(checkout.data.disponible, false);
  assert.ok(checkout.data.limpieza_pendiente_id);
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
  assert.equal(response.data[0].salida_real, null);
  assert.equal(response.data[0].cierre_automatico, null);
  assert.equal(response.data[1].salida_real, new Date(`${stay.salida_real}Z`).toISOString());
  assert.equal(response.data[1].fecha_registro, dateOffset(0));
  assert.equal(response.data[1].cierre_automatico, false);
});

test('ampliar desde Inicio revisa noches agregadas y exige confirmar los cruces vigentes', async (t) => {
  const { checkin, guest, history, ids, request, room } = await fixture(t);
  const today = dateOffset(0);
  const tomorrow = dateOffset(1);
  const later = dateOffset(9);
  const roomId = ids.get(1);
  const dni = '99000801';
  await checkin(1, dni, { empresa: 'Petrolera A', hospedaje_desde: dateOffset(-1), hospedaje_hasta: today });
  await checkin(1, '99000802', { hospedaje_desde: dateOffset(-1), hospedaje_hasta: today });
  const { id } = await guest(dni);
  const path = `/estadias/${id}/ampliar`;
  const contract = { empresa: 'Petrolera A', desde: tomorrow, hasta: dateOffset(3), habitaciones_ids: [roomId] };
  const booked = await request('/calendario-contratos', 'POST', contract);
  assert.equal(booked.status, 201);
  assert.equal((await request(path, 'POST', { habitacion_id: roomId, hasta_actual: today, hasta: today })).status, 400);
  assert.equal((await request(path, 'POST', { habitacion_id: 99, hasta_actual: today, hasta: tomorrow })).status, 409);

  const endOnArrival = await request(path, 'POST', { habitacion_id: roomId, hasta_actual: today, hasta: tomorrow });
  assert.equal(endOnArrival.data.cliente.hospedaje_hasta, tomorrow);
  const extension = { habitacion_id: roomId, hasta_actual: tomorrow, hasta: later };
  const review = await request(path, 'POST', extension);
  assert.equal(review.data.cruces[0].empresa, 'Petrolera A');
  assert.equal((await guest(dni)).hospedaje_hasta, tomorrow);
  assert.equal((await request(`/calendario-contratos/${booked.data.id}`, 'PUT', { ...contract, empresa: 'Petrolera B' })).status, 200);
  const mismatch = await request(path, 'POST', { ...extension, confirmacion_cruces: review.data.confirmacion_cruces });
  assert.equal(mismatch.status, 409);
  assert.match(mismatch.data.error, /Petrolera B/);
  assert.equal((await request(`/calendario-contratos/${booked.data.id}`, 'PUT', { ...contract, hasta: dateOffset(4) })).status, 200);

  const staleReview = await request(path, 'POST', { ...extension, confirmacion_cruces: review.data.confirmacion_cruces });
  assert.equal(staleReview.data.cruces[0].hasta, dateOffset(4));
  assert.equal((await guest(dni)).hospedaje_hasta, tomorrow);

  const accepted = await request(path, 'POST', { ...extension, confirmacion_cruces: staleReview.data.confirmacion_cruces });
  assert.equal(accepted.data.cliente.hospedaje_hasta, later);
  assert.equal((await request(path, 'POST', extension)).data.cliente.hospedaje_hasta, later);
  assert.equal((await guest('99000802')).hospedaje_hasta, today);
  assert.equal((await room(1)).cantidad_huespedes, 2);
  assert.equal((await history(dni)).total_estadias, 0);

  const checkout = `/checkout-guest/${id}`;
  assert.equal((await request(checkout, 'POST', { habitacion_id: roomId, hasta_actual: tomorrow })).status, 409);
  assert.equal((await request(checkout, 'POST', { habitacion_id: roomId, hasta_actual: later })).status, 200);
  const agenda = (await request('/proximas-salidas')).data;
  assert.ok(agenda.some((departure) => departure.registrada && departure.fecha === later && departure.fecha_registro === today));
  assert.equal((await history(dni)).total_estadias, 1);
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

  const path = `/habitaciones/${roomId}`;
  assert.equal((await request(path, 'PUT', { capacidad: 3.5 })).status, 400);
  assert.equal((await request(path, 'PUT', { tipo: 'grande' })).status, 400);
  const resized = await request(path, 'PUT', { capacidad: 3 });
  assert.equal(resized.data.capacidad, 3);
  assert.equal(resized.data.tipo, 'normal');
  assert.equal((await checkin(1, '99000203')).status, 201);
  assert.equal((await checkin(1, '99000204')).status, 400);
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
  assert.ok((await room(1)).limpieza_pendiente_id);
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
  const { request, room, ids, checkin } = await fixture(t);
  assert.equal((await checkin(2, '99000401')).status, 400);
  assert.equal((await checkin(4, '99000401')).status, 400);
  assert.equal((await checkin(1, '99000401')).status, 201);
  const id = ids.get(1);
  const path = `/habitaciones/${id}`;
  const occupied = await request(path, 'PUT', { en_mantenimiento: true });
  assert.equal(occupied.status, 409);
  assert.match(occupied.data.error, /huéspedes alojados/);
  assert.equal((await room(1)).en_mantenimiento, false);
  const { data: closed } = await request(`/checkout/${id}`, 'POST');
  assert.equal(closed.disponible, false);
  assert.equal(closed.cantidad_huespedes, 0);
  assert.equal((await request(path, 'PUT', { en_mantenimiento: true })).data.en_mantenimiento, true);
  assert.equal((await checkin(1, '99000402')).status, 400);
  const available = (await request('/habitaciones/disponibles')).data.map(({ numero }) => numero);
  for (const number of [1, 2, 4]) assert.ok(!available.includes(number));
  assert.equal((await request(path, 'PUT', { en_mantenimiento: false })).data.disponible, false);
  assert.equal((await request(`/habitaciones/${id}/limpieza`, 'PUT', {
    limpieza_pendiente_id: closed.limpieza_pendiente_id,
  })).data.disponible, true);
});

test('mantenimiento queda bloqueado por contratos vigentes o futuros y se habilita al finalizar el período', async (t) => {
  const { request, room, ids } = await fixture(t);
  const calendar = '/calendario-contratos';
  const path = `/habitaciones/${ids.get(1)}`;
  const yesterday = dateOffset(-1);
  const today = dateOffset(0);
  const current = await request(calendar, 'POST', {
    empresa: 'Petrolera vigente', desde: yesterday, hasta: dateOffset(2), habitaciones_ids: [ids.get(1)],
  });
  const future = await request(calendar, 'POST', {
    empresa: 'Petrolera futura', desde: dateOffset(4), hasta: dateOffset(6), habitaciones_ids: [ids.get(1)],
  });
  assert.equal(current.status, 201);
  assert.equal(future.status, 201);

  for (const reservation of [current, future]) {
    const attempt = await request(path, 'PUT', { en_mantenimiento: true });
    assert.equal(attempt.status, 409);
    assert.ok(attempt.data.error.includes(reservation.data.empresa));
    const reservedRoom = await room(1);
    assert.equal(reservedRoom.bloqueo_mantenimiento, attempt.data.error);
    assert.equal(reservedRoom.en_mantenimiento, false);
    await request(`${calendar}/${reservation.data.id}`, 'DELETE');
  }

  const finished = await request(calendar, 'POST', {
    empresa: 'Petrolera anterior', desde: yesterday, hasta: today, habitaciones_ids: [ids.get(1)],
  });
  assert.equal(finished.status, 201);
  assert.equal((await room(1)).bloqueo_mantenimiento, null);
  assert.equal((await request(path, 'PUT', { en_mantenimiento: true })).data.en_mantenimiento, true);
  assert.equal((await request(path, 'PUT', { en_mantenimiento: false })).data.en_mantenimiento, false);
});

test('solo la última salida genera una limpieza y completar la limpieza habilita el check-in', async (t) => {
  const { request, guest, room, ids, checkin } = await fixture(t);
  const first = '99000411';
  const second = '99000412';
  const roomId = ids.get(1);
  const cleaningPath = `/habitaciones/${roomId}/limpieza`;
  await checkin(1, first);
  await checkin(1, second);
  await request(`/checkout-guest/${(await guest(first)).id}`, 'POST');
  assert.equal((await room(1)).cantidad_huespedes, 1);
  assert.equal((await room(1)).limpieza_pendiente_id, null);
  assert.equal((await request(cleaningPath, 'PUT', { limpieza_pendiente_id: 'anterior' })).status, 409);

  await request(`/checkout-guest/${(await guest(second)).id}`, 'POST');
  const pending = await room(1);
  assert.equal(pending.disponible, false);
  assert.ok(pending.limpieza_pendiente_id);
  assert.equal((await request(`/checkout/${roomId}`, 'POST')).data.limpieza_pendiente_id, pending.limpieza_pendiente_id);
  assert.equal((await request('/habitaciones/disponibles')).data.some(({ id }) => id === roomId), false);
  assert.equal((await checkin(1, first)).status, 409);
  assert.equal((await request(`/clientes/${(await guest(first)).id}`, 'PUT', { habitacion_id: roomId })).status, 409);
  assert.equal((await request('/checkin-grupal', 'POST', {
    habitacion_id: roomId, titular_id: (await guest(first)).id, titular_se_hospeda: true,
    hospedaje_desde: dateOffset(0), hospedaje_hasta: dateOffset(1), huespedes: [],
  })).status, 409);

  const originalCleaning = { limpieza_pendiente_id: pending.limpieza_pendiente_id };
  assert.equal((await request(cleaningPath, 'PUT', originalCleaning)).data.disponible, true);
  assert.equal((await request(cleaningPath, 'PUT', originalCleaning)).data.disponible, true);
  assert.equal((await request('/habitaciones/disponibles')).data.some(({ id }) => id === roomId), true);
  assert.equal((await checkin(1, first)).status, 201);

  await request(`/checkout/${roomId}`, 'POST');
  assert.notEqual((await room(1)).limpieza_pendiente_id, pending.limpieza_pendiente_id);
  assert.equal((await request(cleaningPath, 'PUT', originalCleaning)).status, 409);
  assert.equal((await room(1)).disponible, false);
});

test('el cierre automático espera al día siguiente, es idempotente y mantiene a los demás huéspedes', async (t) => {
  const { request, room, history, checkin, file } = await fixture(t);
  await checkin(1, '99000501', { hospedaje_desde: dateOffset(-2), hospedaje_hasta: dateOffset(0) });
  await checkin(1, '99000502', { hospedaje_desde: dateOffset(0) });
  await checkin(11, '99000503', { hospedaje_desde: dateOffset(-3), hospedaje_hasta: dateOffset(0) });
  assert.equal((await room(1)).cantidad_huespedes, 2);
  assert.equal((await history('99000501')).total_estadias, 0);
  assert.equal((await request('/proximas-salidas')).data[0].registrada, false);

  const stored = new DatabaseSync(file);
  try {
    stored.prepare('UPDATE clientes SET hospedaje_hasta = ? WHERE dni = ?').run(dateOffset(-1), '99000501');
    stored.prepare('UPDATE clientes SET hospedaje_hasta = ? WHERE dni = ?').run(dateOffset(-2), '99000503');
  } finally {
    stored.close();
  }
  assert.equal((await room(1)).cantidad_huespedes, 1);
  assert.equal((await room(1)).disponible, false);
  assert.equal((await room(1)).limpieza_pendiente_id, null);
  const closed = await history('99000501');
  assert.equal(closed.total_estadias, 1);
  const departure = (await request('/proximas-salidas')).data.find(({ habitacion_numero }) => habitacion_numero === 1);
  assert.equal(departure.registrada, true);
  assert.equal(departure.fecha_registro, dateOffset(0));
  assert.equal(departure.cierre_automatico, true);
  assert.equal(departure.salida_real, new Date(`${closed.estadias[0].salida_real}Z`).toISOString());
  assert.equal((await history('99000502')).total_estadias, 0);
  assert.equal((await history('99000501')).total_estadias, 1);
  assert.ok((await room(11)).limpieza_pendiente_id);
});

test('el cierre masivo guarda las estadías de ambos pisos y respeta mantenimiento', async (t) => {
  const { request, room, ids, checkin, history } = await fixture(t);
  await checkin(1, '99000601');
  await checkin(11, '99000602');
  await request(`/habitaciones/${ids.get(12)}`, 'PUT', { en_mantenimiento: true });
  assert.deepEqual((await request('/reset-all', 'POST')).data, { ok: true, liberadas: 2 });
  assert.deepEqual((await request('/reset-all', 'POST')).data, { ok: true, liberadas: 0 });
  assert.ok((await room(1)).limpieza_pendiente_id);
  assert.ok((await room(11)).limpieza_pendiente_id);
  assert.equal((await room(12)).disponible, false);
  assert.equal((await room(12)).limpieza_pendiente_id, null);
  assert.equal((await room(13)).disponible, true);
  for (const dni of ['99000601', '99000602']) assert.equal((await history(dni)).total_estadias, 1);
});

test('el traslado conserva las fechas anteriores y marca para limpieza la habitación que se desocupa', async (t) => {
  const { request, room, ids, guest, history, checkin } = await fixture(t);
  const dni = '99000701';
  const firstStart = dateOffset(1);
  await checkin(1, dni, { hospedaje_desde: firstStart });
  const { id } = await guest(dni);
  assert.equal((await request(`/clientes/${id}`, 'PUT', {
    habitacion_id: ids.get(11), hospedaje_desde: dateOffset(2),
  })).status, 200);
  assert.ok((await room(1)).limpieza_pendiente_id);
  assert.equal((await room(11)).disponible, false);
  const [stay] = (await history(dni)).estadias;
  assert.equal(stay.habitacion_numero, 1);
  assert.equal(stay.desde, firstStart);
  assert.equal((await request(`/clientes/${id}`, 'DELETE')).status, 200);
  assert.ok((await room(11)).limpieza_pendiente_id);
  assert.equal((await request(`/clientes/${id}/historial`)).status, 404);
});
