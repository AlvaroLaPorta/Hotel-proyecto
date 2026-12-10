import { useRef, useState } from 'react';
import { Button } from '../../components/UI';
import { roomName, roomNumber, specialRooms } from './roomStatus';
import styles from './Habitaciones.module.css';

function normalize(value) {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

export default function RoomSearch({ rooms, onSelect }) {
  const [query, setQuery] = useState('');
  const input = useRef(null);
  const results = useRef(null);
  const term = normalize(query).replace(/^habitacion\s+/, '');
  const isNumber = /^-?\d+$/.test(term);
  const matches = term ? rooms.filter((room) => {
    if (isNumber) return room.numero === Number(term) || roomNumber(room).startsWith(term) || String(room.numero).startsWith(term);
    return normalize(`${roomName(room)} ${specialRooms[room.numero] ?? ''}`).includes(term);
  }) : [];

  function openRoom(room) {
    setQuery('');
    onSelect(room);
  }

  function search(event) {
    event.preventDefault();
    const exact = isNumber && rooms.find((room) => room.numero === Number(term));
    if (exact) openRoom(exact);
    else if (matches.length === 1) openRoom(matches[0]);
    else results.current?.querySelector('button')?.focus();
  }

  return (
    <form className={styles.roomSearch} role="search" aria-label="Buscar en el plano" onSubmit={search} onKeyDown={(event) => {
      if (event.key !== 'Escape' || !query) return;
      event.preventDefault();
      setQuery('');
      input.current?.focus();
    }}>
      <label className={styles.visuallyHidden} htmlFor="room-search">Buscar habitación</label>
      <input id="room-search" ref={input} type="search" autoComplete="off" placeholder="N.º o espacio" value={query}
        onChange={(event) => setQuery(event.target.value)} />
      <Button type="submit" disabled={!term}>Ir al plano</Button>
      {term && (
        <div className={styles.roomMatches} ref={results}>
          {matches.length ? (
            <ul aria-label="Habitaciones encontradas">
              {matches.map((room) => (
                <li key={room.id}>
                  <button type="button" onClick={() => openRoom(room)}>
                    <strong>{roomName(room)}</strong>
                    <span>Piso {room.piso}{specialRooms[room.numero] && ` · ${specialRooms[room.numero]}`}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p role="status">No hay coincidencias para esa búsqueda.</p>}
        </div>
      )}
    </form>
  );
}
