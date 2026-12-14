import { useState } from 'react';
import { api } from '../../api/client';
import StayReview from '../../components/StayReview';
import { Actions, Button, Confirmation, Feedback, Field, Modal } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import { formatDate } from '../../utils/dates';
import { roomNumber } from '../habitaciones/roomStatus';
import styles from './Inicio.module.css';

export default function DepartureDialog({ departure, mode, onClose, onSaved, onRefresh }) {
  const action = useAction();
  const [newEnd, setNewEnd] = useState('');
  const [overlap, setOverlap] = useState(null);
  const room = roomNumber({ numero: departure.habitacion_numero });
  const { id, nombre, apellido, entrada, fecha, habitacion_id } = departure;
  const guest = { id, nombre, apellido, hospedaje_desde: entrada, hospedaje_hasta: fecha };
  const review = <StayReview roomNumber={room} guests={[guest]} />;
  const name = `${nombre} ${apellido}`.trim();

  async function checkout() {
    const result = await action.run(() => api.checkOutGuest(id, habitacion_id, fecha));
    if (result) onSaved(`Salida de ${name} registrada.`);
    else onRefresh();
  }

  async function extend(confirmation) {
    const result = await action.run(() => api.extendStay(id, {
      habitacion_id, hasta_actual: fecha, hasta: newEnd, confirmacion_cruces: confirmation,
    }));
    if (result?.cliente) {
      onSaved(`Salida de ${name} ampliada al ${formatDate(result.cliente.hospedaje_hasta)}.`);
    } else {
      setOverlap(result);
      if (!result) onRefresh();
    }
  }

  if (mode === 'checkout') {
    return (
      <Modal title="Registrar salida" onClose={onClose} busy={action.busy}>
        <Confirmation label="Confirmar salida" busy={action.busy} onCancel={onClose} onConfirm={checkout} details={review}>
          ¿Registrar la salida de este huésped?
        </Confirmation>
        <Feedback error={action.error} />
      </Modal>
    );
  }

  return (
    <Modal title="Ampliar estadía" onClose={onClose} busy={action.busy}>
      {review}
      <form className={styles.extensionForm} onSubmit={(event) => {
        event.preventDefault();
        if (!overlap) extend();
      }}>
        <Field label="Nueva fecha de salida">
          <input type="date" value={newEnd} max="9999-12-31" required autoFocus disabled={action.busy} onChange={(event) => {
            setNewEnd(event.target.value);
            setOverlap(null);
            action.clearError();
          }} />
        </Field>
        {overlap && (
          <div className={styles.conflict} role="alert">
            <strong>La ampliación se cruza con un contrato de esta habitación.</strong>
            <ul aria-label="Períodos en conflicto">
              {overlap.cruces.map(({ id: periodId, empresa, desde, hasta }) => (
                <li key={periodId}>{empresa} · {formatDate(desde)} al {formatDate(hasta)}</li>
              ))}
            </ul>
            <p>Elegí otra fecha o confirmá la ampliación con el cruce.</p>
          </div>
        )}
        <Feedback error={action.error} />
        <Actions>
          <Button onClick={onClose} disabled={action.busy}>Cancelar</Button>
          {overlap ? (
            <Button variant="danger" onClick={() => extend(overlap.confirmacion_cruces)} disabled={action.busy}>
              {action.busy ? 'Guardando…' : 'Ampliar con cruce'}
            </Button>
          ) : (
            <Button type="submit" variant="primary" disabled={action.busy || !newEnd}>
              {action.busy ? 'Guardando…' : 'Guardar ampliación'}
            </Button>
          )}
        </Actions>
      </form>
    </Modal>
  );
}
