import { useLayoutEffect } from 'react';
import { roomNumber, roomStatus, specialRooms, statusLabels } from './roomStatus';
import styles from './Habitaciones.module.css';

const roomsPerRow = 5;

export function Status({ status }) {
  return <span className={`${styles.status} ${styles[status]}`}>{statusLabels[status]}</span>;
}

function RoomCard({ room, selected, highlightedStatus, onSelect }) {
  const status = roomStatus(room);
  return (
    <button
      type="button"
      className={`${styles.room} ${styles[status]}${room.tipo === 'grande' ? ` ${styles.largeRoom}` : ''}`}
      aria-pressed={selected}
      aria-controls="room-details"
      data-highlighted={status === highlightedStatus || undefined}
      onClick={() => onSelect(room)}
    >
      <span className={styles.roomName}><span className={styles.visuallyHidden}>Habitación </span>{roomNumber(room)}</span>
      {status !== 'special' && <span className={styles.bedSymbol} aria-hidden="true" />}
      <Status status={status} />
      <span className={styles.roomDetail}>{specialRooms[room.numero] || `${room.cantidad_huespedes}/${room.capacidad} huéspedes`}</span>
      <span className={styles.door} aria-hidden="true" />
    </button>
  );
}

export default function FloorPlan({ planRef, rooms, floor, perspective, selectedId, highlightedStatus, onSelect }) {
  useLayoutEffect(() => {
    const plan = planRef.current;
    const selected = plan?.querySelector('button[aria-pressed="true"]');
    if (!selected) return;
    const view = plan.getBoundingClientRect();
    const room = selected.getBoundingClientRect();
    if (room.left < view.left || room.right > view.right) {
      plan.scrollLeft += (room.left + room.right - view.left - view.right) / 2;
    }
  }, [perspective, planRef, selectedId]);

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
  const renderRoom = (room) => <RoomCard key={room.id} room={room} selected={room.id === selectedId} highlightedStatus={highlightedStatus} onSelect={onSelect} />;

  return (
    <section id="floor-plan" ref={planRef} aria-label={`Plano del piso ${floor}`} className={styles.plan} onKeyDown={moveFocus}>
      <div className={styles.planStage}>
        <div className={styles.planDeck} data-perspective={perspective}>
          <div className={styles.roomRow}>{rooms.slice(0, roomsPerRow).map(renderRoom)}</div>
          <div className={styles.corridor}><span>Pasillo</span></div>
          <div className={styles.roomRow}>{rooms.slice(roomsPerRow).map(renderRoom)}</div>
        </div>
      </div>
    </section>
  );
}
