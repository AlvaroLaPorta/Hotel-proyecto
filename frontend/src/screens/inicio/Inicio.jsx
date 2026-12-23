import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { Actions, Button, Feedback } from '../../components/UI';
import { useResource } from '../../hooks/useResource';
import { formatDate, formatDateTime, isCalendarDate, localDateISO } from '../../utils/dates';
import { roomName, roomStatus } from '../habitaciones/roomStatus';
import ContractCalendar from './ContractCalendar';
import DepartureDialog from './DepartureDialog';
import styles from './Inicio.module.css';

const resourceOptions = { refreshMs: 60_000, timeoutMs: 10_000 };
const longDate = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });

const shortcuts = [
  { title: 'Registrar ingreso', detail: 'Estadía · Check-in', to: '/recepcion', mode: 'check-in', icon: 'stay' },
  { title: 'Registrar salida', detail: 'Estadía · Check-out', to: '/recepcion', mode: 'check-out', icon: 'checkout' },
  { title: 'Ver plano', detail: 'Habitaciones y huéspedes', to: '/habitaciones', icon: 'rooms' },
  { title: 'Buscar cliente', detail: 'Por DNI, nombre o apellido', to: '/clientes', icon: 'search' },
];

function validRoomList(data) {
  return Array.isArray(data)
    && data.every((room) => Number.isSafeInteger(room?.numero)
      && (room.en_mantenimiento === null || typeof room.en_mantenimiento === 'boolean')
      && Number.isSafeInteger(room.cantidad_huespedes) && room.cantidad_huespedes >= 0)
    && new Set(data.map((room) => room.numero)).size === data.length;
}

function departureKey({ registrada, id }) {
  return `${registrada}-${id}`;
}

function validDepartureList(data) {
  return Array.isArray(data)
    && data.every((departure) => Number.isSafeInteger(departure?.id) && typeof departure.registrada === 'boolean')
    && new Set(data.map(departureKey)).size === data.length;
}

function DepartureRow({ departure, onAction }) {
  const { nombre, apellido, habitacion_numero, registrada, cierre_automatico, salida_real } = departure;
  const name = [nombre, apellido].filter((part) => typeof part === 'string').join(' ').trim();
  const registeredTime = formatDateTime(salida_real);
  const canAct = !registrada && Number.isSafeInteger(departure.version) && Number.isSafeInteger(departure.habitacion_id)
    && Number.isSafeInteger(habitacion_numero) && isCalendarDate(departure.fecha);

  return (
    <li>
      <strong dir="auto" className={styles.guestName}>{name || 'Huésped sin nombre registrado'}</strong>
      <span className={styles.hint}>{Number.isSafeInteger(habitacion_numero) ? roomName({ numero: habitacion_numero }) : 'Sin habitación registrada'}</span>
      <div className={styles.departureStatus}>
        {registrada ? (
          <>
            <strong>
              {cierre_automatico === true ? 'Cierre automático' : 'Salida registrada'}
              {registeredTime && <> el <time dateTime={salida_real}>{registeredTime}</time></>}
            </strong>
            {!registeredTime && <span className={styles.hint}>Fecha de registro no disponible</span>}
            {departure.fecha_registro && isCalendarDate(departure.fecha) && departure.fecha_registro !== departure.fecha && (
              <span className={styles.hint}>Salida prevista {formatDate(departure.fecha)}</span>
            )}
          </>
        ) : <strong>Pendiente de registro</strong>}
      </div>
      {canAct && (
        <div className={styles.departureActions}>
          <Button onClick={() => onAction(departure, 'extend')} aria-label={`Ampliar estadía de ${name}`}>Ampliar estadía</Button>
          <Button onClick={() => onAction(departure, 'checkout')} aria-label={`Registrar salida de ${name}`}>Registrar salida</Button>
        </div>
      )}
    </li>
  );
}

function DepartureAgenda({ departures, onAction }) {
  const day = new Date();
  const today = localDateISO(day);
  day.setDate(day.getDate() + 1);
  const tomorrow = localDateISO(day);
  const byDate = new Map([[today, []]]);
  const undated = [];
  for (const departure of departures) {
    const date = departure.fecha_registro === today ? today : departure.fecha;
    if (!isCalendarDate(date)) {
      undated.push(departure);
      continue;
    }
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(departure);
  }
  const groups = [...byDate.keys()].sort().map((date) => [date, byDate.get(date)]);
  if (undated.length) groups.push([null, undated]);

  return (
    <div className={styles.agenda}>
      {groups.map(([date, rows]) => {
        const headingId = `departures-${date ?? 'undated'}`;
        return (
          <div key={headingId}>
            <h3 id={headingId} className={styles.agendaDate}>
              {date === today && <span>Hoy</span>}
              {date === tomorrow && <span>Mañana</span>}
              {date ? <time dateTime={date}>{formatDate(date)}</time> : 'Fecha prevista no disponible'}
            </h3>
            {rows.length ? (
              <ul aria-labelledby={headingId} className={styles.departures}>
                {rows.toSorted((a, b) => Number(a.registrada) - Number(b.registrada))
                  .map((departure) => <DepartureRow key={departureKey(departure)} departure={departure} onAction={onAction} />)}
              </ul>
            ) : <p className={styles.noDepartures}>No hay salidas previstas ni registradas para hoy.</p>}
          </div>
        );
      })}
    </div>
  );
}

