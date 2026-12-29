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
  const { request, ids, guest } = await fixture(t);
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

  const cleared = await request(`/clientes/${first.data.id}`, 'PUT', { version: (await guest(first.data.dni)).version, empresa_id: null });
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
    titular_id: holder.id, titular_version: holder.version, titular_se_hospeda: true, habitacion_id: reserved,
    huespedes: [{ ...outsider, cliente_id: outsider.id }], ...endAfterContract,
  };
  const blocked = await request('/checkin-grupal', 'POST', group);
  assert.equal(blocked.status, 409);
  assert.match(blocked.data.error, /reservada para YPF/);
  assert.equal((await room(3)).cantidad_huespedes, 0);
  assert.equal((await request('/checkin', 'POST', { dni: outsider.dni, version: outsider.version, habitacion_id: reserved })).status, 409);
  assert.equal((await request(`/clientes/${outsider.id}`, 'PUT', { version: outsider.version, habitacion_id: reserved, ...endAfterContract })).status, 409);
  assert.equal((await request('/checkin', 'POST', { dni: outsider.dni, version: outsider.version, habitacion_id: ids.get(1), ...endAfterContract })).status, 201);
  assert.equal((await request('/checkin-grupal', 'POST', {
    ...group, huespedes: [{ dni: '99008013', nombre: 'María', apellido: 'Prueba', empresa_id: ypf.id }],
  })).status, 201);
  assert.equal((await room(3)).cantidad_huespedes, 2);
  assert.equal((await request(`/clientes/${holder.id}`, 'PUT', { version: (await room(3)).clientes_activos.find((item) => item.id === holder.id).version, empresa_id: otra.id })).status, 409);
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

  const checkedIn = await request('/checkin', 'POST', { dni, version: created.data.version, habitacion_id: ids.get(11) });
  assert.equal(checkedIn.status, 201);
  assert.equal(checkedIn.data.cantidad_huespedes, 1);
  assert.equal((await request('/clientes?solo_nuevo=1', 'POST', clientData(dni, { nombre: 'Otro nombre' }))).status, 409);
  assert.equal((await guest(dni)).nombre, 'Alicia');
  assert.equal((await guest(dni)).habitacion_numero, 11);

  const checkout = await request(`/checkout-guest/${id}`, 'POST', checkedIn.data.clientes_activos[0]);
  assert.equal(checkout.data.disponible, false);
  assert.ok(checkout.data.limpieza_pendiente_id);
  const closed = await history(dni);
  assert.equal(closed.cliente.activo, false);
  assert.equal(closed.total_estadias, 1);
  assert.equal(closed.estadias[0].habitacion_numero, 11);
  assert.equal((await request(`/checkout-guest/${id}`, 'POST', checkedIn.data.clientes_activos[0])).status, 409);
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
  assert.equal((await request(`/checkout-guest/${id}`, 'POST', await guest('99000112'))).status, 200);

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
  assert.equal((await request(path, 'POST', { version: (await guest(dni)).version, habitacion_id: roomId, hasta_actual: today, hasta: today })).status, 400);
  assert.equal((await request(path, 'POST', { habitacion_id: 99, hasta_actual: today, hasta: tomorrow })).status, 409);

  const endOnArrival = await request(path, 'POST', { version: (await guest(dni)).version, habitacion_id: roomId, hasta_actual: today, hasta: tomorrow });
  assert.equal(endOnArrival.data.cliente.hospedaje_hasta, tomorrow);
  const extension = { version: endOnArrival.data.cliente.version, habitacion_id: roomId, hasta_actual: tomorrow, hasta: later };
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
  assert.equal((await request(path, 'POST', { ...extension, version: accepted.data.cliente.version })).data.cliente.hospedaje_hasta, later);
  assert.equal((await guest('99000802')).hospedaje_hasta, today);
  assert.equal((await room(1)).cantidad_huespedes, 2);
  assert.equal((await history(dni)).total_estadias, 0);

  const checkout = `/checkout-guest/${id}`;
  assert.equal((await request(checkout, 'POST', { version: accepted.data.cliente.version, habitacion_id: roomId, hasta_actual: tomorrow })).status, 409);
  assert.equal((await request(checkout, 'POST', { version: accepted.data.cliente.version, habitacion_id: roomId, hasta_actual: later })).status, 200);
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
  assert.equal((await request(`/clientes/${created.data.id}`, 'PUT', { version: created.data.version, dni: '00 6789' })).status, 409);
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
  const { id, version } = (await request('/clientes', 'POST', clientData('99000205'))).data;
  assert.equal((await request(`/clientes/${id}`, 'PUT', { version, habitacion_id: roomId })).status, 400);
  assert.equal((await request(`/habitaciones/${roomId}`, 'PUT', { capacidad: 1 })).status, 400);
  assert.equal((await checkin(1, '99000201', { version: (await history('99000201')).cliente.version })).status, 201);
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
    titular_id: holder.id, titular_version: holder.version, titular_se_hospeda: true, habitacion_id: roomId,
    hospedaje_desde: from, hospedaje_hasta: to,
    huespedes: [{ ...registered, cliente_id: registered.id }, companion],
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

  assert.equal((await request(`/checkout-guest/${registered.id}`, 'POST', { version: (await guest(registered.dni)).version, habitacion_id: ids.get(11) })).status, 409);
  assert.equal((await request(`/checkout/${roomId}`, 'POST', snapshot(guests.slice(0, 1)))).status, 409);
  assert.equal((await request(`/checkout/${roomId}`, 'POST', snapshot(guests))).status, 200);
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
  const { data: closed } = await request(`/checkout/${id}`, 'POST', snapshot((await room(1)).clientes_activos));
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
  await request(`/checkout-guest/${(await guest(first)).id}`, 'POST', await guest(first));
  assert.equal((await room(1)).cantidad_huespedes, 1);
  assert.equal((await room(1)).limpieza_pendiente_id, null);
  assert.equal((await request(cleaningPath, 'PUT', { limpieza_pendiente_id: 'anterior' })).status, 409);

  await request(`/checkout-guest/${(await guest(second)).id}`, 'POST', await guest(second));
  const pending = await room(1);
  assert.equal(pending.disponible, false);
  assert.ok(pending.limpieza_pendiente_id);
  assert.equal((await request(`/checkout/${roomId}`, 'POST', snapshot((await room(1)).clientes_activos))).data.limpieza_pendiente_id, pending.limpieza_pendiente_id);
  assert.equal((await request('/habitaciones/disponibles')).data.some(({ id }) => id === roomId), false);
  assert.equal((await checkin(1, first, { version: (await guest(first)).version })).status, 409);
  assert.equal((await request(`/clientes/${(await guest(first)).id}`, 'PUT', { version: (await guest(first)).version, habitacion_id: roomId })).status, 409);
  assert.equal((await request('/checkin-grupal', 'POST', {
    habitacion_id: roomId, titular_id: (await guest(first)).id, titular_version: (await guest(first)).version, titular_se_hospeda: true,
    hospedaje_desde: dateOffset(0), hospedaje_hasta: dateOffset(1), huespedes: [],
  })).status, 409);

  const originalCleaning = { limpieza_pendiente_id: pending.limpieza_pendiente_id };
  assert.equal((await request(cleaningPath, 'PUT', originalCleaning)).data.disponible, true);
  assert.equal((await request(cleaningPath, 'PUT', originalCleaning)).data.disponible, true);
  assert.equal((await request('/habitaciones/disponibles')).data.some(({ id }) => id === roomId), true);
  assert.equal((await checkin(1, first, { version: (await guest(first)).version })).status, 201);

  await request(`/checkout/${roomId}`, 'POST', snapshot((await room(1)).clientes_activos));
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
  assert.deepEqual((await request('/reset-all', 'POST', snapshot((await request('/habitaciones')).data.flatMap((item) => item.clientes_activos)))).data, { ok: true, liberadas: 2 });
  assert.deepEqual((await request('/reset-all', 'POST', snapshot([]))).data, { ok: true, liberadas: 0 });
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
  const firstStart = dateOffset(-2);
  await checkin(1, dni, { hospedaje_desde: firstStart });
  const { id } = await guest(dni);
  assert.equal((await request(`/clientes/${id}`, 'PUT', {
    version: (await guest(dni)).version, origen_id: ids.get(1), habitacion_id: ids.get(11), hospedaje_desde: dateOffset(0),
  })).status, 200);
  assert.ok((await room(1)).limpieza_pendiente_id);
  assert.equal((await room(11)).disponible, false);
  const [stay] = (await history(dni)).estadias;
  assert.equal(stay.habitacion_numero, 1);
  assert.equal(stay.desde, firstStart);
  assert.equal((await request(`/clientes/${id}`, 'DELETE', await guest(dni))).status, 409);
  assert.equal((await room(11)).cantidad_huespedes, 1);
  assert.equal((await history(dni)).total_estadias, 1);
});

