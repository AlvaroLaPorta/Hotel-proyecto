import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import Icon from '../../components/Icon';
import { Actions, Button, Feedback, Field } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import { useResource } from '../../hooks/useResource';
import { formatDate, isCalendarDate, localDateISO } from '../../utils/dates';
import { normalizeDni } from '../../utils/dni';
import DniMatches from './DniMatches';
import styles from './Recepcion.module.css';
import { useDniLookup } from './useDniLookup';

function reservedCompanies(periods) {
  return [...new Set(periods.map(({ empresa }) => empresa))].join(', ');
}

function Companion({ index, number, holderDni, companies, onChange }) {
  const [dni, setDni] = useState('');
  const [exactDni, setExactDni] = useState(null);
  const [name, setName] = useState('');
  const [surname, setSurname] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [newCompanyId, setNewCompanyId] = useState(null);
  const input = useRef(null);
  const normalizedDni = normalizeDni(dni);
  const isHolder = normalizedDni && normalizedDni === holderDni;
  const lookup = useDniLookup(isHolder ? '' : dni, exactDni);
  const guest = lookup.result?.guest;
  const hasMatches = Boolean(lookup.result?.matches?.length);
  const lookupError = lookup.result?.error;
  const companyId = guest ? guest.empresa_id ?? null : newCompanyId;
  const mismatch = guest && [[name, guest.nombre], [surname, guest.apellido]].some(([entered, saved]) =>
    entered.trim() && entered.trim().localeCompare(saved, 'es-AR', { sensitivity: 'accent' }) !== 0);
  const blocked = Boolean(!normalizedDni || isHolder || lookup.pending || lookupError || hasMatches || (mismatch && !reviewed)
    || (guest?.activo && guest.habitacion_id) || (!guest && (!name.trim() || !surname.trim())));

  const fullName = guest ? `${guest.nombre} ${guest.apellido}` : `${name.trim()} ${surname.trim()}`.trim();
  useEffect(() => {
    onChange(index, { companyId, blocked, guest, fullName });
    return () => onChange(index, undefined);
  }, [companyId, blocked, guest, fullName, index, onChange]);

  function pick(value) {
    const exact = normalizeDni(value);
    setReviewed(false);
    setExactDni(exact);
    setDni(exact);
    input.current.focus();
  }

  return (
    <fieldset className={styles.companion}>
      <legend>Huésped {number}</legend>
      <Field label="DNI">
        <input ref={input} name={`dni-${index}`} required value={dni} onChange={(event) => {
          setReviewed(false);
          setExactDni(null);
          setDni(event.target.value);
        }} inputMode="numeric" maxLength={20} autoComplete="off" />
      </Field>
      {lookup.pending && <Feedback>Buscando DNI…</Feedback>}
      {isHolder && <Feedback error="Este DNI es del titular. Revisá «El titular se hospeda» o ingresá el DNI de otra persona." />}
      {lookupError && <Actions><Feedback error={lookupError} /><Button onClick={lookup.retry}>Reintentar</Button></Actions>}
      <DniMatches result={lookup.result} onPick={pick} onUseDni={() => pick(dni)} />
      {guest && (
        <p className={styles.found}>
          <strong>{guest.nombre} {guest.apellido}</strong>
          <span>{guest.empresa || 'Sin empresa'}</span>
          {guest.archivado && <span>Ficha archivada. Se reactivará al registrar el ingreso.</span>}
          {guest.activo && guest.habitacion_id && <span>Estadía activa en habitación {guest.habitacion_numero}</span>}
        </p>
      )}
      {mismatch && (
        <label className={styles.check}>
          <input type="checkbox" required checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} />
          Escribiste {[name.trim(), surname.trim()].filter(Boolean).join(' ')}. Confirmo que el DNI corresponde a {guest.nombre} {guest.apellido}.
        </label>
      )}
      {!guest && !hasMatches && !isHolder && (
        <div className={styles.fields}>
          <Field label="Nombre"><input name={`nombre-${index}`} required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <Field label="Apellido"><input name={`apellido-${index}`} required maxLength={100} value={surname} onChange={(event) => setSurname(event.target.value)} /></Field>
          {companies.length > 0 && (
            <Field label="Empresa">
              <select name={`empresa-${index}`} value={newCompanyId ?? ''} onChange={(event) => {
                setNewCompanyId(event.target.value ? Number(event.target.value) : null);
              }}>
                <option value="">Sin empresa</option>
                {companies.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
              </select>
            </Field>
          )}
        </div>
      )}
    </fieldset>
  );
}

