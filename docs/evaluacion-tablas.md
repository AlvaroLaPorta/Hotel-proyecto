# Evaluación de las tablas de Hotel Karim

**28/12/2026 · SQLite · Candidato 1.1.0 RC2**

La base de desarrollo `hotel.db` pasó los controles de integridad física y de claves foráneas. Coincide con las siete tablas del esquema actual en columnas requeridas, claves primarias y relaciones verificadas. El archivo conservó el mismo SHA-256 antes y después de la evaluación. **Las seis tablas de actividad estaban vacías.** El resultado describe la instalación de desarrollo. La calidad de los datos instalados en el hotel queda [PENDIENTE].

## Inventario observado

| Tabla | Filas | Qué representa | Claves y criterio de revisión |
| --- | ---: | --- | --- |
| `habitaciones` | 20 | Espacios de ambos pisos y estado de limpieza y mantenimiento | PK `id`, número único. Vincular por ID aunque cambie el número. |
| `clientes` | 0 | Ficha, empresa y estadía activa de cada persona | PK `id`. Referencias a habitación, empresa e ingreso. DNI único en su formato almacenado. El disparador `version_cliente` invalida confirmaciones antiguas. |
| `ingresos` | 0 | Nombre y DNI del titular al hacer el check-in grupal | PK `id`. Varios huéspedes pueden compartir ingreso. El titular puede reservar sin alojarse. |
| `estadias` | 0 | Tramos cerrados, con motivo y hora cuando se conocen | PK `id`. Referencias a cliente e ingreso. El número de habitación es histórico. `habitacion_id` no tiene clave foránea en esta tabla. |
| `empresas` | 0 | Catálogo de empresas | PK `id`, `clave` única. Verificar coherencia del nombre copiado en clientes y contratos. |
| `periodos_contrato` | 0 | Empresa y fechas de cada contrato | PK `id`, referencia a empresa. La salida debe ser posterior a la entrada. |
| `habitaciones_contrato` | 0 | Habitaciones incluidas en cada contrato | PK compuesta por `periodo_id` y `habitacion_id`. Borrado en cascada al eliminar el período. |

Hay **18 habitaciones asignables y 48 plazas**. El primer piso aporta ocho habitaciones y 22 plazas. El segundo aporta diez y 26. Dos espacios son de uso interno. No había huéspedes, mantenimiento ni limpiezas pendientes. El cupo disponible en operación se calcula con las ocupaciones y los bloqueos actuales.

**Cómo leer el historial.** La ocupación actual surge de `clientes.activo` y `habitacion_id`. Un traslado guarda el tramo anterior en `estadias` y conserva el vínculo con el ingreso. En un cierre se libera al cliente. Un contrato no acredita que alguien haya ingresado. Al conciliar, no sumar los tramos por traslado como salidas del hotel ni interpretar un motivo heredado desconocido como salida manual.

## Hallazgos y prioridad

