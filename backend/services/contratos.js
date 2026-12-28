const { ApiError, localDate, parseDate } = require('./common');
const { selectedCompany } = require('./empresas');
const { activeGuests, isSpecialRoom, listRooms } = require('./habitaciones');

function overlappingPeriods(db, roomId, start, end, exceptId = null) {
  return db.prepare(`
    SELECT p.id, p.empresa, p.empresa_id, p.desde, p.hasta
    FROM habitaciones_contrato hc JOIN periodos_contrato p ON p.id = hc.periodo_id
    WHERE hc.habitacion_id = ? AND p.id IS NOT ? AND p.desde < COALESCE(?, '9999-12-31') AND p.hasta > ?
    ORDER BY p.desde, p.id
  `).all(roomId, exceptId, end, start);
}

function verifyReservationCompanies(periods, guests) {
  for (const guest of guests) {
    const conflict = periods.find((period) => period.empresa_id === null || period.empresa_id !== guest.empresa_id);
    if (conflict) {
      throw new ApiError(`La habitación está reservada para ${conflict.empresa}. La empresa de ${guest.nombre} ${guest.apellido} debe coincidir para esas fechas. Elegí otra habitación o revisá las fechas.`, 409);
    }
  }
}

function verifyStayReservation(db, roomId, endValue, guests) {
  const now = new Date();
  const today = localDate(now);
  const end = parseDate(endValue);
  now.setDate(now.getDate() + 1);
  // A check-in assigns the room immediately, even when the planned dates are backdated.
  const limit = end && end <= today ? localDate(now) : end;
  verifyReservationCompanies(overlappingPeriods(db, roomId, today, limit), guests);
}

function contractPeriods(db, startValue, endValue) {
  const start = parseDate(startValue);
  const end = parseDate(endValue);
  if (!start || !end || start > end) throw new ApiError('Elegí un rango de fechas válido.');

  // Include departures on the first day so reception can see same-day turnovers.
  const rows = db.prepare(`
    SELECT p.id, p.empresa, p.empresa_id, p.desde, p.hasta, h.id AS habitacion_id, h.numero
    FROM periodos_contrato p
    JOIN habitaciones_contrato hc ON hc.periodo_id = p.id
    JOIN habitaciones h ON h.id = hc.habitacion_id
    WHERE p.desde <= ? AND p.hasta >= ?
    ORDER BY p.desde, p.empresa COLLATE NOCASE, p.id, h.numero
  `).all(end, start);

  const periods = new Map();
  for (const { id, empresa, empresa_id, desde, hasta, habitacion_id, numero } of rows) {
    if (!periods.has(id)) periods.set(id, { id, empresa, empresa_id, desde, hasta, habitaciones: [] });
    periods.get(id).habitaciones.push({ id: habitacion_id, numero });
  }
  return [...periods.values()];
}

function savePeriod(db, id, data) {
  const company = selectedCompany(db, data);
  const start = parseDate(data.desde);
  const end = parseDate(data.hasta);
  if (!start || !end || start >= end) throw new ApiError('La salida debe ser posterior a la entrada.');

  const roomIds = data.habitaciones_ids;
  if (!Array.isArray(roomIds) || !roomIds.length || !roomIds.every(Number.isSafeInteger)) {
    throw new ApiError('Seleccioná al menos una habitación.');
  }
  const selectedIds = new Set(roomIds);
  const rooms = listRooms(db).filter((room) => selectedIds.has(room.id) && !isSpecialRoom(room));
  if (rooms.length !== selectedIds.size) throw new ApiError('Revisá las habitaciones elegidas.');

  const today = localDate();
  for (const room of rooms) {
    const number = String(room.numero).padStart(2, '0');
    if (end > today && room.en_mantenimiento) {
      throw new ApiError(`La habitación ${number} está en mantenimiento. Quitala de mantenimiento antes de reservarla.`, 409);
    }
    const [conflict] = overlappingPeriods(db, room.id, start, end, id);
    if (conflict) {
      throw new ApiError(`La habitación ${number} ya está comprometida con ${conflict.empresa} en esas fechas.`, 409);
    }
    if (end > today) {
      const occupants = activeGuests(db, room.id);
      const guestConflict = occupants.find((guest) => (guest.hospedaje_hasta === null || guest.hospedaje_hasta > start)
        && guest.empresa_id !== company.id);
      if (guestConflict) {
        const currentCompany = guestConflict.empresa || 'sin empresa';
        throw new ApiError(
          `La habitación ${number} está ocupada por ${guestConflict.nombre} ${guestConflict.apellido} (${currentCompany}) en esas fechas.`,
          409,
        );
      }
    }
  }

  if (id === null) {
    id = db.prepare('INSERT INTO periodos_contrato (empresa, empresa_id, desde, hasta) VALUES (?, ?, ?, ?)')
      .run(company.nombre, company.id, start, end).lastInsertRowid;
  } else {
    const updated = db.prepare('UPDATE periodos_contrato SET empresa = ?, empresa_id = ?, desde = ?, hasta = ? WHERE id = ?')
      .run(company.nombre, company.id, start, end, id);
    if (!updated.changes) throw new ApiError('Registro no encontrado', 404);
    db.prepare('DELETE FROM habitaciones_contrato WHERE periodo_id = ?').run(id);
  }
  const assignRoom = db.prepare('INSERT INTO habitaciones_contrato (periodo_id, habitacion_id) VALUES (?, ?)');
  for (const room of rooms) assignRoom.run(id, room.id);
  return { id, empresa: company.nombre, empresa_id: company.id, desde: start, hasta: end,
    habitaciones: rooms.map(({ id, numero }) => ({ id, numero })) };
}

function deletePeriod(db, id) {
  db.prepare('DELETE FROM habitaciones_contrato WHERE periodo_id = ?').run(id);
  db.prepare('DELETE FROM periodos_contrato WHERE id = ?').run(id);
  return { ok: true };
}

module.exports = { contractPeriods, deletePeriod, overlappingPeriods, savePeriod, verifyReservationCompanies, verifyStayReservation };