function snapshot(guests) {
  return { huespedes: guests.map(({ id, habitacion_id, version }) => ({ id, habitacion_id, version })) };
}

test('un reingreso en la misma habitación invalida cierres, edición y ampliación anteriores', async (t) => {
  const { request, room, guest, checkin } = await fixture(t);
  const dni = '99009111';
  const dates = { hospedaje_hasta: dateOffset(1) };
  await checkin(1, dni, dates);
  const first = await guest(dni);
  const individual = '/checkout-guest/' + first.id;
  const total = '/checkout/' + first.habitacion_id;
  const previous = snapshot([first]);
  for (const path of [individual, total, '/reset-all']) {
    assert.notEqual((await request(path, 'POST')).status, 200);
  }
  assert.equal((await request(individual, 'POST', first)).status, 200);
  const pending = await room(1);
  await request('/habitaciones/' + pending.id + '/limpieza', 'PUT', pending);
  assert.equal((await checkin(1, dni, { ...dates, version: (await guest(dni)).version })).status, 201);
  assert.equal((await request(individual, 'POST', first)).status, 409);
  assert.equal((await request(total, 'POST', previous)).status, 409);
  assert.equal((await request('/reset-all', 'POST', previous)).status, 409);
  assert.equal((await request('/clientes/' + first.id, 'PUT', { version: first.version, nombre: 'Otro' })).status, 409);
  assert.equal((await request('/estadias/' + first.id + '/ampliar', 'POST', {
    ...first, hasta_actual: dates.hospedaje_hasta, hasta: dateOffset(3),
  })).status, 409);
  assert.equal((await guest(dni)).activo, true);
  const current = snapshot([(await guest(dni))]);
  await checkin(11, '99009112');
  assert.equal((await request('/reset-all', 'POST', current)).status, 409);
  assert.equal((await room(1)).cantidad_huespedes, 1);
  assert.equal((await room(11)).cantidad_huespedes, 1);
});

