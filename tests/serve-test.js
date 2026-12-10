const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { startServer } = require('../backend/server');

async function main() {
  const folder = mkdtempSync(join(tmpdir(), 'hotel-karim-browser-'));
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
  const server = await startServer({
    file: join(folder, 'recepcion.db'),
    port: Number(process.env.HOTEL_PORT),
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      await server.close();
      process.exit(0);
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
