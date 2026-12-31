import { formatDate, localDateISO } from '../utils/dates.js';
import { DEMO_CONFLICT_SCENARIO, createDemoSeed } from './seed.js';

export const DEMO_STORAGE_KEY = 'hk-demo-state-v1';

export class DemoApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function getOrMissing(record) {
  if (!record) throw new DemoApiError('Registro no encontrado', 404);
  return record;
}

function integer(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^[+-]?\d+$/.test(value.trim()))) {
    return null;
  }
  const result = Number(value);
  return Number.isSafeInteger(result) ? result : null;
}

function normalizeDni(value) {
  if (value == null) return null;
  if (typeof value !== 'string') throw new DemoApiError('El DNI debe ser un texto');
  const cleaned = value.replace(/[.\s-]/gu, '').toUpperCase();
  return cleaned || null;
}

function cleanText(value) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

function normalizeSearch(value) {
  return cleanText(String(value ?? ''))
    .toLocaleLowerCase('es-AR')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

function parseDate(value) {
  if (typeof value !== 'string') return null;
  const iso = /^\d{8}$/.test(value) ? value.replace(/^(.{4})(..)(..)$/, '$1-$2-$3') : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith('0000-')) return null;
  const timestamp = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(timestamp) && new Date(timestamp).toISOString().startsWith(iso) ? iso : null;
}

function validateDates(start, end) {
  if (start && end && end < start) throw new DemoApiError('La fecha "hasta" no puede ser menor a la fecha "desde"');
}

function utcTimestamp(now = new Date()) {
  return now.toISOString().replace('T', ' ').replace('Z', '000');
}

function serializeTimestamp(value) {
  return value ? value.replace(' ', 'T').replace(/\.0{1,6}$/, '') : '';
}

function isoWithZ(value) {
  if (!value) return null;
  const normalized = value.replace(' ', 'T');
  return normalized.endsWith('Z') ? normalized : `${normalized}Z`;
}

function verifyVersion(guest, version) {
  if (version !== guest.version) {
    throw new DemoApiError('La ficha o la estadía cambió. Actualizá los datos y volvé a confirmar.', 409);
  }
}

