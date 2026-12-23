import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import GuestForm from '../../components/GuestForm';
import StayReview from '../../components/StayReview';
import { Actions, Button, Confirmation, Feedback, Modal } from '../../components/UI';
import { formatDate } from '../../utils/dates';
import { useAction } from '../../hooks/useAction';
import { Status } from './FloorPlan';
import RoomEditor from './RoomEditor';
import { roomName, roomStatus } from './roomStatus';
import styles from './Habitaciones.module.css';

export default function RoomDetails({ room, headingRef, onClose, onChange, onRefresh }) {
  const [view, setView] = useState(null);
  const [editing, setEditing] = useState(false);
  const editButton = useRef(null);
  const action = useAction();
  const status = roomStatus(room);
  const isSpecial = status === 'special';
  const hasGuests = room.clientes_activos.length > 0;
  const cleaningPending = !isSpecial && Boolean(room.limpieza_pendiente_id);
  const canCheckIn = !isSpecial && !room.en_mantenimiento && !cleaningPending && room.cantidad_huespedes < room.capacidad;
  const maintenanceBlock = room.en_mantenimiento ? null : room.bloqueo_mantenimiento;
  const title = roomName(room);

  useEffect(() => {
    headingRef.current?.focus();
  }, [headingRef]);

  function changeView(next) {
    action.clearError();
    setView(next);
  }

  async function commit(operation, message) {
    if (await action.run(operation, (error) => {
      if (error.status === 409) {
        setView(null);
        onRefresh();
      }
    })) {
      changeView(null);
      onChange(message);
    }
  }

  function toggleMaintenance() {
    const maintenance = !room.en_mantenimiento;
    return commit(() => api.saveRoom(room.id, { en_mantenimiento: maintenance }),
      maintenance ? 'Habitación en mantenimiento.' : 'Mantenimiento retirado.');
  }

  async function completeCleaning() {
    const updated = await action.run(() => api.completeCleaning(room.id, room.limpieza_pendiente_id));
    if (updated) {
      headingRef.current?.focus();
      onChange(updated.disponible ? `${title} lista para check-in.` : `Limpieza de la ${title.toLowerCase()} completada.`);
    } else {
      onRefresh();
    }
  }

  function confirm(title, question, label, operation, message, guests, roomNumber = room.numero) {
    changeView({ confirm: { title, question, label, operation, message, guests, roomNumber } });
  }

  function saveGuest(values, origin) {
    if (view.guest) return commit(() => api.saveGuest(view.guest.id, values), 'Datos del huésped actualizados.');
    if (!origin) return commit(() => api.checkIn(room.id, values), 'Check-in realizado.');
    const holder = origin.ingreso?.titular || 'Sin titular registrado';
    const end = values.hospedaje_hasta ? formatDate(values.hospedaje_hasta) : 'sin fecha';
    confirm('Trasladar huésped',
      `¿Trasladar a ${origin.nombre} ${origin.apellido} de la habitación ${origin.habitacion_numero} a la ${room.numero}? Titular: ${holder}. Inicio del nuevo tramo: ${formatDate(values.hospedaje_desde)}. Salida prevista: ${end}.`,
      'Confirmar traslado', () => api.checkIn(room.id, { ...values, origen_id: origin.habitacion_id }),
      'Traslado registrado.', [origin], origin.habitacion_numero);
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
        {cleaningPending && status !== 'cleaning' && <div><dt>Limpieza</dt><dd><Status status="cleaning" /></dd></div>}
        <div><dt>Piso</dt><dd>{room.piso}</dd></div>
        {isSpecial ? (
          <div><dt>Espacio</dt><dd>{room.uso_interno}</dd></div>
        ) : (
          <div><dt>Ocupación</dt><dd>{room.cantidad_huespedes} de {room.capacidad} huéspedes</dd></div>
        )}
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
                  <span>{[guest.dni && `DNI ${guest.dni}`, guest.telefono, guest.empresa].filter(Boolean).join(' · ')}</span>
                  <span>Desde {formatDate(guest.hospedaje_desde)} · Hasta {formatDate(guest.hospedaje_hasta)}</span>
                  <Actions>
                    <Button onClick={() => changeView({ guest })} disabled={action.busy}>Editar</Button>
                    <Button onClick={() => confirm('Check-out de huésped', '¿Registrar la salida de este huésped?', 'Confirmar check-out',
                      () => api.checkOutGuest(guest.id, room.id, undefined, guest.version), 'Check-out realizado.', [guest])} disabled={action.busy}>Check-out</Button>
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
            {cleaningPending && !hasGuests && <Button variant="primary" onClick={completeCleaning} disabled={action.busy}>Marcar limpieza completada</Button>}
            <Button onClick={toggleMaintenance} disabled={action.busy || Boolean(maintenanceBlock)}
              aria-describedby={maintenanceBlock ? 'maintenance-block' : undefined}>
              {room.en_mantenimiento ? 'Quitar mantenimiento' : 'Poner en mantenimiento'}
            </Button>
            {hasGuests && (
              <Button variant="danger" onClick={() => confirm('Check-out de la habitación', '¿Confirmar el check-out de todos los huéspedes de esta habitación?', 'Confirmar check-out total',
                () => api.checkOutRoom(room.id, room.clientes_activos), 'Check-out total realizado.', room.clientes_activos)} disabled={action.busy}>Check-out total</Button>
            )}
          </Actions>
          {maintenanceBlock && <p id="maintenance-block" className={styles.detailHint}>{maintenanceBlock}</p>}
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
              details={view.confirm.guests && <StayReview roomNumber={view.confirm.roomNumber} guests={view.confirm.guests} />}
              onConfirm={() => commit(view.confirm.operation, view.confirm.message)}>
              {view.confirm.question}
            </Confirmation>
          ) : (
            <GuestForm roomId={room.id} guest={view.guest} checkIn={!view.guest} editStay busy={action.busy} onCancel={() => changeView(null)}
              onSave={saveGuest}
            />
          )}
          <Feedback error={action.error} />
        </Modal>
      ) : <Feedback error={action.error} />}
    </div>
  );
}
