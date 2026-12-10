import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Actions, Button, Feedback, PageHeading } from '../../components/UI';
import { useResource } from '../../hooks/useResource';
import { specialRooms } from '../habitaciones/roomStatus';
import CheckIn from './CheckIn';
import CheckOut from './CheckOut';
import styles from './Recepcion.module.css';

function ReceptionScreen({ initialGuest, initialMode }) {
  const navigate = useNavigate();
  const rooms = useResource('/habitaciones', { refreshMs: 60_000 });
  const [mode, setMode] = useState(initialMode === 'check-out' ? 'check-out' : 'check-in');
  const [defaultsVersion, setDefaultsVersion] = useState(0);
  const [notice, setNotice] = useState('');
  const availableRooms = rooms.data?.filter((room) => room.disponible && !specialRooms[room.numero]) ?? [];

  function saved(message) {
    setNotice(message);
    rooms.reload();
  }

  function checkedIn(room) {
    const count = room.cantidad_huespedes;
    saved(`Check-in registrado en la habitación ${room.numero} para ${count} ${count === 1 ? 'persona' : 'personas'}.`);
    setDefaultsVersion((version) => version + 1);
  }

  return (
    <div className={styles.screen}>
      <PageHeading title="Estadía" />
      <div className={styles.switch} role="group" aria-label="Operación de recepción">
        <Button aria-pressed={mode === 'check-in'} onClick={() => setMode('check-in')}>Check-in</Button>
        <Button aria-pressed={mode === 'check-out'} onClick={() => setMode('check-out')}>Check-out</Button>
      </div>
      {notice && <Feedback>{notice}</Feedback>}
      {rooms.loading && <Feedback>Cargando habitaciones…</Feedback>}
      {rooms.error && <Actions><Feedback error={rooms.error} /><Button onClick={rooms.reload}>Reintentar</Button></Actions>}
      {rooms.data && (
        <>
          <div hidden={mode !== 'check-in'}>
            <CheckIn
              key={defaultsVersion}
              availableRooms={availableRooms}
              initialGuest={defaultsVersion === 0 ? initialGuest : null}
              onRegister={(dni) => navigate('/clientes', { state: { nuevoDni: dni } })}
              onSaved={checkedIn}
              onRefresh={rooms.reload}
            />
          </div>
          <div hidden={mode !== 'check-out'}>
            <CheckOut rooms={rooms.data} onSaved={saved} onRefresh={rooms.reload} />
          </div>
        </>
      )}
    </div>
  );
}

export default function Recepcion() {
  const { key, state } = useLocation();
  return <ReceptionScreen key={key} initialGuest={state?.titular} initialMode={state?.mode} />;
}
