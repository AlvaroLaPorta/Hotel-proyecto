# Hotel Karim: fallos y mejoras en recepción

> **Actualización del 23/12/2026.** Se aplicaron las correcciones sobre la implementación actual de Node.js y React. El análisis que sigue documenta la versión anterior de Python. Las reglas vigentes, la migración y la recuperación están en el [README](../README.md). Se mantiene «Hasta» inclusivo y la salida opcional en el plano; no se infieren motivos de cierres antiguos. [PENDIENTE] Confirmar con recepción si desea cambiar estas reglas o fijar una hora de salida distinta.

**22/12/2026 · Revisión local 80fdb2d · Windows**

**Prioridad: impedir que una confirmación vieja cierre o modifique una estadía nueva.** Después, unificar las reglas de ingreso y distinguir un traslado de una salida del hotel. Cambiar Electron por Tauri no resolvería estos problemas: se originan en los formularios, la API y el modelo de datos.

Los casos reproducidos usan datos sintéticos. La gravedad indica el daño posible, no la frecuencia: no hay evidencia de incidentes en el hotel. Las propuestas no están implementadas.

## 1. Fallos de mayor impacto

### Alta · El plano puede cerrar la estadía equivocada

**Reproducido en la API y verificado el envío del plano en Edge.** Abrí la confirmación de salida de una habitación con A. Antes de confirmar, otra operación retira a A y aloja a B. El plano envía el cierre sin lista de huéspedes: devuelve 200 y B queda inactivo. Con los identificadores originales, la misma API devuelve 409 y conserva a B. En el cierre individual, si A pasó de la habitación 5 a la 6, la confirmación de la 5 puede cerrar la 6.

