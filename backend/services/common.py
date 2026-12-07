from datetime import date

from ..database import db


class ApiError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def get_or_missing(model, item_id):
    item = db.session.get(model, item_id) if item_id is not None else None
    if item is None:
        raise ApiError('Registro no encontrado', 404)
    return item


def parse_date(value):
    try:
        return date.fromisoformat(value) if value else None
    except (ValueError, TypeError):
        return None


def validate_dates(start, end):
    if start and end and end < start:
        raise ApiError('La fecha "hasta" no puede ser menor a la fecha "desde"')
