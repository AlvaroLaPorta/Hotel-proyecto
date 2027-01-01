import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

function detectWebGLSupport() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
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
  const [webglAvailable, setWebglAvailable] = useState(() => detectWebGLSupport());
  const [webglNotice, setWebglNotice] = useState(false);
  const [floor, setFloor] = useState(() => (location.state?.floor === 2 ? 2 : 1));
  const [twoFloors, setTwoFloors] = useState(false);
  const [perspective, setPerspective] = useState(() => window.matchMedia('(min-width: 48em)').matches);
  const [activePreset, setActivePreset] = useState('isometric');
  const [cameraCommand, setCameraCommand] = useState({ preset: 'isometric', seq: 0 });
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

  const effectivePerspective = perspective && webglAvailable;
  const effectiveTwoFloors = effectivePerspective && twoFloors;

  const visibleRooms = useMemo(
    () => (effectiveTwoFloors ? rooms : rooms.filter((room) => room.piso === floor)),
    [rooms, floor, effectiveTwoFloors],
  );
  const signals = useMemo(
    () => buildRoomSignals(rooms, contracts.error ? null : contracts.data, today),
    [rooms, contracts.data, contracts.error, today],
  );
  const selectedRoom = visibleRooms.find((room) => room.id === selectedId) || null;

  const handleWebGLFallback = useCallback(() => {
    setWebglAvailable(false);
    setTwoFloors(false);
    setWebglNotice(true);
  }, []);

  function triggerCamera(preset) {
    setActivePreset(preset);
    setCameraCommand((current) => ({ preset, seq: current.seq + 1 }));
  }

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

  const selectRoom = useCallback((room) => {
    setSelectedId((previous) => {
      if (room.id === previous) {
        detailsHeading.current?.focus();
        return previous;
      }
      setFloor(room.piso);
      setActivePreset(null);
      return room.id;
    });
  }, []);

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
      {webglNotice && (
        <div className={styles.notice}>
          <Feedback>WebGL no está disponible en este equipo; se muestra la Planta 2D automáticamente.</Feedback>
        </div>
      )}
      <div className={styles.toolbar}>
        <div className={styles.mapNavigation}>
          <div className={styles.floors} role="group" aria-label="Pisos">
            {[1, 2].map((level) => {
              const active = !effectiveTwoFloors && floor === level;
              return (
                <Button
                  key={level}
                  variant={active ? 'primary' : 'quiet'}
                  aria-pressed={active}
                  onClick={() => {
                    if (!effectiveTwoFloors && level === floor) return;
                    setSelectedId(null);
                    setTwoFloors(false);
                    setFloor(level);
                    setActivePreset('isometric');
                  }}
                >
                  Piso {level}
                </Button>
              );
            })}
            {effectivePerspective && rooms.some((room) => room.piso === 2) && (
              <Button
                variant={effectiveTwoFloors ? 'primary' : 'quiet'}
                aria-pressed={effectiveTwoFloors}
                onClick={() => {
                  setTwoFloors((previous) => !previous);
                  setActivePreset('isometric');
                }}
              >
                Ver 2 pisos
              </Button>
            )}
          </div>
          {rooms.length > 0 && (
            <div className={styles.planView} role="group" aria-label="Vista del plano">
              <Button
                variant="quiet"
                aria-pressed={!effectivePerspective}
                aria-controls="floor-plan"
                onClick={() => {
                  setTwoFloors(false);
                  setPerspective(false);
                }}
              >
                Planta
              </Button>
              <Button
                variant="quiet"
                aria-pressed={effectivePerspective}
                aria-controls="floor-plan"
                disabled={!webglAvailable}
                title={!webglAvailable ? 'WebGL no disponible en este equipo' : undefined}
                onClick={() => {
                  setPerspective(true);
                  setActivePreset('isometric');
                }}
              >
                Maqueta 3D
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
                <b>{countRoomsForFilter(visibleRooms, signals, status)}</b>
              </button>
            ))}
            <span className={styles.legendDivider} aria-hidden="true" />
            {operationalFilters.map(({ id, label }) => {
              const count = countRoomsForFilter(visibleRooms, signals, id);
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
            {effectivePerspective && visibleRooms.length > 0 && (
              <div className={styles.cameraBar}>
                <div className={styles.cameraPresets} role="group" aria-label="Cámara de la maqueta 3D">
                  <Button
                    variant="quiet"
                    aria-pressed={activePreset === 'isometric'}
                    onClick={() => triggerCamera('isometric')}
                  >
                    Isométrica
                  </Button>
                  <Button
                    variant="quiet"
                    aria-pressed={activePreset === 'top'}
                    onClick={() => triggerCamera('top')}
                  >
                    Cenital
                  </Button>
                  <Button
                    variant="quiet"
                    onClick={() => triggerCamera('isometric')}
                  >
                    Restablecer
                  </Button>
                </div>
                <span className={styles.cameraHint}>Arrastrá para rotar · Rueda para zoom</span>
              </div>
            )}
            <FloorPlan
              planRef={plan}
              allRooms={rooms}
              visibleRooms={visibleRooms}
              floor={floor}
              twoFloors={effectiveTwoFloors}
              signals={signals}
              perspective={effectivePerspective}
              selectedId={selectedId}
              highlightedStatus={highlightedStatus}
              cameraCommand={cameraCommand}
              onSelect={selectRoom}
              onWebGLFallback={handleWebGLFallback}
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
