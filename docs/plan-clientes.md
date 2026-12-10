# Plan futuro para Clientes

## Objetivo

Que recepción encuentre rápidamente a la persona correcta y pueda consultar qué habitación ocupa, cuándo se retira y qué estadías tuvo antes. La prioridad es reducir los pasos entre la búsqueda y el historial.

## Punto de partida

La pantalla permite buscar por DNI, nombre o apellido, teléfono y empresa. La tabla tiene paginación y acciones para crear, editar, eliminar y consultar el historial. Hoy el historial se abre en un diálogo. [Pantalla de Clientes](../frontend/src/screens/clientes/Clientes.jsx)

## Primera etapa

1. Dar prioridad visual a la búsqueda por DNI o nombre. Mantener teléfono y empresa como filtros adicionales y mostrar qué filtros están activos.
2. Simplificar cada fila para que se pueda identificar al cliente y ver de un vistazo si está hospedado, su habitación y su fecha de salida. Llevar los datos de contacto completos a la ficha.
3. Abrir una ficha al seleccionar una fila, con la estadía actual arriba y el historial debajo, ordenado desde la estadía más reciente. Mostrar las fechas originales y el número de habitación registrado en cada estadía.
4. Mantener las acciones de edición al alcance y pedir confirmación al eliminar. Mostrar estados de carga, sin coincidencias y sin estadías anteriores con mensajes específicos.

## Cómo comprobar la mejora

- Buscar por DNI exacto y elegir a una persona cuando hay coincidencias de nombre. Se puede abrir la ficha con mouse o teclado.
- Volver al listado desde la ficha conserva los filtros y la página de resultados.
- La estadía activa y las estadías cerradas se distinguen con texto. El historial respeta las fechas y habitaciones ya guardadas.
- Probar un cliente sin DNI, otro sin estadías y otro con varias estadías. El flujo debe funcionar con la base local y sin conexión.

Antes de ampliar el alcance, confirmar con recepción qué filtros usa a diario y si hay una tarea que justifique exportar el historial.