test('archivar conserva el historial y un guardado viejo no modifica otra ficha', async (t) => {
  const { request, guest, checkin } = await fixture(t);
  await checkin(1, '99009120');
  const active = await guest('99009120');
  const path = '/clientes/' + active.id;
  assert.equal((await request(path, 'DELETE', active)).status, 409);
  await request('/checkout-guest/' + active.id, 'POST', active);
  const previous = await guest(active.dni);
  assert.equal((await request(path, 'DELETE', active)).status, 409);
  assert.equal((await request(path, 'DELETE', previous)).status, 200);
  assert.equal((await request('/clientes')).data.total, 0);
  assert.equal((await request('/clientes?archivados=1')).data.total, 1);
  const next = (await request('/clientes', 'POST', clientData('99009121'))).data;
  assert.notEqual(next.id, active.id);
  assert.equal((await request(path, 'PUT', { version: previous.version, nombre: 'Otro' })).status, 409);
  assert.equal((await guest(next.dni)).nombre, 'Alicia');
  const history = (await request(path + '/historial')).data;
  assert.equal(history.total_estadias, 1);
  assert.equal(history.cliente.archivado, true);
  assert.equal((await request(path, 'PUT', { version: history.cliente.version, archivado: false })).status, 200);
  assert.equal((await request('/clientes')).data.total, 2);
});

