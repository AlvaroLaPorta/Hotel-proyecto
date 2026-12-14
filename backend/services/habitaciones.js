const { ApiError, getOrMissing, integer, localDate } = require('./common');

const specialRooms = new Set([2, 4]);

function isSpecialRoom(room) {
  return specialRooms.has(room.numero);
}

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
    WHERE h.en_mantenimiento IS NOT 1 AND h.limpieza_pendiente_id IS NULL AND h.numero NOT IN (?, ?)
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

function maintenanceBlock(db, roomId, occupied) {
  if (occupied) return 'La habitación tiene huéspedes alojados. Registrá sus salidas antes de activar el mantenimiento.';
  const contract = db.prepare(`
    SELECT p.empresa, strftime('%d/%m/%Y', p.desde) AS desde, strftime('%d/%m/%Y', p.hasta) AS hasta
    FROM habitaciones_contrato hc JOIN periodos_contrato p ON p.id = hc.periodo_id
    WHERE hc.habitacion_id = ? AND p.hasta > ?
    ORDER BY p.desde, p.id
    LIMIT 1
  `).get(roomId, localDate());
  return contract ? `La habitación está reservada por ${contract.empresa} del ${contract.desde} al ${contract.hasta}.` : null;
}

function syncAvailability(db, roomId) {
  db.prepare(`
    UPDATE habitaciones
    SET disponible = CASE
      WHEN en_mantenimiento OR limpieza_pendiente_id IS NOT NULL OR numero IN (?, ?)
        OR EXISTS (SELECT 1 FROM clientes WHERE habitacion_id = habitaciones.id AND activo = 1)
      THEN 0 ELSE 1 END
    WHERE id = ?
  `).run(...specialRooms, roomId);
}

function roomAfterDeparture(db, roomId) {
  db.prepare(`
    UPDATE habitaciones SET limpieza_pendiente_id = lower(hex(randomblob(16)))
    WHERE id = ? AND numero NOT IN (?, ?) AND limpieza_pendiente_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM clientes WHERE habitacion_id = habitaciones.id AND activo = 1)
  `).run(roomId, ...specialRooms);
  syncAvailability(db, roomId);
}

function completeCleaning(db, roomId, expectedCleaningId) {
  const room = getOrMissing(roomById(db, roomId));
  if (typeof expectedCleaningId !== 'string' || !expectedCleaningId) throw new ApiError('Revisá la limpieza pendiente.');
  if (isSpecialRoom(room)) throw new ApiError('Este espacio es de uso interno.');
  if (activeCount(db, roomId)) throw new ApiError('La habitación está ocupada.', 409);
  if (room.limpieza_pendiente_id === null) return room;
  if (room.limpieza_pendiente_id !== expectedCleaningId) {
    throw new ApiError('La limpieza pendiente cambió. Revisá el estado de la habitación.', 409);
  }
  db.prepare('UPDATE habitaciones SET limpieza_pendiente_id = NULL WHERE id = ?').run(roomId);
  syncAvailability(db, roomId);
  return roomById(db, roomId);
}

function verifyAssignment(db, room, people = 1, { vacant = false } = {}) {
  if (room.en_mantenimiento) throw new ApiError('Habitación en mantenimiento');
  if (isSpecialRoom(room)) throw new ApiError('Habitación especial, no disponible');
  if (room.limpieza_pendiente_id !== null) throw new ApiError('La habitación está pendiente de limpieza.', 409);
  const occupied = activeCount(db, room.id);
  if (vacant && occupied) throw new ApiError('La habitación ya está ocupada. Elegí otra habitación.', 409);
  if (occupied + people > room.capacidad) {
    throw new ApiError(`Habitación llena (máx ${room.capacidad} huéspedes)`);
  }
}

function updateRoom(db, roomId, data) {
  const room = getOrMissing(roomById(db, roomId));
  if (Object.hasOwn(data, 'capacidad')) {
    const capacity = integer(data.capacidad);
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
  if (Object.hasOwn(data, 'tipo') && data.tipo !== room.tipo) {
    throw new ApiError('El tamaño dibujado en el plano está fijado para cada habitación.');
  }
  if (Object.hasOwn(data, 'en_mantenimiento')) {
    const maintenance = data.en_mantenimiento;
    if (maintenance !== null && typeof maintenance !== 'boolean' && maintenance !== 0 && maintenance !== 1) {
      throw new ApiError('El estado de mantenimiento debe ser verdadero o falso');
    }
    if (maintenance && !room.en_mantenimiento) {
      const block = maintenanceBlock(db, roomId, activeCount(db, roomId) > 0);
      if (block) throw new ApiError(block, 409);
    }
    room.en_mantenimiento = maintenance === null ? null : Number(maintenance);
  }
  db.prepare(`
    UPDATE habitaciones SET numero = ?, capacidad = ?, en_mantenimiento = ? WHERE id = ?
  `).run(room.numero, room.capacidad, room.en_mantenimiento, roomId);
  syncAvailability(db, roomId);
  return roomById(db, roomId);
}

module.exports = { activeGuests, availableRooms, completeCleaning, isSpecialRoom, listRooms, maintenanceBlock, roomAfterDeparture, roomById, syncAvailability, updateRoom, verifyAssignment };
