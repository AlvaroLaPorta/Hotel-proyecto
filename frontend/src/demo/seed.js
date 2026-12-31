import { localDateISO } from '../utils/dates.js';

const LARGE_ROOMS = new Set([3, 7, 10, 13, 17, 20]);
const INTERNAL_SPACES = new Map([
  [2, 'Almacén'],
  [4, 'Sala de Termotanque'],
]);

function offsetDate(baseDate, days) {
  const next = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + days, 12, 0, 0);
  return localDateISO(next);
}

function utcStamp(baseDate, daysOffset, hours = 13, minutes = 15) {
  const date = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysOffset, hours, minutes, 0);
  return date.toISOString().replace('T', ' ').replace('Z', '000');
}

function todayPastStamp(now) {
  const candidate = new Date(now.getTime() - 45 * 60_000);
  const target = localDateISO(candidate) === localDateISO(now)
    ? candidate
    : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 5, 0);
  return target.toISOString().replace('T', ' ').replace('Z', '000');
}

export const DEMO_CONFLICT_SCENARIO = {
  guestId: 1,
  roomId: 3,
  suggestedExtensionDays: 3,
};

export function createDemoSeed(now = new Date()) {
  const today = offsetDate(now, 0);
  const d = (offset) => offsetDate(now, offset);

  const empresas = [
    { id: 1, nombre: 'ENERGIA AUSTRAL S.A.', clave: 'energia austral s.a.' },
    { id: 2, nombre: 'LOGISTICA DEL SUR S.R.L.', clave: 'logistica del sur s.r.l.' },
    { id: 3, nombre: 'SERVICIOS PATAGONIA', clave: 'servicios patagonia' },
    { id: 4, nombre: 'INGENIERIA PAMPEANA', clave: 'ingenieria pampeana' },
    { id: 5, nombre: 'CONSTRUCTORA ANDINA', clave: 'constructora andina' },
  ];

  const habitaciones = Array.from({ length: 20 }, (_, index) => {
    const numero = index + 1;
    const large = LARGE_ROOMS.has(numero);
    const usoInterno = INTERNAL_SPACES.get(numero) ?? null;
    const enMantenimiento = numero === 9 || numero === 19;
    const limpiezaPendienteId = numero === 5
      ? 'demo-limpieza-hab-05'
      : numero === 14
        ? 'demo-limpieza-hab-14'
        : null;
    return {
      id: numero,
      numero,
      piso: numero <= 10 ? 1 : 2,
      tipo: large ? 'grande' : 'normal',
      capacidad: large ? 4 : 2,
      disponible: !usoInterno && !enMantenimiento && !limpiezaPendienteId,
      en_mantenimiento: enMantenimiento,
      uso_interno: usoInterno,
      limpieza_pendiente_id: limpiezaPendienteId,
    };
  });

  const ingresos = [
    { id: 1, titular: 'Federico Peralta', dni_titular: '28941203' },
    { id: 2, titular: 'Valeria Sosa', dni_titular: '33104829' },
  ];

  // Datos 100 % ficticios para demostración interactiva.
  const clientes = [
    {
      id: 1,
      version: 1,
      archivado: false,
      dni: '31450812',
      nombre: 'Martín',
      apellido: 'Salgado',
      telefono: '299-412-0812',
      empresa: 'ENERGIA AUSTRAL S.A.',
      empresa_id: 1,
      hospedaje_desde: d(-3),
      hospedaje_hasta: today,
      habitacion_id: 3,
      ingreso_id: null,
      activo: true,
      created_at: utcStamp(now, -30, 14, 10),
    },
    {
      id: 2,
      version: 1,
      archivado: false,
      dni: '32784190',
      nombre: 'Carla',
      apellido: 'Domínguez',
      telefono: '299-504-7712',
      empresa: 'SERVICIOS PATAGONIA',
      empresa_id: 3,
      hospedaje_desde: d(-4),
      hospedaje_hasta: today,
      habitacion_id: 1,
      ingreso_id: null,
      activo: true,
      created_at: utcStamp(now, -25, 11, 45),
    },
    {
      id: 3,
      version: 1,
      archivado: false,
      dni: '34219085',
      nombre: 'Sofía',
      apellido: 'Navarro',
      telefono: '299-618-2240',
      empresa: 'INGENIERIA PAMPEANA',
      empresa_id: 4,
      hospedaje_desde: d(-2),
      hospedaje_hasta: d(1),
      habitacion_id: 6,
      ingreso_id: null,
      activo: true,
      created_at: utcStamp(now, -18, 16, 20),
    },
    {
      id: 4,
      version: 1,
      archivado: false,
      dni: '28941203',
      nombre: 'Federico',
      apellido: 'Peralta',
      telefono: '299-441-9032',
      empresa: 'LOGISTICA DEL SUR S.R.L.',
      empresa_id: 2,
      hospedaje_desde: d(-2),
      hospedaje_hasta: d(2),
      habitacion_id: 7,
      ingreso_id: 1,
      activo: true,
      created_at: utcStamp(now, -22, 10, 0),
    },
    {
      id: 5,
      version: 1,
      archivado: false,
      dni: '34812094',
      nombre: 'Lucas',
      apellido: 'Benítez',
      telefono: '299-482-3319',
      empresa: 'LOGISTICA DEL SUR S.R.L.',
      empresa_id: 2,
      hospedaje_desde: d(-2),
      hospedaje_hasta: d(2),
      habitacion_id: 7,
      ingreso_id: 1,
      activo: true,
      created_at: utcStamp(now, -21, 10, 5),
    },
    {
      id: 6,
      version: 1,
      archivado: false,
      dni: '36109445',
      nombre: 'Ramiro',
      apellido: 'Quiroga',
      telefono: '299-533-7180',
      empresa: 'LOGISTICA DEL SUR S.R.L.',
      empresa_id: 2,
      hospedaje_desde: d(-2),
      hospedaje_hasta: d(2),
      habitacion_id: 7,
      ingreso_id: 1,
      activo: true,
      created_at: utcStamp(now, -20, 10, 8),
    },
    {
      id: 7,
      version: 1,
      archivado: false,
      dni: '29873411',
      nombre: 'Diego',
      apellido: 'Ferreyra',
      telefono: '299-419-5501',
      empresa: 'CONSTRUCTORA ANDINA',
      empresa_id: 5,
      hospedaje_desde: d(-1),
      hospedaje_hasta: d(3),
      habitacion_id: 11,
      ingreso_id: null,
      activo: true,
      created_at: utcStamp(now, -16, 18, 30),
    },
    {
      id: 8,
      version: 1,
      archivado: false,
      dni: '33104829',
      nombre: 'Valeria',
      apellido: 'Sosa',
      telefono: '299-520-6642',
      empresa: 'ENERGIA AUSTRAL S.A.',
      empresa_id: 1,
      hospedaje_desde: d(-3),
      hospedaje_hasta: d(2),
      habitacion_id: 13,
      ingreso_id: 2,
      activo: true,
      created_at: utcStamp(now, -15, 13, 0),
    },
    {
      id: 9,
      version: 1,
      archivado: false,
      dni: '35771204',
      nombre: 'Julián',
      apellido: 'Herrera',
      telefono: '299-520-6699',
      empresa: 'ENERGIA AUSTRAL S.A.',
      empresa_id: 1,
      hospedaje_desde: d(-3),
      hospedaje_hasta: d(2),
      habitacion_id: 13,
      ingreso_id: 2,
      activo: true,
      created_at: utcStamp(now, -14, 13, 4),
    },
    {
      id: 10,
      version: 1,
      archivado: false,
      dni: '37410922',
      nombre: 'Paula',
      apellido: 'Cáceres',
      telefono: '299-467-1190',
      empresa: null,
      empresa_id: null,
      hospedaje_desde: d(-1),
      hospedaje_hasta: d(4),
      habitacion_id: 15,
      ingreso_id: null,
      activo: true,
      created_at: utcStamp(now, -10, 19, 10),
    },
    {
      id: 11,
      version: 1,
      archivado: false,
      dni: '26490817',
      nombre: 'Esteban',
      apellido: 'Molina',
      telefono: '299-403-8821',
      empresa: 'LOGISTICA DEL SUR S.R.L.',
      empresa_id: 2,
      hospedaje_desde: d(-5),
      hospedaje_hasta: d(1),
      habitacion_id: 18,
      ingreso_id: null,
      activo: true,
      created_at: utcStamp(now, -12, 12, 30),
    },
    {
      id: 12,
      version: 2,
      archivado: false,
      dni: '30519284',
      nombre: 'Mariana',
      apellido: 'Acosta',
      telefono: '299-588-4012',
      empresa: 'SERVICIOS PATAGONIA',
      empresa_id: 3,
      hospedaje_desde: d(-3),
      hospedaje_hasta: today,
      habitacion_id: null,
      ingreso_id: null,
      activo: false,
      created_at: utcStamp(now, -19, 9, 45),
    },
    {
      id: 13,
      version: 3,
      archivado: false,
      dni: '27654321',
      nombre: 'Hernán',
      apellido: 'Villalba',
      telefono: '299-471-6025',
      empresa: 'ENERGIA AUSTRAL S.A.',
      empresa_id: 1,
      hospedaje_desde: d(-14),
      hospedaje_hasta: d(-10),
      habitacion_id: null,
      ingreso_id: null,
      activo: false,
      created_at: utcStamp(now, -40, 15, 0),
    },
    {
      id: 14,
      version: 2,
      archivado: false,
      dni: '35112233',
      nombre: 'Lucía',
      apellido: 'Maidana',
      telefono: '299-612-9401',
      empresa: 'CONSTRUCTORA ANDINA',
      empresa_id: 5,
      hospedaje_desde: d(-9),
      hospedaje_hasta: d(-5),
      habitacion_id: null,
      ingreso_id: null,
      activo: false,
      created_at: utcStamp(now, -28, 17, 15),
    },
    {
      id: 15,
      version: 2,
      archivado: true,
      dni: '24881100',
      nombre: 'Gustavo',
      apellido: 'Pereyra',
      telefono: '299-430-1540',
      empresa: 'INGENIERIA PAMPEANA',
      empresa_id: 4,
      hospedaje_desde: d(-25),
      hospedaje_hasta: d(-21),
      habitacion_id: null,
      ingreso_id: null,
      activo: false,
      created_at: utcStamp(now, -50, 11, 0),
    },
  ];

  // Sincronizar disponibilidad según huéspedes activos iniciales.
  const occupiedIds = new Set(clientes.filter((c) => c.activo && c.habitacion_id).map((c) => c.habitacion_id));
  for (const room of habitaciones) {
    if (occupiedIds.has(room.id)) room.disponible = false;
  }

  const estadias = [
    {
      id: 1,
      cliente_id: 12,
      habitacion_id: 5,
      habitacion_numero: 5,
      desde: d(-3),
      hasta: today,
      salida_real: todayPastStamp(now),
      cierre_automatico: 0,
      traslado: 0,
      ingreso_id: null,
      created_at: todayPastStamp(now),
    },
    {
      id: 2,
      cliente_id: 13,
      habitacion_id: 8,
      habitacion_numero: 8,
      desde: d(-18),
      hasta: d(-14),
      salida_real: utcStamp(now, -16, 15, 0),
      cierre_automatico: 0,
      traslado: 1,
      ingreso_id: null,
      created_at: utcStamp(now, -16, 15, 0),
    },
    {
      id: 3,
      cliente_id: 13,
      habitacion_id: 10,
      habitacion_numero: 10,
      desde: d(-16),
      hasta: d(-10),
      salida_real: utcStamp(now, -10, 13, 30),
      cierre_automatico: 0,
      traslado: 0,
      ingreso_id: null,
      created_at: utcStamp(now, -10, 13, 30),
    },
    {
      id: 4,
      cliente_id: 13,
      habitacion_id: 12,
      habitacion_numero: 12,
      desde: d(-35),
      hasta: d(-31),
      salida_real: utcStamp(now, -30, 6, 5),
      cierre_automatico: 1,
      traslado: 0,
      ingreso_id: null,
      created_at: utcStamp(now, -30, 6, 5),
    },
    {
      id: 5,
      cliente_id: 1,
      habitacion_id: 3,
      habitacion_numero: 3,
      desde: d(-24),
      hasta: d(-19),
      salida_real: utcStamp(now, -19, 12, 40),
      cierre_automatico: 0,
      traslado: 0,
      ingreso_id: null,
      created_at: utcStamp(now, -19, 12, 40),
    },
    {
      id: 6,
      cliente_id: 4,
      habitacion_id: 17,
      habitacion_numero: 17,
      desde: d(-20),
      hasta: d(-15),
      salida_real: utcStamp(now, -15, 11, 10),
      cierre_automatico: 0,
      traslado: 0,
      ingreso_id: 1,
      created_at: utcStamp(now, -15, 11, 10),
    },
    {
      id: 7,
      cliente_id: 14,
      habitacion_id: 14,
      habitacion_numero: 14,
      desde: d(-9),
      hasta: d(-5),
      salida_real: utcStamp(now, -5, 14, 5),
      cierre_automatico: 0,
      traslado: 0,
      ingreso_id: null,
      created_at: utcStamp(now, -5, 14, 5),
    },
    {
      id: 8,
      cliente_id: 15,
      habitacion_id: 16,
      habitacion_numero: 16,
      desde: d(-25),
      hasta: d(-21),
      salida_real: utcStamp(now, -21, 13, 0),
      cierre_automatico: 0,
      traslado: 0,
      ingreso_id: null,
      created_at: utcStamp(now, -21, 13, 0),
    },
  ];

  const periodos_contrato = [
    {
      // Escenario estrella: mismo cliente/empresa (ENERGIA AUSTRAL S.A.) en Hab. 03.
      // Al ampliar la estadía de Martín Salgado (salida hoy) más allá de mañana,
      // se detecta superposición y solicita confirmación humana («Ampliar con cruce»).
      id: 1,
      empresa: 'ENERGIA AUSTRAL S.A.',
      empresa_id: 1,
      desde: d(1),
      hasta: d(5),
      habitaciones_ids: [3],
    },
    {
      // Contrato de otra empresa en Hab. 06 y 08 a partir de mañana:
      // demuestra bloqueo por empresa distinta al intentar extender Hab. 06.
      id: 2,
      empresa: 'LOGISTICA DEL SUR S.R.L.',
      empresa_id: 2,
      desde: d(1),
      hasta: d(5),
      habitaciones_ids: [6, 8],
    },
    {
      // Llegadas de hoy en habitaciones disponibles (Piso 1 y Piso 2).
      id: 3,
      empresa: 'SERVICIOS PATAGONIA',
      empresa_id: 3,
      desde: today,
      hasta: d(3),
      habitaciones_ids: [10, 12],
    },
    {
      // Llegada de hoy en Hab. 05 (pendiente de limpieza): activa alerta operativa en Inicio.
      id: 4,
      empresa: 'CONSTRUCTORA ANDINA',
      empresa_id: 5,
      desde: today,
      hasta: d(4),
      habitaciones_ids: [5],
    },
    {
      // Reserva próxima en el calendario semanal.
      id: 5,
      empresa: 'INGENIERIA PAMPEANA',
      empresa_id: 4,
      desde: d(2),
      hasta: d(6),
      habitaciones_ids: [16, 17],
    },
  ];

  return {
    schemaVersion: 1,
    seedDate: today,
    counters: {
      empresas: 6,
      clientes: 16,
      ingresos: 3,
      estadias: 9,
      periodos_contrato: 6,
    },
    empresas,
    habitaciones,
    ingresos,
    clientes,
    estadias,
    periodos_contrato,
  };
}
