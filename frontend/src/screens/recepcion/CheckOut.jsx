import { useState } from 'react';
import { api } from '../../api/client';
import { Actions, Button, Confirmation, Feedback, Field, Modal } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import { formatDate } from '../../utils/dates';
import styles from './Recepcion.module.css';

function matchesRoom(room, query) {
  if (!query) return true;
  if (/^\d+$/.test(query) && room.numero === Number(query)) return true;
  return room.clientes_activos.some((guest) =>
    guest.dni === query || guest.ingreso?.dni_titular === query
    || `${guest.nombre} ${guest.apellido}`.toLowerCase().includes(query)
    || guest.ingreso?.titular.toLowerCase().includes(query),
  );
}

export default function CheckOut({ rooms, onSaved, onRefresh }) {
  const [search, setSearch] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const action = useAction();
  const occupied = rooms.filter((room) => room.clientes_activos.length > 0);
  const results = occupied.filter((room) => matchesRoom(room, search.trim().toLowerCase()));

  function ask(room, guest) {
    action.clearError();
    setConfirmation({ room, guest });
  }

  async function checkout() {
    const { room, guest } = confirmation;
    const result = await action.run(() => guest
      ? api.checkOutGuest(guest.id, room.id)
      : api.checkOutRoom(room.id, room.clientes_activos.map(({ id }) => id)));
    if (result) {
      setConfirmation(null);
      onSaved(guest
        ? `Check-out de ${guest.nombre} ${guest.apellido} registrado.`
        : `Check-out de la habitación ${room.numero} registrado.`);
    } else {
      onRefresh();
    }
  }

  return (
    <div className={styles.flow}>
      <div className={styles.lookup} role="search" aria-label="Buscar estadías activas">
        <Field label="DNI, nombre o número de habitación">
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </Field>
      </div>
      {results.length === 0 && (
        <Feedback>{occupied.length ? 'No encontramos estadías activas para esa búsqueda.' : 'No hay huéspedes alojados.'}</Feedback>
      )}
      {results.map((room) => (
        <section key={room.id} className={styles.panel} aria-labelledby={`checkout-room-${room.id}`}>
          <div className={styles.roomHeading}>
            <div>
              <h2 id={`checkout-room-${room.id}`}>Habitación {room.numero}</h2>
              <p>{room.clientes_activos.length} {room.clientes_activos.length === 1 ? 'persona alojada' : 'personas alojadas'}</p>
            </div>
            <Button onClick={() => ask(room)}>Check-out de toda la habitación</Button>
          </div>
          <ul className={styles.guestList}>
            {room.clientes_activos.map((guest) => (
              <li key={guest.id}>
                <div>
                  <strong>{guest.nombre} {guest.apellido}</strong>
                  {guest.dni && <p>DNI {guest.dni}</p>}
                  {guest.ingreso && <p>Titular de la reserva: {guest.ingreso.titular}</p>}
                  <p>{guest.hospedaje_hasta ? `Salida prevista: ${formatDate(guest.hospedaje_hasta)}` : 'Sin fecha de salida'}</p>
                </div>
                <Button
                  aria-label={`Check-out de ${guest.nombre} ${guest.apellido}`}
                  onClick={() => ask(room, guest)}
                >
                  Check-out
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {confirmation && (
        <Modal title="Confirmar check-out" onClose={() => setConfirmation(null)} busy={action.busy}>
          <Confirmation label="Confirmar check-out" onCancel={() => setConfirmation(null)} onConfirm={checkout} busy={action.busy}>
            {confirmation.guest
              ? `¿Registrar la salida de ${confirmation.guest.nombre} ${confirmation.guest.apellido}?`
              : `¿Registrar la salida de todas las personas alojadas en la habitación ${confirmation.room.numero}?`}
          </Confirmation>
          <Feedback error={action.error} />
        </Modal>
      )}
    </div>
  );
}
