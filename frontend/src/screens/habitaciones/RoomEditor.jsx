import { api } from '../../api/client';
import { Button, Feedback, Field, Modal } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import { Status } from './FloorPlan';
import { roomName, roomStatus } from './roomStatus';
import styles from './Habitaciones.module.css';

function RoomSettings({ room, onChange }) {
  const action = useAction();
  const status = roomStatus(room);

  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (await action.run(() => api.saveRoom(room.id, {
      numero: Number(form.get('numero')),
      tipo: form.get('tipo'),
      capacidad: Number(form.get('capacidad')),
    }))) onChange();
  }

  return (
    <form className={styles.roomSettings} onSubmit={save}>
      <div><strong>{roomName(room)}</strong><div><Status status={status} /></div></div>
      <Field label="Número"><input name="numero" type="number" defaultValue={room.numero} required disabled={status === 'special' || action.busy} /></Field>
      <Field label="Tipo">
        <select name="tipo" defaultValue={room.tipo} disabled={status === 'special' || action.busy}>
          <option value="normal">Normal</option>
          <option value="grande">Grande</option>
        </select>
      </Field>
      <Field label="Capacidad"><input name="capacidad" type="number" min={1} defaultValue={room.capacidad} required disabled={status === 'special' || action.busy} /></Field>
      {status !== 'special' && <Button type="submit" disabled={action.busy}>Guardar</Button>}
      <Feedback error={action.error} />
    </form>
  );
}

export default function RoomEditor({ rooms, onClose, onChange }) {
  return (
    <Modal title="Modificar habitaciones" onClose={onClose} wide>
      {Array.from(new Set(rooms.map((room) => room.piso))).map((floor) => (
        <section key={floor} className={styles.floorSettings}>
          <h3>Piso {floor}</h3>
          {rooms.filter((room) => room.piso === floor).map((room) => (
            <RoomSettings key={room.id} room={room} onChange={onChange} />
          ))}
        </section>
      ))}
    </Modal>
  );
}
