import { Button } from '../../components/UI';
import styles from './Recepcion.module.css';

export default function DniMatches({ result, onPick, onUseDni }) {
  if (!result?.matches?.length) return null;

  return (
    <div className={styles.matches}>
      <p role="status">
        {result.total > result.matches.length
          ? `Mostrando ${result.matches.length} de ${result.total} coincidencias. Escribí más dígitos para acotar la búsqueda.`
          : `${result.total} ${result.total === 1 ? 'coincidencia de DNI' : 'coincidencias de DNI'}`}
      </p>
      <ul aria-label="Coincidencias de DNI">
        {result.matches.map((guest) => (
          <li key={guest.id}>
            <button type="button" onClick={() => onPick(guest.dni)}>
              <strong dir="auto">{guest.nombre} {guest.apellido}</strong>
              <span>DNI {guest.dni}</span>
            </button>
          </li>
        ))}
      </ul>
      {onUseDni && <Button variant="quiet" onClick={onUseDni}>Buscar el DNI exacto</Button>}
    </div>
  );
}
