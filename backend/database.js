const { randomUUID } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const { mkdir, rename, rm, writeFile } = require('node:fs/promises');
const { homedir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { backup, DatabaseSync } = require('node:sqlite');
const { normalizeDni } = require('./services/common');

const projectRoot = resolve(__dirname, '..');
const largeRooms = new Set([3, 7, 10, 13, 17, 20]);
const bookingTables = ['clientes', 'estadias'];
const requiredColumns = {
  habitaciones: ['id', 'numero', 'piso', 'tipo', 'capacidad', 'disponible', 'en_mantenimiento'],
  ingresos: ['id', 'titular', 'dni_titular'],
  clientes: [
    'id', 'dni', 'nombre', 'apellido', 'telefono', 'empresa', 'direccion',
    'hospedaje_desde', 'hospedaje_hasta', 'habitacion_id', 'activo', 'created_at',
  ],
  estadias: ['id', 'cliente_id', 'habitacion_id', 'habitacion_numero', 'desde', 'hasta', 'created_at'],
};

const schema = `
  CREATE TABLE IF NOT EXISTS habitaciones (
    id INTEGER PRIMARY KEY, numero INTEGER NOT NULL UNIQUE, piso INTEGER NOT NULL,
    tipo TEXT NOT NULL, capacidad INTEGER NOT NULL, disponible INTEGER, en_mantenimiento INTEGER
  );
  CREATE TABLE IF NOT EXISTS ingresos (
    id INTEGER PRIMARY KEY, titular TEXT NOT NULL, dni_titular TEXT
  );
  CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY, dni TEXT UNIQUE, nombre TEXT NOT NULL, apellido TEXT NOT NULL,
    telefono TEXT, empresa TEXT, direccion TEXT, hospedaje_desde DATE, hospedaje_hasta DATE,
    habitacion_id INTEGER REFERENCES habitaciones (id), ingreso_id INTEGER REFERENCES ingresos (id),
    activo INTEGER, created_at DATETIME
  );
  CREATE TABLE IF NOT EXISTS estadias (
    id INTEGER PRIMARY KEY, cliente_id INTEGER NOT NULL REFERENCES clientes (id), habitacion_id INTEGER,
    habitacion_numero INTEGER, desde DATE, hasta DATE, salida_real DATETIME,
    ingreso_id INTEGER REFERENCES ingresos (id), created_at DATETIME
  );
`;

function databasePath(override = process.env.HOTEL_DB_PATH) {
  if (!override) return join(projectRoot, 'hotel.db');
  return override.startsWith('~/') || override.startsWith('~\\')
    ? resolve(homedir(), override.slice(2))
    : resolve(override);
}

async function createBackup(db) {
  const file = db.location();
  if (!file) throw new Error('La base de datos no tiene un archivo para respaldar.');
  const directory = join(dirname(file), 'RESPALDOS');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `hotel-${timestamp}-${randomUUID()}`;
  const target = join(directory, `${filename}.db`);
  const temporary = join(directory, `.${filename}.tmp.db`);

  await mkdir(directory, { recursive: true, mode: 0o700 });
  await writeFile(temporary, '', { flag: 'wx', mode: 0o600 });
  try {
    await backup(db, temporary);
    await rename(temporary, target);
    return target;
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

function writeTransaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

function tableColumns(db, tableName) {
  return new Set(db.prepare('SELECT name FROM pragma_table_info(?)').all(tableName).map(({ name }) => name));
}

function validateSchema(db, file) {
  for (const [name, required] of Object.entries(requiredColumns)) {
    const columns = tableColumns(db, name);
    if (!columns.size) continue;
    const missing = required.filter((column) => !columns.has(column)).sort();
    if (missing.length) {
      throw new Error(`Base de datos incompatible en ${file}. Faltan columnas en ${name}: ${missing.join(', ')}.`);
    }
  }
}

function seedRooms(db, numbers) {
  const insert = db.prepare(`
    INSERT INTO habitaciones (numero, piso, tipo, capacidad, disponible, en_mantenimiento)
    VALUES (?, ?, ?, ?, 1, 0)
  `);
  for (const number of numbers) {
    const large = largeRooms.has(number);
    insert.run(number, number <= 10 ? 1 : 2, large ? 'grande' : 'normal', large ? 4 : 2);
  }
}

function openDatabase(file = databasePath()) {
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file, { timeout: 5000 });
  try {
    db.function('normalize_dni', { deterministic: true, directOnly: true }, normalizeDni);
    writeTransaction(db, () => {
      validateSchema(db, file);
      db.exec(schema);
      for (const name of bookingTables) {
        if (!tableColumns(db, name).has('ingreso_id')) {
          db.exec(`ALTER TABLE ${name} ADD COLUMN ingreso_id INTEGER REFERENCES ingresos (id)`);
        }
      }
      if (!tableColumns(db, 'estadias').has('salida_real')) {
        db.exec('ALTER TABLE estadias ADD COLUMN salida_real DATETIME');
      }
      if (!db.prepare('SELECT 1 FROM habitaciones LIMIT 1').get()) {
        seedRooms(db, Array.from({ length: 20 }, (_, index) => index + 1));
      }
    });
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

module.exports = { createBackup, databasePath, openDatabase, projectRoot, seedRooms, writeTransaction };
