export const specialRooms = { 2: 'Almacén', 4: 'Sala de Termotanque' };
export const statusLabels = {
  available: 'Disponible',
  occupied: 'Ocupada',
  maintenance: 'Mantenimiento',
  special: 'Uso interno',
};

export function roomStatus(room) {
  if (specialRooms[room.numero]) return 'special';
  if (room.en_mantenimiento) return 'maintenance';
  return room.cantidad_huespedes ? 'occupied' : 'available';
}

export function roomNumber(room) {
  return String(room.numero).padStart(2, '0');
}

export function roomName(room) {
  return `Habitación ${roomNumber(room)}`;
}
