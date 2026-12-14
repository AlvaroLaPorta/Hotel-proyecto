# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

El personal de recepción de Hotel Karim usa la aplicación en una computadora con Windows para saber qué habitaciones puede asignar, anticipar salidas y gestionar las estadías durante el turno.

## Product Purpose

Ayudar a recepción a organizar la ocupación y llevar un registro de las estadías durante cada turno.

## Operating Context

- Hotel Karim es una aplicación de escritorio para Windows. Electron ejecuta la interfaz web y la API en el equipo de recepción. La operación diaria funciona sin conexión a internet.
- Inicio muestra el estado de las habitaciones y las próximas salidas. Habitaciones presenta el plano interactivo de los dos pisos. Estadía reúne Check-in y Check-out. Clientes permite buscar por DNI y consultar la estadía actual y el historial.
- Configuración permite ajustar el tamaño del texto y crear copias de seguridad de la base de datos. El ajuste de texto se conserva entre sesiones.

## Capabilities and Constraints

- La asignación respeta el cupo, el mantenimiento y los espacios de uso interno. Las habitaciones 2 y 4 corresponden a Almacén y Sala de Termotanque.
- La recepción puede gestionar ingresos grupales y salidas individuales. El historial conserva la fecha prevista y distingue la fecha y hora efectivas de cada salida nueva.
- Conservar la operación sin conexión y la compatibilidad con los datos y las preferencias de las instalaciones existentes de Hotel Karim.

## Brand Commitments

- Mantener el nombre Hotel Karim y usar el ícono de `frontend/public/icon.ico` como referencia de la identidad actual.
- Mantener el español de Argentina. La navegación usa Inicio, Habitaciones, Estadía, Clientes y Configuración. Dentro de Estadía, las acciones se llaman Check-in y Check-out.

## Product Principles

- Dar prioridad a la disponibilidad y las próximas salidas cuando compitan por espacio con otras tareas de recepción.
- Mostrar el estado de cada habitación con palabras que distingan libre, ocupada y en mantenimiento.
- Mantener visibles el huésped, la habitación y las fechas al confirmar cambios de estadía.
