const { createHash } = require('node:crypto');
const { writeTransaction } = require('../database');
const { guestById, stayQuery, serializeGuest, serializeStay } = require('../models');
const { ApiError, getOrMissing, localDate, parseDate, utcTimestamp, verifyVersion } = require('./common');
const { overlappingPeriods, verifyReservationCompanies } = require('./contratos');
const { activeGuests, roomAfterDeparture, roomById, syncAvailability, verifyAssignment } = require('./habitaciones');

function history(db, guestId) {
  const guest = getOrMissing(guestById(db, guestId));
  const stays = db.prepare(`${stayQuery} WHERE e.cliente_id = ? ORDER BY e.desde DESC, e.id DESC`)
    .all(guestId).map(serializeStay);
  return { cliente: serializeGuest(guest), estadias: stays, total_estadias: stays.length };
}

function upcomingDepartures(db) {
  const date = new Date();
  const today = localDate(date);
  date.setDate(date.getDate() + 7);
  const limit = localDate(date);
  const departures = db.prepare(`
    SELECT c.id AS id, 'activa' AS tipo, h.id AS habitacion_id, h.numero AS habitacion_numero, c.nombre, c.apellido,
           c.hospedaje_desde AS entrada, c.hospedaje_hasta AS fecha, 0 AS registrada, c.version,
           NULL AS salida_real, NULL AS fecha_registro, NULL AS cierre_automatico
    FROM clientes c
    LEFT JOIN habitaciones h ON h.id = c.habitacion_id
    WHERE c.activo = 1 AND c.hospedaje_hasta BETWEEN ? AND ?
    UNION ALL
    SELECT e.id, 'registrada', e.habitacion_id, e.habitacion_numero, c.nombre, c.apellido, e.desde, e.hasta, 1, NULL,
           strftime('%Y-%m-%dT%H:%M:%fZ', e.salida_real), date(e.salida_real, 'localtime'), e.cierre_automatico
    FROM estadias e
    JOIN clientes c ON c.id = e.cliente_id
    WHERE e.traslado = 0
      AND date(e.salida_real, 'localtime') = ?
    ORDER BY fecha, id, registrada
  `).all(today, limit, today);
  return departures.map((departure) => ({
    ...departure,
    registrada: Boolean(departure.registrada),
    cierre_automatico: departure.cierre_automatico === null ? null : Boolean(departure.cierre_automatico),
  }));
}

function extendStay(db, guestId, data) {
  const guest = getOrMissing(guestById(db, guestId));
  if (!guest.activo || !guest.habitacion_id || guest.habitacion_id !== data.habitacion_id) {
    throw new ApiError('Esta estadía ya no está activa en esa habitación. Volvé a consultar la agenda.', 409);
  }
  verifyVersion(guest, data.version);
  const current = parseDate(guest.hospedaje_hasta);
  if (!current) throw new ApiError('Definí primero una fecha de salida en la ficha del huésped.');
  const end = parseDate(data.hasta);
  const expected = parseDate(data.hasta_actual);
  if (!expected || !end || end <= expected) throw new ApiError('Elegí una fecha posterior a la salida prevista.');
  if (current === end) return { cliente: serializeGuest(guest) };
  if (current !== expected) throw new ApiError('La salida prevista cambió. Volvé a consultar la agenda.', 409);

  const conflicts = overlappingPeriods(db, guest.habitacion_id, current, end);
  verifyReservationCompanies(conflicts, [guest]);
  if (conflicts.length) {
    const snapshot = JSON.stringify([guestId, guest.habitacion_id, current, end, conflicts]);
    const confirmation = createHash('sha256').update(snapshot).digest('hex');
    if (data.confirmacion_cruces !== confirmation) return { cruces: conflicts, confirmacion_cruces: confirmation };
  }

  db.prepare('UPDATE clientes SET hospedaje_hasta = ? WHERE id = ?').run(end, guestId);
  return { cliente: serializeGuest(guestById(db, guestId)) };
}

