import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { Button, Feedback } from '../../components/UI';
import { roomName } from '../habitaciones/roomStatus';
import styles from './ContractCalendar.module.css';

const labels = {
  available: 'Disponible',
  maintenance: 'En mantenimiento',
  cleaning: 'Pendiente de limpieza',
  sameCompany: 'Ocupada por la misma empresa',
  otherCompany: 'Ocupada por otra empresa',
  occupied: 'Ocupada · Revisar empresa',
  unknown: 'Sin datos suficientes',
};

export default function Arrivals({ arrivals, detailsRef, onRetry }) {
  const { state, entries, review } = arrivals;
  const toReview = review?.length ?? 0;
  const total = entries.length;
  if (state === 'ready' && !total) return <p className={styles.noArrivals}>Sin entradas pactadas para hoy.</p>;

  let summary = total === 1 ? '1 habitación disponible' : `${total} habitaciones disponibles`;
  if (state === 'loading') summary = 'Comprobando llegadas…';
  else if (state !== 'ready') summary = 'Sin confirmar';
  else if (toReview) summary = `${toReview} de ${total} por revisar`;

  return (
    <details className={styles.arrivals} ref={detailsRef}>
      <summary>
        <strong>Llegadas de hoy</strong>
        <span data-warning={Boolean(toReview) || state === 'error' || state === 'stale' || undefined}>
          {summary}
        </span>
        <Icon name="chevronRight" />
      </summary>
      {state === 'loading' ? null : state !== 'ready' ? (
        <div className={styles.retryArrivals}>
          <Feedback error={state === 'stale' ? 'Datos anteriores. Actualizá para verificar las llegadas.' : 'No se pudieron verificar las llegadas.'} />
          <Button onClick={onRetry}>Reintentar llegadas</Button>
        </div>
      ) : (
        <ul aria-label="Habitaciones con entrada pactada hoy" className={styles.arrivalList}>
          {entries.map((entry) => {
            const { id, empresa, room, status } = entry;
            const info = (
              <>
                <span><strong>{roomName(entry)}</strong><span dir="auto">{empresa}</span></span>
                <span className={styles.arrivalState} data-state={status}>{labels[status]}</span>
              </>
            );
            return (
              <li key={id}>
                {room ? (
                  <Link to="/habitaciones" state={{ floor: room.piso, roomId: id }}>
                    {info}<Icon name="arrow" />
                  </Link>
                ) : <div>{info}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </details>
  );
}
