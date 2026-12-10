const { ApiError, getOrMissing, integer } = require('./common');

const specialRooms = new Set([2, 4]);

function roomById(db, id) {
  return db.prepare('SELECT * FROM habitaciones WHERE id = ?').get(integer(id));
}

function listRooms(db, floor) {
  return floor
    ? db.prepare('SELECT * FROM habitaciones WHERE piso = ? ORDER BY numero').all(floor)
    : db.prepare('SELECT * FROM habitaciones ORDER BY piso, numero').all();
}

function availableRooms(db) {
  return db.prepare(`
    SELECT h.id, h.numero, h.piso, h.tipo
    FROM habitaciones h
    WHERE h.en_mantenimiento IS NOT 1 AND h.numero NOT IN (?, ?)
      AND NOT EXISTS (SELECT 1 FROM clientes c WHERE c.habitacion_id = h.id AND c.activo = 1)
    ORDER BY h.piso, h.numero
  `).all(...specialRooms);
}

function activeGuests(db, roomId) {
  return db.prepare('SELECT * FROM clientes WHERE habitacion_id = ? AND activo = 1 ORDER BY id').all(roomId);
}

function activeCount(db, roomId) {
  return db.prepare('SELECT COUNT(*) AS total FROM clientes WHERE habitacion_id = ? AND activo = 1').get(roomId).total;
}

function syncAvailability(db, roomId) {
  db.prepare(`
    UPDATE habitaciones
    SET disponible = CASE
      WHEN en_mantenimiento OR EXISTS (SELECT 1 FROM clientes WHERE habitacion_id = ? AND activo = 1)
      THEN 0 ELSE 1 END
    WHERE id = ?
  `).run(roomId, roomId);
}

function verifyAssignment(db, room, people = 1, { vacant = false } = {}) {
  if (room.en_mantenimiento) throw new ApiError('Habitación en mantenimiento');
  if (specialRooms.has(room.numero)) throw new ApiError('Habitación especial, no disponible');
  const occupied = activeCount(db, room.id);
  if (vacant && occupied) throw new ApiError('La habitación ya está ocupada. Elegí otra habitación.', 409);
  if (occupied + people > room.capacidad) {
    throw new ApiError(`Habitación llena (máx ${room.capacidad} huéspedes)`);
  }
}

function updateRoom(db, roomId, data) {
  const room = getOrMissing(roomById(db, roomId));
  if (Object.hasOwn(data, 'capacidad')) {
    const capacity = integer(typeof data.capacidad === 'number' ? Math.trunc(data.capacidad) : data.capacidad);
    if (capacity === null) throw new ApiError('La capacidad debe ser un número entero');
    if (capacity < 1) throw new ApiError('La capacidad debe ser al menos 1');
    if (capacity < activeCount(db, roomId)) {
      throw new ApiError('La capacidad es menor a la cantidad de huéspedes activos');
    }
    room.capacidad = capacity;
  }
  if (Object.hasOwn(data, 'numero')) {
    const number = integer(typeof data.numero === 'number' ? Math.trunc(data.numero) : data.numero);
    if (number === null) throw new ApiError('El número de habitación debe ser un entero');
    if (db.prepare('SELECT 1 FROM habitaciones WHERE numero = ? AND id != ?').get(number, roomId)) {
      throw new ApiError(`Ya existe la habitación ${number}`);
    }
    room.numero = number;
  }
  if (Object.hasOwn(data, 'tipo')) {
    if (typeof data.tipo !== 'string') throw new ApiError('El tipo de habitación debe ser un texto');
    room.tipo = data.tipo;
  }
  if (Object.hasOwn(data, 'en_mantenimiento')) {
    const maintenance = data.en_mantenimiento;
    if (maintenance !== null && typeof maintenance !== 'boolean' && maintenance !== 0 && maintenance !== 1) {
      throw new ApiError('El estado de mantenimiento debe ser verdadero o falso');
    }
    room.en_mantenimiento = maintenance === null ? null : Number(maintenance);
  }
  db.prepare(`
    UPDATE habitaciones SET numero = ?, capacidad = ?, tipo = ?, en_mantenimiento = ? WHERE id = ?
  `).run(room.numero, room.capacidad, room.tipo, room.en_mantenimiento, roomId);
  if (Object.hasOwn(data, 'en_mantenimiento')) syncAvailability(db, roomId);
  return roomById(db, roomId);
}

module.exports = { activeGuests, availableRooms, listRooms, roomById, syncAvailability, updateRoom, verifyAssignment };