function recordStay(db, guest, { automatic = false, transfer = false } = {}) {
  if (!guest.habitacion_id) return;
  const room = roomById(db, guest.habitacion_id);
  const timestamp = utcTimestamp();
  db.prepare(`
    INSERT INTO estadias (cliente_id, habitacion_id, habitacion_numero, desde, hasta,
                         salida_real, cierre_automatico, traslado, ingreso_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    guest.id, guest.habitacion_id, room?.numero ?? null,
    guest.hospedaje_desde, guest.hospedaje_hasta, timestamp, Number(automatic), Number(transfer), guest.ingreso_id, timestamp,
  );
}

function assignGuest(db, guest, room) {
  const previousRoom = guest.habitacion_id;
  const nextRoom = room?.id ?? null;
  const moving = previousRoom !== nextRoom;
  if (room && (moving || !guest.activo)) verifyAssignment(db, room);
  if (guest.activo && moving) recordStay(db, guest, { transfer: Boolean(room) });

  db.prepare('UPDATE clientes SET archivado = 0, habitacion_id = ?, activo = ?, ingreso_id = ? WHERE id = ?')
    .run(nextRoom, Number(Boolean(room)), guest.activo && room ? guest.ingreso_id : null, guest.id);
  if (previousRoom && moving) {
    if (guest.activo) roomAfterDeparture(db, previousRoom);
    else syncAvailability(db, previousRoom);
  }
  if (room) db.prepare('UPDATE habitaciones SET disponible = 0 WHERE id = ?').run(nextRoom);
}

function closeStays(db, guests, { automatic = false } = {}) {
  const rooms = new Set();
  const release = db.prepare('UPDATE clientes SET activo = 0, habitacion_id = NULL, ingreso_id = NULL WHERE id = ?');
  for (const guest of guests) {
    recordStay(db, guest, { automatic });
    release.run(guest.id);
    if (guest.habitacion_id) rooms.add(guest.habitacion_id);
  }
  for (const roomId of rooms) roomAfterDeparture(db, roomId);
  return rooms.size;
}

function expireStays(db) {
  const today = localDate();
  const expired = "FROM clientes WHERE activo = 1 AND hospedaje_hasta IS NOT NULL AND hospedaje_hasta != '' AND hospedaje_hasta < ?";
  if (!db.prepare(`SELECT 1 ${expired} LIMIT 1`).get(today)) return;
  writeTransaction(db, () => closeStays(db, db.prepare(`SELECT * ${expired} ORDER BY id`).all(today), { automatic: true }));
}

function checkoutGuest(db, guestId, data) {
  const guest = getOrMissing(guestById(db, guestId));
  verifyVersion(guest, data.version);
  if (!guest.activo || !guest.habitacion_id || guest.habitacion_id !== data.habitacion_id) {
    throw new ApiError('El huésped ya no está alojado en esa habitación.', 409);
  }
  if (data.hasta_actual !== undefined && guest.hospedaje_hasta !== data.hasta_actual) {
    throw new ApiError('La salida prevista cambió. Volvé a consultar la agenda.', 409);
  }
  closeStays(db, [guest]);
  return roomById(db, guest.habitacion_id);
}

function verifyOccupancy(guests, expected) {
  if (!Array.isArray(expected)) throw new ApiError('Revisá la lista de huéspedes');
  const remaining = new Map(guests.map((guest) => [guest.id, guest]));
  for (const item of expected) {
    const guest = remaining.get(item?.id);
    if (!guest || guest.habitacion_id !== item.habitacion_id || guest.version !== item.version) {
      throw new ApiError('Cambió la ocupación. Revisá los huéspedes y volvé a confirmar.', 409);
    }
    remaining.delete(item.id);
  }
  if (remaining.size) throw new ApiError('Cambió la ocupación. Revisá los huéspedes y volvé a confirmar.', 409);
}

function checkoutRoom(db, roomId, expected) {
  getOrMissing(roomById(db, roomId));
  const guests = activeGuests(db, roomId);
  verifyOccupancy(guests, expected);
  closeStays(db, guests);
  return roomById(db, roomId);
}

function checkoutAll(db, expected) {
  const guests = db.prepare('SELECT * FROM clientes WHERE activo = 1 ORDER BY id').all();
  verifyOccupancy(guests, expected);
  return closeStays(db, guests);
}

module.exports = { assignGuest, checkoutAll, checkoutGuest, checkoutRoom, expireStays, extendStay, history, upcomingDepartures };
