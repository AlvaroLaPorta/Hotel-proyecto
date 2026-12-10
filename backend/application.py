import os
from hmac import compare_digest

from flask import Blueprint, Flask, abort, jsonify, request, send_from_directory
from sqlalchemy.exc import IntegrityError
from werkzeug.exceptions import NotFound

from .database import PROJECT_ROOT, database_path, init_db
from .routes import clientes, configuracion, estadias, habitaciones
from .services.common import ApiError
from .services.estadias import expire_stays


def create_app(config=None):
    dist = PROJECT_ROOT / 'frontend' / 'dist'
    app = Flask(__name__, static_folder=str(dist / 'assets'), static_url_path='/assets')
    app.config.from_mapping(
        DATABASE_PATH=database_path(),
        ELECTRON_TOKEN=os.environ.get('HOTEL_ELECTRON_TOKEN'),
    )
    if config:
        app.config.update(config)
    init_db(app)

    api = Blueprint('api', __name__, url_prefix='/api')
    api.before_request(expire_stays)
    for routes in (clientes, habitaciones, estadias, configuracion):
        api.register_blueprint(routes.bp)
    app.register_blueprint(api)

    @app.errorhandler(ApiError)
    def business_error(error):
        if error.status == 404:
            return NotFound()
        return jsonify(error=str(error)), error.status

    @app.errorhandler(IntegrityError)
    def integrity_error(error):
        if 'UNIQUE constraint failed: clientes.dni' in str(error.orig):
            return jsonify(error='Ya existe un cliente con ese DNI'), 409
        raise error

    @app.get('/api/health')
    def health():
        token = app.config['ELECTRON_TOKEN']
        if token and not compare_digest(token.encode(), request.headers.get('X-Hotel-Karim', '').encode()):
            abort(404)
        if not (dist / 'index.html').is_file():
            return jsonify(error='Compilá el frontend con npm run build --prefix frontend.'), 503
        return jsonify(ok=True)

    @app.get('/icon.ico')
    @app.get('/static/icon.ico')
    def icon():
        return send_from_directory(dist, 'icon.ico')

    @app.get('/')
    @app.get('/habitaciones', strict_slashes=False)
    @app.get('/recepcion', strict_slashes=False)
    @app.get('/clientes', strict_slashes=False)
    @app.get('/configuracion', strict_slashes=False)
    def frontend():
        if not (dist / 'index.html').is_file():
            return 'Compilá el frontend con npm run build --prefix frontend.', 503
        expire_stays()
        return send_from_directory(dist, 'index.html', max_age=0)

    return app
