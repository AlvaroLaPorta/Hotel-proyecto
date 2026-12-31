import { useEffect, useState } from 'react';
import styles from './DemoBanner.module.css';

export default function DemoBanner({ onReset, onTryConflict }) {
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(''), 3500);
    return () => clearTimeout(timer);
  }, [status]);

  async function handleReset() {
    await onReset();
    setStatus('Datos ficticios restaurados.');
  }

  return (
    <aside className={styles.banner} aria-label="Barra de demostración">
      <div className={styles.copy}>
        <span className={styles.dot} aria-hidden="true" />
        <strong>Demo interactiva con datos ficticios</strong>
        <span className={styles.role}>· Recepción Demo</span>
        {status && <span className={styles.status} role="status">{status}</span>}
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.conflictButton} onClick={onTryConflict}>
          Probar conflicto de extensión
        </button>
        <button type="button" className={styles.resetButton} onClick={handleReset}>
          Reiniciar datos
        </button>
      </div>
    </aside>
  );
}
