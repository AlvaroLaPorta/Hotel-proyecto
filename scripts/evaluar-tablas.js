// Solo la referencia se inicializa con la aplicación. La copia nunca pasa por las migraciones.
const { resolve } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { openDatabase } = require('../backend/database');
const { normalizeDni, parseDate } = require('../backend/services/common');

function compareSchema(db) {
  const reference = openDatabase(':memory:');
  const filas = {};
  const faltantes = [];
  const estructura = { relacionesAusentes: 0, tablasConClavePrimariaDistinta: 0 };
  try {
    const tables = reference.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
    for (const { name } of tables.all()) {
      if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(name)) {
        faltantes.push(name);
        continue;
      }
      // Los identificadores provienen del esquema del proyecto, nunca del archivo recibido.
      filas[name] = db.prepare(`SELECT count(*) AS n FROM "${name}"`).get().n;
      const columns = 'SELECT name FROM pragma_table_info(?)';
      const present = new Set(db.prepare(columns).all(name).map((column) => column.name));
      for (const column of reference.prepare(columns).all(name)) {
        if (!present.has(column.name)) faltantes.push(`${name}.${column.name}`);
      }
      const pk = "SELECT group_concat(name, ',') AS cols FROM (SELECT name FROM pragma_table_info(?) WHERE pk > 0 ORDER BY pk)";
      if (reference.prepare(pk).get(name).cols !== db.prepare(pk).get(name).cols) {
        estructura.tablasConClavePrimariaDistinta++;
      }
      const keys = 'SELECT "from", "table", "to", on_delete FROM pragma_foreign_key_list(?)';
      const actual = db.prepare(keys).all(name);
      for (const key of reference.prepare(keys).all(name)) {
        if (!actual.some((fk) => fk.from === key.from && fk.table === key.table && fk.to === key.to
          && fk.on_delete === key.on_delete)) {
          estructura.relacionesAusentes++;
        }
      }
    }
    return { filas, faltantes, estructura };
  } finally {
    reference.close();
  }
}

