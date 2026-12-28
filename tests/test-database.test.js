const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');
const { openDatabase } = require('../backend/database');
const { startServer } = require('../backend/server');

function tempDirectory(t) {
  const folder = mkdtempSync(join(tmpdir(), 'hotel-karim-sqlite-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

test('una base instalada anterior conserva clientes, fechas y ocupación e importa sus empresas', async (t) => {
  const installed = join(tempDirectory(t), 'Hotel Karim', 'BASE DE DATOS - NO TOCAR', 'hotel.db');
  mkdirSync(dirname(installed), { recursive: true });
  const legacy = new DatabaseSync(installed);
  // Fixture of the installed schema before group check-in added the ingreso links.
  legacy.exec(`
    CREATE TABLE habitaciones (
      id INTEGER PRIMARY KEY, numero INTEGER NOT NULL UNIQUE, piso INTEGER NOT NULL,
      tipo TEXT NOT NULL, capacidad INTEGER NOT NULL, disponible INTEGER, en_mantenimiento INTEGER
    );
    CREATE TABLE clientes (
      id INTEGER PRIMARY KEY, dni TEXT UNIQUE, nombre TEXT NOT NULL, apellido TEXT NOT NULL,
      telefono TEXT, empresa TEXT, direccion TEXT, hospedaje_desde DATE, hospedaje_hasta DATE,
      habitacion_id INTEGER REFERENCES habitaciones (id), activo INTEGER, created_at DATETIME
    );
    CREATE TABLE estadias (
      id INTEGER PRIMARY KEY, cliente_id INTEGER NOT NULL REFERENCES clientes (id), habitacion_id INTEGER,
      habitacion_numero INTEGER, desde DATE, hasta DATE, created_at DATETIME
    );
    CREATE TABLE periodos_contrato (
      id INTEGER PRIMARY KEY AUTOINCREMENT, empresa TEXT NOT NULL,
      desde DATE NOT NULL, hasta DATE NOT NULL CHECK (hasta > desde)
    );
    CREATE TABLE habitaciones_contrato (
      periodo_id INTEGER NOT NULL REFERENCES periodos_contrato (id) ON DELETE CASCADE,
      habitacion_id INTEGER NOT NULL REFERENCES habitaciones (id),
      PRIMARY KEY (periodo_id, habitacion_id)
    );
    INSERT INTO habitaciones VALUES
      (1, 1, 1, 'normal', 2, 1, 0), (11, 11, 2, 'normal', 2, 0, 1),
      (12, 12, 2, 'normal', 2, 0, 0), (13, 13, 2, 'grande', 4, 0, 0);
    INSERT INTO clientes (id, dni, nombre, apellido, empresa, direccion, habitacion_id, activo, created_at) VALUES
      (1, '99001000', 'Luz', 'Sintética', ' ypf ', 'Dirección anterior', NULL, 0, '2026-01-01 10:00:00.123456'),
      (2, '99001001', 'Huésped', 'Sintético', 'Ypf', NULL, 12, 1, '2026-01-03 11:00:00.000000');
    INSERT INTO estadias VALUES (1, 1, 1, 1, '2026-01-01', '2026-01-02', '2026-01-02 12:00:00.000000');
    INSERT INTO periodos_contrato VALUES (1, 'YPF', '2026-01-01', '2026-01-03');
    INSERT INTO habitaciones_contrato VALUES (1, 1);
  `);
  legacy.close();

  const server = await startServer({ file: installed, port: 0 });
  try {
    const url = `http://127.0.0.1:${server.port}/api`;
    const get = async (path) => (await fetch(url + path)).json();
    const { cliente } = await get('/clientes/buscar-dni/99001000');
    assert.equal(cliente.created_at, '2026-01-01T10:00:00.123456');
    assert.ok(!Object.hasOwn(cliente, 'direccion'));
    assert.equal(cliente.ingreso, null);
    assert.deepEqual(await get('/empresas'), [{ id: cliente.empresa_id, nombre: 'YPF' }]);
    assert.equal(cliente.empresa, 'YPF');
    const [period] = await get('/calendario-contratos?desde=2026-01-01&hasta=2026-01-03');
    assert.equal(period.empresa_id, cliente.empresa_id);
    assert.equal(period.empresa, 'YPF');
    const update = await fetch(url + '/clientes/' + cliente.id, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: cliente.version, telefono: '555-0100', direccion: 'Dirección nueva' }),
    });
    assert.equal((await update.json()).telefono, '555-0100');
    const { estadias: [stay] } = await get('/clientes/' + cliente.id + '/historial');
    assert.deepEqual([stay.habitacion_numero, stay.desde, stay.hasta, stay.ingreso], [1, '2026-01-01', '2026-01-02', null]);
    assert.equal(stay.salida_real, '');
    const rooms = new Map((await get('/habitaciones?piso=2')).map((room) => [room.numero, room]));
    assert.equal(rooms.get(11).en_mantenimiento, true);
    assert.equal(rooms.get(13).disponible, true);
    assert.equal(rooms.get(12).clientes_activos[0].dni, '99001001');
    assert.equal(rooms.get(12).clientes_activos[0].empresa_id, cliente.empresa_id);
    assert.ok((await get('/habitaciones/disponibles')).some(({ numero }) => numero === 13));
  } finally {
    await server.close();
  }

  const reopened = openDatabase(installed);
  try {
    const guest = reopened.prepare('SELECT direccion, telefono FROM clientes WHERE id = 1').get();
    assert.equal(guest.direccion, 'Dirección anterior');
    assert.equal(guest.telefono, '555-0100');
    const columns = reopened.prepare('SELECT name FROM pragma_table_info(?)').all('estadias').map(({ name }) => name);
    assert.ok(columns.includes('ingreso_id'));
    assert.ok(columns.includes('salida_real'));
    assert.equal(reopened.prepare('SELECT cierre_automatico FROM estadias WHERE id = 1').get().cierre_automatico, null);
  } finally {
    reopened.close();
  }
});

