import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import styles from './ShiftDashboard.module.css';

function floorStatusCopy(floor) {
  const parts = [`${floor.available} ${floor.available === 1 ? 'libre' : 'libres'}`];
  if (floor.cleaning > 0) parts.push(`${floor.cleaning} limpieza`);
  if (floor.maintenance > 0) parts.push(`${floor.maintenance} en mantenimiento`);
  return parts.join(' · ');
}

export default function ShiftDashboard({ className, rooms, metrics, checkingArrivals, onGoToAgenda, onGoToArrivals }) {
  if (!rooms.data) return null;
  const departuresState = metrics.todayDepartures.state;

  const subtitleParts = [
    `${metrics.assignableRooms} ${metrics.assignableRooms === 1 ? 'habitación asignable' : 'habitaciones asignables'}`,
  ];
  if (metrics.internalRooms > 0) {
    subtitleParts.push(`${metrics.internalRooms} de uso interno`);
  }
  if (metrics.todayDepartures.state === 'ready' && metrics.todayDepartures.registeredCount > 0) {
    subtitleParts.push(
      `${metrics.todayDepartures.registeredCount} ${metrics.todayDepartures.registeredCount === 1 ? 'salida registrada hoy' : 'salidas registradas hoy'}`,
    );
  }

  const activeSegments = metrics.segments.filter((segment) => segment.count > 0);
  const blockedCopy = metrics.blockedBeds === 1
    ? '1 retenida por limpieza o mantenimiento'
    : `${metrics.blockedBeds} retenidas por limpieza o mantenimiento`;
  const bedsMeta = !metrics.hasCapacityData
    ? 'Capacidad por habitación no informada en esta consulta.'
    : metrics.availableBeds === 0
      ? (metrics.blockedBeds > 0
        ? `Sin plazas libres ahora · ${blockedCopy}.`
        : 'Sin plazas disponibles para nuevos ingresos.')
      : (metrics.blockedBeds > 0
        ? `${metrics.availableBeds} ${metrics.availableBeds === 1 ? 'plaza disponible' : 'plazas disponibles'} · ${blockedCopy}.`
        : `${metrics.availableBeds} ${metrics.availableBeds === 1 ? 'plaza disponible' : 'plazas disponibles'} para nuevos ingresos.`);
  const checking = departuresState === 'loading' || checkingArrivals;
  const alertSummary = metrics.alerts.length > 0
    ? `${metrics.alerts.length} ${metrics.alerts.length === 1 ? 'aviso' : 'avisos'}`
    : (checking ? 'Comprobando…' : 'Todo en orden');

  return (
    <section aria-labelledby="shift-dashboard-heading" className={className}>
      <header className={styles.header}>
        <div className={styles.headingCopy}>
          <h2 id="shift-dashboard-heading">Resumen del turno</h2>
          <p className={styles.subtitle}>{subtitleParts.join(' · ')}</p>
        </div>
        {rooms.error && <span className={styles.staleBadge}>Datos anteriores</span>}
      </header>

      <div className={styles.kpiBand}>
        <div className={styles.kpiBlock}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Ocupación de habitaciones</span>
            <strong className={styles.kpiValue}>{metrics.occupancyRate}%</strong>
          </div>
          <p className={styles.kpiDetail}>
            {metrics.counts.occupied} de {metrics.assignableRooms} {metrics.assignableRooms === 1 ? 'asignable' : 'asignables'}
          </p>
          <div className={styles.segmentedBar} aria-hidden="true">
            {activeSegments.map((segment) => (
              <span
                key={segment.key}
                data-status={segment.key}
                style={{ flexGrow: segment.count }}
              />
            ))}
          </div>
          {activeSegments.length > 0 && (
            <ul className={styles.legend} aria-label="Distribución por estado">
              {activeSegments.map((segment) => (
                <li key={segment.key} data-status={segment.key}>
                  <span>{segment.label}</span>
                  <strong>{segment.count}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={styles.kpiBlock}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>{metrics.hasCapacityData ? 'Plazas ocupadas' : 'Huéspedes alojados'}</span>
            <strong className={styles.kpiValue}>
              {metrics.hasCapacityData ? (
                <>
                  {metrics.occupiedBeds}
                  <span className={styles.kpiDenom}>/{metrics.totalCapacity}</span>
                </>
              ) : metrics.occupiedBeds}
            </strong>
          </div>
          <p className={styles.kpiDetail}>
            {metrics.hasCapacityData
              ? `${metrics.bedOccupancyRate}% de capacidad total`
              : `${metrics.occupiedBeds} ${metrics.occupiedBeds === 1 ? 'persona alojada' : 'personas alojadas'} actualmente`}
          </p>
          {metrics.hasCapacityData && (
            <div className={styles.meterTrack} aria-hidden="true">
              <span className={styles.meterFill} style={{ width: `${Math.min(100, metrics.bedOccupancyRate)}%` }} />
            </div>
          )}
          <p className={styles.kpiMeta}>{bedsMeta}</p>
        </div>
      </div>

      <div className={styles.overview}>
        {metrics.floors.length > 0 && (
          <div className={styles.subsection}>
            <h3 id="floor-breakdown-heading" className={styles.subheading}>Desglose por piso</h3>
            <ul aria-labelledby="floor-breakdown-heading" className={styles.floorList}>
              {metrics.floors.map((floor) => (
                <li key={floor.floor}>
                  <Link
                    to="/habitaciones"
                    state={{ floor: floor.floor }}
                    className={styles.floorRow}
                  >
                    <div className={styles.floorIdentity}>
                      <strong>Piso {floor.floor}</strong>
                      <span className={styles.floorMeta}>
                        {floor.assignable} asignables{floor.internal > 0 ? ` · ${floor.internal} uso interno` : ''}
                      </span>
                    </div>
                    <div className={styles.floorProgress}>
                      <div className={styles.floorNumbers}>
                        <span>{floor.occupied}/{floor.assignable} ocupadas</span>
                        <strong>{floor.occupancyRate}%</strong>
                      </div>
                      <div className={styles.floorTrack} aria-hidden="true">
                        <span className={styles.floorFill} style={{ width: `${Math.min(100, floor.occupancyRate)}%` }} />
                      </div>
                      <div className={styles.floorSubline}>
                        <span>{floorStatusCopy(floor)}</span>
                        {floor.hasCapacityData && (
                          <span>{floor.occupiedBeds}/{floor.totalCapacity} plazas</span>
                        )}
                      </div>
                    </div>
                    <Icon name="arrow" className={styles.rowArrow} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className={styles.subsection}>
          <div className={styles.subsectionHeader}>
            <h3 id="shift-alerts-heading" className={styles.subheading}>Alertas de hoy</h3>
            <span className={styles.alertSummary}>{alertSummary}</span>
          </div>
          {metrics.alerts.length > 0 ? (
            <>
              <ul aria-labelledby="shift-alerts-heading" className={styles.alertList}>
                {metrics.alerts.map((item) => (
                  <li key={item.id} className={styles.alertItem} data-severity={item.severity}>
                    <div className={styles.alertCopy}>
                      <strong>{item.title}</strong>
                      <p>{item.detail}</p>
                    </div>
                    {item.actionType === 'agenda' || item.actionType === 'arrivals' ? (
                      <button type="button" className={styles.alertButton}
                        onClick={item.actionType === 'agenda' ? onGoToAgenda : onGoToArrivals}>{item.actionLabel}</button>
                    ) : (
                      <Link
                        to="/habitaciones"
                        state={{
                          highlightedStatus: item.highlightedStatus,
                          ...(item.floor ? { floor: item.floor } : {}),
                        }}
                        className={styles.alertLink}
                      >
                        {item.actionLabel}
                        <Icon name="arrow" className={styles.linkArrow} />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
              {metrics.todayDepartures.state === 'loading' && (
                <p className={styles.kpiMeta}>Comprobando salidas previstas de hoy…</p>
              )}
            </>
          ) : (
            <p className={checking ? styles.checking : styles.allClear}>
              {departuresState === 'loading'
                ? 'Sin alertas de habitaciones. Comprobando salidas de hoy…'
                : checking ? 'Comprobando llegadas de hoy…' : 'Sin alertas operativas pendientes para este turno.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
