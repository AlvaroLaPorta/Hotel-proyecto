import { DEMO_STORAGE_KEY, DemoApiError, createDemoStore } from './store.js';

let singletonStore = null;

export function getDemoStore() {
  if (!singletonStore) {
    const storage = typeof window !== 'undefined' ? window.localStorage : null;
    singletonStore = createDemoStore({ storage, storageKey: DEMO_STORAGE_KEY });
  }
  return singletonStore;
}

export function resetDemoData() {
  return getDemoStore().reset();
}

export function prepareConflictScenario() {
  return getDemoStore().prepareConflictScenario();
}

function parseRouteId(raw) {
  if (!/^\d+$/.test(raw)) throw new DemoApiError('Registro no encontrado', 404);
  const id = Number(raw);
  if (!Number.isSafeInteger(id)) throw new DemoApiError('Registro no encontrado', 404);
  return id;
}

function requireObjectBody(body, message) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new DemoApiError(message);
  }
  return body;
}

export function dispatchDemoRequest(store, path, { method = 'GET', body, signal } = {}) {
  if (signal?.aborted) {
    throw new DOMException('La solicitud fue cancelada.', 'AbortError');
  }
  const verb = method.toUpperCase();
  const url = new URL(path, 'http://demo.local');
  const pathname = url.pathname;
  const query = url.searchParams;

  if (verb === 'GET' && pathname === '/health') {
    return { ok: true, demo: true };
  }

  if (verb === 'POST' && pathname === '/respaldo') {
    return store.createBackup();
  }

  if (verb === 'GET' && pathname === '/habitaciones') {
    return store.listRooms(query.get('piso'));
  }
  if (verb === 'GET' && pathname === '/habitaciones/disponibles') {
    return store.availableRooms();
  }
  let match = pathname.match(/^\/habitaciones\/([^/]+)$/);
  if (verb === 'PUT' && match) {
    return store.updateRoom(parseRouteId(match[1]), requireObjectBody(body, 'Revisá los datos de la habitación'));
  }
  match = pathname.match(/^\/habitaciones\/([^/]+)\/limpieza$/);
  if (verb === 'PUT' && match) {
    const data = requireObjectBody(body, 'Revisá la limpieza pendiente.');
    return store.completeCleaning(parseRouteId(match[1]), data.limpieza_pendiente_id);
  }

  if (verb === 'GET' && pathname === '/clientes') {
    const page = Math.max(1, Number.parseInt(query.get('page') ?? '1', 10) || 1);
    const rawPerPage = query.get('per_page');
    const perPage = rawPerPage === null || rawPerPage === '' ? 10 : Number(rawPerPage);
    if (!Number.isSafeInteger(perPage)) throw new DemoApiError('La cantidad por página debe estar entre 1 y 200');
    const filterKeys = ['nombre', 'empresa', 'empresa_id', 'telefono', 'dni', 'dni_exacto', 'archivados', 'incluir_archivados'];
    const filters = Object.fromEntries(filterKeys.map((key) => [key, (query.get(key) ?? '').trim()]));
    return store.listGuests(filters, page, perPage);
  }
  match = pathname.match(/^\/clientes\/buscar-dni\/(.+)$/);
  if (verb === 'GET' && match) {
    return store.findGuest(decodeURIComponent(match[1]));
  }
  if (verb === 'GET' && pathname === '/clientes/dni-duplicados') {
    return store.duplicateDniGroups();
  }
  if (verb === 'POST' && pathname === '/clientes') {
    const data = requireObjectBody(body, 'Revisá los datos del cliente');
    return store.saveGuest(data, query.get('solo_nuevo') === '1').guest;
  }
  match = pathname.match(/^\/clientes\/([^/]+)$/);
  if (verb === 'PUT' && match) {
    return store.updateGuest(parseRouteId(match[1]), requireObjectBody(body, 'Revisá los datos del cliente'));
  }
  if (verb === 'DELETE' && match) {
    const data = requireObjectBody(body, 'Revisá la ficha del cliente');
    return store.archiveGuest(parseRouteId(match[1]), data.version);
  }
  match = pathname.match(/^\/clientes\/([^/]+)\/historial$/);
  if (verb === 'GET' && match) {
    return store.history(parseRouteId(match[1]));
  }

  if (verb === 'POST' && pathname === '/checkin') {
    return store.checkin(requireObjectBody(body, 'Revisá los datos del check-in'));
  }
  if (verb === 'POST' && pathname === '/checkin-grupal') {
    return store.checkinGroup(requireObjectBody(body, 'Ingresá los datos del check-in'));
  }
  match = pathname.match(/^\/checkout\/([^/]+)$/);
  if (verb === 'POST' && match) {
    const data = requireObjectBody(body, 'Revisá los datos del check-out');
    return store.checkoutRoom(parseRouteId(match[1]), data.huespedes);
  }
  match = pathname.match(/^\/checkout-guest\/([^/]+)$/);
  if (verb === 'POST' && match) {
    const data = requireObjectBody(body, 'Revisá los datos del check-out');
    return store.checkoutGuest(parseRouteId(match[1]), data);
  }
  if (verb === 'POST' && pathname === '/reset-all') {
    const data = requireObjectBody(body, 'Revisá el cierre masivo');
    return store.checkoutAll(data.huespedes);
  }
  if (verb === 'GET' && pathname === '/proximas-salidas') {
    return store.upcomingDepartures();
  }
  match = pathname.match(/^\/estadias\/([^/]+)\/ampliar$/);
  if (verb === 'POST' && match) {
    return store.extendStay(parseRouteId(match[1]), requireObjectBody(body, 'Revisá los datos de la extensión.'));
  }

  if (verb === 'GET' && pathname === '/empresas') {
    return store.listCompanies();
  }
  if (verb === 'POST' && pathname === '/empresas') {
    return store.saveCompany(null, requireObjectBody(body, 'Revisá los datos de la empresa.'));
  }
  match = pathname.match(/^\/empresas\/([^/]+)$/);
  if (verb === 'PUT' && match) {
    return store.saveCompany(parseRouteId(match[1]), requireObjectBody(body, 'Revisá los datos de la empresa.'));
  }

  if (verb === 'GET' && pathname === '/calendario-contratos') {
    return store.contractPeriods(query.get('desde'), query.get('hasta'));
  }
  if (verb === 'POST' && pathname === '/calendario-contratos') {
    return store.savePeriod(null, requireObjectBody(body, 'Revisá los datos del período.'));
  }
  match = pathname.match(/^\/calendario-contratos\/([^/]+)$/);
  if (verb === 'PUT' && match) {
    return store.savePeriod(parseRouteId(match[1]), requireObjectBody(body, 'Revisá los datos del período.'));
  }
  if (verb === 'DELETE' && match) {
    return store.deletePeriod(parseRouteId(match[1]));
  }

  throw new DemoApiError('El registro no existe.', 404);
}

export async function demoRequest(path, options = {}) {
  return dispatchDemoRequest(getDemoStore(), path, options);
}
