import os
import sys
from contextlib import contextmanager
from pathlib import Path

from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import inspect
from sqlalchemy.engine import URL

db = SQLAlchemy()
PROJECT_ROOT = Path(__file__).resolve().parent.parent
LARGE_ROOMS = {3, 7, 10, 13, 17, 20}
INGRESO_LINK_TABLES = ('clientes', 'estadias')


def database_path():
    override = os.environ.get('HOTEL_DB_PATH')
    if override:
        return Path(override).expanduser().resolve()
    if getattr(sys, 'frozen', False):
        appdata = Path(os.environ.get('APPDATA') or Path.home())
        return appdata / 'Hotel Karim' / 'BASE DE DATOS - NO TOCAR' / 'hotel.db'
    return PROJECT_ROOT / 'hotel.db'


@contextmanager
def write_transaction():
    # Lock before reading capacity or updating stays so concurrent requests see committed data.
    try:
        db.session.connection().exec_driver_sql('BEGIN IMMEDIATE')
        yield
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise


def init_db(app):
    from .models import Habitacion

    path = Path(app.config['DATABASE_PATH'])
    path.parent.mkdir(parents=True, exist_ok=True)
    app.config['SQLALCHEMY_DATABASE_URI'] = URL.create('sqlite', database=str(path.resolve()))
    db.init_app(app)
    with app.app_context(), write_transaction():
        connection = db.session.connection()
        validate_schema(connection, path)
        db.metadata.create_all(connection)
        schema = inspect(connection)
        for table_name in INGRESO_LINK_TABLES:
            if 'ingreso_id' not in {column['name'] for column in schema.get_columns(table_name)}:
                connection.exec_driver_sql(
                    f'ALTER TABLE {table_name} ADD COLUMN ingreso_id INTEGER REFERENCES ingresos (id)'
                )
        if db.session.scalar(db.select(Habitacion.id).limit(1)) is None:
            seed_rooms(range(1, 21))


def validate_schema(connection, path):
    schema = inspect(connection)
    for table in db.metadata.sorted_tables:
        if schema.has_table(table.name):
            columns = {column['name'] for column in schema.get_columns(table.name)}
            missing = set(table.columns.keys()) - columns
            if table.name in INGRESO_LINK_TABLES:
                missing.discard('ingreso_id')
            if missing:
                raise RuntimeError(
                    f'Base de datos incompatible en {path}. '
                    f'Faltan columnas en {table.name}: {", ".join(sorted(missing))}.'
                )


def seed_rooms(numbers):
    from .models import Habitacion

    db.session.add_all(
        Habitacion(
            numero=number,
            piso=1 if number <= 10 else 2,
            tipo='grande' if number in LARGE_ROOMS else 'normal',
            capacidad=4 if number in LARGE_ROOMS else 2,
            disponible=True,
            en_mantenimiento=False,
        )
        for number in numbers
    )
