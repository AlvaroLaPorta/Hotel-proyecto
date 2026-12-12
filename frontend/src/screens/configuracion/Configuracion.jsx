import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Actions, Button, Feedback, Field, PageHeading } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import styles from './Configuracion.module.css';

const fontSizes = {
  small: '13px',
  normal: '14px',
  large: '16px',
};

export default function Configuracion() {
  const [size, setSize] = useState(() => localStorage.getItem('hk-font-size') || 'normal');
  const [backupPath, setBackupPath] = useState('');
  const backup = useAction();

  useEffect(() => {
    document.documentElement.style.fontSize = fontSizes[size] || fontSizes.normal;
    localStorage.setItem('hk-font-size', size);
  }, [size]);

  async function createBackup() {
    const result = await backup.run(api.createBackup);
    if (result) setBackupPath(result.ruta);
  }

  return (
    <div>
      <PageHeading title="Configuración" description="Preferencias de recepción" />
      <section className={styles.panel} aria-labelledby="text-size-heading">
        <h2 id="text-size-heading">Tamaño de texto</h2>
        <p>Elegí cuánto texto mostrar en la aplicación. El ajuste se conserva al cerrarla.</p>
        <Field label="Tamaño de texto">
          <select value={size} onChange={(event) => setSize(event.target.value)}>
            <option value="small">Pequeño</option>
            <option value="normal">Normal</option>
            <option value="large">Grande</option>
          </select>
        </Field>
      </section>
      <section className={styles.panel} aria-labelledby="backup-heading">
        <h2 id="backup-heading">Copia de seguridad</h2>
        <p>Crear una copia completa de la base SQLite. La copia se guarda junto a la base actual.</p>
        <Actions>
          <Button variant="primary" onClick={createBackup} disabled={backup.busy}>
            {backup.busy ? 'Creando copia…' : 'Crear copia de seguridad'}
          </Button>
        </Actions>
        <Feedback error={backup.error} />
        {backupPath && <Feedback>Copia creada en: <strong>{backupPath}</strong></Feedback>}
      </section>
    </div>
  );
}
