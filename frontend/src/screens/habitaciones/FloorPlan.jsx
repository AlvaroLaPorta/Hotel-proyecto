import { useLayoutEffect } from 'react';
import RoomInterior from './RoomInterior';
import { roomName, roomNumber, roomStatus, specialRooms, statusLabels } from './roomStatus';
import styles from './Habitaciones.module.css';

const roomsPerRow = 5;
const shortStatus = { available: 'Libre', occupied: 'Ocup.', cleaning: 'Limp.', maintenance: 'Mant.', special: 'Interno' };

export function Status({ status }) {
  return <span className={`${styles.status} ${styles[status]}`}>{statusLabels[status]}</span>;
}

function OccupancyPips({ guests, capacity }) {
  const slots = Math.max(1, Math.min(capacity || 1, 6));
  const filled = Math.max(0, Math.min(guests || 0, slots));
  return (
    <span className={styles.occupancyPips} aria-hidden="true">
      {Array.from({ length: slots }, (_, index) => (
        <span key={index} className={index < filled ? `${styles.pip} ${styles.pipFilled}` : styles.pip} />
      ))}
    </span>
  );
}

function RoomCard({ room, row, perspective, selected, highlightedStatus, onSelect }) {
  const status = roomStatus(room);
  const detail = specialRooms[room.numero] || `${room.cantidad_huespedes}/${room.capacidad} huéspedes`;
  return (
    <button
      type="button"
      className={`${styles.room} ${styles[status]}${room.tipo === 'grande' ? ` ${styles.largeRoom}` : ''}`}
      aria-label={`${roomName(room)} ${statusLabels[status]} ${detail}`}
      aria-pressed={selected}
      aria-controls="room-details"
      data-highlighted={status === highlightedStatus || undefined}
      onClick={() => onSelect(room)}
    >
      {perspective && (
        <>
          <span className={styles.statusRail} aria-hidden="true" />
          <span className={styles.door} aria-hidden="true" />
        </>
      )}
      {perspective && row === 'top' && <RoomInterior room={room} status={status} row={row} />}
      <span className={styles.roomInfo}>
        <span className={styles.roomName}>{roomNumber(room)}</span>
        <Status status={status} />
        <span className={styles.compactStatus} aria-hidden="true">{shortStatus[status]}</span>
        <span className={styles.roomDetail}>{detail}</span>
        {perspective && status !== 'special' && (
          <OccupancyPips guests={room.cantidad_huespedes} capacity={room.capacidad} />
        )}
      </span>
      {perspective && row === 'bottom' && <RoomInterior room={room} status={status} row={row} />}
    </button>
  );
}

export default function FloorPlan({ planRef, rooms, floor, perspective, angle = 'frontal', selectedId, highlightedStatus, onSelect }) {
  useLayoutEffect(() => {
    const plan = planRef.current;
    const selected = plan?.querySelector('button[aria-pressed="true"]');
    if (!selected) return;
    const view = plan.getBoundingClientRect();
    const room = selected.getBoundingClientRect();
    if (room.left < view.left || room.right > view.right) {
      plan.scrollLeft += (room.left + room.right - view.left - view.right) / 2;
    }
  }, [angle, perspective, planRef, selectedId]);

  function moveFocus(event) {
    const arrows = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -roomsPerRow, ArrowDown: roomsPerRow };
    const step = arrows[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
    const index = buttons.indexOf(event.target);
    if (index === -1) return;
    event.preventDefault();
    const next = index + step;
    const sameRow = Math.floor(index / roomsPerRow) === Math.floor(next / roomsPerRow);
    if (Math.abs(step) === roomsPerRow || sameRow) buttons[next]?.focus();
  }

  if (!rooms.length) return <p>No hay habitaciones en este piso.</p>;
  const renderRoom = (row) => (room) => (
    <RoomCard
      key={room.id}
      room={room}
      row={row}
      perspective={perspective}
      selected={room.id === selectedId}
      highlightedStatus={highlightedStatus}
      onSelect={onSelect}
    />
  );

  return (
    <section id="floor-plan" ref={planRef} aria-label={`Plano del piso ${floor}`}
      className={perspective ? styles.plan : `${styles.plan} ${styles.planFlat}`} onKeyDown={moveFocus}>
      <div className={styles.planStage} data-angle={perspective ? angle : 'flat'}>
        <div
          className={styles.planDeck}
          data-perspective={perspective}
          data-angle={perspective ? angle : 'flat'}
          data-filtering={Boolean(highlightedStatus) || undefined}
        >
          <div className={styles.roomRow} data-row="top">{rooms.slice(0, roomsPerRow).map(renderRoom('top'))}</div>
          <div className={styles.corridor}>
            {perspective && (
              <span className={styles.stairsMark} aria-hidden="true">
                <svg viewBox="0 0 28 20" width="24" height="17">
                  <path d="M2 17 H8 V13 H14 V9 H20 V5 H26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
                  <path d="M3 7 L9 3 M9 3 H5 M9 3 V7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>Acceso</span>
              </span>
            )}
            <span className={styles.corridorLabel}>Pasillo</span>
            {perspective && <span className={styles.floorPlate} aria-hidden="true">Piso {floor}</span>}
          </div>
          <div className={styles.roomRow} data-row="bottom">{rooms.slice(roomsPerRow).map(renderRoom('bottom'))}</div>
          {perspective && (
            <div className={styles.slabPlinth} aria-hidden="true">
              <span>Hotel Karim · Piso {floor}</span>
              <span>{rooms.length} unidades</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
