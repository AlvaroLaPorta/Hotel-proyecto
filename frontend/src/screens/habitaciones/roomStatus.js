export const specialRooms = { 2: 'Almacén', 4: 'Sala de Termotanque' };
export const statusLabels = {
  available: 'Disponible',
  occupied: 'Ocupada',
  cleaning: 'Pendiente de limpieza',
  maintenance: 'Mantenimiento',
  special: 'Uso interno',
};

export function roomStatus(room) {
  if (specialRooms[room.numero]) return 'special';
  if (room.en_mantenimiento) return 'maintenance';
  if (room.limpieza_pendiente_id) return 'cleaning';
  return room.cantidad_huespedes ? 'occupied' : 'available';
}

export function roomNumber(room) {
  return String(room.numero).padStart(2, '0');
}

export function roomName(room) {
  return `Habitación ${roomNumber(room)}`;
}
