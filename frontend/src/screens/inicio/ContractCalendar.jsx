import { useRef, useState } from 'react';
import { api } from '../../api/client';
import Icon from '../../components/Icon';
import { Actions, Button, Confirmation, Feedback, Field, Modal } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import { useResource } from '../../hooks/useResource';
import { formatDate, isCalendarDate, localDateISO } from '../../utils/dates';
import { roomName, roomNumber, roomStatus } from '../habitaciones/roomStatus';
import CompanyDirectory from './CompanyDirectory';
import styles from './ContractCalendar.module.css';

const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const dayLabel = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
const weekLabel = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

function calendarDate(value) {
  return new Date(`${value}T12:00:00`);
}

function moveDay(date, days) {
  const next = calendarDate(date);
  next.setDate(next.getDate() + days);
  return localDateISO(next);
}

function staysOn(period, date) {
  return period.desde <= date && date < period.hasta;
}

function PeriodEditor({ period, date, rooms, companies, onClose, onSaved }) {
  const action = useAction();
  const [start, setStart] = useState(period?.desde ?? date);

  async function save(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const saved = await action.run(() => api.saveContractPeriod(period?.id, {
      empresa_id: Number(fields.get('empresa_id')),
      desde: fields.get('desde'),
      hasta: fields.get('hasta'),
      habitaciones_ids: fields.getAll('habitaciones').map(Number),
    }));
    if (saved) onSaved(saved);
  }

  return (
    <Modal title={period ? 'Editar período de contrato' : 'Cargar período de contrato'} busy={action.busy} onClose={onClose}>
      <form className={styles.form} onSubmit={save}>
        <Field label="Empresa">
          <select name="empresa_id" defaultValue={period?.empresa_id ?? ''} required autoFocus>
            <option value="">Elegí una empresa</option>
            {companies.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
          </select>
        </Field>
        <div className={styles.dateFields}>
          <Field label="Entrada pactada">
            <input type="date" name="desde" value={start} max="9999-12-30" onChange={(event) => setStart(event.target.value)} required />
          </Field>
          <Field label="Salida pactada">
            <input type="date" name="hasta" defaultValue={period?.hasta ?? moveDay(date, 1)}
              min={isCalendarDate(start) ? moveDay(start, 1) : undefined} max="9999-12-31" required />
          </Field>
        </div>
        <fieldset className={styles.roomFieldset}>
          <legend>Habitaciones pactadas</legend>
          <div className={styles.roomChoices}>
            {rooms.map((room) => (
              <label key={room.id}>
                <input type="checkbox" name="habitaciones" value={room.id} aria-label={roomName(room)}
                  defaultChecked={period?.habitaciones.some(({ id }) => id === room.id)} />
                {roomNumber(room)}
              </label>
            ))}
          </div>
        </fieldset>
        <Feedback error={action.error} />
        <Actions>
          <Button onClick={onClose} disabled={action.busy}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={action.busy}>{action.busy ? 'Guardando…' : 'Guardar período'}</Button>
        </Actions>
      </form>
    </Modal>
  );
}

function PeriodRemoval({ period, onClose, onRemoved }) {
  const action = useAction();

  async function remove() {
    if (await action.run(() => api.deleteContractPeriod(period.id))) onRemoved();
  }

  return (
    <Modal title="Quitar período del calendario" busy={action.busy} onClose={onClose}>
      <Confirmation label="Quitar período" onCancel={onClose} onConfirm={remove} busy={action.busy}
        details={<Feedback error={action.error} />}>
        Se quitará el período de {period.empresa} del {formatDate(period.desde)} al {formatDate(period.hasta)}.
      </Confirmation>
    </Modal>
  );
}

export default function ContractCalendar({ className, rooms }) {
  const today = localDateISO();
  const [date, setDate] = useState(today);
  const [editor, setEditor] = useState(null);
  const [removal, setRemoval] = useState(null);
  const [showCompanies, setShowCompanies] = useState(false);
  const [notice, setNotice] = useState('');
  const heading = useRef(null);
  const monday = moveDay(date, -((calendarDate(date).getDay() + 6) % 7));
  const days = weekdays.map((label, index) => ({ label, value: moveDay(monday, index) }))
    .filter(({ value }) => isCalendarDate(value));
  const sunday = days.at(-1).value;
  const previousWeek = moveDay(date, -7);
  const nextWeek = moveDay(date, 7);
  const path = `/calendario-contratos?${new URLSearchParams({ desde: monday, hasta: sunday })}`;
  const periods = useResource(path, { timeoutMs: 10_000, validate: Array.isArray });
  const companies = useResource('/empresas', { timeoutMs: 10_000, validate: Array.isArray });
  const selected = periods.data?.filter((period) => period.desde <= date && date <= period.hasta);
  const contractRooms = rooms?.filter((room) => Number.isSafeInteger(room.id) && roomStatus(room) !== 'special') ?? [];

  function selectDay(value) {
    setDate(value);
    setNotice('');
  }

  function saved(period) {
    setEditor(null);
    if (date < period.desde || date > period.hasta) setDate(period.desde);
    setNotice('Período guardado.');
    periods.reload();
  }

  function removed() {
    setRemoval(null);
    setNotice('Período quitado del calendario.');
    periods.reload();
    requestAnimationFrame(() => heading.current?.focus());
  }

  return (
    <section className={className} aria-labelledby="contract-calendar-heading">
      <header className={styles.heading}>
        <div className={styles.headingCopy}>
          <h2 ref={heading} id="contract-calendar-heading" tabIndex={-1}>Calendario de contratos</h2>
          <p className={styles.hint}>Fechas y habitaciones pactadas por empresa.</p>
        </div>
        <Actions>
          <Button onClick={() => setShowCompanies(true)}>Empresas</Button>
          <Button onClick={() => setEditor({})} disabled={!companies.data?.length || !contractRooms.length || !isCalendarDate(moveDay(date, 1))}>Cargar período</Button>
        </Actions>
      </header>
      {companies.data?.length === 0 && <p className={styles.hint}>Registrá una empresa para cargar un período.</p>}
      <div className={styles.toolbar}>
        <div className={styles.weekControls}>
          <Button onClick={() => selectDay(previousWeek)} disabled={!isCalendarDate(previousWeek)} aria-label="Semana anterior"><Icon name="chevronLeft" /></Button>
          <Button onClick={() => selectDay(nextWeek)} disabled={!isCalendarDate(nextWeek)} aria-label="Semana siguiente"><Icon name="chevronRight" /></Button>
          <Button onClick={() => selectDay(today)}>Hoy</Button>
        </div>
        <p className={styles.weekRange} aria-live="polite">{weekLabel.formatRange(calendarDate(monday), calendarDate(sunday))}</p>
        <label className={styles.jump}>
          <span>Ir a fecha</span>
          <input type="date" max="9999-12-31" value={date} onChange={(event) => {
            if (isCalendarDate(event.target.value)) selectDay(event.target.value);
          }} />
        </label>
      </div>
      <div className={styles.week} role="group" aria-label="Habitaciones pactadas por noche">
        {days.map(({ label, value }) => {
          const count = periods.data?.reduce((total, period) => total + (staysOn(period, value) ? period.habitaciones.length : 0), 0);
          return (
            <button type="button" key={value} onClick={() => selectDay(value)} aria-pressed={value === date}
              aria-current={value === today ? 'date' : undefined}
              aria-label={`${dayLabel.format(calendarDate(value))}${count == null ? '' : `, ${count} ${count === 1 ? 'habitación pactada' : 'habitaciones pactadas'}`}`}>
              <span className={styles.weekday}>{label}</span>
              <time dateTime={value}>{calendarDate(value).getDate()}</time>
              <span className={styles.nightCount} data-booked={count > 0 || undefined}>{count ?? '—'}</span>
            </button>
          );
        })}
      </div>
      <p className={styles.hint}>Habitaciones pactadas por noche</p>
      <Feedback>{notice}</Feedback>
      {periods.loading && <Feedback>Cargando el calendario…</Feedback>}
      {periods.error && (
        <Actions>
          <Feedback error={periods.data ? 'No se pudo actualizar el calendario.' : 'No se pudo cargar el calendario.'} />
          <Button onClick={periods.reload} disabled={periods.pending}>Reintentar calendario</Button>
        </Actions>
      )}
      {selected && (
        <div className={styles.daily} aria-labelledby="contract-day-heading">
          <h3 id="contract-day-heading">{dayLabel.format(calendarDate(date))}</h3>
          {selected.length ? (
            <ul className={styles.periods}>
              {selected.map((period) => (
                <li key={period.id} className={styles.period}>
                  <div className={styles.periodDetail}>
                    <div className={styles.company}>
                      <strong dir="auto">{period.empresa}</strong>
                      <span className={styles.periodState}>{period.hasta === date ? 'Salida pactada'
                        : period.desde === date ? 'Entrada pactada' : 'Noche pactada'}</span>
                    </div>
                    <p className={styles.hint}>{formatDate(period.desde)} al {formatDate(period.hasta)}</p>
                    <p>{period.habitaciones.length === 1 ? 'Habitación' : 'Habitaciones'} {period.habitaciones.map(roomNumber).join(', ')}</p>
                  </div>
                  <Actions>
                    <Button onClick={() => setEditor({ period })} aria-label={`Editar período de ${period.empresa}`} disabled={!companies.data?.length || !contractRooms.length}>Editar</Button>
                    <Button variant="quiet" onClick={() => setRemoval(period)} aria-label={`Quitar período de ${period.empresa}`}>Quitar</Button>
                  </Actions>
                </li>
              ))}
            </ul>
          ) : <p className={styles.hint}>{periods.error ? 'La última consulta no encontró períodos para este día.' : 'No hay períodos pactados para este día.'}</p>}
        </div>
      )}
      {editor && <PeriodEditor period={editor.period} date={date} rooms={contractRooms} companies={companies.data}
        onSaved={saved} onClose={() => setEditor(null)} />}
      {removal && <PeriodRemoval period={removal} onRemoved={removed} onClose={() => setRemoval(null)} />}
      {showCompanies && <CompanyDirectory resource={companies} onClose={() => setShowCompanies(false)} onSaved={() => {
        companies.reload();
        periods.reload();
      }} />}
    </section>
  );
}
