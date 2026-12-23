import { useEffect, useRef } from 'react';
import { Actions, Button, Feedback } from '../../components/UI';
import { formatDate, formatDateTime, localDateISO } from '../../utils/dates';
import { useResource } from '../../hooks/useResource';
import styles from './Clientes.module.css';

const reasons = { traslado: 'Traslado', vencimiento: 'Cierre automático', salida: 'Salida manual' };

function duration({ desde, salida_real, motivo }) {
  if (!desde || !salida_real || !motivo || motivo === 'vencimiento') return '—';
  const end = localDateISO(new Date(salida_real + 'Z'));
  const days = (Date.parse(end) - Date.parse(desde)) / 86_400_000;
  if (!Number.isFinite(days) || days < 0) return '—';
  return `${days} ${days === 1 ? 'día' : 'días'}`;
}

export default function ClientDetails({ guest, notice, onBack, onEdit, onArchive, onAssign }) {
  const { data, loading, error, reload } = useResource(`/clientes/${guest.id}/historial`);
  const heading = useRef(null);
  const client = data?.cliente;
  const { nombre, apellido } = client ?? guest;
  const isStaying = Boolean(client?.activo && client.habitacion_id);

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current.focus({ preventScroll: true });
  }, []);

  return (
    <div className={styles.details} onKeyDown={(event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onBack();
      }
    }}>
      <div><Button variant="quiet" onClick={onBack} aria-keyshortcuts="Escape">Volver a clientes</Button></div>
      <header className={styles.detailHeading}>
        <div>
          <h1 ref={heading} tabIndex={-1}>{nombre} {apellido}</h1>
          {(client ?? guest).dni && <p className={styles.secondary}>DNI {(client ?? guest).dni}</p>}
        </div>
        {client && (
          <Actions>
            {!client.archivado && !isStaying && <Button variant="primary" onClick={() => onAssign(client)}>Asignar habitación</Button>}
            {!client.archivado && <Button onClick={() => onEdit(client, reload)}>Editar cliente</Button>}
            {!isStaying && <Button onClick={() => onArchive(client, reload)}>
              {client.archivado ? 'Restaurar cliente' : 'Archivar cliente'}
            </Button>}
          </Actions>
        )}
      </header>
      {notice && <Feedback>{notice}</Feedback>}
      {loading && <Feedback>Cargando ficha e historial…</Feedback>}
      {error && <Actions><Feedback error={error} /><Button onClick={reload}>Reintentar</Button></Actions>}
      {data && (
        <>
          <div className={styles.detailColumns}>
            <section className={styles.detailPanel} data-staying={isStaying} aria-labelledby="current-stay">
              <h2 id="current-stay">Estadía actual</h2>
              {isStaying ? (
                <>
                  <p className={styles.occupied}>Hospedado</p>
                  <dl className={styles.factGrid}>
                    <div><dt>Habitación</dt><dd>{client.habitacion_numero ?? 'Sin número'}</dd></div>
                    <div><dt>Entrada</dt><dd>{client.hospedaje_desde ? formatDate(client.hospedaje_desde) : 'Sin fecha'}</dd></div>
                    <div><dt>Salida prevista</dt><dd>{client.hospedaje_hasta ? formatDate(client.hospedaje_hasta) : 'Sin fecha'}</dd></div>
                    {client.ingreso && <div><dt>Titular de la reserva</dt><dd>{client.ingreso.titular}</dd></div>}
                  </dl>
                </>
              ) : <p className={styles.secondary}>Sin estadía activa</p>}
            </section>
            <section className={styles.detailPanel} aria-labelledby="client-contact">
              <h2 id="client-contact">Datos del cliente</h2>
              <dl className={styles.factGrid}>
                <div><dt>DNI</dt><dd>{client.dni || 'Sin registrar'}</dd></div>
                <div><dt>Teléfono</dt><dd>{client.telefono || '—'}</dd></div>
                <div><dt>Empresa</dt><dd>{client.empresa || '—'}</dd></div>
              </dl>
            </section>
          </div>
          <section aria-labelledby="stay-history">
            <div className={styles.historyHeading}>
              <h2 id="stay-history">Historial de estadías</h2>
              {data.total_estadias > 0 && <span>{data.total_estadias} {data.total_estadias === 1 ? 'tramo cerrado' : 'tramos cerrados'}</span>}
            </div>
            {data.estadias.length ? (
              <div className={styles.tableFrame}>
                <table aria-labelledby="stay-history" className={styles.historyTable}>
                  <thead><tr>{['Habitación', 'Desde', 'Salida prevista', 'Cierre registrado', 'Duración', 'Titular'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
                  <tbody>{data.estadias.map((stay) => (
                    <tr key={stay.id}>
                      <th scope="row">{stay.habitacion_numero ?? '—'}</th>
                      <td>{formatDate(stay.desde)}</td>
                      <td>{formatDate(stay.hasta)}</td>
                      <td>
                        {reasons[stay.motivo] || 'Motivo no registrado'}
                        {stay.salida_real && <div>{formatDateTime(stay.salida_real + 'Z')}</div>}
                      </td>
                      <td>{duration(stay)}</td>
                      <td>{stay.ingreso?.titular || '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className={styles.empty}>Todavía no hay estadías anteriores registradas.</p>}
          </section>
        </>
      )}
    </div>
  );
}
