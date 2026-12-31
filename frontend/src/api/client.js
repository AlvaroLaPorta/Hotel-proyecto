let demoRequestLoader;

async function requestDemo(path, options) {
  demoRequestLoader ??= import('../demo/router').then((module) => module.demoRequest);
  const demoRequest = await demoRequestLoader;
  return demoRequest(path, options);
}

export async function request(path, { method = 'GET', body, signal } = {}) {
  if (import.meta.env.VITE_DEMO_MODE === 'true') {
    return requestDemo(path, { method, body, signal });
  }

  const response = await fetch(`/api${path}`, {
    method,
    signal,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error || (response.status === 404
      ? 'El registro no existe.'
      : `El servidor respondió con un error (${response.status}).`));
    error.status = response.status;
    throw error;
  }
  if (data === null) throw new Error('El servidor devolvió una respuesta inesperada.');
  return data;
}

function occupancy(guests) {
  return { huespedes: guests.map(({ id, habitacion_id, version }) => ({ id, habitacion_id, version })) };
}

export const api = {
  saveCompany: (id, nombre) => request(id ? `/empresas/${id}` : '/empresas', {
    method: id ? 'PUT' : 'POST', body: { nombre },
  }),
  findGuest: (dni, signal) => request(`/clientes/buscar-dni/${encodeURIComponent(dni)}`, { signal }),
  searchGuestsByDni: (dni, signal) => request(`/clientes?${new URLSearchParams({ dni, per_page: 6, incluir_archivados: 1 })}`, { signal }),
  saveGuest: (id, body) => request(id ? `/clientes/${id}` : '/clientes?solo_nuevo=1', {
    method: id ? 'PUT' : 'POST', body,
  }),
  archiveGuest: ({ id, version }) => request(`/clientes/${id}`, { method: 'DELETE', body: { version } }),
  saveRoom: (id, body) => request(`/habitaciones/${id}`, { method: 'PUT', body }),
  completeCleaning: (id, cleaningId) => request(`/habitaciones/${id}/limpieza`, {
    method: 'PUT', body: { limpieza_pendiente_id: cleaningId },
  }),
  checkIn: (id, body) => request('/checkin', { method: 'POST', body: { ...body, habitacion_id: id } }),
  checkInGroup: (body) => request('/checkin-grupal', { method: 'POST', body }),
  checkOutGuest: (id, roomId, expectedEnd, version) => request(`/checkout-guest/${id}`, {
    method: 'POST', body: { habitacion_id: roomId, version, hasta_actual: expectedEnd },
  }),
  extendStay: (id, body) => request(`/estadias/${id}/ampliar`, { method: 'POST', body }),
  checkOutRoom: (id, guests) => request(`/checkout/${id}`, {
    method: 'POST', body: occupancy(guests),
  }),
  checkOutAll: (guests) => request('/reset-all', { method: 'POST', body: occupancy(guests) }),
  saveContractPeriod: (id, body) => request(id ? `/calendario-contratos/${id}` : '/calendario-contratos', {
    method: id ? 'PUT' : 'POST', body,
  }),
  deleteContractPeriod: (id) => request(`/calendario-contratos/${id}`, { method: 'DELETE' }),
  createBackup: () => request('/respaldo', { method: 'POST' }),
};
