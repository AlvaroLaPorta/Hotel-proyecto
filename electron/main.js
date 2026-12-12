const { app, BrowserWindow, dialog } = require('electron');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const PORT = 5000;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const ROOT = path.join(__dirname, '..');
let window;
let flask;
let startupError;
let quitting = false;

function startFlask(token) {
    const executable = app.isPackaged
        ? path.join(process.resourcesPath, 'flask-server', 'hotel-karim', 'hotel-karim.exe')
        : process.env.HOTEL_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
    const child = spawn(executable, app.isPackaged ? [] : ['app.py'], {
        cwd: app.isPackaged ? path.dirname(executable) : ROOT,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env, FLASK_PORT: String(PORT), HOTEL_ELECTRON_TOKEN: token },
    });

    flask = child;
    let detail = '';
    child.stdin.on('error', () => {}); // The process may have already closed its end of the pipe.
    child.stdout.pipe(process.stdout);
    child.stderr.on('data', (data) => {
        process.stderr.write(data);
        detail = (detail + data.toString()).slice(-3000);
    });
    child.on('error', (error) => { startupError = error.message; });
    child.on('close', (code) => {
        flask = undefined;
        startupError ||= detail.trim() || `El servidor terminó con el código ${code}.`;
        if (!quitting && window && !window.isDestroyed()) {
            dialog.showErrorBox('Hotel Karim', 'El servidor local se cerró.\n' + startupError);
            app.quit();
        }
    });
}

async function waitForFlask(token) {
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
    app.on('ready', async () => {
        try {
            const token = randomUUID();
            startFlask(token);
            await waitForFlask(token);
            if (!quitting) await createWindow();
        } catch (error) {
            if (!quitting) {
                dialog.showErrorBox('Hotel Karim', 'No se pudo iniciar la aplicación.\n' + error.message);
                app.quit();
            }
        }
    });
    app.on('window-all-closed', () => app.quit());
    app.on('before-quit', (event) => {
        quitting = true;
        if (!flask) return;
        event.preventDefault();
        const child = flask;
        if (child.stdin.writableEnded) return;
        const deadline = setTimeout(() => child.kill(), 4000);
        child.once('close', () => {
            clearTimeout(deadline);
            app.quit();
        });
        child.stdin.end();
    });
}
