import { Link } from 'react-router-dom';
import styles from './Inicio.module.css';

export default function Inicio() {
  return (
    <div className={styles.hero}>
      <img src="/icon.ico" width="92" height="92" alt="" />
      <h1>Hotel Karim</h1>
      <p>Gestión de hospedaje</p>
      <nav aria-label="Accesos de recepción" className={styles.cards}>
        <Link to="/habitaciones"><strong>Habitaciones</strong><span>Plano y gestión de huéspedes</span></Link>
        <Link to="/recepcion"><strong>Check-in / Check-out</strong><span>Registrá ingresos y salidas</span></Link>
        <Link to="/clientes"><strong>Clientes</strong><span>Registro e historial de estadías</span></Link>
      </nav>
    </div>
  );
}
