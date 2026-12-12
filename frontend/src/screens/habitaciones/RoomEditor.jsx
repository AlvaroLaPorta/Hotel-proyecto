import { api } from '../../api/client';
import { Actions, Button, Feedback, Field } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import styles from './Habitaciones.module.css';

export default function RoomEditor({ room, onCancel, onSaved }) {
  const action = useAction();

  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (await action.run(() => api.saveRoom(room.id, {
      numero: Number(form.get('numero')),
      tipo: form.get('tipo'),
      capacidad: Number(form.get('capacidad')),
    }))) onSaved();
  }

  return (
    <form className={styles.roomSettings} onSubmit={save}>
      <Field label="Número"><input name="numero" type="number" defaultValue={room.numero} required disabled={action.busy} /></Field>
      <Field label="Tipo">
        <select name="tipo" defaultValue={room.tipo} disabled={action.busy}>
          <option value="normal">Normal</option>
          <option value="grande">Grande</option>
        </select>
      </Field>
      <Field label="Capacidad"><input name="capacidad" type="number" min={1} defaultValue={room.capacidad} required disabled={action.busy} /></Field>
      <Actions>
        <Button type="submit" variant="primary" disabled={action.busy}>Guardar</Button>
        <Button onClick={onCancel} disabled={action.busy}>Cancelar</Button>
      </Actions>
      <Feedback error={action.error} />
    </form>
  );
}
