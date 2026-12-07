"""Entry point for Flask CLI and the backend bundled with Electron."""
import os
import sys
from threading import Thread

from werkzeug.serving import make_server

from backend.application import create_app


def main():
    app = create_app()
    port = int(os.environ.get('FLASK_PORT', '5000'))
    server = make_server('127.0.0.1', port, app, threaded=True)

    server.daemon_threads = False
    if app.config['ELECTRON_TOKEN']:
        # The pipe closes both on a normal app quit and if the Electron parent exits unexpectedly.
        def stop_on_parent_exit():
            sys.stdin.buffer.read()
            server.shutdown()

        Thread(target=stop_on_parent_exit, daemon=True).start()

    try:
        print(f'Hotel Karim · http://127.0.0.1:{port}', flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
