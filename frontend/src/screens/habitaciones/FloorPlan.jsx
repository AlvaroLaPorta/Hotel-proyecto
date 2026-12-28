import { useMemo, useState } from 'react';
import FloorPlan2D from './FloorPlan2D';
import FloorPlanIso from './FloorPlanIso';
import { computeFloorGeometry, ROOMS_PER_ROW } from './floorGeometry';
import { statusLabels } from './roomStatus';
import RoomTooltip from './RoomTooltip';
import styles from './Habitaciones.module.css';

export function Status({ status }) {
  return <span className={`${styles.status} ${styles[status]}`}>{statusLabels[status]}</span>;
}

export default function FloorPlan({
  planRef,
  rooms,
  floor,
  signals,
  perspective,
  selectedId,
  highlightedStatus,
  onSelect,
}) {
  const [inspected, setInspected] = useState(null);
  const geometry = useMemo(() => computeFloorGeometry(rooms), [rooms]);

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

  function handleInspect(room, anchor) {
    setInspected({ roomId: room.id, anchor });
  }

  function handleLeave() {
    setInspected(null);
  }

  if (!rooms.length) return <p>No hay habitaciones en este piso.</p>;

  const inspectedRoom = inspected ? rooms.find((room) => room.id === inspected.roomId) : null;
  const inspectedSignal = inspectedRoom ? signals.get(inspectedRoom.id) : null;

  return (
    <section
      id="floor-plan"
      ref={planRef}
      aria-label={`Plano del piso ${floor}`}
      className={perspective ? styles.plan : `${styles.plan} ${styles.planFlat}`}
      onKeyDown={moveFocus}
      onMouseLeave={handleLeave}
    >
      <div className={styles.planCanvas}>
        {perspective ? (
          <FloorPlanIso
            geometry={geometry}
            floor={floor}
            signals={signals}
            selectedId={selectedId}
            inspectedId={inspectedRoom?.id ?? null}
            highlightedFilter={highlightedStatus}
            onSelect={onSelect}
            onInspect={handleInspect}
            onLeave={handleLeave}
          />
        ) : (
          <FloorPlan2D
            geometry={geometry}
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
