import { roomName, roomStatus, specialRooms, statusLabels } from './roomStatus';
import styles from './Habitaciones.module.css';

export function Status({ status }) {
  return <span className={`${styles.status} ${styles[status]}`}>{statusLabels[status]}</span>;
}

function RoomCard({ room, onOpen }) {
  const status = roomStatus(room);
  return (
    <button className={`${styles.room} ${styles[status]}`} onClick={() => onOpen(room.id)}>
      <span className={styles.roomName}>{roomName(room)}</span>
      <Status status={status} />
      <span className={styles.roomDetail}>{specialRooms[room.numero] || `${room.cantidad_huespedes}/${room.capacidad} huéspedes`}</span>
      {status !== 'special' && room.clientes_activos.length > 0 && (
        <span className={styles.names}>{room.clientes_activos.map((guest) => `${guest.nombre} ${guest.apellido}`).join(', ')}</span>
      )}
    </button>
  );
}

export default function FloorPlan({ rooms, floor, onOpen }) {
  if (!rooms.length) return <p>No hay habitaciones en este piso.</p>;
  return (
    <section aria-label={`Plano del piso ${floor}`} className={styles.plan}>
      <div className={styles.roomRow}>
        {rooms.slice(0, 5).map((room) => <RoomCard key={room.id} room={room} onOpen={onOpen} />)}
      </div>
      <div className={styles.corridor}><span>Pasillo</span></div>
      <div className={styles.roomRow}>
        {rooms.slice(5).map((room) => <RoomCard key={room.id} room={room} onOpen={onOpen} />)}
      </div>
    </section>
  );
}