test('las fechas inválidas no activan ni trasladan huéspedes; hoy es inclusivo', async (t) => {
  const { request, guest, room, ids, checkin } = await fixture(t);
  const dni = '99009131';
  for (const dates of [
    { hospedaje_desde: dateOffset(1) }, { hospedaje_hasta: dateOffset(-1) },
    { hospedaje_hasta: '2026-02-31' }, { hospedaje_desde: 'no válida' },
  ]) {
    assert.equal((await checkin(1, dni, dates)).status, 400);
    assert.equal(await guest(dni), undefined);
  }
  assert.equal((await checkin(1, dni, { hospedaje_hasta: dateOffset(0) })).status, 201);
  const current = await guest(dni);
  assert.equal((await request('/clientes/' + current.id, 'PUT', {
    version: current.version, habitacion_id: ids.get(11), hospedaje_hasta: '2026-02-31',
  })).status, 400);
  assert.equal((await room(1)).cantidad_huespedes, 1);
  assert.equal((await room(11)).disponible, true);
});

test('un traslado confirmado conserva titular, deja dos tramos y una sola salida incluso al reingresar', async (t) => {
  const { request, guest, checkin, room, history, ids } = await fixture(t);
  const dni = '99009140';
  const holder = (await request('/clientes', 'POST', clientData(dni))).data;
  const dates = { hospedaje_desde: dateOffset(-2), hospedaje_hasta: dateOffset(5) };
  const group = { ...dates, titular_id: holder.id, titular_version: holder.version, titular_se_hospeda: true,
    habitacion_id: ids.get(1), huespedes: [] };
  assert.equal((await request('/checkin-grupal', 'POST', group)).status, 201);
  const before = await guest(dni);
  assert.equal((await checkin(11, dni, { ...dates, version: before.version })).status, 409);
  assert.equal((await room(11)).disponible, true);
  assert.equal((await checkin(11, dni, { ...dates, version: before.version, origen_id: ids.get(1) })).status, 201);
  const moved = await guest(dni);
  assert.deepEqual(moved.ingreso, before.ingreso);
  assert.equal(moved.hospedaje_desde, dateOffset(0));
  assert.equal((await request('/checkout-guest/' + holder.id, 'POST', moved)).status, 200);
  const stays = (await history(dni)).estadias;
  assert.deepEqual(stays.map((stay) => stay.motivo), ['salida', 'traslado']);
  assert.ok(stays.every((stay) => stay.ingreso.id === before.ingreso.id));
  assert.equal((await checkin(12, dni, { version: (await guest(dni)).version })).status, 201);
  const agenda = (await request('/proximas-salidas')).data;
  assert.deepEqual(agenda.filter((event) => event.registrada).map((event) => event.habitacion_numero), [11]);
});

test('un titular que no se hospeda no puede incluirse como acompañante, ni dejar altas parciales', async (t) => {
  const { request, room, ids, guest, file } = await fixture(t);
  const holder = (await request('/clientes', 'POST', clientData('99009150'))).data;
  const group = {
    titular_id: holder.id, titular_version: holder.version, titular_se_hospeda: false,
    habitacion_id: ids.get(1), hospedaje_desde: dateOffset(0), hospedaje_hasta: dateOffset(1),
    huespedes: [clientData('99009149'), { ...holder, cliente_id: holder.id, dni: '99.009.150' }],
  };
  const response = await request('/checkin-grupal', 'POST', group);
  assert.equal(response.status, 400);
  assert.match(response.data.error, /DNI/);
  assert.deepEqual(await guest(holder.dni), holder);
  assert.equal(await guest('99009149'), undefined);
  assert.equal((await room(1)).disponible, true);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    assert.equal(db.prepare('SELECT count(*) AS total FROM ingresos').get().total, 0);
  } finally {
    db.close();
  }
});

