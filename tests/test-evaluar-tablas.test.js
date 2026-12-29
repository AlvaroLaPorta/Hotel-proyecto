const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { existsSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const test = require('node:test');
const { createBackup, openDatabase } = require('../backend/database');

function tempFile(t) {
  const dir = mkdtempSync(join(tmpdir(), 'hotel-tablas-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'prueba.db');
}

function inspect(file, status) {
  const before = existsSync(file) && readFileSync(file);
  const result = spawnSync(process.execPath, [join(__dirname, '../scripts/evaluar-tablas.js'), file], { encoding: 'utf8' });
  assert.equal(result.status, status, result.stderr || result.stdout);
  assert.doesNotMatch(result.stdout + result.stderr, /Reservado|99001101/);
  if (before) assert.deepEqual(readFileSync(file), before);
  else assert.equal(existsSync(file), false);
  return JSON.parse(result.stdout);
}

test('el diagnóstico de una copia conserva las siete tablas y admite contratos contiguos e historial heredado', async (t) => {
  const db = openDatabase(tempFile(t));
  let copy;
  try {
    db.exec(`
      INSERT INTO empresas VALUES (1, 'Reservado', 'reservado');
      INSERT INTO ingresos VALUES (1, 'Reservado', '99001101');
      INSERT INTO clientes (dni, nombre, apellido, empresa, empresa_id, activo, habitacion_id, ingreso_id)
        VALUES ('99001101', 'Reservado', 'Prueba', 'Reservado', 1, 1, 1, 1);
      UPDATE habitaciones SET disponible = 0 WHERE id = 1;
      INSERT INTO estadias (cliente_id, habitacion_id, habitacion_numero) VALUES (1, 3, 3);
      INSERT INTO periodos_contrato (empresa, empresa_id, desde, hasta) VALUES
        ('Reservado', 1, '2026-01-01', '2026-01-02'), ('Reservado', 1, '2026-01-02', '2026-01-03');
      INSERT INTO habitaciones_contrato VALUES (1, 1), (2, 1);
    `);
    copy = await createBackup(db);
  } finally {
    db.close();
  }
  const report = inspect(copy, 0);
  assert.deepEqual(report.filas, {
    habitaciones: 20, ingresos: 1, empresas: 1, clientes: 1, estadias: 1,
    periodos_contrato: 2, habitaciones_contrato: 2,
  });
  assert.equal(report.ocupacion.activos, 1);
  assert.equal(report.ocupacion.plazas, 48);
  assert.ok(Object.values(report.alertas).every((value) => value === 0));
});

test('detecta anomalías sin limpiar vínculos, cerrar estadías ni mostrar datos personales', (t) => {
  const file = tempFile(t);
  const db = openDatabase(file);
  try {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      INSERT INTO clientes (dni, nombre, apellido, activo, habitacion_id, hospedaje_hasta) VALUES
        ('99001101', 'Reservado', 'Prueba', 1, 2, '2000-01-01'),
        ('99.001.101', 'Reservado', 'Prueba', 1, NULL, '2026-02-30');
      INSERT INTO empresas VALUES (1, 'Reservado', 'reservado');
      INSERT INTO periodos_contrato (empresa, empresa_id, desde, hasta) VALUES
        ('Reservado', 1, '2026-01-01', '2026-01-04'), ('Reservado', 1, '2026-01-02', '2026-01-03');
      INSERT INTO habitaciones_contrato VALUES (1, 1), (2, 1), (999, 3);
    `);
  } finally {
    db.close();
  }
  const { alertas } = inspect(file, 1);
  assert.equal(alertas.clavesForaneas, 1);
  assert.equal(alertas.gruposDniDuplicado, 1);
  assert.equal(alertas.activosSinHabitacion, 1);
  assert.equal(alertas.ocupacionInvalida, 1);
  assert.equal(alertas.fechasClientes, 1);
  assert.equal(alertas.contratosSuperpuestos, 1);
});

test('un archivo ausente no se crea y una base anterior se informa sin migrarla', (t) => {
  const file = tempFile(t);
  assert.ok(inspect(file, 2).error);
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE empresas (id INTEGER PRIMARY KEY, nombre TEXT)');
  db.close();
  const report = inspect(file, 2);
  assert.ok(report.faltantes.includes('empresas.clave'));
  assert.ok(report.faltantes.includes('habitaciones'));
});

test('detecta pérdida de claves y del disparador aunque sigan presentes todas las columnas', (t) => {
  const file = tempFile(t);
  const db = openDatabase(file);
  try {
    db.exec(`
      DROP TABLE habitaciones_contrato;
      CREATE TABLE habitaciones_contrato (periodo_id INTEGER NOT NULL, habitacion_id INTEGER NOT NULL);
      DROP TRIGGER version_cliente;
      UPDATE habitaciones SET disponible = 1 WHERE uso_interno IS NOT NULL;
    `);
  } finally {
    db.close();
  }
  const { alertas } = inspect(file, 1);
  assert.equal(alertas.relacionesAusentes, 2);
  assert.equal(alertas.tablasConClavePrimariaDistinta, 1);
  assert.equal(alertas.faltaTriggerVersion, 1);
  assert.equal(alertas.disponibilidadDesactualizada, 2);
});
