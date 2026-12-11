import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import Clientes from './screens/clientes/Clientes';
import Configuracion from './screens/configuracion/Configuracion';
import Habitaciones from './screens/habitaciones/Habitaciones';
import Inicio from './screens/inicio/Inicio';
import Recepcion from './screens/recepcion/Recepcion';
import styles from './App.module.css';

const pages = [
  { path: '/', label: 'Inicio', Screen: Inicio },
  { path: '/habitaciones', label: 'Habitaciones', Screen: Habitaciones },
  { path: '/recepcion', label: 'Estadía', Screen: Recepcion },
  { path: '/clientes', label: 'Clientes', Screen: Clientes },
  { path: '/configuracion', label: 'Configuración', Screen: Configuracion },
];

const fontSizes = { small: '13px', normal: '14px', large: '16px' };

export default function App() {
  const { pathname } = useLocation();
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

  useEffect(() => {
    const path = pathname.replace(/\/$/, '') || '/';
    const page = pages.find((entry) => entry.path === path);
    document.title = page?.path === '/' || !page ? 'Hotel Karim' : `${page.label} · Hotel Karim`;
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.brand} to="/"><img src="/icon.ico" width="44" height="44" alt="" />Hotel Karim</Link>
          <nav className={styles.nav} aria-label="Navegación principal">
            {pages.map(({ path, label }) => <NavLink end key={path} to={path}>{label}</NavLink>)}
          </nav>
        </div>
      </header>
      <main className={styles.content}>
        <Routes>
          {pages.map(({ path, Screen }) => (
            <Route key={path} path={path} element={Screen === Configuracion
              ? <Configuracion fontSize={fontSize} onFontSizeChange={changeFontSize} />
              : <Screen />}
            />
          ))}
          <Route path="*" element={<h1>Página no encontrada</h1>} />
        </Routes>
      </main>
    </>
  );
}
