# Hotel Karim: ¿conviene pasar de Electron a Rust?

**Recomendación: mantener Electron por ahora, pero actualizarlo.** Si el equipo de recepción tiene problemas de memoria o el instalador resulta demasiado pesado, probaría **Tauri 2 con Rust, conservando React, Flask y SQLite**. No reescribiría la gestión de estadías para reducir el peso de la ventana.

Rust es un lenguaje. La alternativa comparable a Electron es Tauri, que en Windows usa WebView2 para mostrar la interfaz. El cambio puede reducir lo que hay que distribuir, pero no elimina el navegador en ejecución ni el servidor Python.

## Qué cambiaría en este proyecto

Revisión del código local en `80fdb2d`. La inicialización de Tyndar no modificó la aplicación.

```mermaid
flowchart LR
    E[Electron] -->|Inicia, verifica y detiene| F[Flask local]
    E -->|Abre la ventana| R[React]
    R -->|Solicita la interfaz y la API local| F
    F -->|Lee y guarda datos| D[(SQLite)]
```

En [main.js](../../electron/main.js), `startFlask` inicia Python, `waitForFlask` comprueba con un token que responde el servidor esperado y `createWindow` abre la aplicación. Al cerrar, [app.py](../../app.py) detecta el fin de la entrada estándar y detiene el servidor, incluso si el proceso padre desaparece.

En cambio, [create_app](../../backend/application.py) registra las rutas y ejecuta `expire_stays` antes de las solicitudes de la API. Si el plano tarda en actualizarse, conviene medir por separado la respuesta de Flask y el renderizado de React. Cambiar Electron no modifica esas consultas ni la lógica de vencimientos.

| Opción | Beneficio | Costo o límite |
|---|---|---|
| Actualizar Electron | Conserva la integración actual, el perfil y las pruebas de escritorio. | Sigue distribuyendo Chromium y Node.js. Requiere mantenerlos actualizados. |
| Tauri + Flask | Permite reutilizar la interfaz y la API sin incluir un Chromium propio. | Agrega Rust al mantenimiento. Hay que gestionar WebView2, el instalador y el proceso Python. |
| Tauri + backend Rust | Podría eliminar Python, PyInstaller y el puerto local si se usan comandos nativos. | Obliga a volver a validar reglas de negocio, acceso a SQLite y compatibilidad con el modo navegador. |

**El detalle que más afecta al instalador:** [electron-builder](../../electron/package.json) copia la carpeta completa de [PyInstaller](../../packaging/hotel-karim.spec), no solo el ejecutable. Con Tauri y Flask seguiría siendo necesaria. Si recepción debe instalar sin internet y no tiene WebView2, habría que incluir su instalador sin conexión. En ese escenario, comparar solo los ejecutables daría una impresión equivocada del ahorro.

## Qué haría primero

1. **Actualizar la base de comparación.** El manifiesto declara Electron `^33.0.0`, una rama fuera de soporte. Pasar a una versión mantenida y verificar el instalador de Windows x64 siguiendo el [ensayo del proyecto](../../README.md). No hace falta migrar a Rust para resolver el soporte.
2. **Medir en la PC de recepción.** [PENDIENTE] Tamaño del instalador completo, espacio instalado, tiempo hasta poder usar el plano y memoria privada total de la aplicación, incluidos Python y los procesos del navegador. Repetir cinco arranques con la misma base sintética y comparar medianas. Medir también después de diez minutos de uso.
3. **Probar Tauri solo si aparece un problema concreto.** Mantener el mismo frontend compilado y el mismo servidor Flask. Repetir las mediciones bajo las mismas condiciones, incluyendo los requisitos de instalación sin conexión si corresponden.

## Cuándo aprobaría el cambio

Migraría si la prueba resuelve el problema observado en recepción y supera estas comprobaciones:

- Instalar sobre una versión anterior en un entorno de prueba. Abrir la misma base de AppData, comprobar clientes e historial y verificar por separado las preferencias de `localStorage`: WebView2 no hereda automáticamente el perfil de Electron.
- Probar check-in, traslado, vencimiento y check-out. Cerrar y volver a abrir sin dejar procesos ni el puerto 5000 ocupado. Verificar también doble apertura, puerto ocupado y cierre inesperado.
- Adaptar la [prueba de escritorio](../../frontend/tests/electron.spec.js) al nuevo contenedor y ensayar la vuelta al instalador anterior con una copia de los datos.

**Si la versión actualizada funciona bien en recepción, no migraría.** Sin mediciones comparables no hay evidencia de que el ahorro compense mantener tres entornos de desarrollo: JavaScript, Python y Rust.

Referencias: [soporte de Electron](https://www.electronjs.org/docs/latest/tutorial/electron-timelines) · [procesos auxiliares en Tauri](https://v2.tauri.app/develop/sidecar/) · [distribución de WebView2 en Windows](https://v2.tauri.app/distribute/windows-installer/).