1. **Corregido en RC2.** Con el titular marcado como no alojado, la API aceptaba su propio DNI entre los acompañantes. Se reprodujo una respuesta 201. La interfaz ahora avisa y la API rechaza con 400 incluso con puntos en el DNI. La prueba comprueba que se revierten las fichas nuevas, el ingreso y la ocupación. Ver [check-in grupal](../backend/services/clientes.js#L213), [prueba de API](../tests/test-api.test.js#L659) y [recorrido de recepción](../frontend/tests/companion.spec.js).
2. **Antes de migrar.** [La validación inicial](../backend/database.js#L102) comprueba columnas mínimas en cuatro tablas. En ensayos en memoria, una tabla `empresas` sin `clave` o un período sin `hasta` pudieron abrirse y fallaron al consultar. Una tabla puente existente sin claves puede seguir sin ellas tras abrir. No se observaron esos defectos en la base local. Revisar la copia migrada y conservar el original. Como mejora posterior, validar las tres tablas restantes antes de escribir, respetando las columnas añadibles por migración. Probar rechazo sin cambios y reapertura de versiones compatibles.
3. **Ediciones simultáneas de contratos.** [Actualizar y borrar](../backend/application.js#L174) usa el identificador del período. En memoria, una eliminación con el ID anterior borró un período ya editado. La transacción no detecta que la confirmación corresponde a otra revisión. Si hay ediciones concurrentes, comparar la versión del período antes de guardar o borrar y probar que la segunda operación obsoleta recibe 409. Requiere coordinar API e interfaz. El contrato actual se conservó.
4. **Datos heredados.** `UNIQUE(dni)` distingue representaciones que [la búsqueda](../backend/services/common.js#L21) unifica. Revisar grupos repetidos en una copia antes de normalizar. Los ceros iniciales importan. No fusionar por nombre. Las claves foráneas existentes tampoco garantizan por sí solas el cupo, la exclusión de espacios internos ni la ausencia de superposiciones.

## Prueba de crecimiento

Ensayo local en memoria con Node 22.23.3, 20.000 clientes, 36 activos y 100.000 tramos sintéticos. Por operación se calentó la consulta una vez y se tomó la mediana de 21 ejecuciones. Se usaron [las consultas de ocupación](../backend/models.js), [historial y vencimientos](../backend/services/estadias.js). Los tiempos incluyen leer las filas en Node. No incluyen HTTP, interfaz ni disco.

| Operación | Esquema actual | Con tres índices en memoria |
| --- | ---: | ---: |
| Consultar ocupantes de 20 espacios | 30,46 ms | 0,27 ms |
| Historial de un cliente, cinco tramos | 5,34 ms | 0,03 ms |
| Buscar vencimientos sin coincidencias | 1,18 ms | 0,002 ms |
| Buscar un DNI normalizado | 10,73 ms | 14,61 ms |

Los índices ensayados fueron `clientes(habitacion_id) WHERE activo = 1`, `clientes(hospedaje_hasta) WHERE activo = 1` y `estadias(cliente_id, desde DESC, id DESC)`. Con `EXPLAIN QUERY PLAN`, los tres primeros casos pasaron de recorrer la tabla a buscar por índice. El historial dejó de ordenar en una estructura temporal. La consulta por DNI siguió recorriendo clientes porque aplica una función a la columna. La diferencia de tiempos en ese caso no prueba una regresión.

**Recomendación.** Si el volumen lo justifica, repetir en el equipo destino sobre una copia representativa y medir también el costo de escritura y de actualización. Los índices se probaron solo en memoria. No se cambió el esquema ni se repararon filas.

## Repetir el diagnóstico

Desde la raíz del proyecto con Node.js 22.16 o superior, usar una copia cerrada generada en Configuración. No se necesita iniciar un servidor ni instalar paquetes.

```powershell
node scripts/evaluar-tablas.js "C:\Pruebas\copia.db"
$LASTEXITCODE
```

[El diagnóstico](../scripts/evaluar-tablas.js) exige una ruta, abre el archivo con `readOnly` y `query_only` y crea la referencia actual en memoria. No ejecuta migraciones ni vencimientos en la copia. Solo devuelve conteos, faltantes del esquema esperado y errores generales.

| Código | Interpretación |
| --- | --- |
| 0 | Ninguna alerta en los controles ejecutados. Comparar además la ocupación, el historial y los contratos con la referencia del ensayo. |
| 1 | Revisar los contadores positivos. Pueden señalar el mismo caso desde varias reglas. Una diferencia en `disponible` puede ser un indicador guardado desactualizado. |
| 2 | Diagnóstico incompleto por archivo, permisos, formato o esquema. Un respaldo anterior puede carecer de columnas que agrega la aplicación. Conservarlo y repetir sobre una nueva copia tras el ensayo de actualización. |

Se revisan integridad, claves declaradas y referencias huérfanas, presencia del disparador, identidad, ocupación, fechas, vínculos de ingresos, empresas y contratos. Los períodos contiguos pueden compartir el día de recambio. Se cuentan vínculos que empiezan antes del fin acumulado anterior para la misma habitación. No se certifican todas las restricciones SQL, la lógica interna del disparador, el contenido de cada ficha ni la recuperación completa con este comando.

Las [pruebas automatizadas](../tests/test-evaluar-tablas.test.js) cubren una copia con actividad en las siete tablas, contratos contiguos y superpuestos, datos inválidos, esquema incompleto, pérdida de claves y archivo ausente. Comparan los bytes antes y después. Ejecutar con `node --test tests/test-evaluar-tablas.test.js`.