test('no se sustituye la identidad revisada de un acompañante', async (t) => {
  const { request, room, ids } = await fixture(t);
  const holder = (await request('/clientes', 'POST', clientData('99009151'))).data;
  const other = (await request('/clientes', 'POST', clientData('99009152'))).data;
  const group = { titular_id: holder.id, titular_version: holder.version, titular_se_hospeda: false,
    habitacion_id: ids.get(1), hospedaje_desde: dateOffset(0), hospedaje_hasta: dateOffset(0) };
  for (const companion of [{ ...other, cliente_id: null }, { ...other, cliente_id: other.id, nombre: 'Otra' }]) {
    assert.equal((await request('/checkin-grupal', 'POST', { ...group, huespedes: [companion] })).status, 409);
    assert.equal((await room(1)).disponible, true);
  }
  assert.equal((await request('/checkin-grupal', 'POST', {
    ...group, huespedes: [{ ...other, cliente_id: other.id }],
  })).status, 201);
});

test('el uso interno sigue a la habitación al renumerarla y no se asigna', async (t) => {
  const { request, room, ids } = await fixture(t);
  const id = ids.get(2);
  const renamed = await request('/habitaciones/' + id, 'PUT', { numero: 22 });
  assert.equal(renamed.status, 200);
  assert.equal((await room(22)).uso_interno, 'Almacén');
  assert.equal(renamed.data.asignable, false);
  assert.equal(renamed.data.disponible, false);
  assert.equal((await request('/habitaciones/disponibles')).data.some((item) => item.id === id), false);
  assert.equal((await request('/checkin', 'POST', clientData('99009161', { habitacion_id: id }))).status, 400);
  const regular = await request('/habitaciones/' + ids.get(1), 'PUT', { numero: 2 });
  assert.equal(regular.data.asignable, true);
  assert.equal(regular.data.disponible, true);
});

