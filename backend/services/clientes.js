const { guestById, guestQuery, serializeGuest } = require('../models');
const { ApiError, cleanText, getOrMissing, integer, localDate, normalizeDni, parseDate, utcTimestamp, validateDates } = require('./common');
const { verifyStayReservation } = require('./contratos');
const { selectedCompany } = require('./empresas');
const { assignGuest } = require('./estadias');
const { roomAfterDeparture, roomById, verifyAssignment } = require('./habitaciones');

const contactFields = ['nombre', 'apellido', 'telefono'];

function listGuests(db, filters, page, perPage) {
  const criteria = [];
  const parameters = [];
  if (filters.nombre) {
    criteria.push("normalize_search(c.nombre || ' ' || c.apellido) LIKE normalize_search(?)");
    parameters.push(`%${filters.nombre}%`);
  }
  if (filters.dni_exacto) {
    criteria.push('normalize_dni(c.dni) = ?');
    parameters.push(normalizeDni(filters.dni_exacto));
  }
  if (filters.dni) {
    criteria.push('lower(normalize_dni(c.dni)) LIKE lower(?)');
    const dni = normalizeDni(filters.dni);
    parameters.push(dni ? `%${dni}%` : null);
  }
  if (filters.empresa_id) {
    const companyId = integer(filters.empresa_id);
    if (companyId === null || companyId < 1) throw new ApiError('Elegí una empresa registrada.');
    criteria.push('c.empresa_id = ?');
    parameters.push(companyId);
  } else if (filters.empresa) {
    criteria.push('normalize_search(c.empresa) LIKE normalize_search(?)');
    parameters.push(`%${filters.empresa}%`);
  }
  if (filters.telefono) {
    criteria.push('c.telefono LIKE ?');
    parameters.push(`%${filters.telefono}%`);
  }

  const where = criteria.length ? ` WHERE ${criteria.join(' AND ')}` : '';
  const { total } = db.prepare(`SELECT COUNT(*) AS total FROM clientes c${where}`).get(...parameters);
  const offset = (page - 1) * perPage;
  const guests = offset < total
    ? db.prepare(`${guestQuery}${where} ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`)
      .all(...parameters, perPage, offset).map(serializeGuest)
    : [];
  return { clientes: guests, total, page, pages: Math.ceil(total / perPage) };
}

function findGuest(db, dni) {
  const normalized = normalizeDni(dni);
  if (!normalized) return undefined;
  const matches = db.prepare(`${guestQuery} WHERE normalize_dni(c.dni) = ? LIMIT 2`).all(normalized);
  if (matches.length > 1) {
    throw new ApiError('Hay varios clientes con este DNI. Revisá los registros antes de continuar.', 409);
  }
  return matches[0];
}

function duplicateDniGroups(db) {
  const groups = new Map();
  const guests = db.prepare('SELECT id, dni, nombre, apellido FROM clientes WHERE dni IS NOT NULL ORDER BY id');
  for (const guest of guests.iterate()) {
    const dni = normalizeDni(guest.dni);
    if (!dni) continue;
    if (!groups.has(dni)) groups.set(dni, []);
    groups.get(dni).push(guest);
  }
  return Array.from(groups, ([dni, clientes]) => ({ dni, clientes })).filter(({ clientes }) => clientes.length > 1);
}

function personName(value) {
  const name = cleanText(value);
  return name === name.toLocaleLowerCase('es-AR')
    ? name.replace(/\p{L}/u, (letter) => letter.toLocaleUpperCase('es-AR'))
    : name;
}

function contactValues(db, data, previous = {}) {
  const contact = contactFields.map((field) => {
    const supplied = Object.hasOwn(data, field);
    const from = supplied ? data : previous;
    const value = Object.hasOwn(from, field) ? from[field] : '';
    if (value !== null && typeof value !== 'string') {
      throw new ApiError(`El campo ${field} debe ser un texto`);
    }
    return supplied && field !== 'telefono' && value !== null ? personName(value) : value;
  });
  const companyData = Object.hasOwn(data, 'empresa_id') || Object.hasOwn(data, 'empresa') ? data
    : previous.empresa_id == null ? { empresa: previous.empresa } : previous;
  const company = selectedCompany(db, companyData, { optional: true });
  return [...contact, company?.nombre ?? null, company?.id ?? null];
}