function inspect(db) {
  db.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF; BEGIN');
  db.function('dni_normalizado', { directOnly: true }, normalizeDni);
  db.function('fecha_valida', { directOnly: true }, (date) => Number(date != null && parseDate(date) === date));
  const { filas, faltantes, estructura } = compareSchema(db);
  if (faltantes.length) return { error: 'El esquema difiere del actual. Revisá la versión de la copia.', filas, faltantes };

  const count = (query) => db.prepare(`SELECT count(*) AS n FROM (${query})`).get().n;
  const ocupacion = db.prepare(`
    SELECT count(*) AS asignables, coalesce(sum(capacidad), 0) AS plazas,
           (SELECT count(*) FROM clientes WHERE activo = 1) AS activos
    FROM habitaciones WHERE uso_interno IS NULL
  `).get();
  const alertas = {
    integridad: count("SELECT 1 FROM pragma_integrity_check WHERE integrity_check <> 'ok'"),
    clavesForaneas: count('SELECT 1 FROM pragma_foreign_key_check'),
    ...estructura,
    faltaTriggerVersion: 1 - count("SELECT 1 FROM sqlite_schema WHERE type = 'trigger' AND name = 'version_cliente' AND tbl_name = 'clientes'"),
    gruposDniDuplicado: count(`
      SELECT dni_normalizado(dni) AS documento FROM clientes
      GROUP BY documento HAVING documento IS NOT NULL AND count(*) > 1
    `),
    activosSinDni: count('SELECT 1 FROM clientes WHERE activo = 1 AND dni_normalizado(dni) IS NULL'),
    activosSinHabitacion: count(`
      SELECT 1 FROM clientes c LEFT JOIN habitaciones h ON h.id = c.habitacion_id
      WHERE c.activo = 1 AND h.id IS NULL
    `),
    archivadosActivos: count('SELECT 1 FROM clientes WHERE activo = 1 AND archivado = 1'),
    ocupacionInvalida: count(`
      SELECT 1 FROM habitaciones h LEFT JOIN clientes c ON c.habitacion_id = h.id AND c.activo = 1
      GROUP BY h.id HAVING typeof(h.capacidad) <> 'integer' OR h.capacidad NOT BETWEEN 1 AND 20 OR count(c.id) > h.capacidad
        OR (count(c.id) > 0 AND (h.uso_interno IS NOT NULL OR h.en_mantenimiento OR h.limpieza_pendiente_id IS NOT NULL))
    `),
    disponibilidadDesactualizada: count(`
      SELECT 1 FROM habitaciones h LEFT JOIN clientes c ON c.habitacion_id = h.id AND c.activo = 1
      GROUP BY h.id HAVING h.disponible IS NOT (h.uso_interno IS NULL AND h.en_mantenimiento IS NOT 1
        AND h.limpieza_pendiente_id IS NULL AND count(c.id) = 0)
    `),
    fechasClientes: count(`
      SELECT 1 FROM clientes WHERE (hospedaje_desde IS NOT NULL AND NOT fecha_valida(hospedaje_desde))
        OR (hospedaje_hasta IS NOT NULL AND NOT fecha_valida(hospedaje_hasta)) OR hospedaje_hasta < hospedaje_desde
    `),
    estadiasIncoherentes: count(`
      SELECT 1 FROM estadias WHERE (desde IS NOT NULL AND NOT fecha_valida(desde))
        OR (hasta IS NOT NULL AND NOT fecha_valida(hasta)) OR hasta < desde
        OR (traslado = 1 AND cierre_automatico = 1)
    `),
    ingresosSinVinculos: count(`
      SELECT id FROM ingresos EXCEPT SELECT ingreso_id FROM clientes EXCEPT SELECT ingreso_id FROM estadias
    `),
    empresasInconsistentes: count(`
      SELECT 1 FROM clientes c LEFT JOIN empresas e ON e.id = c.empresa_id WHERE c.empresa IS NOT e.nombre
      UNION ALL
      SELECT 1 FROM periodos_contrato p LEFT JOIN empresas e ON e.id = p.empresa_id WHERE p.empresa IS NOT e.nombre
    `),
    contratosInvalidos: count(`
      SELECT 1 FROM periodos_contrato p WHERE NOT fecha_valida(desde) OR NOT fecha_valida(hasta)
        OR hasta <= desde OR NOT EXISTS (SELECT 1 FROM habitaciones_contrato hc WHERE hc.periodo_id = p.id)
    `),
    contratosEnUsoInterno: count(`
      SELECT 1 FROM habitaciones_contrato hc JOIN habitaciones h ON h.id = hc.habitacion_id WHERE h.uso_interno IS NOT NULL
    `),
    contratosSuperpuestos: count(`
      SELECT 1 FROM (
        SELECT p.desde, max(p.hasta) OVER (PARTITION BY hc.habitacion_id ORDER BY p.desde, p.id
          ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS fin_anterior
        FROM habitaciones_contrato hc JOIN periodos_contrato p ON p.id = hc.periodo_id
      ) WHERE desde < fin_anterior
    `),
  };
  return { filas, ocupacion, alertas };
}

function run(args) {
  if (args.length !== 1 || !args[0]) return { error: 'Uso: node scripts/evaluar-tablas.js <copia.db>' };
  const db = new DatabaseSync(resolve(args[0]), { readOnly: true });
  try {
    return inspect(db);
  } finally {
    db.close();
  }
}

try {
  const report = run(process.argv.slice(2));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.error ? 2 : Number(Object.values(report.alertas).some((n) => n > 0));
} catch {
  // Los errores de SQLite podrían contener la ruta o valores del archivo.
  console.log(JSON.stringify({ error: 'No se pudo evaluar la copia. Revisá su ubicación, permisos y formato SQLite.' }));
  process.exitCode = 2;
}
