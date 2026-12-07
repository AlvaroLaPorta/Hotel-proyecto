import { useState } from 'react';
import { Button, Feedback, PageHeading } from '../../components/UI';
import { applyPreferences, defaultPreferences, readPreferences } from '../../styles/preferences';
import { presets } from './presets';
import styles from './Configuracion.module.css';

function Choice({ title, setting, choices, settings, onChange }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className={styles.options}>
        {choices.map(([value, label]) => (
          <Button key={value} variant={settings[setting] === value ? 'primary' : 'secondary'} aria-pressed={settings[setting] === value} onClick={() => onChange(setting, value)}>{label}</Button>
        ))}
      </div>
    </fieldset>
  );
}

function ColorSetting({ title, setting, settings, onChange }) {
  const value = settings[setting].toUpperCase();
  return (
    <fieldset>
      <legend>{title}</legend>
      <label className={styles.picker}>
        <input type="color" value={value} aria-label={title} onChange={(event) => onChange(setting, event.target.value)} />
        <span>{value}</span>
      </label>
      <div className={styles.swatches}>
        {presets[setting].map(([color, name]) => (
          <button
            key={color}
            type="button"
            aria-label={`${title}: ${name}`}
            title={name}
            aria-pressed={color === value}
            style={{ '--swatch': color }}
            onClick={() => onChange(setting, color)}
          />
        ))}
      </div>
    </fieldset>
  );
}

export default function Configuracion() {
  const [settings, setSettings] = useState(readPreferences);
  const [notice, setNotice] = useState('');

  function change(setting, value) {
    const updated = { ...settings, [setting]: value };
    localStorage.setItem(`hk-${setting}`, value);
    applyPreferences(updated);
    setSettings(updated);
    setNotice('');
  }

  function reset() {
    Object.keys(defaultPreferences).forEach((key) => localStorage.removeItem(`hk-${key}`));
    setSettings(defaultPreferences);
    applyPreferences(defaultPreferences);
    setNotice('Configuración restablecida.');
  }

  const controls = { settings, onChange: change };
  return (
    <>
      <PageHeading title="Configuración" description="Preferencias de pantalla y del plano de Hotel Karim." />
      <div className={styles.sections}>
        <section>
          <h2>Apariencia</h2>
          <div className={styles.grid}>
            <Choice title="Tema" setting="theme" choices={[['dark', 'Oscuro'], ['light', 'Claro']]} {...controls} />
            <Choice title="Tamaño de letra" setting="font-size" choices={[['small', 'Pequeña'], ['medium', 'Mediana'], ['large', 'Grande']]} {...controls} />
            <Choice title="Degradado" setting="glow" choices={[['on', 'Activado'], ['off', 'Desactivado']]} {...controls} />
            <ColorSetting title="Color de acento" setting="accent" {...controls} />
          </div>
        </section>
        <section>
          <h2>Plano</h2>
          <div className={styles.grid}>
            <ColorSetting title="Habitaciones" setting="fp-room" {...controls} />
            <ColorSetting title="Pasillo" setting="fp-corridor" {...controls} />
            <ColorSetting title="Marco" setting="fp-frame" {...controls} />
          </div>
        </section>
        <section>
          <h2>Indicadores de estado</h2>
          <div className={styles.grid}>
            <ColorSetting title="Disponible" setting="status-available" {...controls} />
            <ColorSetting title="Ocupada" setting="status-occupied" {...controls} />
            <ColorSetting title="Mantenimiento" setting="status-maintenance" {...controls} />
          </div>
        </section>
        <div><Button onClick={reset}>Restablecer preferencias</Button></div>
        {notice && <Feedback>{notice}</Feedback>}
      </div>
    </>
  );
}
