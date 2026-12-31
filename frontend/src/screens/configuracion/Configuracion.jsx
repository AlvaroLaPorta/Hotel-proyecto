import { useState } from 'react';
import { api } from '../../api/client';
import { Actions, Button, Feedback, Field, PageHeading } from '../../components/UI';
import { isDemoMode } from '../../demo/config';
import { useAction } from '../../hooks/useAction';
import styles from './Configuracion.module.css';

export default function Configuracion({ fontSize, onFontSizeChange }) {
  const [copy, setCopy] = useState(null);
  const [exported, setExported] = useState('');
  const backup = useAction();
  const exporting = useAction();

  async function createBackup() {
    setCopy(null);
    setExported('');
    exporting.clearError();
    const result = await backup.run(api.createBackup);
    if (result) setCopy(result);
  }

  async function exportBackup() {
    setExported('');
    await exporting.run(async () => {
      let destination;
      const suggestedName = copy.filename || copy.descarga.split('/').at(-1);
      const fileType = copy.demo
        ? { description: 'Copia demo en JSON', accept: { 'application/json': ['.json'] } }
        : { description: 'Copia de SQLite', accept: { 'application/octet-stream': ['.db'] } };
      try {
        destination = await window.showSaveFilePicker({
          suggestedName,
          types: [fileType],
        });
      } catch (error) {
        if (error.name === 'AbortError') return;
        throw new Error('No se pudo abrir el selector. Usá «Descargar copia».');
      }
      const response = await fetch(copy.descarga).catch(() => null);
      if (!response?.ok) throw new Error('No se pudo leer la copia. Creá una nueva e intentá otra vez.');
      try {
        await response.body.pipeTo(await destination.createWritable());
      } catch {
        throw new Error('No se pudo guardar la copia. Revisá el espacio y los permisos de la unidad.');
      }
      setExported(destination.name);
    });
  }

  return (
    <div className={styles.screen}>
      <PageHeading title="Configuración" />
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
        <p>{isDemoMode
          ? 'En esta demo web la copia se genera en el navegador en formato JSON con los datos ficticios actuales.'
          : 'La copia se guarda en la carpeta RESPALDOS junto a la base de datos.'}
        </p>
        <Actions>
          <Button variant="primary" onClick={createBackup} disabled={backup.busy || exporting.busy}>
            {backup.busy ? 'Creando copia…' : 'Crear copia de seguridad'}
          </Button>
        </Actions>
        <Feedback error={backup.error || exporting.error} />
        {copy && <>
          <Feedback>Copia creada en: <strong>{copy.ruta}</strong></Feedback>
          <p>{copy.demo
            ? 'Esta exportación contiene únicamente datos ficticios almacenados en tu navegador.'
            : 'Guardá esta copia en otra unidad segura. Contiene datos personales de huéspedes.'}
          </p>
          <Actions>
            {window.showSaveFilePicker && (
              <Button onClick={exportBackup} disabled={exporting.busy}>
                {exporting.busy ? 'Exportando…' : 'Guardar copia como…'}
              </Button>
            )}
            <a href={copy.descarga} download={copy.filename || true}>Descargar copia</a>
          </Actions>
          {exported && <Feedback>Copia exportada: <strong>{exported}</strong></Feedback>}
        </>}
      </section>
    </div>
  );
}
