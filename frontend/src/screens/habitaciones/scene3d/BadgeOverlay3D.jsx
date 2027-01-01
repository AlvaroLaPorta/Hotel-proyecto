import { formatRoomAriaLabel, roomMatchesFilter } from '../roomSignals';
import { roomName, roomNumber, roomStatus, statusLabels } from '../roomStatus';
import styles from '../Habitaciones.module.css';

const shortStatus = {
  available: 'Libre',
  occupied: 'Ocup.',
  cleaning: 'Limp.',
  maintenance: 'Mant.',
  special: 'Interno',
};

function shortInternalLabel(usoInterno) {
  if (/termotanque/i.test(usoInterno || '')) return 'Termotanque';
  return usoInterno || 'Uso interno';
}

export default function BadgeOverlay3D({
  boxes,
  signals,
  selectedId,
  inspectedId,
  highlightedFilter,
  compact = false,
  badgeElsRef,
  onSelect,
  onInspectRoom,
  onLeaveRoom,
}) {
  const filtering = Boolean(highlightedFilter);

  return (
    <div className={styles.badgeLayer}>
      {boxes.map((box) => {
        const { room } = box;
        const signal = signals.get(room.id);
        const status = signal?.status ?? roomStatus(room);
        const isSpecial = status === 'special';
        const selected = room.id === selectedId;
        const highlighted = roomMatchesFilter(room, signal, highlightedFilter);
        const dimmed = filtering && !highlighted && !selected;
        const occText = isSpecial ? '' : `${room.cantidad_huespedes}/${room.capacidad}`;
        const detailText = room.uso_interno || `${room.cantidad_huespedes}/${room.capacidad} huéspedes`;
        const hasDep = Boolean(signal?.departureAlert);
        const hasArr = Boolean(signal?.hasArrivalToday);
        const subtitle = isSpecial
          ? shortInternalLabel(room.uso_interno)
          : signal?.companyLabel || (room.cantidad_huespedes > 0 ? `${room.cantidad_huespedes} huésp.` : `Cap. ${room.capacidad}`);

        const classNames = [
          styles.badge3D,
          styles[`badge3D_${status}`],
          compact ? styles.badge3DCompact : '',
          room.tipo === 'grande' ? styles.largeRoom : '',
        ].filter(Boolean).join(' ');

        return (
          <button
            key={room.id}
            type="button"
            ref={(node) => {
              if (node) badgeElsRef.current.set(room.id, node);
              else badgeElsRef.current.delete(room.id);
            }}
            style={{ visibility: 'hidden' }}
            className={classNames}
            aria-label={formatRoomAriaLabel(room, signal)}
            aria-pressed={selected}
            aria-controls="room-details"
            aria-describedby={inspectedId === room.id ? 'room-plan-tooltip' : undefined}
            data-room-button="true"
            data-room-floor={room.piso}
            data-highlighted={highlighted || undefined}
            data-dimmed={dimmed || undefined}
            onClick={() => onSelect(room)}
            onMouseEnter={() => onInspectRoom(room)}
            onFocus={() => onInspectRoom(room)}
            onMouseLeave={() => onLeaveRoom(room)}
            onBlur={() => onLeaveRoom(room)}
          >
            <span className={styles.visuallyHidden}>
              {`${roomName(room)} ${statusLabels[status]} ${detailText}`}
            </span>
            <span className={styles.badge3DAccent} aria-hidden="true" />
            <span className={styles.badge3DBody}>
              <span className={styles.badge3DTop}>
                <strong className={styles.badge3DNum}>{roomNumber(room)}</strong>
                <span className={styles.badge3DStatus} data-room-status="true">{shortStatus[status]}</span>
                {occText && <span className={styles.badge3DOcc}>{occText}</span>}
              </span>
              {!compact ? (
                <span className={styles.badge3DBottom}>
                  <span
                    className={styles.badge3DSub}
                    data-room-subtitle="true"
                    data-has-company={signal?.companyLabel ? 'true' : undefined}
                  >
                    {subtitle}
                  </span>
                  {(hasDep || hasArr) && (
                    <span className={styles.badge3DPills}>
                      {hasDep && (
                        <span
                          className={signal.departureAlert === 'overdue' ? styles.badgePillOverdue : styles.badgePillDep}
                          data-room-pill="dep"
                          aria-hidden="true"
                        >
                          ↗
                        </span>
                      )}
                      {hasArr && (
                        <span className={styles.badgePillArr} data-room-pill="arr" aria-hidden="true">
                          ↘
                        </span>
                      )}
                    </span>
                  )}
                </span>
              ) : (hasDep || hasArr) ? (
                <span className={styles.badge3DPillsCompact} aria-hidden="true">
                  {hasDep && (
                    <span
                      className={signal.departureAlert === 'overdue' ? styles.badgePillOverdue : styles.badgePillDep}
                      data-room-pill="dep"
                    >
                      ↗
                    </span>
                  )}
                  {hasArr && (
                    <span className={styles.badgePillArr} data-room-pill="arr">
                      ↘
                    </span>
                  )}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
