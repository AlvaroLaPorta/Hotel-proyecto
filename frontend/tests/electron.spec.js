import { _electron as electron, expect, test } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const origin = 'http://127.0.0.1:5000';
const root = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const requireElectron = createRequire(join(root, 'package.json'));
const legacyPreferences = {
  'hk-theme': 'dark',
  'hk-font-size': 'large',
  'hk-glow': 'off',
  'hk-accent': '#d4a853',
  'hk-fp-room': '#ffa500',
  'hk-fp-corridor': '#555555',
  'hk-fp-frame': '#e0e0e0',
  'hk-status-available': '#00b5d8',
  'hk-status-occupied': '#e53e3e',
  'hk-status-maintenance': '#742a2a',
};

test('Electron usa el tema claro, conserva el perfil previo y libera el proceso local', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'hotel-karim-electron-'));
  const profile = join(temp, 'profile');
  const env = { ...process.env, XDG_CONFIG_HOME: temp, HOTEL_DB_PATH: join(temp, 'recepcion.db') };
  delete env.ELECTRON_RUN_AS_NODE;
  const settings = {
    executablePath: requireElectron('electron'),
    chromiumSandbox: process.env.HOTEL_TEST_SANDBOX === '1',
    args: [root, `--user-data-dir=${profile}`],
    env,
  };
  let desktop;
  try {
    desktop = await electron.launch(settings);
    const userData = await desktop.evaluate(({ app }) => app.getPath('userData'));
    expect(resolve(userData).startsWith(resolve(temp) + sep)).toBeTruthy();
    const page = await desktop.firstWindow();
    await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible();
    await page.goto(`${origin}/configuracion`);
    await expect(page.getByRole('heading', { name: 'Configuración', exact: true })).toBeVisible();
    await page.evaluate((prefs) => {
      for (const [key, value] of Object.entries(prefs)) localStorage.setItem(key, value);
    }, legacyPreferences);
    await page.reload();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    await expect(page.getByRole('combobox', { name: 'Tamaño de texto' })).toHaveValue('large');
    await page.getByRole('button', { name: 'Crear copia de seguridad' }).click();
    await expect(page.getByRole('status')).toContainText('Copia creada en:');
    await desktop.close();
    desktop = undefined;
    await expect.poll(async () => fetch(`${origin}/api/habitaciones`).then(() => true, () => false), { timeout: 10_000 }).toBe(false);

    desktop = await electron.launch(settings);
    const reopened = await desktop.firstWindow();
    await expect(reopened.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible();
    await expect(reopened.locator('html')).toHaveCSS('font-size', '16px');
    const external = [];
    const errors = [];
    reopened.on('pageerror', (error) => errors.push(error.message));
    await reopened.route('**/*', (route) => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    for (const [path, title] of [
      ['habitaciones', 'Habitaciones'], ['clientes', 'Clientes'],
      ['recepcion', 'Estadía'], ['configuracion', 'Configuración'],
    ]) {
      await reopened.goto(`${origin}/${path}`);
      await reopened.reload();
      await expect(reopened.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await expect(reopened.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: title, exact: true })).toHaveAttribute('aria-current', 'page');
    }
    await expect(reopened.locator('html')).toHaveCSS('color-scheme', 'light');
    await expect(reopened.locator('html')).toHaveCSS('font-size', '16px');
    expect(await reopened.evaluate((keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])), Object.keys(legacyPreferences))).toEqual(legacyPreferences);
    await reopened.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Habitaciones' }).click();
    await expect(reopened.getByRole('button', { name: /^Habitación 01 Disponible/ })).toBeVisible();
    await expect(reopened.locator('#floor-plan [data-perspective]')).toHaveAttribute('data-perspective', /^(true|false)$/);
    await reopened.reload();
    expect(await reopened.locator('html').evaluate((html) => getComputedStyle(html).getPropertyValue('--fp-frame').trim())).toBe('#272c31');
    expect(await reopened.evaluate(async () => (await fetch('/api/habitaciones')).json())).toHaveLength(20);
    expect(external).toEqual([]);
    expect(errors).toEqual([]);

    await desktop.evaluate(({ BrowserWindow }) => {
      setTimeout(() => BrowserWindow.getAllWindows()[0]?.close(), 0);
    });
    await expect.poll(async () => fetch(`${origin}/api/habitaciones`).then(() => true, () => false), { timeout: 10_000 }).toBe(false);
  } finally {
    await desktop?.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5 });
  }
});
