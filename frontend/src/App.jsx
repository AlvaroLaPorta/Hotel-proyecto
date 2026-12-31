import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Icon from './components/Icon';
import { isDemoMode } from './demo/config';
import DemoBanner from './demo/DemoBanner';
import Clientes from './screens/clientes/Clientes';
import Configuracion from './screens/configuracion/Configuracion';
import Habitaciones from './screens/habitaciones/Habitaciones';
import Inicio from './screens/inicio/Inicio';
import Recepcion from './screens/recepcion/Recepcion';
import styles from './App.module.css';

const pages = [
  { path: '/', label: 'Inicio', icon: 'home', Screen: Inicio },
  { path: '/habitaciones', label: 'Habitaciones', icon: 'rooms', Screen: Habitaciones },
  { path: '/recepcion', label: 'Estadía', icon: 'stay', Screen: Recepcion },
  { path: '/clientes', label: 'Clientes', icon: 'clients', Screen: Clientes },
  { path: '/configuracion', label: 'Configuración', icon: 'settings', Screen: Configuracion },
];

const fontSizes = { small: '13px', normal: '14px', large: '16px' };

export default function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [demoResetKey, setDemoResetKey] = useState(0);
  const [fontSize, setFontSize] = useState(() => {
    const saved = localStorage.getItem('hk-font-size');
    return Object.hasOwn(fontSizes, saved) ? saved : 'normal';
  });

  useEffect(() => {
    document.documentElement.style.fontSize = fontSizes[fontSize];
  }, [fontSize]);

  function changeFontSize(size) {
    setFontSize(size);
    localStorage.setItem('hk-font-size', size);
  }

  async function handleDemoReset() {
    if (import.meta.env.VITE_DEMO_MODE !== 'true') return;
    const { resetDemoData } = await import('./demo/router');
    resetDemoData();
    setDemoResetKey((value) => value + 1);
  }

  async function handleTryConflict() {
    if (import.meta.env.VITE_DEMO_MODE !== 'true') return;
    const { prepareConflictScenario } = await import('./demo/router');
    const scenario = prepareConflictScenario();
    if (!scenario) return;
    if (scenario.resetPerformed) {
      setDemoResetKey((value) => value + 1);
    }
    navigate('/', {
      state: {
        demoConflict: {
          departure: scenario.departure,
          suggestedDate: scenario.suggestedDate,
          triggerId: Date.now(),
        },
      },
    });
  }

  useEffect(() => {
    const path = pathname.replace(/\/$/, '') || '/';
    const page = pages.find((entry) => entry.path === path);
    const baseTitle = isDemoMode ? 'Hotel Karim · Demo Web' : 'Hotel Karim';
    document.title = page?.path === '/' || !page ? baseTitle : `${page.label} · ${baseTitle}`;
    window.scrollTo(0, 0);
  }, [pathname]);

  const shell = (
    <div className={styles.shell}>
      <a className={styles.skip} href="#contenido">Ir al contenido</a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.brand} to="/"><img src={`${import.meta.env.BASE_URL}icon.ico`} width="42" height="42" alt="" />Hotel Karim</Link>
          <nav className={styles.nav} aria-label="Navegación principal">
            {pages.map(({ path, label, icon }) => <NavLink end key={path} to={path}><Icon name={icon} />{label}</NavLink>)}
          </nav>
        </div>
      </header>
      <main id="contenido" className={styles.content} tabIndex={-1}>
        <Routes key={demoResetKey}>
          {pages.map(({ path, Screen }) => (
            <Route key={path} path={path} element={Screen === Configuracion
              ? <Configuracion fontSize={fontSize} onFontSizeChange={changeFontSize} />
              : <Screen />}
            />
          ))}
          <Route path="*" element={<h1>Página no encontrada</h1>} />
        </Routes>
      </main>
    </div>
  );

  if (!isDemoMode) return shell;

  return (
    <div className={styles.demoFrame}>
      <DemoBanner onReset={handleDemoReset} onTryConflict={handleTryConflict} />
      {shell}
    </div>
  );
}
