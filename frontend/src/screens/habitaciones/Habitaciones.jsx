import { useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../../api/client';
import { Button, Confirmation, Feedback, Modal, PageHeading } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import { useResource } from '../../hooks/useResource';
import FloorPlan, { Status } from './FloorPlan';
import RoomDetails from './RoomDetails';
import RoomSearch from './RoomSearch';
import { roomStatus, statusLabels } from './roomStatus';
import styles from './Habitaciones.module.css';

const cameraAngles = [
  { id: 'frontal', label: 'Frontal' },
  { id: 'isometric', label: 'Isométrica' },
  { id: 'elevated', label: 'Elevada' },
];

export default function Habitaciones() {
  const location = useLocation();
  const resource = useResource('/habitaciones', { refreshMs: 60_000 });
  const { data: rooms = [], error, loading, reload } = resource;
  const [floor, setFloor] = useState(() => (location.state?.floor === 2 ? 2 : 1));
  const [perspective, setPerspective] = useState(() => window.matchMedia('(min-width: 48em)').matches);
  const [angle, setAngle] = useState('frontal');
  const [selectedId, setSelectedId] = useState(() => Number.isSafeInteger(location.state?.roomId) ? location.state.roomId : null);
  const [highlightedStatus, setHighlightedStatus] = useState(location.state?.highlightedStatus ?? null);
  const [resetSnapshot, setResetSnapshot] = useState(null);
  const [notice, setNotice] = useState('');
  const plan = useRef(null);
  const detailsHeading = useRef(null);
  const reset = useAction();
  const floorRooms = rooms.filter((room) => room.piso === floor);
  const selectedRoom = floorRooms.find((room) => room.id === selectedId);

  function refreshed(message) {
    setNotice(message);
    reload();
  }

  function confirmReset() {
    const occupied = rooms.filter((room) => room.clientes_activos.length);
    reset.clearError();
    setNotice('');
    setResetSnapshot({ guests: occupied.flatMap((room) => room.clientes_activos), count: occupied.length });
  }

  async function resetRooms() {
    if (await reset.run(() => api.checkOutAll(resetSnapshot.guests))) {
      setResetSnapshot(null);
      refreshed('Check-out masivo realizado.');
    } else {
      setResetSnapshot(null);
      reload();
    }
  }

  function selectRoom(room) {
    if (room.id === selectedId) {
      detailsHeading.current?.focus();
      return;
    }
    setFloor(room.piso);
    setSelectedId(room.id);
  }

  function closeDetails() {
    setSelectedId(null);
    plan.current?.querySelector('button[aria-pressed="true"]')?.focus();
  }

  return (
    <div className={styles.roomPage}>
      <PageHeading title="Habitaciones">
        <Button variant="danger" onClick={confirmReset} disabled={!rooms.some((room) => room.clientes_activos.length)}>Cierre masivo</Button>
      </PageHeading>
      {error && <div className={styles.notice}><Feedback error={error} /><Button onClick={reload}>Reintentar</Button></div>}
      {!resetSnapshot && <Feedback error={reset.error} />}
      {notice && <div className={styles.notice}><Feedback>{notice}</Feedback></div>}
      <div className={styles.toolbar}>
        <div className={styles.mapNavigation}>
          <div className={styles.floors} role="group" aria-label="Pisos">
            {[1, 2].map((level) => <Button key={level} variant={floor === level ? 'primary' : 'quiet'} aria-pressed={floor === level} onClick={() => {
              if (level !== floor) setSelectedId(null);
              setFloor(level);
            }}>Piso {level}</Button>)}
          </div>
          {floorRooms.length > 0 && (
            <div className={styles.planView} role="group" aria-label="Vista del plano">
              <Button variant="quiet" aria-pressed={!perspective} aria-controls="floor-plan" onClick={() => setPerspective(false)}>Planta</Button>
              <Button variant="quiet" aria-pressed={perspective} aria-controls="floor-plan" onClick={() => setPerspective(true)}>Maqueta 3D</Button>
            </div>
          )}
          {rooms.length > 0 && <RoomSearch rooms={rooms} onSelect={selectRoom} />}
        </div>
        {resource.data && (
          <div className={styles.legend} role="group" aria-label="Resaltar por estado">
            {Object.keys(statusLabels).map((status) => (
              <button type="button" key={status} aria-pressed={highlightedStatus === status}
                onClick={() => setHighlightedStatus((previous) => previous === status ? null : status)}>
                <Status status={status} />
                <b>{floorRooms.filter((room) => roomStatus(room) === status).length}</b>
              </button>
            ))}
          </div>
        )}
      </div>
      {loading && <Feedback>Cargando habitaciones…</Feedback>}
      {resource.data && (
        <div className={styles.planWorkspace}>
          <div className={styles.planColumn}>
            {perspective && floorRooms.length > 0 && (
              <div className={styles.cameraBar}>
                <p className={styles.planHint}>Deslizá la maqueta para ver todas las habitaciones.</p>
                <div className={styles.cameraAngles} role="group" aria-label="Ángulo de la maqueta 3D">
                  <span className={styles.cameraLabel} aria-hidden="true">Perspectiva</span>
                  {cameraAngles.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={angle === preset.id}
                      onClick={() => setAngle(preset.id)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <FloorPlan key={floor} planRef={plan} rooms={floorRooms} floor={floor} perspective={perspective} angle={angle} selectedId={selectedId}
              highlightedStatus={highlightedStatus} onSelect={selectRoom} />
          </div>
          <section id="room-details" aria-labelledby="room-details-heading" className={styles.details}>
            {selectedRoom ? (
              <RoomDetails key={selectedRoom.id} room={selectedRoom} headingRef={detailsHeading} onClose={closeDetails} onChange={refreshed} onRefresh={reload} />
            ) : (
              <div className={styles.detailContent}>
                <h2 id="room-details-heading">Ficha de habitación</h2>
                <p className={styles.detailHint}>Elegí una habitación del plano o buscala por número para abrir su ficha.</p>
              </div>
            )}
          </section>
        </div>
      )}
      {resetSnapshot && (
        <Modal title="Cierre masivo de habitaciones" onClose={() => setResetSnapshot(null)} busy={reset.busy}>
          <Confirmation label="Confirmar cierre masivo" onCancel={() => setResetSnapshot(null)} onConfirm={resetRooms} busy={reset.busy}>
            Se registrará la salida de todos los huéspedes de los dos pisos. Personas: {resetSnapshot.guests.length}. Habitaciones: {resetSnapshot.count}.
          </Confirmation>
          <Feedback error={reset.error} />
        </Modal>
      )}
    </div>
  );
}
