import { useState } from 'react';
import { api } from '../../api/client';
import GuestForm from '../../components/GuestForm';
import { Actions, Button, Confirmation, Feedback, Modal } from '../../components/UI';
import { formatDate } from '../../dates';
import { useAction } from '../../hooks/useAction';
import { Status } from './FloorPlan';
import { roomName, roomStatus, specialRooms } from './roomStatus';
import styles from './Habitaciones.module.css';

export default function RoomDialog({ room, onClose, onChange }) {
  const [view, setView] = useState(null);
  const action = useAction();
  const status = roomStatus(room);
  const full = room.cantidad_huespedes >= room.capacidad;
  const isSpecial = status === 'special';
  const checkIn = !isSpecial && !room.en_mantenimiento && !full;
  const summary = !view && (isSpecial || room.en_mantenimiento || room.cantidad_huespedes > 0);
  const showForm = view?.guest || (!view?.confirm && checkIn && (view?.add || !summary));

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

  return (
    <Modal title={view?.confirm?.title || roomName(room)} onClose={onClose} busy={action.busy}>
      {view?.confirm && (
        <Confirmation
          label={view.confirm.label}
          busy={action.busy}
          onCancel={() => changeView(null)}
          onConfirm={() => commit(view.confirm.operation, view.confirm.message)}
        >
          {view.confirm.question}
        </Confirmation>
      )}
      {summary && (
        <>
          <div className={styles.roomSummary}>
            <Status status={status} />
            <span>Piso {room.piso} · {isSpecial ? specialRooms[room.numero] : room.tipo}</span>
            {!isSpecial && <span>{room.cantidad_huespedes} de {room.capacidad} huéspedes</span>}
          </div>
          {isSpecial && <p>Espacio de uso interno del hotel.</p>}
          {room.clientes_activos.length > 0 && (
            <ul className={styles.guests}>
              {room.clientes_activos.map((guest) => {
                const name = `${guest.nombre} ${guest.apellido}`;
                return (
                  <li key={guest.id}>
                    <strong>{name}</strong>
                    <span>{[guest.dni && `DNI ${guest.dni}`, guest.telefono, guest.empresa].filter(Boolean).join(' · ')}</span>
                    <span>{formatDate(guest.hospedaje_desde)} a {formatDate(guest.hospedaje_hasta)}</span>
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
          )}
          <Actions>
            {checkIn && <Button variant="primary" onClick={() => changeView({ add: true })}>Agregar huésped</Button>}
            {room.cantidad_huespedes > 0 && (
              <Button variant="danger" onClick={() => confirm('Check-out de la habitación', '¿Confirmar el check-out de todos los huéspedes de esta habitación?', 'Confirmar check-out total',
                () => api.checkOutRoom(room.id), 'Check-out total realizado.')} disabled={action.busy}>Check-out total</Button>
            )}
            {!isSpecial && <Button onClick={toggleMaintenance} disabled={action.busy}>{room.en_mantenimiento ? 'Quitar mantenimiento' : 'Poner en mantenimiento'}</Button>}
          </Actions>
        </>
      )}
      {showForm && (
        <GuestForm
          key={view?.guest?.id || 'check-in'}
          guest={view?.guest}
          checkIn={!view?.guest}
          busy={action.busy}
          onCancel={() => view ? changeView(null) : onClose()}
          onSave={(values) => view?.guest
            ? commit(() => api.saveGuest(view.guest.id, values), 'Datos del huésped actualizados.')
            : commit(() => api.checkIn(room.id, values), 'Check-in realizado.')}
        >
          {!view && <Button onClick={toggleMaintenance} disabled={action.busy}>Poner en mantenimiento</Button>}
        </GuestForm>
      )}
      <Feedback error={action.error} />
    </Modal>
  );
}
