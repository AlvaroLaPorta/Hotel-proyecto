class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function getOrMissing(record) {
  if (!record) throw new ApiError('Registro no encontrado', 404);
  return record;
}

function integer(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^[+-]?\d+$/.test(value.trim()))) {
    return null;
  }
  const result = Number(value);
  return Number.isSafeInteger(result) ? result : null;
}

function normalizeDni(value) {
  if (value == null) return null;
  if (typeof value !== 'string') throw new ApiError('El DNI debe ser un texto');
  const cleaned = value.replace(/[.\s-]/gu, '').toUpperCase();
  return cleaned || null;
}

function cleanText(value) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

function normalizeSearch(value) {
  return cleanText(String(value ?? '')).toLocaleLowerCase('es-AR').normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

function localDate(date = new Date()) {
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDate(value) {
  if (typeof value !== 'string') return null;
  const iso = /^\d{8}$/.test(value) ? value.replace(/^(.{4})(..)(..)$/, '$1-$2-$3') : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith('0000-')) return null;
  const timestamp = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(timestamp) && new Date(timestamp).toISOString().startsWith(iso) ? iso : null;
}

function validateDates(start, end) {
  if (start && end && end < start) throw new ApiError('La fecha "hasta" no puede ser menor a la fecha "desde"');
}

function utcTimestamp() {
  // Keep the same sortable timestamp format as existing SQLite rows.
  return new Date().toISOString().replace('T', ' ').replace('Z', '000');
}

function verifyVersion(guest, version) {
  if (version !== guest.version) {
    throw new ApiError('La ficha o la estadía cambió. Actualizá los datos y volvé a confirmar.', 409);
  }
}

module.exports = { ApiError, cleanText, getOrMissing, integer, localDate, normalizeDni, normalizeSearch, parseDate, utcTimestamp, validateDates, verifyVersion };