test('exige DNI obligatorio para alojar, normaliza mayúsculas/guiones e impide doble habitación por DNI duplicado', async (t) => {
  const { request, ids, file, room } = await fixture(t);
  const today = dateOffset(0);
  const tomorrow = dateOffset(1);

  // Sin DNI: se permite alta en directorio sin habitación, pero nunca alojar en una habitación
  const noDni = await request('/clientes?solo_nuevo=1', 'POST', { nombre: 'Sin', apellido: 'Documento' });
  assert.equal(noDni.status, 201);
  assert.equal((await request('/checkin', 'POST', { nombre: 'Sin', apellido: 'Documento', habitacion_id: ids.get(1) })).status, 400);
  assert.equal((await request(`/clientes/${noDni.data.id}`, 'PUT', { version: noDni.data.version, habitacion_id: ids.get(1) })).status, 400);
  assert.equal((await request('/checkin-grupal', 'POST', {
    titular_id: noDni.data.id, titular_version: noDni.data.version, titular_se_hospeda: true,
    habitacion_id: ids.get(1), hospedaje_desde: today, hospedaje_hasta: tomorrow, huespedes: [],
  })).status, 400);

  // Normalización de guiones y mayúsculas (ej. pasaportes) evita duplicar la misma persona en dos habitaciones
  const passportIn = await request('/checkin', 'POST', {
    dni: 'ab-12345', nombre: 'Elena', apellido: 'Cruz', habitacion_id: ids.get(1),
    hospedaje_desde: today, hospedaje_hasta: tomorrow,
  });
  assert.equal(passportIn.status, 201);
  assert.equal(passportIn.data.clientes_activos[0].dni, 'AB12345');
  assert.equal((await request('/clientes?solo_nuevo=1', 'POST', { dni: 'AB12345', nombre: 'Elena', apellido: 'Cruz' })).status, 409);
  // Intentar ingresarla en otra habitación con diferente formato de DNI exige traslado (409), no crea otra ficha
  assert.equal((await request('/checkin', 'POST', {
    dni: 'Ab 123.45', nombre: 'Elena', apellido: 'Cruz', habitacion_id: ids.get(3),
    hospedaje_desde: today, hospedaje_hasta: tomorrow,
  })).status, 409);
  assert.equal((await room(3)).cantidad_huespedes, 0);

  // Acompañante sin DNI o duplicado por DNI (con distinto formato) es rechazado en checkin-grupal
  const holder = (await request('/clientes?solo_nuevo=1', 'POST', clientData('99009501'))).data;
  assert.equal((await request('/checkin-grupal', 'POST', {
    titular_id: holder.id, titular_version: holder.version, titular_se_hospeda: false,
    habitacion_id: ids.get(5), hospedaje_desde: today, hospedaje_hasta: tomorrow,
    huespedes: [{ nombre: 'Sin', apellido: 'Dni' }],
  })).status, 400);
  assert.equal((await request('/checkin-grupal', 'POST', {
    titular_id: holder.id, titular_version: holder.version, titular_se_hospeda: true,
    habitacion_id: ids.get(5), hospedaje_desde: today, hospedaje_hasta: tomorrow,
    huespedes: [{ dni: '99-009.501', nombre: 'Titular', apellido: 'Repetido' }],
  })).status, 400);

  // Base con DNI duplicado heredado: asignar la segunda ficha por PUT /clientes/:id no puede dejar a la misma persona en 2 habitaciones
  const db = new DatabaseSync(file);
  let dupFirstId;
  let dupSecondId;
  try {
    dupFirstId = Number(db.prepare(
      "INSERT INTO clientes (dni, nombre, apellido, activo, version, archivado, created_at) VALUES ('30.555.666', 'Juan', 'Uno', 0, 1, 0, '2026-01-01 00:00:00')",
    ).run().lastInsertRowid);
    dupSecondId = Number(db.prepare(
      "INSERT INTO clientes (dni, nombre, apellido, activo, version, archivado, created_at) VALUES ('30555666', 'Juan', 'Dos', 0, 1, 0, '2026-01-01 00:00:00')",
    ).run().lastInsertRowid);
  } finally {
    db.close();
  }
  assert.equal((await request(`/clientes/${dupFirstId}`, 'PUT', { version: 1, habitacion_id: ids.get(6) })).status, 200);
  const secondRoomAttempt = await request(`/clientes/${dupSecondId}`, 'PUT', { version: 1, habitacion_id: ids.get(7) });
  assert.equal(secondRoomAttempt.status, 409);
  assert.match(secondRoomAttempt.data.error, /mismo DNI/);
  assert.equal((await room(7)).cantidad_huespedes, 0);

  // No se puede borrar el DNI ni vaciar hospedaje_desde de un huésped activo
  const activeGuest = (await room(1)).clientes_activos[0];
  assert.equal((await request(`/clientes/${activeGuest.id}`, 'PUT', { version: activeGuest.version, dni: '' })).status, 400);
  assert.equal((await request(`/clientes/${activeGuest.id}`, 'PUT', { version: activeGuest.version, hospedaje_desde: '' })).status, 400);
});

