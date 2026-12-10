# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

El personal de recepción de Hotel Karim usa la aplicación durante la atención para identificar clientes, consultar estadías previas, verificar disponibilidad y registrar entradas y salidas.

## Product Purpose

Reunir el registro de clientes y estadías con la ocupación actual del hotel. Recepción debe poder ubicar a la persona correcta, consultar si está hospedada y recuperar las fechas y habitaciones de sus estadías anteriores.

## Positioning

El plano de los dos pisos es un punto de entrada para operar sobre una habitación. El listado de Clientes es el punto de entrada para buscar a una persona y consultar su historial. Durante el check-in desde el plano, el DNI permite recuperar los datos de un cliente existente o registrar uno nuevo.

## Operating Context

- La interfaz web se usa en recepción como aplicación de escritorio de Electron y se puede abrir en el navegador durante el desarrollo con Vite. La aplicación instalada funciona sin conexión a internet y guarda la información en una base SQLite local.
- En Windows, las actualizaciones deben conservar la base instalada en AppData y las preferencias del perfil de Electron.
- Recepción busca por DNI, nombre o apellido, teléfono o empresa. El historial muestra las estadías registradas con habitación y fechas, y señala por separado si el cliente está hospedado actualmente.
- El plano muestra el estado de cada habitación y la cantidad de huéspedes frente a su capacidad. Las habitaciones 2 y 4 están reservadas para uso interno como Almacén y Sala de Termotanque, respectivamente.

## Capabilities and Constraints

- La asignación respeta el cupo y el mantenimiento. Desde el plano se puede agregar otro huésped a una habitación ocupada si todavía tiene capacidad. Los espacios de uso interno quedan fuera de la asignación.
- Hay check-out individual, de toda una habitación y masivo para los dos pisos. El check-out registra la estadía. El cierre automático se aplica al consultar la aplicación cuando la fecha local llega a «Hasta» o la supera.
- Un nuevo check-in del mismo huésped en la misma habitación actualiza la estadía activa. Un traslado registra la estadía anterior con sus fechas de hospedaje y recalcula la disponibilidad de las habitaciones involucradas.
- Eliminar un cliente elimina también su historial. La interfaz pide confirmación para esa acción y para los cierres manuales.

## Brand Commitments

El producto se identifica como **Hotel Karim** y usa su icono existente. La interfaz usa el modo claro y la paleta del hotel. Está en español de Argentina, con voseo y términos de recepción como «huésped», «estadía», «check-in» y «check-out».

## Evidence on Hand

- El README describe los recorridos de recepción, el funcionamiento sin conexión y la compatibilidad con instalaciones previas. [README.md](README.md)
- El recorrido de recepción usa datos sintéticos para probar la búsqueda por DNI, el historial y los cierres. [Prueba de recepción](frontend/tests/reception.spec.js)
- El icono de la aplicación está incluido en el repositorio. [Icono de Hotel Karim](frontend/public/icon.ico)

## Product Principles

1. Si hay que elegir qué tarea de recepción agilizar, priorizar la búsqueda de clientes y la consulta de su historial.
2. Mantener visible la diferencia entre una estadía activa y las estadías registradas. Identificar a la persona antes de cambiar su ficha o su asignación.
3. Mostrar ocupación, capacidad y mantenimiento de forma que recepción pueda decidir si corresponde asignar una habitación.
4. Preservar los datos y las preferencias entre actualizaciones, y permitir que recepción trabaje sin internet.

## Accessibility & Inclusion

Conservar la navegación por teclado con foco visible y los estados de habitación identificables por texto. La interfaz admite el zoom del navegador.
