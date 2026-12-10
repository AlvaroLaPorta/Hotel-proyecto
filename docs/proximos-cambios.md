# Próximos cambios de Hotel Karim

El objetivo es que recepción pueda empezar el turno con una vista clara de la ocupación, gestionar las estadías con menos pasos y recuperar la operación si falla el equipo.

## Inicio como panel de recepción

- Rediseñar Inicio con accesos directos a registrar un ingreso, gestionar una salida, ver el plano y buscar un cliente.
- Mostrar el estado de las habitaciones con espacio para distinguir libres, ocupadas y en mantenimiento. Cada estado debe tener un texto visible y llevar al listado o al plano correspondiente.
- Mostrar las próximas salidas con habitación, huésped y fecha prevista. Indicar cuáles ya se registraron cuando corresponda.
- Usar la paleta del hotel para destacar la acción principal y los estados de ocupación. Probar la lectura en una ventana angosta y el recorrido con teclado.

## Renombrar el módulo a Estadía

- Usar **Estadía** en el menú, el título de la pantalla, los accesos de Inicio y los botones que llevan al módulo. Mantener **Check-in** y **Check-out** como nombres de las acciones dentro de la pantalla.
- Conservar el acceso por `/recepcion` y la asignación que se ofrece al guardar un cliente. El titular debe seguir llegando preseleccionado desde Clientes.
- Mostrar un resumen antes de confirmar el ingreso con el titular, los huéspedes que se alojan, la habitación y las fechas.

## Darle funciones a Configuración

- Incorporar los horarios habituales de entrada y salida. Definir con recepción cuándo sirven como referencia y cuándo deben afectar el cierre automático.
- Agregar una opción para crear una copia de seguridad de la base SQLite e indicar dónde quedó guardada. Probar la recuperación sobre una copia descartable antes de incorporar una opción de restauración en la aplicación.
- Incorporar un ajuste de tamaño de texto para facilitar la lectura en recepción y conservarlo al cerrar y volver a abrir la aplicación.

## Mejorar las reglas de hospedaje

- Compartir las validaciones de cupo, mantenimiento y espacios de uso interno entre Estadía y el plano. La asignación inicial requiere una habitación libre. Si se agrega un huésped desde el plano, validar que quede un lugar disponible.
- Guardar la fecha y hora en que se registra la salida por separado de la salida prevista. Revisar qué pasa con un retiro anticipado, una extensión y una estadía que vence sin intervención de recepción.
- Verificar que un traslado conserve el historial de la habitación anterior y actualice la ocupación de ambas habitaciones. Un reintento o dos operaciones simultáneas deben dejar la estadía y el cupo en un estado consistente.
- Revisar la búsqueda por DNI para aceptar formatos con y sin puntos. Conservar los ceros iniciales y detectar posibles duplicados en la base antes de aplicar la normalización a los registros existentes.
- Evaluar las reservas a futuro en una etapa aparte. Definir qué fechas bloquean una habitación y cómo se registra la llegada efectiva del huésped.

## Orden sugerido

1. Renombrar Estadía y actualizar los accesos de Inicio.
2. Acordar las reglas de fechas y ocupación con recepción y cubrirlas con pruebas.
3. Implementar las funciones de Configuración y conectar el panel de Inicio con los datos de ocupación y salidas.

## Cómo verificar la entrega

- Probar un ingreso grupal con titular alojado y otro con titular que reserva para otras personas. Confirmar que recepción puede registrar una salida individual o cerrar toda la habitación.
- Probar una habitación llena, una en mantenimiento y los espacios de uso interno. El plano y Estadía deben aplicar las mismas reglas de cupo y ocupación.
- Abrir una copia de una base instalada en la nueva versión y comprobar que se conservan clientes, estadías y preferencias. Repetir el recorrido sin conexión y verificar que la copia de seguridad se puede recuperar.
