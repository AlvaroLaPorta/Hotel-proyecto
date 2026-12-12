from flask import Blueprint, current_app, jsonify

from ..database import create_backup

bp = Blueprint('configuracion', __name__)


@bp.post('/respaldo')
def backup():
    return jsonify(ruta=str(create_backup(current_app.config['DATABASE_PATH'])))
