import { Link } from 'react-router-dom';
import { Feedback } from '../../components/UI';
import { useResource } from '../../hooks/useResource';
import { formatDate } from '../../utils/dates';
import { roomName, roomStatus } from '../habitaciones/roomStatus';
import styles from './Inicio.module.css';

export default function Inicio() {
  const rooms = useResource('/habitaciones', { refreshMs: 60_000 });
  const departures = useResource('/proximas-salidas', { refreshMs: 60_000 });
  const counts = { available: 0, occupied: 0, maintenance: 0 };
  for (const room of rooms.data ?? []) {
    const status = roomStatus(room);
    if (status in counts) counts[status] += 1;
  }
  const statusCards = [
    ['available', 'Libres', counts.available],
    ['occupied', 'Ocupadas', counts.occupied],
    ['maintenance', 'En mantenimiento', counts.maintenance],
  ];

  return (
    <div className={styles.dashboard}>
      <header className={styles.hero}>
        <img src="/icon.ico" width="92" height="92" alt="" />
        <div>
          <h1>Hotel Karim</h1>
          <p>Gestión de hospedaje</p>
        </div>
      </header>
      {(rooms.error || departures.error) && <Feedback error={rooms.error || departures.error} />}
      <section aria-labelledby="occupancy-heading" className={styles.panel}>
        <h2 id="occupancy-heading">Estado de habitaciones</h2>
        <div className={styles.statusCards}>
          {statusCards.map(([status, label, count]) => (
            <Link key={status} to="/habitaciones" state={{ highlightedStatus: status }}>
              <strong>{label}</strong>
              <span>{count} {count === 1 ? 'habitación' : 'habitaciones'}</span>
            </Link>
          ))}
        </div>
      </section>
      <section aria-labelledby="departures-heading" className={styles.panel}>
        <h2 id="departures-heading">Próximas salidas</h2>
        <p className={styles.hint}>Durante los próximos 7 días.</p>
        {departures.data?.length ? (
          <ul className={styles.departures}>
            {departures.data.map((departure) => (
              <li key={`${departure.tipo}-${departure.id}`}>
                <div>
                  <strong>{departure.nombre} {departure.apellido}</strong>
                  <span>{departure.habitacion_numero == null ? 'Sin habitación registrada' : roomName({ numero: departure.habitacion_numero })}</span>
                </div>
                <div>
                  <strong>{formatDate(departure.fecha)}</strong>
                  <span>{departure.registrada ? 'Salida registrada' : 'Salida prevista'}</span>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className={styles.empty}>No hay salidas previstas en los próximos 7 días.</p>}
      </section>
      <nav aria-label="Accesos de recepción" className={styles.actions}>
        <Link to="/recepcion" state={{ mode: 'check-in' }}><strong>Registrar ingreso</strong><span>Iniciar una estadía</span></Link>
        <Link to="/recepcion" state={{ mode: 'check-out' }}><strong>Gestionar salida</strong><span>Registrar un check-out</span></Link>
        <Link to="/habitaciones"><strong>Ver plano</strong><span>Consultar habitaciones y huéspedes</span></Link>
        <Link to="/clientes"><strong>Buscar cliente</strong><span>Registro e historial de estadías</span></Link>
      </nav>
    </div>
  );
}
