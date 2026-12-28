import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../../api/client';
import { Button, Confirmation, Feedback, Modal, PageHeading } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import { useResource } from '../../hooks/useResource';
import { localDateISO } from '../../utils/dates';
import FloorPlan, { Status } from './FloorPlan';
import RoomDetails from './RoomDetails';
import RoomSearch from './RoomSearch';
import { buildRoomSignals, countRoomsForFilter, operationalFilters } from './roomSignals';
import { statusLabels } from './roomStatus';
import styles from './Habitaciones.module.css';

function isPeriodList(data) {
  return Array.isArray(data) && data.every((period) => Number.isSafeInteger(period?.id)
    && typeof period.empresa === 'string' && Array.isArray(period.habitaciones));
}

export default function Habitaciones() {
  const location = useLocation();
  const [today, setToday] = useState(() => localDateISO());
  const resource = useResource('/habitaciones', { refreshMs: 60_000 });
  const contracts = useResource(`/calendario-contratos?desde=${today}&hasta=${today}`, {
    refreshMs: 60_000,
    timeoutMs: 10_000,
    validate: isPeriodList,
  });
  const { data: rooms = [], error, loading, reload } = resource;
  const [floor, setFloor] = useState(() => (location.state?.floor === 2 ? 2 : 1));
  const [perspective, setPerspective] = useState(() => window.matchMedia('(min-width: 48em)').matches);
  const [selectedId, setSelectedId] = useState(() => (Number.isSafeInteger(location.state?.roomId) ? location.state.roomId : null));
  const [highlightedStatus, setHighlightedStatus] = useState(location.state?.highlightedStatus ?? null);
  const [resetSnapshot, setResetSnapshot] = useState(null);
  const [notice, setNotice] = useState('');
  const plan = useRef(null);
  const detailsHeading = useRef(null);
  const reset = useAction();

  useEffect(() => {
    const timer = setInterval(() => {
      const next = localDateISO();
      setToday((current) => (current === next ? current : next));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const floorRooms = useMemo(() => rooms.filter((room) => room.piso === floor), [rooms, floor]);
  const signals = useMemo(
    () => buildRoomSignals(floorRooms, contracts.error ? null : contracts.data, today),
    [floorRooms, contracts.data, contracts.error, today],
  );
  const selectedRoom = floorRooms.find((room) => room.id === selectedId);

  function reloadAll() {
    reload();
    contracts.reload();
  }

  function refreshed(message) {
    setNotice(message);
    reloadAll();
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
      reloadAll();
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
    plan.current?.querySelector('[data-room-button="true"][aria-pressed="true"]')?.focus();
  }

  function toggleFilter(filterId) {
    setHighlightedStatus((previous) => (previous === filterId ? null : filterId));
  }

  return (
    <div className={styles.roomPage}>
      <PageHeading title="Habitaciones">
        <Button variant="danger" onClick={confirmReset} disabled={!rooms.some((room) => room.clientes_activos.length)}>
          Cierre masivo
        </Button>
      </PageHeading>
      {error && <div className={styles.notice}><Feedback error={error} /><Button onClick={reloadAll}>Reintentar</Button></div>}
      {!resetSnapshot && <Feedback error={reset.error} />}
      {notice && <div className={styles.notice}><Feedback>{notice}</Feedback></div>}
      <div className={styles.toolbar}>
        <div className={styles.mapNavigation}>
          <div className={styles.floors} role="group" aria-label="Pisos">
            {[1, 2].map((level) => (
              <Button
                key={level}
                variant={floor === level ? 'primary' : 'quiet'}
                aria-pressed={floor === level}
                onClick={() => {
                  if (level !== floor) setSelectedId(null);
                  setFloor(level);
                }}
              >
                Piso {level}
              </Button>
            ))}
          </div>
          {floorRooms.length > 0 && (
            <div className={styles.planView} role="group" aria-label="Vista del plano">
              <Button variant="quiet" aria-pressed={!perspective} aria-controls="floor-plan" onClick={() => setPerspective(false)}>
                Planta
              </Button>
              <Button variant="quiet" aria-pressed={perspective} aria-controls="floor-plan" onClick={() => setPerspective(true)}>
                Maqueta 2.5D
              </Button>
            </div>
          )}
          {rooms.length > 0 && <RoomSearch rooms={rooms} onSelect={selectRoom} />}
        </div>
        {resource.data && (
          <div className={styles.legend} role="group" aria-label="Resaltar por estado">
            {Object.keys(statusLabels).map((status) => (
              <button
                type="button"
                key={status}
                aria-pressed={highlightedStatus === status}
                onClick={() => toggleFilter(status)}
              >
                <Status status={status} />
                <b>{countRoomsForFilter(floorRooms, signals, status)}</b>
              </button>
            ))}
            <span className={styles.legendDivider} aria-hidden="true" />
            {operationalFilters.map(({ id, label }) => {
              const count = countRoomsForFilter(floorRooms, signals, id);
              return (
                <button
                  type="button"
                  key={id}
                  className={styles.signalFilter}
                  data-signal={id}
                  aria-pressed={highlightedStatus === id}
                  onClick={() => toggleFilter(id)}
                >
                  <span className={styles.signalGlyph} aria-hidden="true">
                    {id === 'departing_today' ? '↗' : '↘'}
                  </span>
                  <span>{label}</span>
                  <b>{count}</b>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {loading && <Feedback>Cargando habitaciones…</Feedback>}
      {resource.data && (
        <div className={styles.planWorkspace}>
          <div className={styles.planColumn}>
            <FloorPlan
              key={floor}
              planRef={plan}
              rooms={floorRooms}
              floor={floor}
              signals={signals}
              perspective={perspective}
              selectedId={selectedId}
              highlightedStatus={highlightedStatus}
              onSelect={selectRoom}
            />
          </div>
          <section id="room-details" aria-labelledby="room-details-heading" className={styles.details}>
            {selectedRoom ? (
              <RoomDetails
                key={selectedRoom.id}
                room={selectedRoom}
                headingRef={detailsHeading}
                onClose={closeDetails}
                onChange={refreshed}
                onRefresh={reloadAll}
              />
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
          <Confirmation
            label="Confirmar cierre masivo"
            onCancel={() => setResetSnapshot(null)}
            onConfirm={resetRooms}
            busy={reset.busy}
          >
            Se registrará la salida de todos los huéspedes de los dos pisos. Personas: {resetSnapshot.guests.length}. Habitaciones: {resetSnapshot.count}.
          </Confirmation>
          <Feedback error={reset.error} />
        </Modal>
      )}
    </div>
  );
}
