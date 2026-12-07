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
  findGuest: (dni, signal) => request(`/clientes/buscar-dni/${encodeURIComponent(dni)}`, { signal }),
  saveGuest: (id, body) => request(id ? `/clientes/${id}` : '/clientes', {
    method: id ? 'PUT' : 'POST', body,
  }),
  deleteGuest: (id) => request(`/clientes/${id}`, { method: 'DELETE' }),
  saveRoom: (id, body) => request(`/habitaciones/${id}`, { method: 'PUT', body }),
  checkIn: (id, body) => request('/checkin', { method: 'POST', body: { ...body, habitacion_id: id } }),
  checkOutGuest: (id) => request(`/checkout-guest/${id}`, { method: 'POST' }),
  checkOutRoom: (id) => request(`/checkout/${id}`, { method: 'POST' }),
  checkOutAll: () => request('/reset-all', { method: 'POST' }),
};
