const { createApplication } = require('./application');
const { openDatabase } = require('./database');

async function startServer({ file, distPath, healthToken, port = 5000 } = {}) {
  const db = openDatabase(file);
  let server;
  try {
    const app = createApplication(db, { distPath, healthToken });
    await new Promise((resolve, reject) => {
      server = app.listen(port, '127.0.0.1', (error) => error ? reject(error) : resolve());
    });
  } catch (error) {
    db.close();
    throw error;
  }

  let closing;
  function close() {
    closing ??= new Promise((resolve, reject) => {
      server.close((error) => {
        try {
          db.close();
          if (error) reject(error);
          else resolve();
        } catch (closeError) {
          reject(closeError);
        }
      });
    });
    return closing;
  }
  return { port: server.address().port, close };
}

async function main() {
  const port = Number(process.env.HOTEL_PORT || process.env.FLASK_PORT || 5000);
  const parent = process.parentPort;
  try {
    const server = await startServer({
      port,
      distPath: process.env.HOTEL_FRONTEND_DIST,
      healthToken: process.env.HOTEL_ELECTRON_TOKEN,
    });

    function shutdown() {
      server.close().then(() => process.exit(0), (error) => {
        console.error(error);
        process.exit(1);
      });
    }
    if (parent) {
      parent.on('message', ({ data }) => {
        if (data === 'shutdown') shutdown();
      });
    }
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    console.log(`Hotel Karim · http://127.0.0.1:${server.port}`);
  } catch (error) {
    if (parent) parent.postMessage({ type: 'startup-error', message: error.message });
    console.error(error.message);
    process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { startServer };