function DashboardPanel({ id, title, description, resource, subject, children, headingRef }) {
  const localHeading = useRef(null);
  const heading = headingRef ?? localHeading;
  const { data, loading, error, pending, updatedAt, reload } = resource;

  function retry() {
    heading.current.focus();
    reload();
  }

  return (
    <section aria-labelledby={id} className={styles.panel}>
      <header className={styles.panelHeading}>
        <h2 id={id} ref={heading} tabIndex={-1}>{title}</h2>
        {data && description && <p className={styles.hint}>{description}</p>}
      </header>
      {loading && <Feedback>Cargando {subject}…</Feedback>}
      {error && (
        <>
          <Actions>
            <Feedback error={`No se pudieron ${data ? 'actualizar' : 'cargar'} ${subject}.`} />
            <Button onClick={retry} disabled={pending} aria-label={`Reintentar la consulta de ${subject}`}>Reintentar</Button>
          </Actions>
          {updatedAt && (
            <p className={styles.hint}>
              Última actualización el <time dateTime={updatedAt.toISOString()}>{formatDateTime(updatedAt)}</time>.
            </p>
          )}
          {pending && <Feedback>Reintentando…</Feedback>}
        </>
      )}
      {data && children}
    </section>
  );
}

export default function Inicio() {
  const now = new Date();
  const rooms = useResource('/habitaciones', { ...resourceOptions, validate: validRoomList });
  const departures = useResource('/proximas-salidas', { ...resourceOptions, validate: validDepartureList });
  const departuresHeading = useRef(null);
  const [operation, setOperation] = useState(null);
  const [notice, setNotice] = useState(null);
  const counts = { available: 0, occupied: 0, cleaning: 0, maintenance: 0 };
  const occupiedInMaintenance = [];
  for (const room of rooms.data ?? []) {
    const status = roomStatus(room);
    if (status in counts) counts[status] += 1;
    if (status === 'maintenance' && room.cantidad_huespedes > 0) {
      counts.occupied += 1;
      occupiedInMaintenance.push(roomName(room));
    }
  }
  const statusCards = [
    ['available', 'Libres', counts.available],
    ['occupied', 'Ocupadas', counts.occupied],
    ['cleaning', 'Pendientes de limpieza', counts.cleaning],
    ['maintenance', 'En mantenimiento', counts.maintenance],
  ];

  function refreshReception() {
    departures.reload();
    rooms.reload();
  }

  function finished(result) {
    setOperation(null);
    setNotice(result);
    refreshReception();
    requestAnimationFrame(() => departuresHeading.current?.focus());
  }

  return (
    <div className={styles.dashboard}>
      <header className={styles.heading}>
        <h1>Inicio</h1>
        <time className={styles.today} dateTime={localDateISO(now)}>
          <Icon name="calendar" />
          <span>{longDate.format(now)}</span>
        </time>
      </header>
      <div className={styles.workspace}>
        <DashboardPanel
          id="occupancy-heading"
          title="Habitaciones de ambos pisos"
          description={occupiedInMaintenance.length > 0 && `Con huéspedes y en mantenimiento: ${occupiedInMaintenance.join(', ')}.`}
          resource={rooms}
          subject="las habitaciones"
        >
          <div className={styles.roomSummary}>
            {statusCards.map(([status, label, count]) => (
              <Link key={status} to="/habitaciones" data-status={status} state={{ highlightedStatus: status }}>
                <span className={styles.statusLabel}>{label}</span>
                <span className={styles.roomTotal}><strong>{count}</strong> {count === 1 ? 'habitación' : 'habitaciones'}</span>
                <Icon name="arrow" className={styles.summaryArrow} />
              </Link>
            ))}
          </div>
        </DashboardPanel>
        <nav aria-labelledby="actions-heading" className={styles.shortcuts}>
          <h2 id="actions-heading">Accesos de recepción</h2>
          <div className={styles.actions}>
            {shortcuts.map(({ title, detail, to, mode, icon }) => (
              <Link key={title} to={to} state={mode ? { mode } : undefined} data-primary={mode === 'check-in' || undefined}>
                <Icon name={icon} />
                <span><strong>{title}</strong><span className={styles.actionDetail}>{detail}</span></span>
                <Icon name="arrow" className={styles.actionArrow} />
              </Link>
            ))}
          </div>
        </nav>
        <DashboardPanel
          id="departures-heading"
          title="Agenda de salidas"
          headingRef={departuresHeading}
          description={departures.data?.length ? 'Salidas registradas hoy y previstas para los próximos 7 días.' : undefined}
          resource={departures}
          subject="las próximas salidas"
        >
          <Feedback error={notice?.error}>{notice?.message}</Feedback>
          {departures.data?.length ? (
            <DepartureAgenda departures={departures.data} onAction={(departure, mode) => {
              setNotice(null);
              setOperation({ departure, mode });
            }} />
          ) : (
            <p className={styles.empty}>
              <Icon name="calendar" />
              {departures.error ? 'La última consulta no encontró salidas previstas.' : 'No hay salidas previstas para hoy ni para los próximos 7 días.'}
            </p>
          )}
        </DashboardPanel>
        <ContractCalendar className={styles.panel} rooms={rooms.data} />
      </div>
      {operation && <DepartureDialog {...operation} onClose={() => setOperation(null)} onFinished={finished} onRefresh={refreshReception} />}
    </div>
  );
}
