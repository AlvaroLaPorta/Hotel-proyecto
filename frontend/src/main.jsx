import '@fontsource-variable/inter';
import './styles/global.css';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';

const basename = import.meta.env.BASE_URL === '/' ? undefined : import.meta.env.BASE_URL;

createRoot(document.getElementById('root')).render(
  <BrowserRouter basename={basename}><App /></BrowserRouter>,
);
