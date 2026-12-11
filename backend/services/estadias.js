const { writeTransaction } = require('../database');
const { guestById, stayQuery, serializeGuest, serializeStay } = require('../models');
const { ApiError, getOrMissing, localDate, utcTimestamp } = require('./common');
const { activeGuests, roomById, syncAvailability, verifyAssignment } = require('./habitaciones');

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
    SELECT c.id AS id, 'activa' AS tipo, h.numero AS habitacion_numero, c.nombre, c.apellido,
           c.hospedaje_hasta AS fecha, 0 AS registrada
    FROM clientes c
    LEFT JOIN habitaciones h ON h.id = c.habitacion_id
    WHERE c.activo = 1 AND c.hospedaje_hasta BETWEEN ? AND ?
    UNION ALL
    SELECT e.id, 'registrada', e.habitacion_numero, c.nombre, c.apellido, e.hasta, 1
    FROM estadias e
    JOIN clientes c ON c.id = e.cliente_id
    WHERE c.activo = 0 AND e.hasta BETWEEN ? AND ?
    ORDER BY fecha, id, registrada
  `).all(today, limit, today, limit);
  return departures.map((departure) => ({ ...departure, registrada: Boolean(departure.registrada) }));
}

function recordStay(db, guest) {
  if (!guest.habitacion_id) return;
  const room = roomById(db, guest.habitacion_id);
  const timestamp = utcTimestamp();
  db.prepare(`
    INSERT INTO estadias (cliente_id, habitacion_id, habitacion_numero, desde, hasta, salida_real, ingreso_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    guest.id, guest.habitacion_id, room?.numero ?? null,
    guest.hospedaje_desde, guest.hospedaje_hasta, timestamp, guest.ingreso_id, timestamp,
  );
}

function assignGuest(db, guest, room) {
  const previousRoom = guest.habitacion_id;
  const nextRoom = room?.id ?? null;
  const moving = previousRoom !== nextRoom;
  if (room && (moving || !guest.activo)) verifyAssignment(db, room);
  if (guest.activo && moving) recordStay(db, guest);

  db.prepare('UPDATE clientes SET habitacion_id = ?, activo = ?, ingreso_id = ? WHERE id = ?')
    .run(nextRoom, Number(Boolean(room)), moving ? null : guest.ingreso_id, guest.id);
  if (previousRoom && moving) syncAvailability(db, previousRoom);
  if (room) db.prepare('UPDATE habitaciones SET disponible = 0 WHERE id = ?').run(nextRoom);
}

function closeStays(db, guests) {
  const rooms = new Set();
  const release = db.prepare('UPDATE clientes SET activo = 0, habitacion_id = NULL, ingreso_id = NULL WHERE id = ?');
  for (const guest of guests) {
    recordStay(db, guest);
    release.run(guest.id);
    if (guest.habitacion_id) rooms.add(guest.habitacion_id);
  }
  for (const roomId of rooms) syncAvailability(db, roomId);
}

function expireStays(db) {
  const today = localDate();
  const expired = 'FROM clientes WHERE activo = 1 AND hospedaje_hasta <= ?';
  if (!db.prepare(`SELECT 1 ${expired} LIMIT 1`).get(today)) return;
  writeTransaction(db, () => closeStays(db, db.prepare(`SELECT * ${expired} ORDER BY id`).all(today)));
}

function checkoutGuest(db, guestId, expectedRoom = null) {
  const guest = getOrMissing(guestById(db, guestId));
  if (expectedRoom != null && (!guest.activo || guest.habitacion_id !== expectedRoom)) {
    throw new ApiError('El huésped ya no está alojado en esa habitación.', 409);
  }
  closeStays(db, [guest]);
  return guest.habitacion_id ? roomById(db, guest.habitacion_id) : null;
}

function checkoutRoom(db, roomId, expectedGuestIds = null) {
  getOrMissing(roomById(db, roomId));
  const guests = activeGuests(db, roomId);
  if (expectedGuestIds != null) {
    if (!Array.isArray(expectedGuestIds) || expectedGuestIds.some((id) => !Number.isSafeInteger(id))) {
      throw new ApiError('Revisá la lista de huéspedes');
    }
    const actual = new Set(guests.map(({ id }) => id));
    if (expectedGuestIds.length !== actual.size || !expectedGuestIds.every((id) => actual.delete(id))) {
      throw new ApiError('Cambió la ocupación de la habitación. Revisá los huéspedes e intentá de nuevo.', 409);
    }
  }
  closeStays(db, guests);
  if (!guests.length) syncAvailability(db, roomId);
  return roomById(db, roomId);
}

function checkoutAll(db) {
  closeStays(db, db.prepare('SELECT * FROM clientes WHERE activo = 1 ORDER BY id').all());
  return db.prepare('UPDATE habitaciones SET disponible = 1 WHERE en_mantenimiento = 0').run().changes;
}

module.exports = { assignGuest, checkoutAll, checkoutGuest, checkoutRoom, expireStays, history, upcomingDepartures };