test('una base incompatible se rechaza sin cambiar su contenido', (t) => {
  const file = join(tempDirectory(t), 'legacy.db');
  const legacy = new DatabaseSync(file);
  legacy.exec('CREATE TABLE clientes (id INTEGER PRIMARY KEY, nombre TEXT);');
  legacy.close();
  const before = readFileSync(file);
  assert.throws(() => openDatabase(file), /Base de datos incompatible.*Faltan columnas en clientes/);
  assert.deepEqual(readFileSync(file), before);
});

test('openDatabase activa foreign_keys, limpia huérfanos y normaliza fechas vacías heredadas', (t) => {
  const file = join(tempDirectory(t), 'dirty.db');
  const initial = openDatabase(file);
  initial.exec('PRAGMA foreign_keys = OFF');
  initial.exec(`
    INSERT INTO habitaciones_contrato (periodo_id, habitacion_id) VALUES (9999, 1);
    INSERT INTO clientes (dni, nombre, apellido, hospedaje_desde, hospedaje_hasta, habitacion_id, activo, created_at)
    VALUES ('99001122', 'Ana', 'Vacia', '', '', 1, 1, '2026-01-01 00:00:00');
    INSERT INTO clientes (dni, nombre, apellido, habitacion_id, activo, created_at)
    VALUES ('99001123', 'Luis', 'SinHab', NULL, 1, '2026-01-01 00:00:00');
  `);
  initial.close();

  const db = openDatabase(file);
  try {
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS total FROM habitaciones_contrato WHERE periodo_id = 9999').get().total, 0);
    const ana = db.prepare("SELECT hospedaje_desde, hospedaje_hasta, activo FROM clientes WHERE dni = '99001122'").get();
    assert.equal(ana.hospedaje_desde, null);
    assert.equal(ana.hospedaje_hasta, null);
    assert.equal(ana.activo, 1);
    const luis = db.prepare("SELECT activo FROM clientes WHERE dni = '99001123'").get();
    assert.equal(luis.activo, 0);
  } finally {
    db.close();
  }
});
