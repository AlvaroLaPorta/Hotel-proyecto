import { localDateISO } from '../../utils/dates.js';
import { roomName, roomNumber, roomStatus } from '../habitaciones/roomStatus.js';

function percentage(part, total) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

function validGuestCount(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function validCapacity(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function validFloor(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function formatRoomList(rooms) {
  if (rooms.length <= 4) return rooms.map(roomName).join(', ');
  const preview = rooms.slice(0, 3).map(roomNumber).join(', ');
  return `Habitaciones ${preview} y ${rooms.length - 3} más`;
}

export function computeShiftMetrics(rooms = [], departures = null, { today = localDateISO(), departuresState = 'ready', arrivals } = {}) {
  const counts = { available: 0, occupied: 0, cleaning: 0, maintenance: 0 };
  const assignable = [];
  const cleaningRooms = [];
  const occupiedInMaintenance = [];
  const floorMap = new Map();
  let internalRooms = 0;
  let maintenanceVacant = 0;
  let occupiedBeds = 0;
  let totalCapacity = 0;
  let availableBeds = 0;
  let hasCapacityData = false;

  for (const room of rooms) {
    const status = roomStatus(room);
    if (status === 'special') {
      internalRooms += 1;
      if (validFloor(room.piso)) {
        if (!floorMap.has(room.piso)) floorMap.set(room.piso, []);
        floorMap.get(room.piso).push({ room, status });
      }
      continue;
    }

    const guests = validGuestCount(room.cantidad_huespedes);
    assignable.push(room);
    if (status in counts) counts[status] += 1;
    if (status === 'cleaning') cleaningRooms.push(room);
    if (status === 'maintenance') {
      if (guests > 0) {
        counts.occupied += 1;
        occupiedInMaintenance.push(room);
      } else {
        maintenanceVacant += 1;
      }
    }

    occupiedBeds += guests;
    if (validCapacity(room.capacidad)) {
      totalCapacity += room.capacidad;
      if (status === 'available' || status === 'occupied') {
        availableBeds += Math.max(0, room.capacidad - guests);
      }
    }

    if (validFloor(room.piso)) {
      if (!floorMap.has(room.piso)) floorMap.set(room.piso, []);
      floorMap.get(room.piso).push({ room, status });
    }
  }

  hasCapacityData = assignable.length > 0 && assignable.every((room) => validCapacity(room.capacidad));
  const assignableRooms = assignable.length;
  const occupancyRate = percentage(counts.occupied, assignableRooms);
  const bedOccupancyRate = hasCapacityData ? percentage(occupiedBeds, totalCapacity) : null;

  const floors = [...floorMap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([floor, entries]) => {
      let floorAssignable = 0;
      let floorInternal = 0;
      let occupied = 0;
      let available = 0;
      let cleaning = 0;
      let maintenance = 0;
      let floorOccupiedBeds = 0;
      let floorCapacity = 0;
      let floorAvailableBeds = 0;
      let floorHasCapacity = true;

      for (const { room, status } of entries) {
        if (status === 'special') {
          floorInternal += 1;
          continue;
        }
        const guests = validGuestCount(room.cantidad_huespedes);
        floorAssignable += 1;
        if (status === 'occupied') occupied += 1;
        else if (status === 'available') available += 1;
        else if (status === 'cleaning') cleaning += 1;
        else if (status === 'maintenance') {
          maintenance += 1;
          if (guests > 0) occupied += 1;
        }
        floorOccupiedBeds += guests;
        if (validCapacity(room.capacidad)) {
          floorCapacity += room.capacidad;
          if (status === 'available' || status === 'occupied') {
            floorAvailableBeds += Math.max(0, room.capacidad - guests);
          }
        } else {
          floorHasCapacity = false;
        }
      }

      return {
        floor,
        assignable: floorAssignable,
        internal: floorInternal,
        occupied,
        available,
        cleaning,
        maintenance,
        occupancyRate: percentage(occupied, floorAssignable),
        occupiedBeds: floorOccupiedBeds,
        totalCapacity: floorHasCapacity ? floorCapacity : 0,
        availableBeds: floorHasCapacity ? floorAvailableBeds : 0,
        hasCapacityData: floorAssignable > 0 && floorHasCapacity,
      };
    });

  const safeDepartures = Array.isArray(departures) ? departures : [];
  const pendingToday = safeDepartures.filter((item) => !item.registrada && item.fecha === today);
  const registeredToday = safeDepartures.filter((item) => item.registrada && item.fecha_registro === today);

  const alerts = [];

  if (occupiedInMaintenance.length > 0) {
    const firstFloor = validFloor(occupiedInMaintenance[0].piso) ? occupiedInMaintenance[0].piso : undefined;
    alerts.push({
      id: 'occupied-maintenance',
      severity: 'danger',
      title: occupiedInMaintenance.length === 1
        ? '1 habitación ocupada en mantenimiento'
        : `${occupiedInMaintenance.length} habitaciones ocupadas en mantenimiento`,
      detail: `${formatRoomList(occupiedInMaintenance)}. Revisá traslado o estado de mantenimiento.`,
      actionType: 'rooms',
      actionLabel: 'Revisar en plano',
      highlightedStatus: 'maintenance',
      floor: firstFloor,
    });
  }

  if (pendingToday.length > 0) {
    const uniqueRooms = [...new Set(pendingToday.map((item) => item.habitacion_numero).filter(Number.isSafeInteger))]
      .sort((a, b) => a - b)
      .map((numero) => ({ numero }));
    alerts.push({
      id: 'departures-today',
      severity: 'info',
      title: pendingToday.length === 1
        ? '1 salida pendiente hoy'
        : `${pendingToday.length} salidas pendientes hoy`,
      detail: uniqueRooms.length > 0
        ? `${formatRoomList(uniqueRooms)}.`
        : 'Confirmá la salida o ampliá la estadía desde la agenda.',
      actionType: 'agenda',
      actionLabel: 'Ir a agenda',
    });
  }

  if (arrivals?.review?.length) {
    const count = arrivals.review.length;
    alerts.push({
      id: 'arrivals-today',
      severity: 'warning',
      title: count === 1 ? 'Llegadas · 1 habitación por revisar' : `Llegadas · ${count} habitaciones por revisar`,
      detail: count === 1 ? `${roomName(arrivals.review[0])}.`
        : `Habitaciones ${arrivals.review.slice(0, 4).map(roomNumber).join(', ')}${count > 4 ? ` y ${count - 4} más` : ''}.`,
      actionType: 'arrivals',
      actionLabel: 'Ver llegadas',
    });
  } else if (arrivals?.state === 'error' || arrivals?.state === 'stale') {
    alerts.push({
      id: 'arrivals-unavailable',
      severity: 'warning',
      title: 'Llegadas de hoy sin confirmar',
      detail: 'Revisá los contratos y el estado de las habitaciones.',
      actionType: 'arrivals',
      actionLabel: 'Ver llegadas',
    });
  }

  if (cleaningRooms.length > 0) {
    const firstFloor = validFloor(cleaningRooms[0].piso) ? cleaningRooms[0].piso : undefined;
    alerts.push({
      id: 'cleaning-pending',
      severity: 'cleaning',
      title: cleaningRooms.length === 1
        ? '1 habitación pendiente de limpieza'
        : `${cleaningRooms.length} habitaciones pendientes de limpieza`,
      detail: `${formatRoomList(cleaningRooms)}.`,
      actionType: 'rooms',
      actionLabel: 'Marcar en plano',
      highlightedStatus: 'cleaning',
      floor: firstFloor,
    });
  }

  if (assignableRooms > 0 && counts.available === 0) {
    alerts.push({
      id: 'no-available-rooms',
      severity: 'warning',
      title: 'Sin habitaciones libres para asignar',
      detail: cleaningRooms.length > 0
        ? (cleaningRooms.length === 1
          ? 'Hay 1 habitación pendiente de limpieza que se puede liberar.'
          : `Hay ${cleaningRooms.length} habitaciones pendientes de limpieza que se pueden liberar.`)
        : 'Todas las habitaciones asignables están ocupadas o en mantenimiento.',
      actionType: 'rooms',
      actionLabel: 'Ver plano',
      highlightedStatus: cleaningRooms.length > 0 ? 'cleaning' : 'occupied',
      floor: cleaningRooms.length > 0 && validFloor(cleaningRooms[0].piso) ? cleaningRooms[0].piso : undefined,
    });
  }

  if (departuresState === 'error') {
    alerts.push({
      id: 'departures-unavailable',
      severity: 'warning',
      title: 'Salidas de hoy sin confirmar',
      detail: 'No se pudo consultar la agenda de salidas. Reintentá desde el panel de salidas.',
      actionType: 'agenda',
      actionLabel: 'Ver agenda',
    });
  } else if (departuresState === 'stale') {
    alerts.push({
      id: 'departures-stale',
      severity: 'warning',
      title: 'Salidas de hoy con datos anteriores',
      detail: 'Falló la última actualización de salidas. Comprobá la agenda antes de confirmar cambios.',
      actionType: 'agenda',
      actionLabel: 'Ver agenda',
    });
  }

  const blockedBeds = hasCapacityData ? Math.max(0, totalCapacity - occupiedBeds - availableBeds) : 0;

  return {
    assignableRooms,
    internalRooms,
    counts,
    occupiedInMaintenance,
    occupancyRate,
    segments: [
      { key: 'occupied', label: 'Ocupadas', count: counts.occupied },
      { key: 'cleaning', label: 'Limpieza', count: counts.cleaning },
      { key: 'maintenance', label: 'Mantenimiento', count: maintenanceVacant },
      { key: 'available', label: 'Libres', count: counts.available },
    ],
    hasCapacityData,
    occupiedBeds,
    totalCapacity: hasCapacityData ? totalCapacity : 0,
    availableBeds: hasCapacityData ? availableBeds : 0,
    blockedBeds,
    bedOccupancyRate,
    floors,
    todayDepartures: {
      state: departuresState,
      pendingCount: pendingToday.length,
      registeredCount: registeredToday.length,
    },
    alerts,
  };
}
