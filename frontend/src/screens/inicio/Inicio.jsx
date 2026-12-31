import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../../components/Icon';
import { Actions, Button, Feedback } from '../../components/UI';
import { useResource } from '../../hooks/useResource';
import { formatDate, formatDateTime, isCalendarDate, localDateISO } from '../../utils/dates';
import { roomName } from '../habitaciones/roomStatus';
import Arrivals from './Arrivals';
import { prepareArrivals } from './arrivals';
import { useContractWeek } from './useContractWeek';
import ContractCalendar from './ContractCalendar';
import DepartureDialog from './DepartureDialog';
import ShiftDashboard from './ShiftDashboard';
import { computeShiftMetrics } from './shiftMetrics';
import styles from './Inicio.module.css';

const resourceOptions = { refreshMs: 60_000, timeoutMs: 10_000 };
const longDate = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });

const previewSize = 3;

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

function DepartureAgenda({ departures, expanded, onAction }) {
  const day = new Date();
  const today = localDateISO(day);
  day.setDate(day.getDate() + 1);
  const tomorrow = localDateISO(day);
  const byDate = new Map([[today, []]]);
  for (const departure of departures) {
    const date = departure.fecha_registro === today ? today : departure.fecha;
    const key = isCalendarDate(date) ? date : null;
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(departure);
  }
  const dates = [...byDate.keys()].filter((date) => date && date !== today).sort();
  dates.unshift(today);
  if (byDate.has(null)) dates.push(null);
  const groups = [];
  let remaining = expanded ? departures.length : previewSize;
  for (const date of dates) {
    const rows = byDate.get(date).toSorted((a, b) => Number(a.registrada) - Number(b.registrada)).slice(0, remaining);
    groups.push([date, rows]);
    remaining -= rows.length;
    if (!remaining) break;
  }

  return (
    <div id="departure-rows" className={styles.agenda}>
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
                {rows.map((departure) => <DepartureRow key={departureKey(departure)} departure={departure} onAction={onAction} />)}
              </ul>
            ) : <p className={styles.noDepartures}>No hay salidas previstas ni registradas para hoy.</p>}
          </div>
        );
      })}
    </div>
  );
}

function DashboardPanel({ id, title, description, resource, subject, children, headingRef, action }) {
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
        <div className={styles.panelTitle}>
          <h2 id={id} ref={heading} tabIndex={-1}>{title}</h2>
          {action}
        </div>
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

function getArrivals(week, rooms, today) {
  if (week.error || rooms.error) {
    return { state: week.data && rooms.data ? 'stale' : 'error', entries: [] };
  }
  if (week.pending || rooms.pending) return { state: 'loading', entries: [] };
  const entries = prepareArrivals(week.data, rooms.data, today);
  return { state: 'ready', entries, review: entries.filter(({ status }) => status !== 'available') };
}

export default function Inicio() {
  const location = useLocation();
  const navigate = useNavigate();
  const now = new Date();
  const rooms = useResource('/habitaciones', { ...resourceOptions, validate: validRoomList });
  const departures = useResource('/proximas-salidas', { ...resourceOptions, validate: validDepartureList });
  const today = localDateISO(now);
  const currentWeek = useContractWeek(today);
  const arrivalsRef = useRef(null);
  const departuresHeading = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const arrivals = getArrivals(currentWeek, rooms, today);
  const [operation, setOperation] = useState(null);
  const [notice, setNotice] = useState(null);
  const demoConflict = location.state?.demoConflict;

  useEffect(() => {
    if (!demoConflict?.departure) return;
    setNotice(null);
    setOperation({
      departure: demoConflict.departure,
      mode: 'extend',
      initialNewEnd: demoConflict.suggestedDate,
      demoHint: true,
    });
    navigate(location.pathname, { replace: true, state: null });
  }, [demoConflict, location.pathname, navigate]);
  const departuresState = departures.loading ? 'loading'
    : departures.error ? (departures.data ? 'stale' : 'error') : 'ready';
  const metrics = computeShiftMetrics(rooms.data, departures.data, { today, departuresState, arrivals });
  const { counts, occupiedInMaintenance } = metrics;
  const statusCards = [
    ['available', 'Libres', counts.available],
    ['occupied', 'Ocupadas', counts.occupied],
    ['cleaning', 'Pendientes de limpieza', counts.cleaning],
    ['maintenance', 'En mantenimiento', counts.maintenance],
  ];

  function refreshArrivals() {
    rooms.reload();
    currentWeek.reload();
  }

  function refreshReception() {
    departures.reload();
    refreshArrivals();
  }

  function focusArrivals() {
    const details = arrivalsRef.current;
    if (!details) return;
    details.open = true;
    details.querySelector('summary').focus();
    details.scrollIntoView({ block: 'nearest' });
  }

  function focusAgenda() {
    const heading = departuresHeading.current;
    if (!heading) return;
    setExpanded(true);
    const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    heading.scrollIntoView({ behavior, block: 'start' });
    heading.focus({ preventScroll: true });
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
        <div className={styles.today}>
          <time dateTime={today}>{longDate.format(now)}</time>
          <a href="#contract-calendar-heading"><Icon name="calendar" />Ir al calendario</a>
        </div>
      </header>
      <div className={styles.workspace}>
        <DashboardPanel
          id="occupancy-heading"
          title="Habitaciones de ambos pisos"
          description={occupiedInMaintenance.length > 0 && `Con huéspedes y en mantenimiento: ${occupiedInMaintenance.map(roomName).join(', ')}.`}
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
        <ShiftDashboard
          className={styles.panel}
          rooms={rooms}
          metrics={metrics}
          checkingArrivals={arrivals.state === 'loading'}
          onGoToAgenda={focusAgenda}
          onGoToArrivals={focusArrivals}
        />
        <div className={styles.planning}>
          <DashboardPanel
            id="departures-heading"
            title="Agenda de salidas"
            headingRef={departuresHeading}
            action={departures.data?.length > previewSize && (
              <Button aria-expanded={expanded} aria-controls="departure-rows" onClick={() => setExpanded(!expanded)}>
                {expanded ? 'Mostrar menos' : `Ver todas (${departures.data.length})`}
                <Icon name="chevronRight" />
              </Button>
            )}
            description={departures.data?.length ? 'Salidas registradas hoy y previstas para los próximos 7 días.' : undefined}
            resource={departures}
            subject="las próximas salidas"
          >
            <Feedback error={notice?.error}>{notice?.message}</Feedback>
            {departures.data?.length ? (
              <DepartureAgenda departures={departures.data} expanded={expanded} onAction={(departure, mode) => {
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
          <ContractCalendar className={styles.panel} rooms={rooms.data} today={today}
            currentWeek={currentWeek} onContractsChanged={refreshArrivals}>
            <Arrivals arrivals={arrivals} detailsRef={arrivalsRef} onRetry={refreshArrivals} />
          </ContractCalendar>
        </div>
      </div>
      {operation && (
        <DepartureDialog
          key={`${operation.mode}-${operation.departure.id}-${operation.initialNewEnd ?? ''}`}
          {...operation}
          onClose={() => setOperation(null)}
          onFinished={finished}
          onRefresh={refreshReception}
        />
      )}
    </div>
  );
}
