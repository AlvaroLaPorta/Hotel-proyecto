import { useState } from 'react';
import { api } from '../../api/client';
import { Actions, Button, Confirmation, Feedback, Modal, PageHeading } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import { useResource } from '../../hooks/useResource';
import FloorPlan, { Status } from './FloorPlan';
import RoomDialog from './RoomDialog';
import RoomEditor from './RoomEditor';
import { roomStatus, statusLabels } from './roomStatus';
import styles from './Habitaciones.module.css';

export default function Habitaciones() {
  const resource = useResource('/habitaciones', { refreshMs: 60_000 });
  const { data: rooms = [], error, loading, reload } = resource;
  const [floor, setFloor] = useState(1);
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState('');
  const reset = useAction();
  const floorRooms = rooms.filter((room) => room.piso === floor);
  const selectedRoom = rooms.find((room) => room.id === modal);

  function refreshed(message) {
    setModal(null);
    setNotice(message);
    reload();
  }

  async function resetRooms() {
    if (await reset.run(api.checkOutAll)) refreshed('Check-out masivo realizado.');
  }

  return (
    <>
      <PageHeading title="Habitaciones" description="Seleccioná una habitación del plano para gestionar sus huéspedes.">
        <Actions>
          <Button onClick={() => setModal('edit')} disabled={!rooms.length}>Modificar habitaciones</Button>
          <Button variant="danger" onClick={() => { reset.clearError(); setModal('reset'); }} disabled={!rooms.length}>Cierre masivo</Button>
        </Actions>
      </PageHeading>
      {error && <div className={styles.notice}><Feedback error={error} /><Button onClick={reload}>Reintentar</Button></div>}
      {notice && <div className={styles.notice}><Feedback>{notice}</Feedback></div>}
      <div className={styles.toolbar}>
        <div className={styles.floors} role="group" aria-label="Pisos">
          {[1, 2].map((level) => <Button key={level} variant={floor === level ? 'primary' : 'quiet'} aria-pressed={floor === level} onClick={() => setFloor(level)}>Piso {level}</Button>)}
        </div>
        <div className={styles.legend} aria-label="Estados de las habitaciones">
          {Object.keys(statusLabels).map((status) => (
            <span key={status}>
              <Status status={status} />
              <b>{floorRooms.filter((room) => roomStatus(room) === status).length}</b>
            </span>
          ))}
        </div>
      </div>
      {loading && <Feedback>Cargando habitaciones…</Feedback>}
      {resource.data && <FloorPlan rooms={floorRooms} floor={floor} onOpen={setModal} />}
      {selectedRoom && <RoomDialog room={selectedRoom} onClose={() => setModal(null)} onChange={refreshed} />}
      {modal === 'edit' && <RoomEditor rooms={rooms} onClose={() => setModal(null)} onChange={reload} />}
      {modal === 'reset' && (
        <Modal title="Cierre masivo de habitaciones" onClose={() => setModal(null)} busy={reset.busy}>
          <Confirmation label="Confirmar cierre masivo" onCancel={() => setModal(null)} onConfirm={resetRooms} busy={reset.busy}>
            Se hará el check-out de todos los huéspedes de los dos pisos y se registrarán sus estadías.
          </Confirmation>
          <Feedback error={reset.error} />
        </Modal>
      )}
    </>
  );
}
