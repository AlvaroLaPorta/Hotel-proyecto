const { ApiError, cleanText, getOrMissing } = require('./common');

function companyKey(name) {
  return name.toLocaleLowerCase('es-AR');
}

function listCompanies(db) {
  return db.prepare('SELECT id, nombre FROM empresas ORDER BY clave').all();
}

function companyById(db, id) {
  return db.prepare('SELECT id, nombre FROM empresas WHERE id = ?').get(id);
}

function companyByKey(db, key) {
  return db.prepare('SELECT id, nombre FROM empresas WHERE clave = ?').get(key);
}

function importCompany(db, rawName) {
  const name = typeof rawName === 'string' ? cleanText(rawName) : '';
  if (!name) return null;
  const key = companyKey(name);
  const existing = companyByKey(db, key);
  if (existing) return existing;
  const { lastInsertRowid: id } = db.prepare('INSERT INTO empresas (nombre, clave) VALUES (?, ?)').run(name, key);
  return { id, nombre: name };
}

function selectedCompany(db, data, { optional = false } = {}) {
  if (Object.hasOwn(data, 'empresa_id')) {
    if (optional && data.empresa_id === null) return null;
    const company = Number.isSafeInteger(data.empresa_id) && companyById(db, data.empresa_id);
    if (!company) throw new ApiError('Elegí una empresa registrada.');
    return company;
  }

  // Accept names from existing API callers and resolve them through the same catalog.
  const name = typeof data.empresa === 'string' ? cleanText(data.empresa) : '';
  if (name.length > 120) throw new ApiError('Ingresá un nombre de empresa de hasta 120 caracteres.');
  if (name) return importCompany(db, name);
  if (optional && (data.empresa == null || typeof data.empresa === 'string')) return null;
  throw new ApiError('Elegí una empresa registrada.');
}

function saveCompany(db, id, data) {
  const name = typeof data.nombre === 'string' ? cleanText(data.nombre).toLocaleUpperCase('es-AR') : '';
  if (!name || name.length > 120) throw new ApiError('Ingresá un nombre de empresa de hasta 120 caracteres.');
  const key = companyKey(name);
  const existing = companyByKey(db, key);
  if (existing && existing.id !== id) throw new ApiError(`La empresa ya está registrada como ${existing.nombre}.`, 409);
  if (id === null) return importCompany(db, name);

  getOrMissing(companyById(db, id));
  db.prepare('UPDATE empresas SET nombre = ?, clave = ? WHERE id = ?').run(name, key, id);
  db.prepare('UPDATE clientes SET empresa = ? WHERE empresa_id = ?').run(name, id);
  db.prepare('UPDATE periodos_contrato SET empresa = ? WHERE empresa_id = ?').run(name, id);
  return { id, nombre: name };
}

module.exports = { importCompany, listCompanies, saveCompany, selectedCompany };
