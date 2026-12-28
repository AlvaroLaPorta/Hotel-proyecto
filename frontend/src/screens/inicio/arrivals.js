import { roomStatus } from '../habitaciones/roomStatus.js';

function arrivalStatus(room, companyId) {
  if (!room || room.uso_interno || room.asignable === false) return 'unknown';
  const status = roomStatus(room);
  if (status === 'maintenance' || status === 'cleaning') return status;

  const guests = room.clientes_activos;
  if (status === 'occupied' || guests?.length) {
    if (!Number.isSafeInteger(companyId) || !Array.isArray(guests)) return 'occupied';
    if (guests.some((guest) => Number.isSafeInteger(guest?.empresa_id) && guest.empresa_id !== companyId)) {
      return 'otherCompany';
    }
    if (guests.length && guests.length === room.cantidad_huespedes
      && guests.every((guest) => guest?.empresa_id === companyId)) return 'sameCompany';
    return 'occupied';
  }

  // Solo informar disponibilidad cuando la ficha confirma que se puede asignar.
  return room.asignable === true && room.disponible === true && room.cantidad_huespedes === 0
    && room.en_mantenimiento === false && room.limpieza_pendiente_id === null
    && Array.isArray(guests) && guests.length === 0 ? 'available' : 'unknown';
}

export function prepareArrivals(periods, rooms, today) {
  const byId = new Map();
  for (const room of rooms) {
    const valid = [1, 2].includes(room.piso) && Array.isArray(room.clientes_activos) && !byId.has(room.id);
    byId.set(room.id, valid ? room : undefined);
  }
  return periods.filter((period) => period.desde === today)
    .flatMap((period) => period.habitaciones.map(({ id, numero }) => {
      const room = byId.get(id);
      return { id, numero: room?.numero ?? numero, empresa: period.empresa, room, status: arrivalStatus(room, period.empresa_id) };
    }))
    .sort((a, b) => Number(a.status === 'available') - Number(b.status === 'available') || a.numero - b.numero);
}
