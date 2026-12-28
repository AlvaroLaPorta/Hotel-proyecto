import { formatDate, isCalendarDate } from '../../utils/dates.js';
import { roomName, roomStatus, statusLabels } from './roomStatus.js';

export const operationalFilters = [
  { id: 'departing_today', label: 'Salen hoy' },
  { id: 'arriving_today', label: 'Llegan hoy' },
];

function uniqueStrings(values) {
  const seen = new Set();
  const list = [];
  for (const raw of values) {
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(value);
  }
  return list;
}

export function formatCompanySummary(companies, maxChars = 16) {
  if (!companies.length) return '';
  const first = companies[0];
  const suffix = companies.length > 1 ? ` +${companies.length - 1}` : '';
  const limit = Math.max(4, maxChars - suffix.length);
  const clipped = first.length > limit ? `${first.slice(0, limit - 1).trimEnd()}…` : first;
  return `${clipped}${suffix}`;
}

export function buildRoomSignals(rooms, contractPeriods, today) {
  const validToday = isCalendarDate(today) ? today : '';
  const arrivalsByRoomId = new Map();

  if (validToday && Array.isArray(contractPeriods)) {
    for (const period of contractPeriods) {
      if (!period || period.desde !== validToday || !Array.isArray(period.habitaciones)) continue;
      for (const item of period.habitaciones) {
        if (!Number.isSafeInteger(item?.id)) continue;
        const entry = arrivalsByRoomId.get(item.id) || { companies: [], count: 0 };
        if (typeof period.empresa === 'string' && period.empresa.trim()) {
          entry.companies.push(period.empresa.trim());
        }
        entry.count += 1;
        arrivalsByRoomId.set(item.id, entry);
      }
    }
  }

  const signals = new Map();
  for (const room of rooms) {
    const status = roomStatus(room);
    const guests = Array.isArray(room.clientes_activos) ? room.clientes_activos : [];
    const companies = uniqueStrings(guests.map((guest) => guest?.empresa));
    const departureDates = guests
      .map((guest) => guest?.hospedaje_hasta)
      .filter((value) => isCalendarDate(value))
      .sort();

    const overdueDeparture = Boolean(validToday && departureDates.some((date) => date < validToday));
    const departingToday = Boolean(validToday && departureDates.some((date) => date === validToday));
    const departureAlert = overdueDeparture ? 'overdue' : departingToday ? 'today' : null;
    const nextDeparture = departureDates[0] || '';

    const arrivalEntry = arrivalsByRoomId.get(room.id);
    const arrivalCompanies = arrivalEntry ? uniqueStrings(arrivalEntry.companies) : [];
    const hasArrivalToday = Boolean(arrivalEntry && arrivalEntry.count > 0);

    signals.set(room.id, {
      status,
      companies,
      companyLabel: formatCompanySummary(companies),
      departingToday,
      overdueDeparture,
      departureAlert,
      nextDeparture,
      hasArrivalToday,
      arrivalCompanies,
      arrivalLabel: formatCompanySummary(arrivalCompanies),
    });
  }

  return signals;
}

export function roomMatchesFilter(room, signal, filter) {
  if (!filter) return false;
  if (filter === 'departing_today') return Boolean(signal?.departureAlert);
  if (filter === 'arriving_today') return Boolean(signal?.hasArrivalToday);
  return (signal?.status ?? roomStatus(room)) === filter;
}

export function countRoomsForFilter(rooms, signals, filter) {
  let count = 0;
  for (const room of rooms) {
    if (roomMatchesFilter(room, signals.get(room.id), filter)) count += 1;
  }
  return count;
}

export function formatRoomAriaLabel(room, signal) {
  const status = signal?.status ?? roomStatus(room);
  const detail = room.uso_interno || `${room.cantidad_huespedes}/${room.capacidad} huéspedes`;
  const extras = [];
  if (signal?.companies?.length) extras.push(signal.companies.join(', '));
  if (signal?.departureAlert === 'overdue') extras.push('Salida vencida');
  else if (signal?.departureAlert === 'today') extras.push('Sale hoy');
  else if (signal?.nextDeparture) extras.push(`Salida ${formatDate(signal.nextDeparture)}`);
  if (signal?.hasArrivalToday) {
    extras.push(signal.arrivalCompanies.length ? `Llega hoy: ${signal.arrivalCompanies.join(', ')}` : 'Llega hoy por contrato');
  }
  return [roomName(room), statusLabels[status], detail, ...extras].join(' ');
}
