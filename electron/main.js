const { app, BrowserWindow, dialog, utilityProcess } = require('electron');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const PORT = 5000;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const ROOT = path.join(__dirname, '..');
let window;
let backend;
let startupError;
let quitting = false;

function databasePath() {
  if (process.env.HOTEL_DB_PATH) return process.env.HOTEL_DB_PATH;
  if (app.isPackaged) {
    return path.join(app.getPath('appData'), 'Hotel Karim', 'BASE DE DATOS - NO TOCAR', 'hotel.db');
  }
  return path.join(ROOT, 'hotel.db');
}

function startBackend(token) {
  const dist = app.isPackaged ? path.join(process.resourcesPath, 'frontend') : path.join(ROOT, 'frontend', 'dist');
  const child = utilityProcess.fork(path.join(ROOT, 'backend', 'server.js'), [], {
    cwd: app.isPackaged ? process.resourcesPath : ROOT,
    serviceName: 'Hotel Karim · API local',
    stdio: 'pipe',
    env: {
      ...process.env,
      HOTEL_PORT: String(PORT),
      HOTEL_DB_PATH: databasePath(),
      HOTEL_FRONTEND_DIST: dist,
      HOTEL_ELECTRON_TOKEN: token,
    },
  });

  backend = child;
  let detail = '';
  child.stdout.pipe(process.stdout);
  child.stderr.on('data', (data) => {
    process.stderr.write(data);
    detail = (detail + data.toString()).slice(-3000);
  });
  child.on('message', (message) => {
    if (message.type === 'startup-error') startupError = message.message;
  });
  child.on('error', (_type, location) => {
    startupError ||= location || 'La API local tuvo un error.';
  });
  child.once('exit', (code) => {
    backend = undefined;
    startupError ||= detail.trim() || `El servidor terminó con el código ${code}.`;
    if (!quitting && window && !window.isDestroyed()) {
      dialog.showErrorBox('Hotel Karim', 'El servidor local se cerró.\n' + startupError);
      app.quit();
    }
  });
}

async function waitForBackend(token) {
  const deadline = Date.now() + 16_000;
  while (Date.now() < deadline) {
    if (startupError) throw new Error(startupError);
    const response = await fetch(`${ORIGIN}/api/health`, {
      headers: { 'X-Hotel-Karim': token },
      signal: AbortSignal.timeout(600),
    }).catch(() => null);
    const health = await response?.json().catch(() => null);
    if (response?.ok && health?.ok) return;
    if (response?.status === 503 && health?.error) throw new Error(health.error);
    await delay(250);
  }
  throw new Error(`El servidor no respondió en ${ORIGIN}.`);
}

async function createWindow() {
  window = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Hotel Karim',
    icon: app.isPackaged ? path.join(process.resourcesPath, 'icon.ico') : path.join(ROOT, 'frontend', 'public', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
    show: false,
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.on('closed', () => { window = undefined; });
  window.once('ready-to-show', () => window?.show());
  await window.loadURL(ORIGIN);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.whenReady().then(async () => {
    const token = randomUUID();
    startBackend(token);
    await waitForBackend(token);
    if (!quitting) await createWindow();
  }).catch((error) => {
    if (!quitting) {
      dialog.showErrorBox('Hotel Karim', 'No se pudo iniciar la aplicación.\n' + error.message);
      app.quit();
    }
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', (event) => {
    if (!backend) {
      quitting = true;
      return;
    }
    event.preventDefault();
    if (quitting) return;
    quitting = true;
    const child = backend;
    const deadline = setTimeout(() => child.kill(), 4000);
    child.once('exit', () => {
      clearTimeout(deadline);
      app.quit();
    });
    child.postMessage('shutdown');
  });
}
