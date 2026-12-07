import '@fontsource-variable/inter';
import './styles/global.css';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { applyPreferences, readPreferences } from './styles/preferences';

applyPreferences(readPreferences());
createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
