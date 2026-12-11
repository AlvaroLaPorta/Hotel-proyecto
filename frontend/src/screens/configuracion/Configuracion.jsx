import { useState } from 'react';
import { api } from '../../api/client';
import { Actions, Button, Feedback, Field, PageHeading } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import styles from './Configuracion.module.css';

export default function Configuracion({ fontSize, onFontSizeChange }) {
  const [backupPath, setBackupPath] = useState('');
  const backup = useAction();

  async function createBackup() {
    setBackupPath('');
    const result = await backup.run(api.createBackup);
    if (result) setBackupPath(result.ruta);
  }

  return (
    <div>
      <PageHeading title="Configuración" description="Preferencias de recepción" />
      <section className={styles.panel} aria-labelledby="text-size-heading">
        <h2 id="text-size-heading">Tamaño de texto</h2>
        <Field label="Tamaño de texto">
          <select value={fontSize} onChange={(event) => onFontSizeChange(event.target.value)}>
            <option value="small">Pequeño</option>
            <option value="normal">Normal</option>
            <option value="large">Grande</option>
          </select>
        </Field>
      </section>
      <section className={styles.panel} aria-labelledby="backup-heading">
        <h2 id="backup-heading">Copia de seguridad</h2>
        <p>La copia se guarda en la carpeta RESPALDOS junto a la base de datos.</p>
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
