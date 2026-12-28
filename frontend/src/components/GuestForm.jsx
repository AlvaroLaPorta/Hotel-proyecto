import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useResource } from '../hooks/useResource';
import { localDateISO } from '../utils/dates';
import { normalizeDni } from '../utils/dni';
import { Actions, Button, Feedback, Field } from './UI';
import styles from './GuestForm.module.css';

const textFields = [
  ['nombre', 'Nombre', true],
  ['apellido', 'Apellido', true],
  ['telefono', 'Teléfono'],
];

function contactValues(guest) {
  return {
    ...Object.fromEntries(textFields.map(([name]) => [name, guest?.[name] || ''])),
    empresa_id: guest?.empresa_id == null ? '' : String(guest.empresa_id),
  };
}

export default function GuestForm({ roomId, guest, initialDni, checkIn, editStay, onSave, onCancel, onOpenGuest, busy }) {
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
  const companies = useResource('/empresas', { timeoutMs: 10_000, validate: Array.isArray });
  const dni = values.dni.trim();
  const requireDni = Boolean(checkIn || (editStay && guest?.activo));
  const lookupEnabled = checkIn || Boolean(onOpenGuest);
  const matchedGuest = lookup?.dni === dni ? lookup.guest : null;
  const transfer = checkIn && matchedGuest?.activo && matchedGuest.habitacion_id !== roomId;
  const lookupPending = lookupEnabled && Boolean(dni) && lookup?.dni !== dni;
  const openExisting = Boolean(onOpenGuest && matchedGuest);
  const submitDisabled = busy || lookupPending || Boolean(lookup?.error) || openExisting || (requireDni && !normalizeDni(dni));
  const companyInList = companies.data?.some(({ id }) => String(id) === values.empresa_id);

  useEffect(() => {
    if (!lookupEnabled || !dni) return;
    const controller = new AbortController();
    async function search() {
      try {
        const result = await api.findGuest(dni, controller.signal);
        if (controller.signal.aborted) return;
        if (result.found) {
          setValues((previous) => previous.dni.trim() === dni
            ? {
              ...previous, ...contactValues(result.cliente),
              ...(checkIn && result.cliente.activo && {
                hospedaje_desde: result.cliente.habitacion_id === roomId
                  ? result.cliente.hospedaje_desde || localDateISO() : localDateISO(),
                hospedaje_hasta: result.cliente.hospedaje_hasta,
              }),
            }
            : previous);
        }
        setLookup({ dni, guest: result.cliente });
      } catch (error) {
        if (!controller.signal.aborted) setLookup({ dni, error: error.message });
      }
    }

    const timer = setTimeout(search, searchRevision ? 0 : 400);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [lookupEnabled, dni, searchRevision, checkIn, roomId]);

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
          ...(dniChanged && checkIn && matchedGuest?.activo && { hospedaje_desde: localDateISO(), hospedaje_hasta: '' }),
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
      onSave({
        ...values, version: (guest ?? matchedGuest)?.version, cliente_id: matchedGuest?.id,
        empresa_id: values.empresa_id ? Number(values.empresa_id) : null,
      }, transfer ? matchedGuest : null);
    }}>
      <fieldset disabled={busy}>
        <div className={styles.search}>
          <Field label="DNI"><input {...control('dni')} inputMode="numeric" maxLength={20} autoFocus={lookupEnabled} required={requireDni} /></Field>
          {lookupEnabled && <Button onClick={() => searchAgain((value) => value + 1)} disabled={!dni}>Buscar DNI</Button>}
        </div>
        {lookupPending && <Feedback>Buscando DNI…</Feedback>}
        {lookupEnabled && dni === lookup?.dni && (
          matchedGuest ? (
            <div className={styles.lookupResult}>
              <p role="status">Cliente encontrado: <strong>{matchedGuest.nombre} {matchedGuest.apellido}</strong></p>
              {matchedGuest.archivado && <p>Ficha archivada. Se restaurará al ingresar.</p>}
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
          <Field label="Empresa">
            <select {...control('empresa_id')} disabled={openExisting || !companies.data}>
              <option value="">Sin empresa</option>
              {values.empresa_id && !companyInList && (
                <option value={values.empresa_id}>{(matchedGuest ?? guest)?.empresa}</option>
              )}
              {companies.data?.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
            </select>
          </Field>
        </div>
        {companies.error && <Actions><Feedback error="No se pudieron consultar las empresas." /><Button onClick={companies.reload}>Reintentar</Button></Actions>}
        {showStay && (
          <div className={styles.grid}>
            <Field label="Desde"><input {...control('hospedaje_desde')} type="date" max={localDateISO()} readOnly={transfer} required /></Field>
            <Field label="Hasta"><input {...control('hospedaje_hasta')} type="date" min={localDateISO()} /></Field>
          </div>
        )}
      </fieldset>
      <Actions>
        <Button onClick={onCancel} disabled={busy}>Cancelar</Button>
        {!openExisting && <Button variant="primary" type="submit" disabled={submitDisabled}>{transfer ? 'Revisar traslado' : checkIn ? 'Check-in' : 'Guardar'}</Button>}
      </Actions>
    </form>
  );
}
