# Plan futuro para Almacén y Sala de Termotanque

## Punto de partida

El primer piso identifica el espacio 02 como Almacén y el 04 como Sala de Termotanque. Al seleccionarlos, se abre una ficha de uso interno. Ambos quedan fuera de la asignación de huéspedes. [Ficha del plano](../frontend/src/screens/habitaciones/RoomDetails.jsx) · [Reglas de asignación](../backend/services/habitaciones.py)

## Almacén

- Mostrar un listado corto de insumos con su cantidad y unidad. La primera versión puede incluir el mínimo definido para cada insumo y destacar los que requieren reposición.
- Registrar una entrada o una salida con cantidad, fecha y una nota opcional. Consultar los últimos movimientos desde la ficha.
- Registrar el movimiento y actualizar el stock juntos. Si el guardado falla, mostrar el error y permitir reintentar conservando los datos ingresados.

Antes de definir el inventario, confirmar los insumos prioritarios, las unidades que usa el hotel y quién suele registrar los movimientos.

## Sala de Termotanque

- Mostrar el estado que registró el personal, la última revisión y, si se conoce, la fecha de la próxima.
- Permitir registrar una revisión o una incidencia con fecha, observación y resolución. Mostrar primero las incidencias abiertas.
- Identificar las revisiones pendientes con texto en la ficha. Definir con el hotel quién actualiza el estado y con qué frecuencia se revisa el equipo.

## Cómo comprobar la mejora

- Al seleccionar el 02 o el 04 se abre la ficha correspondiente y las acciones disponibles responden al uso de ese espacio.
- Verificar que un movimiento de stock o una revisión sobreviva al cierre y reapertura de la app sin conexión.
- Conservar los dos pisos y la cantidad de espacios. El 02 y el 04 siguen excluidos de la disponibilidad, la asignación de huéspedes y los cierres de estadías.