function insertGuest(db, dni, contact) {
  const { lastInsertRowid } = db.prepare(`
    INSERT INTO clientes (dni, nombre, apellido, telefono, empresa, empresa_id, activo, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `).run(dni, ...contact, utcTimestamp());
  return guestById(db, lastInsertRowid);
}

function setContact(db, guestId, dni, contact) {
  db.prepare('UPDATE clientes SET dni = ?, nombre = ?, apellido = ?, telefono = ?, empresa = ?, empresa_id = ? WHERE id = ?')
    .run(dni, ...contact, guestId);
}

function selectedRoom(db, roomId) {
  if (!roomId) return null;
  const room = roomById(db, roomId);
  if (!room) throw new ApiError('Habitación no encontrada');
  return room;
}

function createGuest(db, data, room, { fromPlan = false, requireNew = false } = {}) {
  const dni = normalizeDni(data.dni);
  const existing = findGuest(db, dni);
  if (requireNew && existing) throw new ApiError('Ya existe un cliente con ese DNI', 409);
  if (!(fromPlan && existing) && (!data.nombre || !data.apellido)) {
    throw new ApiError('Nombre y apellido son obligatorios');
  }

  const start = parseDate(data.hospedaje_desde) || (room && !fromPlan ? localDate() : null);
  const end = parseDate(data.hospedaje_hasta);
  validateDates(start, end);
  const contact = contactValues(db, data, fromPlan ? existing : undefined);
  if (!contact[0] || !contact[1]) throw new ApiError('Nombre y apellido son obligatorios');
  if (room) {
    const [nombre, apellido, , , empresa_id] = contact;
    verifyStayReservation(db, room.id, end, [{ nombre, apellido, empresa_id }]);
  }
  const guest = existing ?? insertGuest(db, dni, contact);

  if (existing) setContact(db, guest.id, dni, contact);
  assignGuest(db, guest, room);
  db.prepare('UPDATE clientes SET hospedaje_desde = ?, hospedaje_hasta = ? WHERE id = ?').run(start, end, guest.id);
  return { guest: serializeGuest(guestById(db, guest.id)), created: !existing };
}

function saveGuest(db, data, requireNew) {
  return createGuest(db, data, selectedRoom(db, data.habitacion_id), { requireNew });
}

function checkin(db, data) {
  const room = getOrMissing(roomById(db, data.habitacion_id));
  createGuest(db, data, room, { fromPlan: true });
  return roomById(db, room.id);
}

