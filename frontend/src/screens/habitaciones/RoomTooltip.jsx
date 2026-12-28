import { formatDate } from '../../utils/dates';
import { roomName, roomStatus, statusLabels } from './roomStatus';
import styles from './Habitaciones.module.css';

export default function RoomTooltip({ room, signal, anchor }) {
  if (!room || !anchor) return null;

  const status = signal?.status ?? roomStatus(room);
  const isSpecial = status === 'special';
  const alignRight = anchor.xPct > 72;
  const alignLeft = anchor.xPct < 28;
  const placeBelow = anchor.yPct < 36;

  const style = {
    left: `${Math.min(92, Math.max(8, anchor.xPct))}%`,
    top: `${Math.min(90, Math.max(10, anchor.yPct))}%`,
  };

  return (
    <div
      id="room-plan-tooltip"
      role="tooltip"
      className={styles.roomTooltip}
      style={style}
      data-x={alignRight ? 'end' : alignLeft ? 'start' : 'center'}
      data-y={placeBelow ? 'below' : 'above'}
    >
      <div className={styles.tooltipHeader}>
        <strong>{roomName(room)}</strong>
        <span className={`${styles.status} ${styles[status]}`}>{statusLabels[status]}</span>
      </div>
      <div className={styles.tooltipMeta}>
        <span>{isSpecial ? room.uso_interno : `${room.cantidad_huespedes} de ${room.capacidad} huéspedes`}</span>
        {signal?.companies?.length > 0 && <span>Empresa: {signal.companies.join(', ')}</span>}
        {signal?.departureAlert === 'overdue' && (
          <span className={styles.tooltipDanger}>Salida vencida ({formatDate(signal.nextDeparture)})</span>
        )}
        {signal?.departureAlert === 'today' && (
          <span className={styles.tooltipWarn}>Sale hoy ({formatDate(signal.nextDeparture)})</span>
        )}
        {!signal?.departureAlert && signal?.nextDeparture && (
          <span>Salida prevista: {formatDate(signal.nextDeparture)}</span>
        )}
        {signal?.hasArrivalToday && (
          <span className={styles.tooltipArrival}>
            {signal.arrivalCompanies.length
              ? `Llega hoy por contrato: ${signal.arrivalCompanies.join(', ')}`
              : 'Llega hoy por contrato'}
          </span>
        )}
      </div>
    </div>
  );
}
