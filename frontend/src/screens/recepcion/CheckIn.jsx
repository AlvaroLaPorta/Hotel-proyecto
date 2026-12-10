import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { Actions, Button, Feedback, Field } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import { localDateISO } from '../../utils/dates';
import styles from './Recepcion.module.css';

function useDniLookup(value) {
  const dni = value.trim();
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!dni) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await api.findGuest(dni, controller.signal);
        if (!controller.signal.aborted) setResult({ dni, revision, guest: response.cliente });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ dni, revision, error: error.message });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [dni, revision]);

  const current = result?.dni === dni && result.revision === revision ? result : null;
  return { result: current, pending: Boolean(dni && !current), retry: () => setRevision((value) => value + 1) };
}

function Companion({ index, number }) {
  const [dni, setDni] = useState('');
  const lookup = useDniLookup(dni);
  const guest = lookup.result?.guest;

  return (
    <fieldset className={styles.companion}>
      <legend>Huésped {number}</legend>
      <Field label="DNI (opcional)">
        <input name={`dni-${index}`} value={dni} onChange={(event) => setDni(event.target.value)} inputMode="numeric" maxLength={20} />
      </Field>
      {lookup.pending && <Feedback>Buscando DNI…</Feedback>}
      {lookup.result?.error && <Actions><Feedback error={lookup.result.error} /><Button onClick={lookup.retry}>Reintentar</Button></Actions>}
      {guest ? (
        <p className={styles.found}>
          <strong>{guest.nombre} {guest.apellido}</strong>
          {guest.activo && guest.habitacion_id && <span>Estadía activa en habitación {guest.habitacion_numero}</span>}
        </p>
      ) : (
        <div className={styles.fields}>
          <Field label="Nombre"><input name={`nombre-${index}`} required maxLength={100} /></Field>
          <Field label="Apellido"><input name={`apellido-${index}`} required maxLength={100} /></Field>
        </div>
      )}
    </fieldset>
  );
}

export default function CheckIn({ availableRooms, initialGuest, onRegister, onSaved, onRefresh }) {
  const [picked, setPicked] = useState(initialGuest ?? null);
  const [dni, setDni] = useState(initialGuest?.dni ?? '');
  const [holderStays, setHolderStays] = useState(true);
  const [people, setPeople] = useState('1');
  const [roomId, setRoomId] = useState('');
  const dniInput = useRef(null);
  const lookup = useDniLookup(picked ? '' : dni);
  const holder = picked ?? lookup.result?.guest;
  const holderHasRoom = holder?.activo && holder.habitacion_id;
  const action = useAction();
  const maxCapacity = Math.max(1, ...availableRooms.map((room) => room.capacidad));
  const groupSize = Number(people);
  const validSize = Number.isInteger(groupSize) && groupSize >= 1 && groupSize <= maxCapacity;
  const eligibleRooms = validSize ? availableRooms.filter((room) => room.capacidad >= groupSize) : [];
  const selectedRoom = eligibleRooms.find((room) => String(room.id) === roomId);
  const companions = validSize ? groupSize - Number(holderStays) : 0;
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

  function changeDni(value) {
    setDni(value);
    setPicked(null);
    action.clearError();
  }

  async function submit(event) {
    event.preventDefault();
    if (!holder || !selectedRoom || (holderStays && holderHasRoom)) return;
    const form = new FormData(event.currentTarget);
    const result = await action.run(() => api.checkInGroup({
      titular_id: holder.id,
      titular_se_hospeda: holderStays,
      habitacion_id: selectedRoom.id,
      hospedaje_desde: form.get('entrada'),
      hospedaje_hasta: form.get('salida'),
      huespedes: Array.from({ length: companions }, (_, index) => ({
        dni: form.get(`dni-${index}`),
        nombre: form.get(`nombre-${index}`),
        apellido: form.get(`apellido-${index}`),
      })),
    }));
    if (result) onSaved(result);
    else onRefresh();
  }

  return (
    <form className={styles.flow} onSubmit={submit} onKeyDown={(event) => {
      if (event.key === 'Enter' && event.target === dniInput.current) {
        event.preventDefault();
        if (!picked && dni.trim()) lookup.retry();
      }
    }}>
      <fieldset className={styles.formFields} disabled={action.busy}>
        <section className={styles.lookup} aria-labelledby="reservation-holder">
          <h2 id="reservation-holder">Titular de la reserva</h2>
          <div className={styles.lookupFields}>
            <Field label="DNI del titular">
              <input ref={dniInput} value={dni} onChange={(event) => changeDni(event.target.value)} inputMode="numeric" maxLength={20} autoFocus={!initialGuest} />
            </Field>
            <Button onClick={lookup.retry} disabled={Boolean(picked) || !dni.trim()}>Buscar DNI</Button>
          </div>
          {lookup.pending && <Feedback>Buscando DNI…</Feedback>}
          {lookup.result?.error && <Feedback error={lookup.result.error} />}
          {holder ? (
            <div className={styles.holderInfo}>
              <div>
                <strong>{holder.nombre} {holder.apellido}</strong>
                <p>{holderHasRoom ? `Ya se hospeda en la habitación ${holder.habitacion_numero}` : holder.dni ? `DNI ${holder.dni}` : 'Sin DNI registrado'}</p>
              </div>
              <Button onClick={() => { changeDni(''); dniInput.current.focus(); }}>Cambiar titular</Button>
            </div>
          ) : lookup.result && !lookup.result.error && (
            <Actions>
              <Feedback>DNI sin registrar.</Feedback>
              <Button onClick={() => onRegister(dni.trim())}>Registrar cliente</Button>
            </Actions>
          )}
        </section>

        {holder && (
          <>
            <section className={styles.panel} aria-labelledby="checkin-stay">
              <h2 id="checkin-stay">Estadía</h2>
              <div className={styles.fields}>
                <Field label="Entrada">
                  <input type="date" name="entrada" defaultValue={localDateISO(today)} max={localDateISO(today)} required />
                </Field>
                <Field label="Salida prevista">
                  <input type="date" name="salida" min={localDateISO(tomorrow)} required />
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
                        Habitación {room.numero} · Piso {room.piso}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {selectedRoom && <p className={styles.capacity}>Cupo de la habitación: {selectedRoom.capacidad} {selectedRoom.capacidad === 1 ? 'persona' : 'personas'}.</p>}
              {!eligibleRooms.length && <Feedback>No hay habitaciones libres con el cupo indicado.</Feedback>}
            </section>
            <section className={styles.panel} aria-labelledby="checkin-guests">
              <h2 id="checkin-guests">Huéspedes alojados</h2>
              <label className={styles.check}>
                <input type="checkbox" checked={holderStays} onChange={(event) => setHolderStays(event.target.checked)} />
                El titular se hospeda
              </label>
              {holderStays && <p className={styles.found}><strong>{holder.nombre} {holder.apellido}</strong><span>Titular alojado</span></p>}
              {holderStays && holderHasRoom && <Feedback error="Cerrá la estadía activa del titular antes de registrar otro ingreso." />}
              {Array.from({ length: companions }, (_, index) => (
                <Companion key={index} index={index} number={index + 1 + Number(holderStays)} />
              ))}
            </section>
            <Actions>
              <Button type="submit" variant="primary" disabled={!selectedRoom || Boolean(holderStays && holderHasRoom)}>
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
