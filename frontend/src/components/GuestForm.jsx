import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { localDateISO } from '../utils/dates';
import { Actions, Button, Feedback, Field } from './UI';
import styles from './GuestForm.module.css';

const textFields = [
  ['nombre', 'Nombre', true],
  ['apellido', 'Apellido', true],
  ['telefono', 'Teléfono'],
  ['empresa', 'Empresa'],
];

function contactValues(guest) {
  return Object.fromEntries(textFields.map(([name]) => [name, guest?.[name] || '']));
}

export default function GuestForm({ guest, initialDni, checkIn, editStay, onSave, onCancel, onOpenGuest, busy }) {
  const showStay = checkIn || editStay;
  const [values, setValues] = useState(() => ({
    dni: guest?.dni ?? initialDni ?? '',
    ...contactValues(guest),
    ...(showStay && {
      hospedaje_desde: guest?.hospedaje_desde || (checkIn ? localDateISO() : ''),
      hospedaje_hasta: guest?.hospedaje_hasta || '',
    }),
  }));
  const [lookup, setLookup] = useState(null);
  const [searchRevision, searchAgain] = useState(0);
  const dni = values.dni.trim();
  const lookupEnabled = checkIn || Boolean(onOpenGuest);
  const matchedGuest = lookup?.dni === dni ? lookup.guest : null;
  const lookupPending = lookupEnabled && Boolean(dni) && lookup?.dni !== dni;
  const openExisting = Boolean(onOpenGuest && matchedGuest);
  const submitDisabled = busy || lookupPending || openExisting;

  useEffect(() => {
    if (!lookupEnabled || !dni) return;
    const controller = new AbortController();
    async function search() {
      try {
        const result = await api.findGuest(dni, controller.signal);
        if (controller.signal.aborted) return;
        if (result.found) {
          setValues((previous) => previous.dni.trim() === dni
            ? { ...previous, ...contactValues(result.cliente) }
            : previous);
        }
        setLookup({ dni, guest: result.cliente });
      } catch (error) {
        if (!controller.signal.aborted) setLookup({ dni, error: error.message });
      }
    }

    const timer = setTimeout(search, searchRevision ? 0 : 400);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [lookupEnabled, dni, searchRevision]);

  function control(name) {
    return {
      name,
      value: values[name],
      onChange: (event) => {
        const { value } = event.target;
        const dniChanged = name === 'dni' && value.trim() !== dni;
        setValues((previous) => ({
          ...previous,
          ...(dniChanged && matchedGuest && contactValues()),
          [name]: value,
        }));
        if (dniChanged) {
          setLookup(null);
          searchAgain(0);
        }
      },
    };
  }

  return (
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      if (submitDisabled) return;
      onSave(values);
    }}>
      <fieldset disabled={busy}>
        <div className={styles.search}>
          <Field label="DNI"><input {...control('dni')} inputMode="numeric" maxLength={20} autoFocus={lookupEnabled} /></Field>
          {lookupEnabled && <Button onClick={() => searchAgain((value) => value + 1)} disabled={!dni}>Buscar DNI</Button>}
        </div>
        {lookupPending && <Feedback>Buscando DNI…</Feedback>}
        {lookupEnabled && dni === lookup?.dni && (
          matchedGuest ? (
            <div className={styles.lookupResult}>
              <p role="status">Cliente encontrado: <strong>{matchedGuest.nombre} {matchedGuest.apellido}</strong></p>
              {onOpenGuest && <Button onClick={() => onOpenGuest(matchedGuest)}>Abrir ficha</Button>}
            </div>
          ) : <Feedback error={lookup.error}>DNI sin registrar. Completá el nombre y el apellido.</Feedback>
        )}
        <div className={styles.grid}>
          {textFields.map(([name, label, required]) => (
            <Field key={name} label={label}>
              <input {...control(name)} required={required} readOnly={openExisting} type={name === 'telefono' ? 'tel' : 'text'} />
            </Field>
          ))}
        </div>
        {showStay && (
          <div className={styles.grid}>
            <Field label="Desde"><input {...control('hospedaje_desde')} type="date" /></Field>
            <Field label="Hasta"><input {...control('hospedaje_hasta')} type="date" min={values.hospedaje_desde || undefined} /></Field>
          </div>
        )}
      </fieldset>
      <Actions>
        <Button onClick={onCancel} disabled={busy}>Cancelar</Button>
        {!openExisting && <Button variant="primary" type="submit" disabled={submitDisabled}>{checkIn ? 'Check-in' : 'Guardar'}</Button>}
      </Actions>
    </form>
  );
}
