const dateTime = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function localDateISO(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDate(value) {
  return value ? value.split('-').reverse().join('/') : '—';
}

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(value);
}

export function formatDateTime(value) {
  if (typeof value === 'string' && value[10] === 'T' && isCalendarDate(value.slice(0, 10))
    && /(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    value = new Date(value);
  }
  return value instanceof Date && Number.isFinite(value.getTime()) ? dateTime.format(value) : '';
}