export default function CheckIn({ availableRooms, initialGuest, onRegister, onSaved, onRefresh }) {
  const [picked, setPicked] = useState(initialGuest ?? null);
  const [dni, setDni] = useState(initialGuest?.dni ?? '');
  const [exactDni, setExactDni] = useState(null);
  const [holderStays, setHolderStays] = useState(true);
  const [people, setPeople] = useState('1');
  const [roomId, setRoomId] = useState('');
  const [arrival, setArrival] = useState(() => localDateISO());
  const [departure, setDeparture] = useState('');
  const [companionData, setCompanionData] = useState({});
  const onCompanionChange = useCallback((index, value) => {
    setCompanionData((previous) => ({ ...previous, [index]: value }));
  }, []);
  const dniInput = useRef(null);
  const lookup = useDniLookup(picked ? '' : dni, exactDni);
  const holder = picked ?? lookup.result?.guest;
  const holderHasRoom = holder?.activo && holder.habitacion_id;
  const holderMissingDni = Boolean(holderStays && holder && !normalizeDni(holder.dni));
  const action = useAction();
  const maxCapacity = Math.max(1, ...availableRooms.map((room) => room.capacidad));
  const groupSize = Number(people);
  const validSize = Number.isInteger(groupSize) && groupSize >= 1 && groupSize <= maxCapacity;
  const companions = validSize ? groupSize - Number(holderStays) : 0;
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const todayISO = localDateISO(today);
  const limit = isCalendarDate(departure) && departure > todayISO ? departure : localDateISO(tomorrow);
  const contracts = useResource(`/calendario-contratos?${new URLSearchParams({ desde: todayISO, hasta: limit })}`, {
    timeoutMs: 10_000, validate: Array.isArray,
  });
  const companies = useResource('/empresas', { timeoutMs: 10_000, validate: Array.isArray });
  const guests = Array.from({ length: companions }, (_, index) => companionData[index]);
  const companionsReady = guests.every((entry) => entry && !entry.blocked);
  const companiesOfGuests = guests.filter(Boolean).map(({ companyId }) => companyId);
  if (holder && holderStays) companiesOfGuests.push(holder.empresa_id ?? null);
  const periodsByRoom = new Map();
  for (const period of contracts.data ?? []) {
    if (period.hasta <= todayISO || period.desde >= limit) continue;
    for (const { id } of period.habitaciones) {
      if (!periodsByRoom.has(id)) periodsByRoom.set(id, []);
      periodsByRoom.get(id).push(period);
    }
  }
  const suitableRooms = validSize ? availableRooms.filter((room) => room.capacidad >= groupSize) : [];
  const blockedRooms = new Map();
  const eligibleRooms = suitableRooms.filter((room) => {
    const conflict = periodsByRoom.get(room.id)?.find((period) => period.empresa_id === null
      || companiesOfGuests.some((id) => id !== period.empresa_id));
    if (conflict) blockedRooms.set(room.id, conflict);
    return !conflict;
  });
  const selectedRoom = eligibleRooms.find((room) => String(room.id) === roomId);
  const selectedConflict = blockedRooms.get(Number(roomId));
  const selectedPeriods = periodsByRoom.get(selectedRoom?.id);
  const canSubmit = holder && selectedRoom && contracts.data && !contracts.error && !(holderStays && holderHasRoom) && !holderMissingDni && companionsReady;

  function changeDni(value) {
    setArrival(localDateISO());
    setDni(value);
    setPicked(null);
    setExactDni(null);
    action.clearError();
  }

  function pickDni(value) {
    const exact = normalizeDni(value);
    changeDni(exact);
    setExactDni(exact);
    dniInput.current.focus();
  }

  function searchExactDni() {
    if (exactDni === normalizeDni(dni)) lookup.retry();
    else pickDni(dni);
  }

  async function submit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    const form = new FormData(event.currentTarget);
    const result = await action.run(() => api.checkInGroup({
      titular_id: holder.id,
      titular_version: holder.version,
      titular_se_hospeda: holderStays,
      habitacion_id: selectedRoom.id,
      hospedaje_desde: form.get('entrada'),
      hospedaje_hasta: form.get('salida'),
      huespedes: guests.map(({ guest, companyId }, index) => ({
        dni: form.get(`dni-${index}`),
        cliente_id: guest?.id ?? null,
        version: guest?.version ?? null,
        nombre: guest?.nombre ?? form.get(`nombre-${index}`),
        apellido: guest?.apellido ?? form.get(`apellido-${index}`),
        empresa_id: companyId,
      })),
    }));
    if (result) onSaved(result);
    else {
      contracts.reload();
      onRefresh();
    }
  }

  return (
    <form className={styles.flow} onSubmit={submit} onKeyDown={(event) => {
      if (event.key === 'Enter' && event.target === dniInput.current) {
        event.preventDefault();
        if (!holder && normalizeDni(dni)) searchExactDni();
      }
    }}>
      <fieldset className={styles.formFields} disabled={action.busy}>
        <section className={styles.lookup} aria-labelledby="reservation-holder">
          <h2 id="reservation-holder" className={styles.lookupHeading}><Icon name="clients" />Titular de la reserva</h2>
          <div className={styles.lookupFields}>
            <Field label="DNI del titular">
              <input ref={dniInput} value={dni} onChange={(event) => changeDni(event.target.value)} inputMode="numeric" maxLength={20}
                autoComplete="off" placeholder="Ingresá algunos dígitos" autoFocus={!initialGuest} />
            </Field>
            <Button onClick={searchExactDni} disabled={Boolean(holder) || !normalizeDni(dni)}>Buscar DNI exacto</Button>
          </div>
          {lookup.pending && <Feedback>Buscando DNI…</Feedback>}
          {lookup.result?.error && <Feedback error={lookup.result.error} />}
          <DniMatches result={lookup.result} onPick={pickDni} />
          {holder ? (
            <div className={styles.holderInfo}>
              <div>
                <strong>{holder.nombre} {holder.apellido}</strong>
                <p>{holderHasRoom ? `Ya se hospeda en la habitación ${holder.habitacion_numero}` : holder.dni ? `DNI ${holder.dni}` : 'Sin DNI registrado'}</p>
                <p>{holder.empresa || 'Sin empresa'}</p>
                {holder.archivado && <p>Ficha archivada. Se reactivará al registrar el ingreso.</p>}
              </div>
              <Button onClick={() => { changeDni(''); dniInput.current.focus(); }}>Cambiar titular</Button>
            </div>
          ) : lookup.result && !lookup.result.error && !lookup.result.matches.length && (
            <Actions>
              <Feedback>No hay coincidencias. Para registrar un cliente, revisá el DNI completo.</Feedback>
              <Button onClick={() => onRegister(normalizeDni(dni))}>Registrar cliente</Button>
            </Actions>
          )}
        </section>

        {holder && (
          <>
            <section className={styles.panel} aria-labelledby="checkin-stay">
              <h2 id="checkin-stay">Estadía</h2>
              <div className={styles.fields}>
                <Field label="Entrada">
                  <input type="date" name="entrada" value={arrival} onChange={(event) => setArrival(event.target.value)} max={todayISO} required />
                </Field>
                <Field label="Salida prevista">
                  <input type="date" name="salida" value={departure} min={todayISO} required
                    onChange={(event) => setDeparture(event.target.value)} />
                </Field>
              </div>
              <div className={styles.fields}>
                <Field label="Personas alojadas">
                  <input type="number" value={people} min={1} max={maxCapacity} onChange={(event) => setPeople(event.target.value)} required />
                </Field>
                <Field label="Habitación">
                  <select value={selectedRoom ? roomId : ''} onChange={(event) => setRoomId(event.target.value)} required>
                    <option value="">Elegí una habitación</option>
                    {eligibleRooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        Habitación {room.numero} · Piso {room.piso}{periodsByRoom.has(room.id)
                          ? ` · ${reservedCompanies(periodsByRoom.get(room.id))}` : ''}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {selectedRoom && <p className={styles.capacity}>Cupo de la habitación: {selectedRoom.capacidad} {selectedRoom.capacidad === 1 ? 'persona' : 'personas'}.</p>}
              {selectedPeriods && <p className={styles.capacity}>Habitación reservada para {reservedCompanies(selectedPeriods)}.</p>}
              {contracts.loading && <Feedback>Consultando reservas de empresa…</Feedback>}
              {contracts.error && <Actions><Feedback error="No se pudieron consultar las reservas de empresa." /><Button onClick={contracts.reload}>Reintentar</Button></Actions>}
              {selectedConflict && <Feedback>La habitación elegida está reservada para {selectedConflict.empresa}. Elegí otra habitación.</Feedback>}
              {!eligibleRooms.length && !contracts.loading && !contracts.error && <Feedback>{blockedRooms.size
                ? 'Las habitaciones con cupo para el grupo están reservadas para otras empresas.'
                : 'No hay habitaciones libres con el cupo indicado.'}</Feedback>}
            </section>
            <section className={styles.panel} aria-labelledby="checkin-guests">
              <h2 id="checkin-guests">Huéspedes alojados</h2>
              <label className={styles.check}>
                <input type="checkbox" checked={holderStays} onChange={(event) => setHolderStays(event.target.checked)} />
                El titular se hospeda
              </label>
              {holderStays && <p className={styles.found}><strong>{holder.nombre} {holder.apellido}</strong><span>Titular alojado</span></p>}
              {holderStays && holderHasRoom && <Feedback error="Cerrá la estadía activa del titular antes de registrar otro ingreso." />}
              {holderMissingDni && <Feedback error="El titular necesita un DNI registrado para hospedarse. Editá su ficha en Clientes o desmarcá esta opción." />}
              {Array.from({ length: companions }, (_, index) => (
                <Companion key={index} index={index} number={index + 1 + Number(holderStays)}
                  holderDni={normalizeDni(holder.dni)} companies={companies.data ?? []}
                  onChange={onCompanionChange} />
              ))}
            </section>
            {canSubmit && arrival && departure && (
              <section className={`${styles.panel} ${styles.summary}`} aria-labelledby="checkin-summary">
                <h2 id="checkin-summary">Resumen del ingreso</h2>
                <p><strong>Habitación {selectedRoom.numero} · Piso {selectedRoom.piso}</strong></p>
                <p>Entrada {formatDate(arrival)} · Salida prevista {formatDate(departure)}</p>
                <p>Titular · {holder.nombre} {holder.apellido}{!holderStays && ' (no se hospeda)'}</p>
                <p>Huéspedes ({groupSize}) · {[
                  ...(holderStays ? [`${holder.nombre} ${holder.apellido}`] : []),
                  ...guests.map(({ fullName }) => fullName),
                ].join(', ')}</p>
              </section>
            )}
            <Actions>
              <Button type="submit" variant="primary" disabled={!canSubmit}>
                {action.busy ? 'Registrando ingreso…' : 'Confirmar check-in'}
              </Button>
            </Actions>
          </>
        )}
      </fieldset>
      <Feedback error={action.error} />
    </form>
  );
}
