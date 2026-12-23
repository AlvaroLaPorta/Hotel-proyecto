const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');
const { openDatabase } = require('../backend/database');
const { startServer } = require('../backend/server');

test('respaldar y exportar no procesa vencimientos; la copia se puede restaurar', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'hotel-karim-respaldo-'));
  const file = join(folder, 'hotel.db');
  const original = openDatabase(file);
  try {
    original.exec(`
      INSERT INTO clientes (nombre, apellido, activo, habitacion_id, hospedaje_desde, hospedaje_hasta)
      SELECT 'Ana', 'Ejemplo', 1, id, '2000-01-01', '2000-01-02' FROM habitaciones WHERE numero = 1
    `);
  } finally {
    original.close();
  }
  const server = await startServer({ file, port: 0 });
  t.after(async () => {
    await server.close();
    rmSync(folder, { recursive: true, force: true });
  });
  const origin = `http://127.0.0.1:${server.port}`;
  const response = await fetch(`${origin}/api/respaldo`, { method: 'POST' });
  assert.equal(response.status, 200);
  const { ruta, descarga } = await response.json();
  const copy = new DatabaseSync(ruta, { readOnly: true });
  try {
    assert.equal(copy.prepare('SELECT activo FROM clientes').get().activo, 1);
  } finally {
    copy.close();
  }
  const download = await fetch(origin + descarga);
  assert.equal(download.status, 200);
  assert.match(download.headers.get('Content-Disposition'), /^attachment; filename="?hotel-.*\.db"?$/);
  assert.match(download.headers.get('Cache-Control'), /no-store/);
  const restoredPath = join(folder, 'restaurada.db');
  const contents = Buffer.from(await download.arrayBuffer());
  assert.deepEqual(contents, readFileSync(ruta));
  writeFileSync(restoredPath, contents);
  const restored = openDatabase(restoredPath);
  try {
    assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(restored.prepare('SELECT nombre FROM clientes WHERE activo = 1').get().nombre, 'Ana');
    assert.equal(restored.prepare('SELECT count(*) AS total FROM estadias').get().total, 0);
  } finally {
    restored.close();
  }
  assert.equal((await fetch(`${origin}/api/respaldo/hotel.db`)).status, 404);
  const unchanged = new DatabaseSync(file, { readOnly: true });
  try {
    assert.equal(unchanged.prepare('SELECT activo FROM clientes').get().activo, 1);
  } finally {
    unchanged.close();
  }
  const rooms = await (await fetch(`${origin}/api/habitaciones`)).json();
  assert.equal(rooms.find(({ numero }) => numero === 1).cantidad_huespedes, 0);
});