function checkinGroup(db, data) {
  const start = parseDate(data.hospedaje_desde);
  const end = parseDate(data.hospedaje_hasta);
  const today = localDate();
  if (!start || !end) throw new ApiError('Ingresá las fechas de entrada y salida');
  if (start > today || end <= today) {
    throw new ApiError('La entrada debe ser hoy o anterior y la salida debe ser posterior a hoy');
  }
  const { huespedes: companions, titular_se_hospeda: holderStays } = data;
  if (!Array.isArray(companions) || typeof holderStays !== 'boolean') {
    throw new ApiError('Indicá quiénes se hospedan');
  }
  const people = companions.length + Number(holderStays);
  if (!people) throw new ApiError('Agregá por lo menos un huésped');
  if (!Number.isSafeInteger(data.habitacion_id) || !Number.isSafeInteger(data.titular_id)) {
    throw new ApiError('Elegí el titular de la reserva y la habitación');
  }
  const holder = guestById(db, data.titular_id);
  if (!holder) throw new ApiError('El titular ya no está registrado. Volvé a buscarlo por DNI.', 409);
  const room = roomById(db, data.habitacion_id);
  if (!room) throw new ApiError('La habitación ya no está disponible', 409);
  verifyAssignment(db, room, people, { vacant: true });

  const guests = holderStays ? [holder] : [];
  const usedDnis = new Set([normalizeDni(holder.dni)]);
  for (const companion of companions) {
    if (!companion || typeof companion !== 'object' || Array.isArray(companion)) {
      throw new ApiError('Revisá los datos de los huéspedes');
    }
    const dni = normalizeDni(companion.dni);
    if (dni && usedDnis.has(dni)) throw new ApiError('El mismo DNI no puede figurar dos veces en el ingreso');
    if (dni) usedDnis.add(dni);

    let guest = findGuest(db, dni);
    if (!guest) {
      const { nombre, apellido } = companion;
      if (typeof nombre !== 'string' || !nombre.trim() || typeof apellido !== 'string' || !apellido.trim()) {
        throw new ApiError('Completá el nombre y el apellido de cada huésped nuevo');
      }
      guest = insertGuest(db, dni, contactValues(db, companion));
    }
    guests.push(guest);
  }

  for (const guest of guests) {
    if (guest.activo && guest.habitacion_id) {
      throw new ApiError(`${guest.nombre} ${guest.apellido} ya tiene una estadía activa`, 409);
    }
  }
  verifyStayReservation(db, room.id, end, guests);
  const { lastInsertRowid: bookingId } = db.prepare('INSERT INTO ingresos (titular, dni_titular) VALUES (?, ?)')
    .run(`${holder.nombre} ${holder.apellido}`, holder.dni);
  const setStay = db.prepare('UPDATE clientes SET ingreso_id = ?, hospedaje_desde = ?, hospedaje_hasta = ? WHERE id = ?');
  for (const guest of guests) {
    assignGuest(db, guest, room);
    setStay.run(bookingId, start, end, guest.id);
  }
  return roomById(db, room.id);
}

function updateGuest(db, guestId, data) {
  const guest = getOrMissing(guestById(db, guestId));
  let start = Object.hasOwn(data, 'hospedaje_desde') ? parseDate(data.hospedaje_desde) : guest.hospedaje_desde;
  const end = Object.hasOwn(data, 'hospedaje_hasta') ? parseDate(data.hospedaje_hasta) : guest.hospedaje_hasta;
  const roomSpecified = Object.hasOwn(data, 'habitacion_id');
  const room = roomSpecified ? selectedRoom(db, data.habitacion_id) : null;
  if (room && !start) start = localDate();
  validateDates(start, end);
  const contact = contactValues(db, data, guest);
  if (['nombre', 'apellido'].some((field, index) => Object.hasOwn(data, field) && !contact[index])) {
    throw new ApiError('Nombre y apellido son obligatorios');
  }
  const roomId = roomSpecified ? room?.id : guest.activo && guest.habitacion_id;
  const [nombre, apellido, , , empresa_id] = contact;
  if (roomId && (!guest.activo || roomId !== guest.habitacion_id || empresa_id !== guest.empresa_id
    || parseDate(end) !== parseDate(guest.hospedaje_hasta))) {
    verifyStayReservation(db, roomId, end, [{ nombre, apellido, empresa_id }]);
  }
  let dni = guest.dni;
  if (Object.hasOwn(data, 'dni') && data.dni !== (guest.dni ?? '')) {
    dni = normalizeDni(data.dni);
    const existing = findGuest(db, dni);
    if (existing && existing.id !== guestId) throw new ApiError('Ya existe un cliente con ese DNI', 409);
  }
  if (roomSpecified) assignGuest(db, guest, room);
  setContact(db, guestId, dni, contact);
  db.prepare('UPDATE clientes SET hospedaje_desde = ?, hospedaje_hasta = ? WHERE id = ?').run(start, end, guestId);
  return serializeGuest(guestById(db, guestId));
}

function deleteGuest(db, guestId) {
  const guest = getOrMissing(guestById(db, guestId));
  db.prepare('DELETE FROM estadias WHERE cliente_id = ?').run(guestId);
  db.prepare('DELETE FROM clientes WHERE id = ?').run(guestId);
  if (guest.activo && guest.habitacion_id) roomAfterDeparture(db, guest.habitacion_id);
}

module.exports = { checkin, checkinGroup, deleteGuest, duplicateDniGroups, findGuest, listGuests, saveGuest, updateGuest };
