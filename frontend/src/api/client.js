export async function request(path, { method = 'GET', body, signal } = {}) {
  const response = await fetch(`/api${path}`, {
    method,
    signal,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || (response.status === 404
      ? 'El registro no existe.'
      : `El servidor respondió con un error (${response.status}).`));
  }
  if (data === null) throw new Error('El servidor devolvió una respuesta inesperada.');
  return data;
}

export const api = {
  saveCompany: (id, nombre) => request(id ? `/empresas/${id}` : '/empresas', {
    method: id ? 'PUT' : 'POST', body: { nombre },
  }),
  findGuest: (dni, signal) => request(`/clientes/buscar-dni/${encodeURIComponent(dni)}`, { signal }),
  searchGuestsByDni: (dni, signal) => request(`/clientes?${new URLSearchParams({ dni, per_page: 6 })}`, { signal }),
  saveGuest: (id, body) => request(id ? `/clientes/${id}` : '/clientes?solo_nuevo=1', {
    method: id ? 'PUT' : 'POST', body,
  }),
  deleteGuest: (id) => request(`/clientes/${id}`, { method: 'DELETE' }),
  saveRoom: (id, body) => request(`/habitaciones/${id}`, { method: 'PUT', body }),
  completeCleaning: (id, cleaningId) => request(`/habitaciones/${id}/limpieza`, {
    method: 'PUT', body: { limpieza_pendiente_id: cleaningId },
  }),
  checkIn: (id, body) => request('/checkin', { method: 'POST', body: { ...body, habitacion_id: id } }),
  checkInGroup: (body) => request('/checkin-grupal', { method: 'POST', body }),
  checkOutGuest: (id, roomId, expectedEnd) => request(`/checkout-guest/${id}`, {
    method: 'POST', body: roomId === undefined ? undefined : { habitacion_id: roomId, hasta_actual: expectedEnd },
  }),
  extendStay: (id, body) => request(`/estadias/${id}/ampliar`, { method: 'POST', body }),
  checkOutRoom: (id, guestIds) => request(`/checkout/${id}`, {
    method: 'POST', body: guestIds === undefined ? undefined : { huespedes_ids: guestIds },
  }),
  checkOutAll: () => request('/reset-all', { method: 'POST' }),
  saveContractPeriod: (id, body) => request(id ? `/calendario-contratos/${id}` : '/calendario-contratos', {
    method: id ? 'PUT' : 'POST', body,
  }),
  deleteContractPeriod: (id) => request(`/calendario-contratos/${id}`, { method: 'DELETE' }),
  createBackup: () => request('/respaldo', { method: 'POST' }),
};
