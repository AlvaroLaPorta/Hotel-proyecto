import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import FloorPlan2D from './FloorPlan2D';
import { computeFloorGeometry, ROOMS_PER_ROW } from './floorGeometry';
import { statusLabels } from './roomStatus';
import RoomTooltip from './RoomTooltip';
import styles from './Habitaciones.module.css';

const FloorPlan3D = lazy(() => import('./FloorPlan3D'));

export function Status({ status }) {
  return <span className={`${styles.status} ${styles[status]}`}>{statusLabels[status]}</span>;
}

export default function FloorPlan({
  planRef,
  allRooms,
  visibleRooms,
  floor,
  twoFloors,
  signals,
  perspective,
  selectedId,
  highlightedStatus,
  cameraCommand,
  onSelect,
  onWebGLFallback,
}) {
  const [inspected, setInspected] = useState(null);
  const floorRooms = useMemo(() => allRooms.filter((room) => room.piso === floor), [allRooms, floor]);
  const geometry2D = useMemo(() => computeFloorGeometry(floorRooms, floor), [floorRooms, floor]);

  useEffect(() => {
    setInspected(null);
  }, [floor, twoFloors, perspective]);

  function moveFocus(event) {
    if (event.key === 'Escape') {
      setInspected(null);
      return;
    }
    const arrows = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -ROOMS_PER_ROW, ArrowDown: ROOMS_PER_ROW };
    const step = arrows[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll('[data-room-button="true"]'));
    const index = buttons.indexOf(event.target);
    if (index === -1) return;
    event.preventDefault();
    const next = index + step;
    const sameRow = Math.floor(index / ROOMS_PER_ROW) === Math.floor(next / ROOMS_PER_ROW);
    if (Math.abs(step) === ROOMS_PER_ROW || sameRow) buttons[next]?.focus();
  }

  const handleInspect = useCallback((room, anchor) => {
    setInspected({ roomId: room.id, anchor });
  }, []);

  const handleLeave = useCallback(() => {
    setInspected(null);
  }, []);

  if (!visibleRooms.length) return <p>No hay habitaciones en este piso.</p>;

  const inspectedRoom = inspected ? visibleRooms.find((room) => room.id === inspected.roomId) : null;
  const inspectedSignal = inspectedRoom ? signals.get(inspectedRoom.id) : null;
  const regionLabel = twoFloors ? 'Plano de ambos pisos' : `Plano del piso ${floor}`;

  return (
    <section
      id="floor-plan"
      ref={planRef}
      aria-label={regionLabel}
      className={perspective ? styles.plan : `${styles.plan} ${styles.planFlat}`}
      onKeyDown={moveFocus}
      onMouseLeave={handleLeave}
    >
      <div className={styles.planCanvas}>
        {perspective ? (
          <Suspense fallback={<div className={styles.stage3DLoading} data-perspective="true">Cargando maqueta 3D…</div>}>
            <FloorPlan3D
              rooms={allRooms}
              floor={floor}
              twoFloors={twoFloors}
              signals={signals}
              selectedId={selectedId}
              inspectedId={inspectedRoom?.id ?? null}
              highlightedFilter={highlightedStatus}
              cameraCommand={cameraCommand}
              onSelect={onSelect}
              onInspect={handleInspect}
              onLeave={handleLeave}
              onWebGLFallback={onWebGLFallback}
            />
          </Suspense>
        ) : (
          <FloorPlan2D
            geometry={geometry2D}
            floor={floor}
            signals={signals}
            selectedId={selectedId}
            inspectedId={inspectedRoom?.id ?? null}
            highlightedFilter={highlightedStatus}
            onSelect={onSelect}
            onInspect={handleInspect}
            onLeave={handleLeave}
          />
        )}
        <RoomTooltip room={inspectedRoom} signal={inspectedSignal} anchor={inspected?.anchor} />
      </div>
    </section>
  );
}
