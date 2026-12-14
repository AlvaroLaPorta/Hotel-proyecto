import { formatDate } from '../utils/dates';
import styles from './StayReview.module.css';

export default function StayReview({ roomNumber, guests }) {
  return (
    <section className={styles.review} aria-label="Estadía por confirmar">
      <h3>Habitación {roomNumber}</h3>
      <ul>
        {guests.map((guest) => (
          <li key={guest.id}>
            <strong dir="auto">{guest.nombre} {guest.apellido}</strong>
            <dl>
              <div><dt>Entrada</dt><dd>{guest.hospedaje_desde ? formatDate(guest.hospedaje_desde) : 'Sin fecha'}</dd></div>
              <div><dt>Salida prevista</dt><dd>{guest.hospedaje_hasta ? formatDate(guest.hospedaje_hasta) : 'Sin fecha'}</dd></div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