El problema no es que SQLite escriba dos veces a la vez. La transacción serializa las escrituras, pero no comprueba que lo confirmado siga vigente. [El plano](../frontend/src/screens/habitaciones/RoomDetails.jsx#L80) omite controles que [Estadía](../frontend/src/screens/recepcion/CheckOut.jsx#L30) sí envía y que [el servidor](../backend/services/estadias.py) considera opcionales.

**Corrección inmediata:** capturar habitación y ocupantes al abrir el diálogo, enviarlos desde ambos módulos y exigirlos en la API. Ante un conflicto, refrescar y pedir una nueva confirmación. En [Cierre masivo](../frontend/src/screens/habitaciones/Habitaciones.jsx), mostrar el número de personas y habitaciones afectadas y validar el conjunto confirmado para no incluir ingresos posteriores.

**Límite comprobado:** si A sale y vuelve a entrar en la misma habitación, la lista de clientes coincide y el cierre anterior vuelve a dar 200. La solución completa es identificar cada estadía activa con una versión o identificador nuevo por ingreso, también desde el plano. No alcanza con el identificador del grupo: puede ser nulo o compartido.

### Alta · Eliminar un cliente borra su historial y puede redirigir una edición

**Reproducido.** Con dos estadías cerradas y una activa, eliminar al huésped dejó cero filas históricas para ese cliente y no registró la salida actual. En una base con un único cliente, el alta siguiente reutilizó el ID 1. Un guardado pendiente de la ficha anterior devolvió 200 y cambió el nombre del cliente nuevo.

La interfaz **sí advierte** que borra el historial. El riesgo es ofrecer esa acción junto al check-out y permitirla durante una estadía. [El servicio](../backend/services/clientes.py) elimina físicamente la ficha y [el modelo](../backend/models.py) elimina sus estadías en cascada.

**Propuesta:** sacar el borrado definitivo del plano, rechazarlo para huéspedes activos y ofrecer archivar fichas con historial. Si se admite purgar, usar identificadores no reutilizables y controlar la versión al editar o eliminar. **Prueba:** al abrir dos fichas, archivar una y crear otra, un guardado viejo nunca debe modificar a la nueva.

### Alta · El plano acepta ingresos que Estadía rechaza

En [Estadía](../backend/services/clientes.py), el ingreso grupal exige entrada no posterior a hoy y salida posterior a hoy. [El formulario del plano](../frontend/src/components/GuestForm.jsx) permite otras fechas y [la validación común](../backend/services/common.py) solo controla el orden cuando reconoce ambas.

| Caso probado en el ingreso del plano | Resultado observado | Consecuencia |
|---|---|---|
| Entrada en dos días y salida en cuatro | 201; un huésped activo hoy | Se bloquea una habitación antes de la llegada. |
| Entrada y salida hoy | 201; siguiente consulta: cero activos y una estadía histórica | Se informa un ingreso exitoso que desaparece del plano. |
| Fecha imposible enviada por API, 31 de febrero | 201; salida vacía | Se pierde la fecha sin avisar y no hay vencimiento automático. |

**Propuesta:** usar una validación común en alta, edición y traslado. Distinguir fecha omitida de inválida. No activar una llegada futura como si ya hubiera ocurrido. Conservar la diferencia legítima entre iniciar un grupo en una habitación libre y sumar una persona cuando queda cupo.

**[PENDIENTE] Recepción:** ¿se aceptan estadías sin fecha de salida o de pocas horas? ¿A qué hora se libera una habitación? El [README](../README.md) documenta el vencimiento inclusivo actual. No es un fallo que se ejecute esa regla; la contradicción es confirmar como activo un ingreso que la propia regla cierra enseguida.

### Alta · Un traslado puede perder el titular y producir dos salidas

**Reproducido.** Ingreso grupal en la 5 con salida prevista en cinco días. Desde el plano, ingresar el mismo DNI en la 6 con las mismas fechas. El nuevo tramo quedó sin vínculo al titular. Al hacer check-out ese mismo día, Inicio devolvió dos salidas registradas para dentro de cinco días, una por habitación. La ficha calcula cinco días para cada tramo aunque ambos se cerraron el día del ingreso.

[La asignación](../backend/services/estadias.py) registra el tramo anterior y quita el vínculo de ingreso al cambiar de habitación. La consulta de próximas salidas selecciona por fecha prevista e inactividad actual del cliente, sin distinguir un traslado de una partida. [Inicio](../frontend/src/screens/inicio/Inicio.jsx) muestra esa fecha y [la ficha](../frontend/src/screens/clientes/ClientDetails.jsx#L7) calcula la duración con ella.

**Propuesta:** si el DNI ya está alojado, mostrar origen, destino, titular y fechas antes de confirmar un traslado. Conservar el ingreso y diferenciar fin de tramo, salida manual y vencimiento automático. Mostrar por separado la fecha prevista y la de registro. No inferir una hora de partida física de un cierre automático. **Prueba:** dos tramos, un titular, una sola salida del hotel; un reingreso posterior no debe borrar el evento anterior.

## 2. Otras mejoras de backend y frontend

| Prioridad | Evidencia e impacto | Cambio y criterio de aceptación |
|---|---|---|
| Media · Ocupación | La [API](../backend/services/habitaciones.py) aceptó mantenimiento con un huésped activo. En Edge, con ese estado simulado, [Inicio](../frontend/src/screens/inicio/Inicio.jsx) mostró 0 ocupadas y 1 en mantenimiento por la [prioridad de estados](../frontend/src/screens/habitaciones/roomStatus.js). | Si se permite reparar con huéspedes, mostrar ambos indicadores y contar la ocupación física. Si no, rechazar el cambio hasta el traslado. No ofrecer la habitación como libre en ningún caso. |
| Media · Respaldo y vencimientos | [Antes de cada solicitud de la API](../backend/application.py), incluso al respaldar, se procesan vencimientos. Tras ingresar con salida hoy y pedir la copia como operación siguiente, el respaldo ya contenía al huésped inactivo y sin habitación. | Definir si la copia debe reflejar el estado previo al procesamiento. Si es así, excluir esa ruta del cierre automático. [La copia](../backend/database.py) queda junto a la base: ofrecer exportación a otra unidad y ensayar recuperación ante pérdida del disco. |
| Media · Datos sin cargar | Por lectura de [Inicio](../frontend/src/screens/inicio/Inicio.jsx) y [useResource](../frontend/src/hooks/useResource.js), sin respuesta inicial se muestran ceros y ausencia de salidas. Ante un fallo posterior se conservan datos anteriores con un aviso, pero sin indicar su antigüedad. | Distinguir «Cargando», «Sin datos disponibles» y cero confirmado. Mostrar última actualización y reintento. Probar una respuesta lenta y un error tras una carga exitosa. |
| Media · Identidad de acompañantes | En [CheckIn](../frontend/src/screens/recepcion/CheckIn.jsx) la búsqueda pendiente o fallida no bloquea por sí sola la confirmación. [El backend](../backend/services/clientes.py) reutiliza al cliente por DNI aunque el nombre escrito sea otro. Riesgo identificado por lectura, no reproducido de punta a punta. | Esperar las búsquedas con DNI, mostrar el nombre resuelto y pedir revisión si cambia. Probar búsqueda lenta, error y DNI existente con nombre diferente. |
| Media · Espacios internos | [El modelo](../backend/models.py) puede informar disponible para 2 y 4 aunque el listado de disponibles los excluye. Frontend y backend identifican los espacios por número. El plano oculta su edición, pero la API admite renumerarlos. | Definir el uso del espacio en el servidor y exponer si es asignable. Verificar que plano, listado y alta coincidan incluso después de renumerar. |

## 3. Orden de corrección y validación

1. **Proteger escrituras.** Primero agregar pruebas de confirmación desactualizada, reingreso, borrado activo y reutilización de ID. Comparar versiones dentro de la [transacción existente](../backend/database.py), no solo al abrir el formulario.
2. **Unificar ingresos y traslados.** Acordar las reglas pendientes, aplicar la misma validación en todos los puntos de entrada y probar que un error deje intactas ambas habitaciones. No reinterpretar automáticamente el historial antiguo sin evidencia del motivo del cierre.
3. **Corregir lo que ve recepción.** Separar salidas previstas, registradas y traslados. Probar mantenimiento con ocupación, carga lenta y confirmación de acompañantes. Verificar la restauración sobre una copia descartable.

### Evidencia de esta revisión

- `.venv\Scripts\python.exe -m unittest discover -s tests`: **13 de 14 pruebas pasaron**. La [prueba de esquema incompatible](../tests/test_database.py) también falló aislada al limpiar el archivo temporal en Windows (`WinError 32`). No falló la comparación del contenido. Revisar la liberación de conexiones cuando falla la inicialización y exigir que se pueda borrar el archivo al terminar. No hay evidencia de corrupción.
- `npm.cmd run build --prefix frontend`: **compilación correcta**. Prueba puntual con Playwright y Edge sin interfaz, usando el frontend compilado y respuestas simuladas: se verificaron el conteo de mantenimiento y el cierre del plano sin cuerpo de solicitud.
- Pruebas adicionales con el cliente Flask de [ReceptionTest](../tests/test_api.py) y SQLite temporal. Se conservaron como escenarios en este informe, no como pruebas automatizadas del repositorio. La suite ya cubre cupo concurrente, traslados básicos y respaldos; faltan las combinaciones anteriores.
- No se ejecutaron las suites completas de navegador ni Electron, ni se usaron datos reales. El alcance fue funcional y de lógica de negocio, no una auditoría de seguridad.
