const guestQuery = `
  SELECT c.*, h.numero AS habitacion_numero, i.id AS reserva_id, i.titular, i.dni_titular
  FROM clientes c
  LEFT JOIN habitaciones h ON h.id = c.habitacion_id
  LEFT JOIN ingresos i ON i.id = c.ingreso_id
`;

const stayQuery = `
  SELECT e.*, i.id AS reserva_id, i.titular, i.dni_titular
  FROM estadias e
  LEFT JOIN ingresos i ON i.id = e.ingreso_id
`;

function serializeBooking(row) {
  return row.reserva_id === null ? null : {
    id: row.reserva_id, titular: row.titular, dni_titular: row.dni_titular,
  };
}

function serializeTimestamp(value) {
  return value ? value.replace(' ', 'T').replace(/\.0{1,6}$/, '') : '';
}

function serializeGuest(row) {
  return {
    id: row.id,
    dni: row.dni || '',
    nombre: row.nombre,
    apellido: row.apellido,
    telefono: row.telefono || '',
    empresa: row.empresa || '',
    hospedaje_desde: row.hospedaje_desde || '',
    hospedaje_hasta: row.hospedaje_hasta || '',
    habitacion_id: row.habitacion_id,
    habitacion_numero: row.habitacion_numero,
    activo: row.activo === null ? null : Boolean(row.activo),
    ingreso: serializeBooking(row),
    created_at: serializeTimestamp(row.created_at),
  };
}

function serializeStay(row) {
  return {
    id: row.id,
    cliente_id: row.cliente_id,
    habitacion_numero: row.habitacion_numero,
    desde: row.desde || '',
    hasta: row.hasta || '',
    salida_real: serializeTimestamp(row.salida_real),
    ingreso: serializeBooking(row),
    created_at: serializeTimestamp(row.created_at),
  };
}

function guestById(db, id) {
  return db.prepare(`${guestQuery} WHERE c.id = ?`).get(id);
}

function serializeRoom(db, room) {
  const active = db.prepare(`${guestQuery} WHERE c.habitacion_id = ? AND c.activo = 1 ORDER BY c.id`)
    .all(room.id).map(serializeGuest);
  return {
    id: room.id,
    numero: room.numero,
    piso: room.piso,
    tipo: room.tipo,
    capacidad: room.capacidad,
    disponible: !room.en_mantenimiento && active.length === 0,
    en_mantenimiento: room.en_mantenimiento === null ? null : Boolean(room.en_mantenimiento),
    clientes_activos: active,
    cantidad_huespedes: active.length,
  };
}

module.exports = { guestQuery, guestById, stayQuery, serializeGuest, serializeRoom, serializeStay };