test('contratos bloquean habitaciones en mantenimiento u ocupadas por otra empresa y limpian huérfanos al borrarse', async (t) => {
  const { request, ids, file, checkin } = await fixture(t);
  const today = dateOffset(0);
  const tomorrow = dateOffset(1);
  const later = dateOffset(3);

  // Mantenimiento bloquea contratos vigentes o futuros
  await request(`/habitaciones/${ids.get(8)}`, 'PUT', { en_mantenimiento: true });
  const maintConflict = await request('/calendario-contratos', 'POST', {
    empresa: 'YPF', desde: tomorrow, hasta: later, habitaciones_ids: [ids.get(8)],
  });
  assert.equal(maintConflict.status, 409);
  assert.match(maintConflict.data.error, /en mantenimiento/);
  await request(`/habitaciones/${ids.get(8)}`, 'PUT', { en_mantenimiento: false });

  // Ocupación activa de otra empresa bloquea contrato en noches solapadas, pero permite recambio el día de salida
  await checkin(9, '99009601', { empresa: 'Empresa A', hospedaje_desde: today, hospedaje_hasta: dateOffset(2) });
  const overlapConflict = await request('/calendario-contratos', 'POST', {
    empresa: 'Empresa B', desde: tomorrow, hasta: later, habitaciones_ids: [ids.get(9)],
  });
  assert.equal(overlapConflict.status, 409);
  assert.match(overlapConflict.data.error, /ocupada/);

  const sameDayTurnover = await request('/calendario-contratos', 'POST', {
    empresa: 'Empresa B', desde: dateOffset(2), hasta: dateOffset(4), habitaciones_ids: [ids.get(9)],
  });
  assert.equal(sameDayTurnover.status, 201);

  // Al borrar un período, habitaciones_contrato no debe dejar filas huérfanas
  assert.equal((await request(`/calendario-contratos/${sameDayTurnover.data.id}`, 'DELETE')).status, 200);
  const db = new DatabaseSync(file);
  try {
    const orphans = db.prepare('SELECT COUNT(*) AS total FROM habitaciones_contrato WHERE periodo_id = ?').get(sameDayTurnover.data.id).total;
    assert.equal(orphans, 0);
  } finally {
    db.close();
  }
});

test('valida límites de habitaciones, espacios internos, empresas, consultas y vencimientos con fechas vacías', async (t) => {
  const { request, ids, file, checkin, room } = await fixture(t);

  // Espacios internos no admiten mantenimiento ni cambio de capacidad
  assert.equal((await request(`/habitaciones/${ids.get(2)}`, 'PUT', { en_mantenimiento: true })).status, 400);
  assert.equal((await request(`/habitaciones/${ids.get(2)}`, 'PUT', { capacidad: 4 })).status, 400);

  // Números de habitación, capacidad y mantenimiento estrictos
  assert.equal((await request(`/habitaciones/${ids.get(1)}`, 'PUT', { numero: 0 })).status, 400);
  assert.equal((await request(`/habitaciones/${ids.get(1)}`, 'PUT', { numero: -3 })).status, 400);
  assert.equal((await request(`/habitaciones/${ids.get(1)}`, 'PUT', { numero: 1.9 })).status, 400);
  assert.equal((await request(`/habitaciones/${ids.get(1)}`, 'PUT', { capacidad: 25 })).status, 400);
  assert.equal((await request(`/habitaciones/${ids.get(1)}`, 'PUT', { en_mantenimiento: null })).status, 400);

  // Filtros inválidos y empresa excesivamente larga
  assert.equal((await request('/habitaciones?piso=3')).status, 400);
  assert.equal((await request('/habitaciones?piso=abc')).status, 400);
  assert.equal((await request('/clientes?per_page=500')).status, 400);
  assert.equal((await request('/clientes?solo_nuevo=1', 'POST', clientData('99009701', { empresa: 'A'.repeat(121) }))).status, 400);

  // Ampliar estadía sin fecha de salida devuelve mensaje claro
  await checkin(10, '99009702', { hospedaje_desde: dateOffset(0), hospedaje_hasta: null });
  const openGuest = (await room(10)).clientes_activos[0];
  const extendOpen = await request(`/estadias/${openGuest.id}/ampliar`, 'POST', {
    habitacion_id: ids.get(10), version: openGuest.version, hasta_actual: dateOffset(0), hasta: dateOffset(2),
  });
  assert.equal(extendOpen.status, 400);
  assert.match(extendOpen.data.error, /Definí primero una fecha de salida/);

  // expireStays no cierra huéspedes si existiera hospedaje_hasta = '' en base heredada
  const db = new DatabaseSync(file);
  try {
    db.prepare("UPDATE clientes SET hospedaje_hasta = '' WHERE id = ?").run(openGuest.id);
  } finally {
    db.close();
  }
  assert.equal((await room(10)).cantidad_huespedes, 1);
});
