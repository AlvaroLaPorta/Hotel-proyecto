import { useResource } from '../../hooks/useResource';
import { isCalendarDate, localDateISO } from '../../utils/dates';

export function calendarDate(value) {
  return new Date(`${value}T12:00:00`);
}

export function moveDay(date, days) {
  const next = calendarDate(date);
  next.setDate(next.getDate() + days);
  return localDateISO(next);
}

function validPeriods(data) {
  return Array.isArray(data) && data.every((period) => Number.isSafeInteger(period?.id)
    && typeof period.empresa === 'string' && isCalendarDate(period.desde) && isCalendarDate(period.hasta)
    && period.desde < period.hasta && Array.isArray(period.habitaciones) && period.habitaciones.length > 0
    && period.habitaciones.every((room) => Number.isSafeInteger(room?.id) && Number.isSafeInteger(room.numero)));
}

// La semana de hoy sigue actualizándose aunque recepción consulte otra fecha.
export function useContractWeek(date, currentWeek) {
  const monday = moveDay(date, -((calendarDate(date).getDay() + 6) % 7));
  const sunday = moveDay(monday, 6);
  const params = new URLSearchParams({ desde: monday, hasta: isCalendarDate(sunday) ? sunday : '9999-12-31' });
  const shared = currentWeek?.monday === monday;
  const periods = useResource(shared ? null : `/calendario-contratos?${params}`, {
    refreshMs: 60_000, timeoutMs: 10_000, validate: validPeriods,
  });
  return shared ? currentWeek : { ...periods, monday };
}
