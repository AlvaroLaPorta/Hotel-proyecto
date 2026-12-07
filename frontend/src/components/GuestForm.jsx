import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { todayISO } from '../dates';
import { Actions, Button, Feedback, Field } from './UI';
import styles from './GuestForm.module.css';

const textFields = [
  ['nombre', 'Nombre', true],
  ['apellido', 'Apellido', true],
  ['telefono', 'Teléfono'],
  ['empresa', 'Empresa'],
];

export default function GuestForm({ guest, checkIn, rooms, onSave, onCancel, busy, children }) {
  const [values, setValues] = useState(() => ({
    dni: guest?.dni || '',
    ...Object.fromEntries([...textFields.map(([name]) => name), 'direccion'].map((name) => [name, guest?.[name] || ''])),
    hospedaje_desde: guest?.hospedaje_desde || (checkIn ? todayISO() : ''),
    hospedaje_hasta: guest?.hospedaje_hasta || '',
    ...(rooms && { habitacion_id: guest?.habitacion_id || '' }),
  }));
  const [lookup, setLookup] = useState(null);
  const [searchRevision, searchAgain] = useState(0);
  const dni = values.dni.trim();

  useEffect(() => {
    if (!checkIn || !dni) return;
    const controller = new AbortController();
    async function search() {
      try {
        const result = await api.findGuest(dni, controller.signal);
        if (controller.signal.aborted) return;
        if (result.found) {
          const { nombre, apellido, telefono, empresa, direccion } = result.cliente;
          setValues((previous) => ({ ...previous, nombre, apellido, telefono, empresa, direccion }));
        }
        setLookup({ dni, found: result.found, message: result.found
          ? `Cliente encontrado: ${result.cliente.nombre} ${result.cliente.apellido}`
          : 'DNI sin registrar. El check-in creará un cliente.' });
      } catch (error) {
        if (!controller.signal.aborted) setLookup({ dni, error: error.message });
      }
    }

    const timer = setTimeout(search, searchRevision ? 0 : 400);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [checkIn, dni, searchRevision]);

  function control(name) {
    return {
      name,
      value: values[name],
      onChange: (event) => {
        const { value } = event.target;
        setValues((previous) => {
          if (checkIn && name === 'dni' && lookup?.found && value.trim() !== lookup.dni) {
            return { ...previous, dni: value, nombre: '', apellido: '', telefono: '', empresa: '', direccion: '' };
          }
          return { ...previous, [name]: value };
        });
        if (name === 'dni' && value.trim() !== dni) {
          setLookup(null);
          searchAgain(0);
        }
      },
    };
  }

  return (
    <form className={styles.form} onSubmit={(event) => {
      event.preventDefault();
      onSave(rooms ? { ...values, habitacion_id: Number(values.habitacion_id) || null } : values);
    }}>
      <fieldset disabled={busy}>
        <div className={styles.search}>
          <Field label="DNI"><input {...control('dni')} inputMode="numeric" maxLength={20} autoFocus={checkIn} /></Field>
          {checkIn && <Button onClick={() => searchAgain((value) => value + 1)} disabled={!dni}>Buscar DNI</Button>}
        </div>
        {checkIn && dni === lookup?.dni && <Feedback error={lookup.error}>{lookup.message}</Feedback>}
        <div className={styles.grid}>
          {textFields.map(([name, label, required]) => (
            <Field key={name} label={label}><input {...control(name)} required={required} type={name === 'telefono' ? 'tel' : 'text'} /></Field>
          ))}
        </div>
        <Field label="Dirección"><input {...control('direccion')} /></Field>
        {rooms && (
          <Field label="Habitación">
            <select {...control('habitacion_id')}>
              <option value="">Sin asignar</option>
              {guest?.habitacion_id && <option value={guest.habitacion_id}>Habitación {guest.habitacion_numero} (actual)</option>}
              {rooms.filter((room) => room.id !== guest?.habitacion_id).map((room) => (
                <option key={room.id} value={room.id}>Habitación {room.numero} · Piso {room.piso}</option>
              ))}
            </select>
          </Field>
        )}
        <div className={styles.grid}>
          <Field label="Desde"><input {...control('hospedaje_desde')} type="date" /></Field>
          <Field label="Hasta"><input {...control('hospedaje_hasta')} type="date" min={values.hospedaje_desde || undefined} /></Field>
        </div>
      </fieldset>
      <Actions>
        <Button onClick={onCancel} disabled={busy}>Cancelar</Button>
        {children}
        <Button variant="primary" type="submit" disabled={busy}>{checkIn ? 'Check-in' : 'Guardar'}</Button>
      </Actions>
    </form>
  );
}
