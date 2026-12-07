import { Button, Feedback, Modal } from '../../components/UI';
import { formatDate } from '../../dates';
import { useResource } from '../../hooks/useResource';
import styles from './Clientes.module.css';

function duration({ desde, hasta }) {
  if (!desde || !hasta) return '—';
  const days = (Date.parse(hasta) - Date.parse(desde)) / 86_400_000;
  return `${days} ${days === 1 ? 'día' : 'días'}`;
}

export default function ClientHistory({ guest, onClose }) {
  const { data, loading, error, reload } = useResource(`/clientes/${guest.id}/historial`);
  return (
    <Modal title={`Historial de ${guest.nombre} ${guest.apellido}`} onClose={onClose}>
      {loading && <Feedback>Cargando historial…</Feedback>}
      {error && <><Feedback error={error} /><Button onClick={reload}>Reintentar</Button></>}
      {data && (
        <>
          <div className={styles.historySummary}>
            <strong>{data.total_estadias} {data.total_estadias === 1 ? 'estadía registrada' : 'estadías registradas'}</strong>
            <span>{[data.cliente.dni && `DNI ${data.cliente.dni}`, data.cliente.telefono, data.cliente.empresa, data.cliente.direccion].filter(Boolean).join(' · ')}</span>
            {data.cliente.activo && data.cliente.habitacion_id && <span>Hospedado · Habitación {data.cliente.habitacion_numero}</span>}
          </div>
          {data.estadias.length ? (
            <div className={styles.tableFrame}>
              <table>
                <thead><tr>{['Habitación', 'Desde', 'Hasta', 'Duración'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
                <tbody>{data.estadias.map((stay) => (
                  <tr key={stay.id}>
                    <td>{stay.habitacion_numero ?? '—'}</td><td>{formatDate(stay.desde)}</td>
                    <td>{formatDate(stay.hasta)}</td><td>{duration(stay)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <p>No hay estadías anteriores registradas.</p>}
        </>
      )}
    </Modal>
  );
}