function deterministicHash(text) {
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let index = 0; index < text.length; index += 1) {
    const ch = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function randomCleaningId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `demo-${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
}

function companyKey(name) {
  return name.toLocaleLowerCase('es-AR');
}

function personName(value) {
  const name = cleanText(value);
  return name === name.toLocaleLowerCase('es-AR')
    ? name.replace(/\p{L}/u, (letter) => letter.toLocaleUpperCase('es-AR'))
    : name;
}

function isValidState(candidate) {
  return Boolean(
    candidate
    && typeof candidate === 'object'
    && candidate.schemaVersion === 1
    && candidate.counters
    && Array.isArray(candidate.habitaciones)
    && Array.isArray(candidate.clientes)
    && Array.isArray(candidate.empresas)
    && Array.isArray(candidate.estadias)
    && Array.isArray(candidate.ingresos)
    && Array.isArray(candidate.periodos_contrato),
  );
}

function offsetDateISO(base, days) {
  const copy = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days, 12, 0, 0);
  return localDateISO(copy);
}

export function createDemoStore({ storage = null, storageKey = 'hk-demo-state-v1', now = () => new Date() } = {}) {
  let lastBackupUrl = null;

  function loadInitial() {
    if (storage) {
      try {
        const raw = storage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (isValidState(parsed)) return parsed;
        }
      } catch {
        // Fallback a semilla nueva si localStorage está bloqueado o corrupto.
      }
    }
    const seeded = createDemoSeed(now());
    persist(seeded);
    return seeded;
  }

  function persist(nextState) {
    if (!storage) return;
    try {
      storage.setItem(storageKey, JSON.stringify(nextState));
    } catch {
      // Modo solo memoria si el navegador restringe localStorage.
    }
  }

  let state = loadInitial();

  function mutate(work) {
    const draft = structuredClone(state);
    const result = work(draft);
    state = draft;
    persist(state);
    return result;
  }

  // --- Helpers internos sobre un estado dado ---
  function isSpecialRoom(room) {
    return room.uso_interno != null;
  }

  function roomById(st, id) {
    const parsed = integer(id);
    if (parsed === null) return undefined;
    return st.habitaciones.find((room) => room.id === parsed);
  }

  function guestById(st, id) {
    return st.clientes.find((guest) => guest.id === id);
  }

  function bookingById(st, id) {
    if (id == null) return null;
    return st.ingresos.find((item) => item.id === id) ?? null;
  }

  function companyById(st, id) {
    return st.empresas.find((item) => item.id === id);
  }

  function companyByKey(st, key) {
    return st.empresas.find((item) => item.clave === key);
  }

  function activeGuests(st, roomId) {
    return st.clientes
      .filter((guest) => guest.habitacion_id === roomId && guest.activo)
      .sort((a, b) => a.id - b.id);
  }

  function bumpVersion(guest) {
    guest.version = (guest.version ?? 1) + 1;
  }

  function serializeBooking(booking) {
    return booking ? { id: booking.id, titular: booking.titular, dni_titular: booking.dni_titular } : null;
  }

  function serializeGuest(st, row) {
    const room = row.habitacion_id ? roomById(st, row.habitacion_id) : null;
    const booking = bookingById(st, row.ingreso_id);
    return {
      id: row.id,
      version: row.version,
      archivado: Boolean(row.archivado),
      dni: row.dni || '',
      nombre: row.nombre,
      apellido: row.apellido,
      telefono: row.telefono || '',
      empresa: row.empresa || '',
      empresa_id: row.empresa_id ?? null,
      hospedaje_desde: row.hospedaje_desde || '',
      hospedaje_hasta: row.hospedaje_hasta || '',
      habitacion_id: row.habitacion_id ?? null,
      habitacion_numero: room?.numero ?? null,
      activo: Boolean(row.activo),
      ingreso: serializeBooking(booking),
      created_at: serializeTimestamp(row.created_at),
    };
  }

  function serializeStay(st, row) {
    const booking = bookingById(st, row.ingreso_id);
    return {
      id: row.id,
      cliente_id: row.cliente_id,
      habitacion_numero: row.habitacion_numero,
      desde: row.desde || '',
      hasta: row.hasta || '',
      salida_real: serializeTimestamp(row.salida_real),
      motivo: row.traslado ? 'traslado' : row.cierre_automatico ? 'vencimiento'
        : row.traslado === 0 && row.cierre_automatico === 0 ? 'salida' : null,
      ingreso: serializeBooking(booking),
      created_at: serializeTimestamp(row.created_at),
    };
  }

  function maintenanceBlock(st, roomId, occupied) {
    if (occupied) {
      return 'La habitación tiene huéspedes alojados. Registrá sus salidas antes de activar el mantenimiento.';
    }
    const today = localDateISO(now());
    const contracts = st.periodos_contrato
      .filter((period) => period.habitaciones_ids.includes(roomId) && period.hasta > today)
      .sort((a, b) => a.desde.localeCompare(b.desde) || a.id - b.id);
    const contract = contracts[0];
    return contract
      ? `La habitación está reservada por ${contract.empresa} del ${formatDate(contract.desde)} al ${formatDate(contract.hasta)}.`
      : null;
  }

  function serializeRoom(st, room) {
    const active = activeGuests(st, room.id).map((guest) => serializeGuest(st, guest));
    const special = isSpecialRoom(room);
    return {
      id: room.id,
      numero: room.numero,
      piso: room.piso,
      tipo: room.tipo,
      capacidad: room.capacidad,
      asignable: !special,
      uso_interno: room.uso_interno ?? null,
      disponible: !room.en_mantenimiento && !room.limpieza_pendiente_id && !special && active.length === 0,
      en_mantenimiento: Boolean(room.en_mantenimiento),
      bloqueo_mantenimiento: !room.en_mantenimiento && !special ? maintenanceBlock(st, room.id, active.length > 0) : null,
      limpieza_pendiente_id: room.limpieza_pendiente_id ?? null,
      clientes_activos: active,
      cantidad_huespedes: active.length,
    };
  }

  function syncAvailability(st, roomId) {
    const room = roomById(st, roomId);
    if (!room) return;
    room.disponible = !room.en_mantenimiento
      && !room.limpieza_pendiente_id
      && !isSpecialRoom(room)
      && activeGuests(st, room.id).length === 0;
  }

  function roomAfterDeparture(st, roomId) {
    const room = roomById(st, roomId);
    if (!room) return;
    if (!isSpecialRoom(room) && !room.limpieza_pendiente_id && activeGuests(st, room.id).length === 0) {
      room.limpieza_pendiente_id = randomCleaningId();
    }
    syncAvailability(st, roomId);
  }

  function recordStay(st, guest, { automatic = false, transfer = false } = {}) {
    if (!guest.habitacion_id) return;
    const room = roomById(st, guest.habitacion_id);
    const timestamp = utcTimestamp(now());
    st.estadias.push({
      id: st.counters.estadias++,
      cliente_id: guest.id,
      habitacion_id: guest.habitacion_id,
      habitacion_numero: room?.numero ?? null,
      desde: guest.hospedaje_desde,
      hasta: guest.hospedaje_hasta,
      salida_real: timestamp,
      cierre_automatico: Number(automatic),
      traslado: Number(transfer),
      ingreso_id: guest.ingreso_id ?? null,
      created_at: timestamp,
    });
  }

  function closeStays(st, guests, { automatic = false } = {}) {
    const rooms = new Set();
    for (const guest of guests) {
      recordStay(st, guest, { automatic });
      if (guest.habitacion_id) rooms.add(guest.habitacion_id);
      guest.activo = false;
      guest.habitacion_id = null;
      guest.ingreso_id = null;
      bumpVersion(guest);
    }
    for (const roomId of rooms) roomAfterDeparture(st, roomId);
    return rooms.size;
  }

  function expireStaysIn(st) {
    const today = localDateISO(now());
    const expired = st.clientes
      .filter((guest) => guest.activo && guest.hospedaje_hasta && guest.hospedaje_hasta < today)
      .sort((a, b) => a.id - b.id);
    if (!expired.length) return false;
    closeStays(st, expired, { automatic: true });
    return true;
  }

  function ensureNotExpired() {
    const today = localDateISO(now());
    const hasExpired = state.clientes.some((guest) => guest.activo && guest.hospedaje_hasta && guest.hospedaje_hasta < today);
    if (!hasExpired) return;
    mutate((draft) => {
      expireStaysIn(draft);
    });
  }

  function overlappingPeriods(st, roomId, start, end, exceptId = null) {
    const effectiveEnd = end ?? '9999-12-31';
    return st.periodos_contrato
      .filter((period) => period.habitaciones_ids.includes(roomId)
        && period.id !== exceptId
        && period.desde < effectiveEnd
        && period.hasta > start)
      .sort((a, b) => a.desde.localeCompare(b.desde) || a.id - b.id)
      .map(({ id, empresa, empresa_id, desde, hasta }) => ({ id, empresa, empresa_id, desde, hasta }));
  }

  function verifyReservationCompanies(periods, guests) {
    for (const guest of guests) {
      const conflict = periods.find((period) => period.empresa_id === null || period.empresa_id !== guest.empresa_id);
      if (conflict) {
        throw new DemoApiError(
          `La habitación está reservada para ${conflict.empresa}. La empresa de ${guest.nombre} ${guest.apellido} debe coincidir para esas fechas. Elegí otra habitación o revisá las fechas.`,
          409,
        );
      }
    }
  }

  function verifyStayReservation(st, roomId, endValue, guests) {
    const current = now();
    const today = localDateISO(current);
    const end = parseDate(endValue);
    const limit = end && end <= today ? offsetDateISO(current, 1) : end;
    verifyReservationCompanies(overlappingPeriods(st, roomId, today, limit), guests);
  }

  function verifyAssignment(st, room, people = 1, { vacant = false } = {}) {
    if (room.en_mantenimiento) throw new DemoApiError('Habitación en mantenimiento');
    if (isSpecialRoom(room)) throw new DemoApiError('Habitación especial, no disponible');
    if (room.limpieza_pendiente_id !== null) throw new DemoApiError('La habitación está pendiente de limpieza.', 409);
    const occupied = activeGuests(st, room.id).length;
    if (vacant && occupied) throw new DemoApiError('La habitación ya está ocupada. Elegí otra habitación.', 409);
    if (occupied + people > room.capacidad) {
      throw new DemoApiError(`Habitación llena (máx ${room.capacidad} huéspedes)`);
    }
  }

  function importCompany(st, rawName) {
    const name = typeof rawName === 'string' ? cleanText(rawName) : '';
    if (!name) return null;
    const key = companyKey(name);
    const existing = companyByKey(st, key);
    if (existing) return existing;
    const company = { id: st.counters.empresas++, nombre: name, clave: key };
    st.empresas.push(company);
    return company;
  }

  function selectedCompany(st, data, { optional = false } = {}) {
    if (Object.hasOwn(data, 'empresa_id')) {
      if (optional && data.empresa_id === null) return null;
      const company = Number.isSafeInteger(data.empresa_id) && companyById(st, data.empresa_id);
      if (!company) throw new DemoApiError('Elegí una empresa registrada.');
      return company;
    }
    const name = typeof data.empresa === 'string' ? cleanText(data.empresa) : '';
    if (name.length > 120) throw new DemoApiError('Ingresá un nombre de empresa de hasta 120 caracteres.');
    if (name) return importCompany(st, name);
    if (optional && (data.empresa == null || typeof data.empresa === 'string')) return null;
    throw new DemoApiError('Elegí una empresa registrada.');
  }

  function contactValues(st, data, previous = {}) {
    const fields = ['nombre', 'apellido', 'telefono'];
    const contact = fields.map((field) => {
      const supplied = Object.hasOwn(data, field);
      const from = supplied ? data : previous;
      const value = Object.hasOwn(from, field) ? from[field] : '';
      if (value !== null && typeof value !== 'string') {
        throw new DemoApiError(`El campo ${field} debe ser un texto`);
      }
      return supplied && field !== 'telefono' && value !== null ? personName(value) : value;
    });
    const companyData = Object.hasOwn(data, 'empresa_id') || Object.hasOwn(data, 'empresa') ? data
      : previous.empresa_id == null ? { empresa: previous.empresa } : previous;
    const company = selectedCompany(st, companyData, { optional: true });
    return [...contact, company?.nombre ?? null, company?.id ?? null];
  }

  function findGuestIn(st, dni) {
    const normalized = normalizeDni(dni);
    if (!normalized) return undefined;
    const matches = st.clientes.filter((guest) => normalizeDni(guest.dni) === normalized);
    if (matches.length > 1) {
      throw new DemoApiError('Hay varios clientes con este DNI. Revisá los registros antes de continuar.', 409);
    }
    return matches[0];
  }

  function assertNoDuplicateActiveDni(st, dni, excludeGuestId = null) {
    const normalized = normalizeDni(dni);
    if (!normalized) return;
    const conflict = st.clientes.find(
      (guest) => guest.activo && guest.id !== excludeGuestId && normalizeDni(guest.dni) === normalized,
    );
    if (conflict) {
      const room = conflict.habitacion_id ? roomById(st, conflict.habitacion_id) : null;
      throw new DemoApiError(
        `Ya existe una estadía activa con el mismo DNI (${conflict.nombre} ${conflict.apellido} en habitación ${room?.numero ?? 'sin número'}).`,
        409,
      );
    }
  }

  function stayDates(data, active, previous = {}, required = false) {
    if (active && Object.hasOwn(data, 'hospedaje_desde')
      && (data.hospedaje_desde == null || data.hospedaje_desde === '')
      && previous.hospedaje_desde) {
      throw new DemoApiError('La fecha de entrada no puede quedar vacía en una estadía activa.');
    }
    function read(field) {
      const value = Object.hasOwn(data, field) ? data[field] : previous[field];
      if (value == null || value === '') return null;
      const date = parseDate(value);
      if (!date) throw new DemoApiError('Ingresá una fecha válida.');
      return date;
    }
    const today = localDateISO(now());
    const start = read('hospedaje_desde') || (active && !required ? today : null);
    const end = read('hospedaje_hasta');
    if (required && (!start || !end)) throw new DemoApiError('Ingresá las fechas de entrada y salida');
    validateDates(start, end);
    if (active && (start > today || (end && end < today))) {
      throw new DemoApiError('La entrada debe ser hoy o anterior y la salida debe ser hoy o posterior.');
    }
    return { start, end };
  }

  function assignmentDates(data, guest, room) {
    const previous = guest?.activo ? guest : {};
    const dates = stayDates(data, Boolean(room), previous);
    if (guest?.activo && guest.habitacion_id !== room?.id) {
      if (!room) throw new DemoApiError('Registrá la salida desde Check-out.', 409);
      if (data.origen_id !== guest.habitacion_id) {
        throw new DemoApiError('Revisá la habitación de origen y confirmá el traslado.', 409);
      }
      dates.start = localDateISO(now());
    }
    return dates;
  }

  function insertGuest(st, dni, contact) {
    const [nombre, apellido, telefono, empresa, empresa_id] = contact;
    const guest = {
      id: st.counters.clientes++,
      version: 1,
      archivado: false,
      dni,
      nombre,
      apellido,
      telefono: telefono || '',
      empresa,
      empresa_id,
      hospedaje_desde: null,
      hospedaje_hasta: null,
      habitacion_id: null,
      ingreso_id: null,
      activo: false,
      created_at: utcTimestamp(now()),
    };
    st.clientes.push(guest);
    return guest;
  }

  function assignGuestIn(st, guest, room) {
    const previousRoom = guest.habitacion_id;
    const wasActive = Boolean(guest.activo);
    const nextRoom = room?.id ?? null;
    const moving = previousRoom !== nextRoom;
    if (room && (moving || !wasActive)) verifyAssignment(st, room);
    if (wasActive && moving) recordStay(st, guest, { transfer: Boolean(room) });

    guest.archivado = false;
    guest.habitacion_id = nextRoom;
    guest.activo = Boolean(room);
    guest.ingreso_id = wasActive && room ? guest.ingreso_id : null;

    if (previousRoom && moving) {
      if (wasActive) roomAfterDeparture(st, previousRoom);
      else syncAvailability(st, previousRoom);
    }
    if (room) room.disponible = false;
  }

  function createGuestIn(st, data, room, { fromPlan = false, requireNew = false } = {}) {
    const dni = normalizeDni(data.dni);
    if (room && !dni) throw new DemoApiError('Ingresá el DNI del huésped para registrar la estadía.');
    const existing = findGuestIn(st, dni);
    if (requireNew && existing) throw new DemoApiError('Ya existe un cliente con ese DNI', 409);
    if (existing) verifyVersion(existing, data.version);
    if ((!existing && data.version != null) || (data.cliente_id != null && data.cliente_id !== existing?.id)) {
      throw new DemoApiError('La ficha cambió. Volvé a buscar el DNI.', 409);
    }
    if (!(fromPlan && existing) && (!data.nombre || !data.apellido)) {
      throw new DemoApiError('Nombre y apellido son obligatorios');
    }

    const { start, end } = assignmentDates(data, existing, room);
    const contact = contactValues(st, data, fromPlan ? existing : undefined);
    if (!contact[0] || !contact[1]) throw new DemoApiError('Nombre y apellido son obligatorios');
    if (room) {
      assertNoDuplicateActiveDni(st, dni, existing?.id ?? null);
      const [nombre, apellido, , , empresa_id] = contact;
      verifyStayReservation(st, room.id, end, [{ nombre, apellido, empresa_id }]);
    }

    const guest = existing ?? insertGuest(st, dni, contact);
    const wasActive = Boolean(existing?.activo);
    const previousRoom = existing?.habitacion_id ?? null;

    if (existing) {
      const [nombre, apellido, telefono, empresa, empresa_id] = contact;
      guest.dni = dni;
      guest.nombre = nombre;
      guest.apellido = apellido;
      guest.telefono = telefono || '';
      guest.empresa = empresa;
      guest.empresa_id = empresa_id;
    }

    // Asignar habitación y fechas manteniendo reglas de traslado y limpieza
    const nextRoom = room?.id ?? null;
    const moving = previousRoom !== nextRoom;
    if (room && (moving || !wasActive)) verifyAssignment(st, room);
    if (wasActive && moving) recordStay(st, guest, { transfer: Boolean(room) });

    guest.archivado = false;
    guest.habitacion_id = nextRoom;
    guest.activo = Boolean(room);
    guest.ingreso_id = wasActive && room ? guest.ingreso_id : null;
    guest.hospedaje_desde = start;
    guest.hospedaje_hasta = end;
    if (existing) bumpVersion(guest);

    if (previousRoom && moving) {
      if (wasActive) roomAfterDeparture(st, previousRoom);
      else syncAvailability(st, previousRoom);
    }
    if (room) room.disponible = false;

    return { guest: serializeGuest(st, guest), created: !existing };
  }

  function verifyOccupancy(guests, expected) {
    if (!Array.isArray(expected)) throw new DemoApiError('Revisá la lista de huéspedes');
    const remaining = new Map(guests.map((guest) => [guest.id, guest]));
    for (const item of expected) {
      const guest = remaining.get(item?.id);
      if (!guest || guest.habitacion_id !== item.habitacion_id || guest.version !== item.version) {
        throw new DemoApiError('Cambió la ocupación. Revisá los huéspedes y volvé a confirmar.', 409);
      }
      remaining.delete(item.id);
    }
    if (remaining.size) {
      throw new DemoApiError('Cambió la ocupación. Revisá los huéspedes y volvé a confirmar.', 409);
    }
  }

  // --- API pública del store ---
  return {
    reset() {
      state = createDemoSeed(now());
      persist(state);
      return state;
    },

    listRooms(rawFloor) {
      ensureNotExpired();
      let floor = null;
      if (rawFloor !== undefined && rawFloor !== '' && rawFloor !== null) {
        floor = integer(rawFloor);
        if (floor !== 1 && floor !== 2) throw new DemoApiError('Elegí un piso válido (1 o 2).');
      }
      return state.habitaciones
        .filter((room) => (floor ? room.piso === floor : true))
        .sort((a, b) => a.piso - b.piso || a.numero - b.numero)
        .map((room) => serializeRoom(state, room));
    },

    availableRooms() {
      ensureNotExpired();
      return state.habitaciones
        .filter((room) => !room.en_mantenimiento && !room.limpieza_pendiente_id && !isSpecialRoom(room)
          && activeGuests(state, room.id).length === 0)
        .sort((a, b) => a.piso - b.piso || a.numero - b.numero)
        .map(({ id, numero, piso, tipo }) => ({ id, numero, piso, tipo }));
    },

    updateRoom(roomId, data) {
      ensureNotExpired();
      return mutate((draft) => {
        const room = getOrMissing(roomById(draft, roomId));
        if (isSpecialRoom(room) && (Object.hasOwn(data, 'capacidad') || Object.hasOwn(data, 'en_mantenimiento'))) {
          throw new DemoApiError('Este espacio es de uso interno.');
        }
        if (Object.hasOwn(data, 'capacidad')) {
          const capacity = integer(data.capacidad);
          if (capacity === null) throw new DemoApiError('La capacidad debe ser un número entero');
          if (capacity < 1 || capacity > 20) throw new DemoApiError('La capacidad debe estar entre 1 y 20 huéspedes');
          if (capacity < activeGuests(draft, room.id).length) {
            throw new DemoApiError('La capacidad es menor a la cantidad de huéspedes activos');
          }
          room.capacidad = capacity;
        }
        if (Object.hasOwn(data, 'numero')) {
          const number = integer(data.numero);
          if (number === null || number < 1) {
            throw new DemoApiError('El número de habitación debe ser un entero mayor o igual a 1');
          }
          if (draft.habitaciones.some((item) => item.numero === number && item.id !== room.id)) {
            throw new DemoApiError(`Ya existe la habitación ${number}`);
          }
          room.numero = number;
        }
        if (Object.hasOwn(data, 'tipo') && data.tipo !== room.tipo) {
          throw new DemoApiError('El tamaño dibujado en el plano está fijado para cada habitación.');
        }
        if (Object.hasOwn(data, 'en_mantenimiento')) {
          const maintenance = data.en_mantenimiento;
          if (typeof maintenance !== 'boolean' && maintenance !== 0 && maintenance !== 1) {
            throw new DemoApiError('El estado de mantenimiento debe ser verdadero o falso');
          }
          if (maintenance && !room.en_mantenimiento) {
            const block = maintenanceBlock(draft, room.id, activeGuests(draft, room.id).length > 0);
            if (block) throw new DemoApiError(block, 409);
          }
          room.en_mantenimiento = Boolean(maintenance);
        }
        syncAvailability(draft, room.id);
        return serializeRoom(draft, room);
      });
    },

    completeCleaning(roomId, expectedCleaningId) {
      ensureNotExpired();
      return mutate((draft) => {
        const room = getOrMissing(roomById(draft, roomId));
        if (typeof expectedCleaningId !== 'string' || !expectedCleaningId) {
          throw new DemoApiError('Revisá la limpieza pendiente.');
        }
        if (isSpecialRoom(room)) throw new DemoApiError('Este espacio es de uso interno.');
        if (activeGuests(draft, room.id).length) throw new DemoApiError('La habitación está ocupada.', 409);
        if (room.limpieza_pendiente_id === null) return serializeRoom(draft, room);
        if (room.limpieza_pendiente_id !== expectedCleaningId) {
          throw new DemoApiError('La limpieza pendiente cambió. Revisá el estado de la habitación.', 409);
        }
        room.limpieza_pendiente_id = null;
        syncAvailability(draft, room.id);
        return serializeRoom(draft, room);
      });
    },

    listCompanies() {
      ensureNotExpired();
      return [...state.empresas]
        .sort((a, b) => a.clave.localeCompare(b.clave, 'es-AR'))
        .map(({ id, nombre }) => ({ id, nombre }));
    },

    saveCompany(id, data) {
      ensureNotExpired();
      return mutate((draft) => {
        const name = typeof data.nombre === 'string' ? cleanText(data.nombre).toLocaleUpperCase('es-AR') : '';
        if (!name || name.length > 120) {
          throw new DemoApiError('Ingresá un nombre de empresa de hasta 120 caracteres.');
        }
        const key = companyKey(name);
        const existing = companyByKey(draft, key);
        if (existing && existing.id !== id) {
          throw new DemoApiError(`La empresa ya está registrada como ${existing.nombre}.`, 409);
        }
        if (id === null) {
          const created = importCompany(draft, name);
          return { id: created.id, nombre: created.nombre };
        }
        const company = getOrMissing(companyById(draft, id));
        company.nombre = name;
        company.clave = key;
        for (const guest of draft.clientes) {
          if (guest.empresa_id === id) {
            guest.empresa = name;
            bumpVersion(guest);
          }
        }
        for (const period of draft.periodos_contrato) {
          if (period.empresa_id === id) period.empresa = name;
        }
        return { id: company.id, nombre: company.nombre };
      });
    },

    listGuests(filters = {}, page = 1, perPage = 10) {
      ensureNotExpired();
      if (perPage < 1 || perPage > 200) {
        throw new DemoApiError('La cantidad por página debe estar entre 1 y 200');
      }
      let results = [...state.clientes];
      if (filters.incluir_archivados !== '1') {
        const wantArchived = filters.archivados === '1';
        results = results.filter((guest) => Boolean(guest.archivado) === wantArchived);
      }
      if (filters.nombre) {
        const needle = normalizeSearch(filters.nombre);
        results = results.filter((guest) => normalizeSearch(`${guest.nombre} ${guest.apellido}`).includes(needle));
      }
      if (filters.dni_exacto) {
        const exact = normalizeDni(filters.dni_exacto);
        results = results.filter((guest) => normalizeDni(guest.dni) === exact);
      }
      if (filters.dni) {
        const needle = (normalizeDni(filters.dni) ?? '').toLowerCase();
        results = needle
          ? results.filter((guest) => (normalizeDni(guest.dni) ?? '').toLowerCase().includes(needle))
          : [];
      }
      if (filters.empresa_id) {
        const companyId = integer(filters.empresa_id);
        if (companyId === null || companyId < 1) throw new DemoApiError('Elegí una empresa registrada.');
        results = results.filter((guest) => guest.empresa_id === companyId);
      } else if (filters.empresa) {
        const needle = normalizeSearch(filters.empresa);
        results = results.filter((guest) => normalizeSearch(guest.empresa).includes(needle));
      }
      if (filters.telefono) {
        results = results.filter((guest) => (guest.telefono || '').includes(filters.telefono));
      }

      results.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '') || b.id - a.id);
      const total = results.length;
      const offset = (page - 1) * perPage;
      const clientes = offset < total
        ? results.slice(offset, offset + perPage).map((guest) => serializeGuest(state, guest))
        : [];
      return { clientes, total, page, pages: Math.ceil(total / perPage) };
    },

    findGuest(dni) {
      ensureNotExpired();
      const guest = findGuestIn(state, dni);
      return guest ? { found: true, cliente: serializeGuest(state, guest) } : { found: false };
    },

    duplicateDniGroups() {
      ensureNotExpired();
      const groups = new Map();
      for (const guest of [...state.clientes].sort((a, b) => a.id - b.id)) {
        const dni = normalizeDni(guest.dni);
        if (!dni) continue;
        if (!groups.has(dni)) groups.set(dni, []);
        groups.get(dni).push({ id: guest.id, dni: guest.dni, nombre: guest.nombre, apellido: guest.apellido });
      }
      return {
        clientes: Array.from(groups, ([dni, clientes]) => ({ dni, clientes })).filter(({ clientes }) => clientes.length > 1),
      };
    },

    saveGuest(data, requireNew = false) {
      ensureNotExpired();
      return mutate((draft) => {
        const room = data.habitacion_id ? roomById(draft, data.habitacion_id) : null;
        if (data.habitacion_id && !room) throw new DemoApiError('Habitación no encontrada');
        return createGuestIn(draft, data, room, { requireNew });
      });
    },

    updateGuest(guestId, data) {
      ensureNotExpired();
      return mutate((draft) => {
        const guest = getOrMissing(guestById(draft, guestId));
        verifyVersion(guest, data.version);
        if (guest.archivado) {
          if (data.archivado !== false) throw new DemoApiError('Restaurá la ficha antes de editarla.', 409);
          guest.archivado = false;
          bumpVersion(guest);
          return serializeGuest(draft, guest);
        }
        const roomSpecified = Object.hasOwn(data, 'habitacion_id');
        const room = roomSpecified && data.habitacion_id ? roomById(draft, data.habitacion_id) : null;
        if (roomSpecified && data.habitacion_id && !room) throw new DemoApiError('Habitación no encontrada');
        const { start, end } = roomSpecified
          ? assignmentDates(data, guest, room)
          : stayDates(data, guest.activo, guest);
        const contact = contactValues(draft, data, guest);
        if (['nombre', 'apellido'].some((field, index) => Object.hasOwn(data, field) && !contact[index])) {
          throw new DemoApiError('Nombre y apellido son obligatorios');
        }
        let dni = guest.dni;
        if (Object.hasOwn(data, 'dni') && data.dni !== (guest.dni ?? '')) {
          dni = normalizeDni(data.dni);
          if (dni && draft.clientes.some((item) => item.id !== guestId && normalizeDni(item.dni) === dni)) {
            throw new DemoApiError('Ya existe un cliente con ese DNI', 409);
          }
        }
        const roomId = roomSpecified ? room?.id : guest.activo && guest.habitacion_id;
        if (roomId) {
          if (!normalizeDni(dni)) throw new DemoApiError('Ingresá el DNI del huésped para registrar la estadía.');
          assertNoDuplicateActiveDni(draft, dni, guestId);
        }
        const [nombre, apellido, telefono, empresa, empresa_id] = contact;
        if (roomId && (!guest.activo || roomId !== guest.habitacion_id || empresa_id !== guest.empresa_id
          || parseDate(end) !== parseDate(guest.hospedaje_hasta))) {
          verifyStayReservation(draft, roomId, end, [{ nombre, apellido, empresa_id }]);
        }
        if (roomSpecified) assignGuestIn(draft, guest, room);
        guest.dni = dni;
        guest.nombre = nombre;
        guest.apellido = apellido;
        guest.telefono = telefono || '';
        guest.empresa = empresa;
        guest.empresa_id = empresa_id;
        guest.hospedaje_desde = start;
        guest.hospedaje_hasta = end;
        bumpVersion(guest);
        return serializeGuest(draft, guest);
      });
    },

    archiveGuest(guestId, version) {
      ensureNotExpired();
      return mutate((draft) => {
        const guest = getOrMissing(guestById(draft, guestId));
        if (guest.activo) throw new DemoApiError('Registrá la salida antes de archivar la ficha.', 409);
        verifyVersion(guest, version);
        guest.archivado = true;
        bumpVersion(guest);
        return { ok: true };
      });
    },

    history(guestId) {
      ensureNotExpired();
      const guest = getOrMissing(guestById(state, guestId));
      const estadias = state.estadias
        .filter((stay) => stay.cliente_id === guestId)
        .sort((a, b) => (b.desde || '').localeCompare(a.desde || '') || b.id - a.id)
        .map((stay) => serializeStay(state, stay));
      return { cliente: serializeGuest(state, guest), estadias, total_estadias: estadias.length };
    },

    checkin(data) {
      ensureNotExpired();
      return mutate((draft) => {
        const room = getOrMissing(roomById(draft, data.habitacion_id));
        createGuestIn(draft, data, room, { fromPlan: true });
        return serializeRoom(draft, room);
      });
    },

    checkinGroup(data) {
      ensureNotExpired();
      return mutate((draft) => {
        const { start, end } = stayDates(data, true, {}, true);
        const { huespedes: companions, titular_se_hospeda: holderStays } = data;
        if (!Array.isArray(companions) || typeof holderStays !== 'boolean') {
          throw new DemoApiError('Indicá quiénes se hospedan');
        }
        const people = companions.length + Number(holderStays);
        if (!people) throw new DemoApiError('Agregá por lo menos un huésped');
        if (!Number.isSafeInteger(data.habitacion_id) || !Number.isSafeInteger(data.titular_id)) {
          throw new DemoApiError('Elegí el titular de la reserva y la habitación');
        }
        const holder = guestById(draft, data.titular_id);
        if (!holder) throw new DemoApiError('El titular ya no está registrado. Volvé a buscarlo por DNI.', 409);
        verifyVersion(holder, data.titular_version);
        const room = roomById(draft, data.habitacion_id);
        if (!room) throw new DemoApiError('La habitación ya no está disponible', 409);
        verifyAssignment(draft, room, people, { vacant: true });

        const holderDni = normalizeDni(holder.dni);
        if (holderStays && !holderDni) {
          throw new DemoApiError('El titular necesita un DNI registrado para hospedarse.');
        }

        const guests = holderStays ? [holder] : [];
        const usedIds = new Set([holder.id]);
        const usedDnis = new Set(holderDni ? [holderDni] : []);
        for (const companion of companions) {
          if (!companion || typeof companion !== 'object' || Array.isArray(companion)) {
            throw new DemoApiError('Revisá los datos de los huéspedes');
          }
          const dni = normalizeDni(companion.dni);
          if (!dni) throw new DemoApiError('Ingresá el DNI de cada huésped para registrar la estadía.');
          if (usedDnis.has(dni)) throw new DemoApiError('El mismo DNI no puede figurar dos veces en el ingreso');
          usedDnis.add(dni);

          let guest = findGuestIn(draft, dni);
          if ((guest?.id ?? null) !== (companion.cliente_id ?? null)
            || (guest && (guest.nombre !== companion.nombre || guest.apellido !== companion.apellido))) {
            throw new DemoApiError('El DNI no coincide con la ficha revisada. Volvé a buscar al huésped.', 409);
          }
          if (guest) {
            if (usedIds.has(guest.id)) {
              throw new DemoApiError('Un mismo huésped no puede figurar dos veces en el ingreso', 409);
            }
            verifyVersion(guest, companion.version);
            usedIds.add(guest.id);
          } else {
            const { nombre, apellido } = companion;
            if (typeof nombre !== 'string' || !nombre.trim() || typeof apellido !== 'string' || !apellido.trim()) {
              throw new DemoApiError('Completá el nombre y el apellido de cada huésped nuevo');
            }
            guest = insertGuest(draft, dni, contactValues(draft, companion));
            usedIds.add(guest.id);
          }
          guests.push(guest);
        }

        for (const guest of guests) {
          if (guest.activo && guest.habitacion_id) {
            throw new DemoApiError(`${guest.nombre} ${guest.apellido} ya tiene una estadía activa`, 409);
          }
          assertNoDuplicateActiveDni(draft, guest.dni, guest.id);
        }
        verifyStayReservation(draft, room.id, end, guests);
        if (holder.archivado && !holderStays) {
          holder.archivado = false;
          bumpVersion(holder);
        }
        const booking = {
          id: draft.counters.ingresos++,
          titular: `${holder.nombre} ${holder.apellido}`,
          dni_titular: holder.dni,
        };
        draft.ingresos.push(booking);

        for (const guest of guests) {
          guest.archivado = false;
          guest.habitacion_id = room.id;
          guest.activo = true;
          guest.ingreso_id = booking.id;
          guest.hospedaje_desde = start;
          guest.hospedaje_hasta = end;
          bumpVersion(guest);
        }
        room.disponible = false;
        return serializeRoom(draft, room);
      });
    },

    checkoutRoom(roomId, expected) {
      ensureNotExpired();
      return mutate((draft) => {
        const room = getOrMissing(roomById(draft, roomId));
        const guests = activeGuests(draft, room.id);
        verifyOccupancy(guests, expected);
        closeStays(draft, guests);
        return serializeRoom(draft, room);
      });
    },

    checkoutGuest(guestId, data) {
      ensureNotExpired();
      return mutate((draft) => {
        const guest = getOrMissing(guestById(draft, guestId));
        verifyVersion(guest, data.version);
        if (!guest.activo || !guest.habitacion_id || guest.habitacion_id !== data.habitacion_id) {
          throw new DemoApiError('El huésped ya no está alojado en esa habitación.', 409);
        }
        if (data.hasta_actual !== undefined && guest.hospedaje_hasta !== data.hasta_actual) {
          throw new DemoApiError('La salida prevista cambió. Volvé a consultar la agenda.', 409);
        }
        const roomId = guest.habitacion_id;
        closeStays(draft, [guest]);
        return serializeRoom(draft, roomById(draft, roomId));
      });
    },

    checkoutAll(expected) {
      ensureNotExpired();
      return mutate((draft) => {
        const guests = draft.clientes.filter((guest) => guest.activo).sort((a, b) => a.id - b.id);
        verifyOccupancy(guests, expected);
        const liberadas = closeStays(draft, guests);
        return { ok: true, liberadas };
      });
    },

    upcomingDepartures() {
      ensureNotExpired();
      const current = now();
      const today = localDateISO(current);
      const limit = offsetDateISO(current, 7);

      const active = state.clientes
        .filter((guest) => guest.activo && guest.hospedaje_hasta && guest.hospedaje_hasta >= today && guest.hospedaje_hasta <= limit)
        .map((guest) => {
          const room = guest.habitacion_id ? roomById(state, guest.habitacion_id) : null;
          return {
            id: guest.id,
            tipo: 'activa',
            habitacion_id: room?.id ?? null,
            habitacion_numero: room?.numero ?? null,
            nombre: guest.nombre,
            apellido: guest.apellido,
            entrada: guest.hospedaje_desde,
            fecha: guest.hospedaje_hasta,
            registrada: false,
            version: guest.version,
            salida_real: null,
            fecha_registro: null,
            cierre_automatico: null,
          };
        });

      const registered = state.estadias
        .filter((stay) => stay.traslado === 0 && stay.salida_real)
        .map((stay) => {
          const iso = isoWithZ(stay.salida_real);
          const regDate = localDateISO(new Date(iso));
          return { stay, iso, regDate };
        })
        .filter(({ regDate }) => regDate === today)
        .map(({ stay, iso, regDate }) => {
          const guest = guestById(state, stay.cliente_id);
          return {
            id: stay.id,
            tipo: 'registrada',
            habitacion_id: stay.habitacion_id,
            habitacion_numero: stay.habitacion_numero,
            nombre: guest?.nombre ?? '',
            apellido: guest?.apellido ?? '',
            entrada: stay.desde,
            fecha: stay.hasta,
            registrada: true,
            version: null,
            salida_real: iso,
            fecha_registro: regDate,
            cierre_automatico: Boolean(stay.cierre_automatico),
          };
        });

      return [...active, ...registered].sort(
        (a, b) => (a.fecha || '').localeCompare(b.fecha || '') || a.id - b.id || Number(a.registrada) - Number(b.registrada),
      );
    },

    extendStay(guestId, data) {
      ensureNotExpired();
      return mutate((draft) => {
        const guest = getOrMissing(guestById(draft, guestId));
        if (!guest.activo || !guest.habitacion_id || guest.habitacion_id !== data.habitacion_id) {
          throw new DemoApiError('Esta estadía ya no está activa en esa habitación. Volvé a consultar la agenda.', 409);
        }
        verifyVersion(guest, data.version);
        const current = parseDate(guest.hospedaje_hasta);
        if (!current) throw new DemoApiError('Definí primero una fecha de salida en la ficha del huésped.');
        const end = parseDate(data.hasta);
        const expected = parseDate(data.hasta_actual);
        if (!expected || !end || end <= expected) {
          throw new DemoApiError('Elegí una fecha posterior a la salida prevista.');
        }
        if (current === end) return { cliente: serializeGuest(draft, guest) };
        if (current !== expected) {
          throw new DemoApiError('La salida prevista cambió. Volvé a consultar la agenda.', 409);
        }

        const conflicts = overlappingPeriods(draft, guest.habitacion_id, current, end);
        verifyReservationCompanies(conflicts, [guest]);
        if (conflicts.length) {
          const snapshot = JSON.stringify([guestId, guest.habitacion_id, current, end, conflicts]);
          const confirmation = deterministicHash(snapshot);
          if (data.confirmacion_cruces !== confirmation) {
            return { cruces: conflicts, confirmacion_cruces: confirmation };
          }
        }

        guest.hospedaje_hasta = end;
        bumpVersion(guest);
        return { cliente: serializeGuest(draft, guest) };
      });
    },

    contractPeriods(startValue, endValue) {
      ensureNotExpired();
      const start = parseDate(startValue);
      const end = parseDate(endValue);
      if (!start || !end || start > end) throw new DemoApiError('Elegí un rango de fechas válido.');

      return state.periodos_contrato
        .filter((period) => period.desde <= end && period.hasta >= start)
        .sort((a, b) => a.desde.localeCompare(b.desde)
          || a.empresa.localeCompare(b.empresa, 'es-AR', { sensitivity: 'base' })
          || a.id - b.id)
        .map((period) => ({
          id: period.id,
          empresa: period.empresa,
          empresa_id: period.empresa_id,
          desde: period.desde,
          hasta: period.hasta,
          habitaciones: period.habitaciones_ids
            .map((roomId) => roomById(state, roomId))
            .filter(Boolean)
            .sort((a, b) => a.numero - b.numero)
            .map(({ id, numero }) => ({ id, numero })),
        }));
    },

    savePeriod(id, data) {
      ensureNotExpired();
      return mutate((draft) => {
        const company = selectedCompany(draft, data);
        const start = parseDate(data.desde);
        const end = parseDate(data.hasta);
        if (!start || !end || start >= end) throw new DemoApiError('La salida debe ser posterior a la entrada.');

        const roomIds = data.habitaciones_ids;
        if (!Array.isArray(roomIds) || !roomIds.length || !roomIds.every(Number.isSafeInteger)) {
          throw new DemoApiError('Seleccioná al menos una habitación.');
        }
        const selectedIds = new Set(roomIds);
        const rooms = draft.habitaciones
          .filter((room) => selectedIds.has(room.id) && !isSpecialRoom(room))
          .sort((a, b) => a.numero - b.numero);
        if (rooms.length !== selectedIds.size) throw new DemoApiError('Revisá las habitaciones elegidas.');

        const today = localDateISO(now());
        for (const room of rooms) {
          const number = String(room.numero).padStart(2, '0');
          if (end > today && room.en_mantenimiento) {
            throw new DemoApiError(
              `La habitación ${number} está en mantenimiento. Quitala de mantenimiento antes de reservarla.`,
              409,
            );
          }
          const [conflict] = overlappingPeriods(draft, room.id, start, end, id);
          if (conflict) {
            throw new DemoApiError(`La habitación ${number} ya está comprometida con ${conflict.empresa} en esas fechas.`, 409);
          }
          if (end > today) {
            const occupants = activeGuests(draft, room.id);
            const guestConflict = occupants.find(
              (guest) => (guest.hospedaje_hasta === null || guest.hospedaje_hasta > start) && guest.empresa_id !== company.id,
            );
            if (guestConflict) {
              const currentCompany = guestConflict.empresa || 'sin empresa';
              throw new DemoApiError(
                `La habitación ${number} está ocupada por ${guestConflict.nombre} ${guestConflict.apellido} (${currentCompany}) en esas fechas.`,
                409,
              );
            }
          }
        }

        let period;
        if (id === null) {
          period = {
            id: draft.counters.periodos_contrato++,
            empresa: company.nombre,
            empresa_id: company.id,
            desde: start,
            hasta: end,
            habitaciones_ids: rooms.map((room) => room.id),
          };
          draft.periodos_contrato.push(period);
        } else {
          period = getOrMissing(draft.periodos_contrato.find((item) => item.id === id));
          period.empresa = company.nombre;
          period.empresa_id = company.id;
          period.desde = start;
          period.hasta = end;
          period.habitaciones_ids = rooms.map((room) => room.id);
        }

        return {
          id: period.id,
          empresa: period.empresa,
          empresa_id: period.empresa_id,
          desde: period.desde,
          hasta: period.hasta,
          habitaciones: rooms.map(({ id: roomId, numero }) => ({ id: roomId, numero })),
        };
      });
    },

    deletePeriod(id) {
      ensureNotExpired();
      return mutate((draft) => {
        draft.periodos_contrato = draft.periodos_contrato.filter((item) => item.id !== id);
        return { ok: true };
      });
    },

    createBackup() {
      // Igual que el backend real: la copia refleja el estado actual sin disparar vencimientos.
      const timestamp = now().toISOString().replace(/[:.]/g, '-');
      const filename = `hotel-demo-${timestamp}.json`;
      const payload = JSON.stringify(state, null, 2);
      let descarga = `data:application/json;charset=utf-8,${encodeURIComponent(payload)}`;
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Blob !== 'undefined') {
        if (lastBackupUrl) URL.revokeObjectURL(lastBackupUrl);
        lastBackupUrl = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
        descarga = lastBackupUrl;
      }
      return {
        ruta: `Navegador (demo local)/RESPALDOS/${filename}`,
        descarga,
        filename,
        demo: true,
      };
    },

    prepareConflictScenario() {
      ensureNotExpired();
      const buildScenario = () => {
        const guest = guestById(state, DEMO_CONFLICT_SCENARIO.guestId);
        if (!guest?.activo || guest.habitacion_id !== DEMO_CONFLICT_SCENARIO.roomId || !guest.hospedaje_hasta) {
          return null;
        }
        const suggestedDate = offsetDateISO(now(), DEMO_CONFLICT_SCENARIO.suggestedExtensionDays);
        if (suggestedDate <= guest.hospedaje_hasta) return null;
        const conflicts = overlappingPeriods(state, guest.habitacion_id, guest.hospedaje_hasta, suggestedDate);
        const sameCompanyConflict = conflicts.some((period) => period.empresa_id === guest.empresa_id);
        if (!sameCompanyConflict) return null;
        const room = roomById(state, guest.habitacion_id);
        return {
          departure: {
            id: guest.id,
            tipo: 'activa',
            habitacion_id: room.id,
            habitacion_numero: room.numero,
            nombre: guest.nombre,
            apellido: guest.apellido,
            entrada: guest.hospedaje_desde,
            fecha: guest.hospedaje_hasta,
            registrada: false,
            version: guest.version,
            salida_real: null,
            fecha_registro: null,
            cierre_automatico: null,
          },
          suggestedDate,
          resetPerformed: false,
        };
      };

      const existing = buildScenario();
      if (existing) return existing;
      this.reset();
      const restored = buildScenario();
      return restored ? { ...restored, resetPerformed: true } : null;
    },
  };
}
