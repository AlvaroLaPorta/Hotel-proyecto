import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import GuestForm from '../../components/GuestForm';
import { Actions, Button, Confirmation, Feedback, Modal } from '../../components/UI';
import { formatDate } from '../../dates';
import { useAction } from '../../hooks/useAction';
import { Status } from './FloorPlan';
import RoomEditor from './RoomEditor';
import { roomName, roomStatus, specialRooms } from './roomStatus';
import styles from './Habitaciones.module.css';

export default function RoomDetails({ room, headingRef, onClose, onChange }) {
  const [view, setView] = useState(null);
  const [editing, setEditing] = useState(false);
  const editButton = useRef(null);
  const action = useAction();
  const status = roomStatus(room);
  const isSpecial = status === 'special';
  const hasGuests = room.clientes_activos.length > 0;
  const canCheckIn = !isSpecial && !room.en_mantenimiento && room.cantidad_huespedes < room.capacidad;
  const title = roomName(room);

  useEffect(() => {
    headingRef.current?.focus();
  }, [headingRef]);

  function changeView(next) {
    action.clearError();
    setView(next);
  }

  async function commit(operation, message) {
    if (await action.run(operation)) {
      changeView(null);
      onChange(message);
    }
  }

  function toggleMaintenance() {
    const maintenance = !room.en_mantenimiento;
    return commit(() => api.saveRoom(room.id, { en_mantenimiento: maintenance }),
      maintenance ? 'Habitación en mantenimiento.' : 'Mantenimiento retirado.');
  }

  function confirm(title, question, label, operation, message) {
    changeView({ confirm: { title, question, label, operation, message } });
  }

  function closeEditor() {
    setEditing(false);
    editButton.current?.focus();
  }

  return (
    <div className={styles.detailContent}>
      <header className={styles.detailHeader}>
        <h2 id="room-details-heading" ref={headingRef} tabIndex={-1}>{title}</h2>
        <Button variant="quiet" onClick={onClose} aria-label="Cerrar ficha" disabled={action.busy}>Cerrar</Button>
      </header>
      <dl className={styles.roomFacts}>
        <div><dt>Estado</dt><dd><Status status={status} /></dd></div>
        <div><dt>Piso</dt><dd>{room.piso}</dd></div>
        <div><dt>Tipo</dt><dd>{isSpecial ? specialRooms[room.numero] : room.tipo}</dd></div>
        {!isSpecial && <div><dt>Ocupación</dt><dd>{room.cantidad_huespedes} de {room.capacidad} huéspedes</dd></div>}
      </dl>
      {isSpecial && <p className={styles.detailHint}>Espacio de uso interno del hotel.</p>}
      {hasGuests && (
        <div className={styles.roomGuests}>
          <h3>Huéspedes alojados</h3>
          <ul className={styles.guests}>
            {room.clientes_activos.map((guest) => {
              const name = `${guest.nombre} ${guest.apellido}`;
              return (
                <li key={guest.id}>
                  <strong>{name}</strong>
                  <span>{[guest.dni && `DNI ${guest.dni}`, guest.telefono, guest.empresa, guest.direccion].filter(Boolean).join(' · ')}</span>
                  <span>Desde {formatDate(guest.hospedaje_desde)} · Hasta {formatDate(guest.hospedaje_hasta)}</span>
                  <Actions>
                    <Button onClick={() => changeView({ guest })} disabled={action.busy}>Editar</Button>
                    <Button onClick={() => confirm('Check-out de huésped', `¿Confirmar el check-out de ${name}?`, 'Confirmar check-out',
                      () => api.checkOutGuest(guest.id), 'Check-out realizado.')} disabled={action.busy}>Check-out</Button>
                    <Button variant="danger" onClick={() => confirm('Eliminar huésped', `¿Eliminar a ${name} y su historial de la base de datos?`, 'Eliminar huésped',
                      () => api.deleteGuest(guest.id), 'Huésped eliminado.')} disabled={action.busy}>Eliminar</Button>
                  </Actions>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {!isSpecial && (
        <>
          <Actions>
            {canCheckIn && <Button variant="primary" onClick={() => changeView({ add: true })} disabled={action.busy}>{hasGuests ? 'Agregar huésped' : 'Check-in'}</Button>}
            <Button onClick={toggleMaintenance} disabled={action.busy}>{room.en_mantenimiento ? 'Quitar mantenimiento' : 'Poner en mantenimiento'}</Button>
            {hasGuests && (
              <Button variant="danger" onClick={() => confirm('Check-out de la habitación', '¿Confirmar el check-out de todos los huéspedes de esta habitación?', 'Confirmar check-out total',
                () => api.checkOutRoom(room.id), 'Check-out total realizado.')} disabled={action.busy}>Check-out total</Button>
            )}
          </Actions>
          <div className={styles.roomTools}>
            <Button ref={editButton} variant="quiet" aria-expanded={editing} aria-controls="room-editor" onClick={() => setEditing((previous) => !previous)}>
              Editar habitación
            </Button>
            <div id="room-editor" hidden={!editing}>
              {editing && <RoomEditor room={room} onCancel={closeEditor} onSaved={() => {
                closeEditor();
                onChange('Habitación actualizada.');
              }} />}
            </div>
          </div>
        </>
      )}
      {view ? (
        <Modal title={view.confirm?.title || title} onClose={() => changeView(null)} busy={action.busy}>
          {view.confirm ? (
            <Confirmation label={view.confirm.label} busy={action.busy} onCancel={() => changeView(null)}
              onConfirm={() => commit(view.confirm.operation, view.confirm.message)}>
              {view.confirm.question}
            </Confirmation>
          ) : (
            <GuestForm guest={view.guest} checkIn={!view.guest} busy={action.busy} onCancel={() => changeView(null)}
              onSave={(values) => view.guest
                ? commit(() => api.saveGuest(view.guest.id, values), 'Datos del huésped actualizados.')
                : commit(() => api.checkIn(room.id, values), 'Check-in realizado.')}
            />
          )}
          <Feedback error={action.error} />
        </Modal>
      ) : <Feedback error={action.error} />}
    </div>
  );
}
