# Publicación de costos, historiales y ayuda

Publicación y distribución autorizadas expresamente el 10/12/2026.

## Producción

- Sitio: https://vortexgestion.netlify.app
- Deploy: `6b1a920c06a868d04857cb3e`.
- Se publicaron actualización masiva de costos, filtros, previsualización y confirmación, historiales y ayuda contextual actualizada con sus secciones inicialmente contraídas.
- Se verificaron las rutas de Productos, Actualización de costos, Historial de actualizaciones, Usuarios, Campo, Mi membresía, Login, Remitos y Nueva venta. El JavaScript y CSS principales coinciden por SHA-256 con el build local.
- Las cuatro funciones Netlify conservaron sus paquetes, runtimes y modos de invocación: `admin-backup-restore-background`, `admin-backups-background`, `admin-backups` y `cotizaciones-bna`.
- Se conservó la configuración de registro público de la landing deshabilitada y la base ya publicada de la landing.

La migración `20261210120000_productos_costos_historial` ya estaba aplicada en `zhtqkygjvaaizbdwwsbi`. Se verificaron su versión, tablas, función de aplicación y trigger de historial activo; no se reaplicó ni se ejecutaron otras migraciones.

## Notificación

Se distribuyó el texto aprobado, con título **📢 Novedades en Vortex Gestión** y cierre **🚀 Vortex, tu negocio en movimiento.**

- Identificador: `6c494c3e-603d-4617-9672-0de898b35095`.
- Categoría Sistema, prioridad Normal y `mostrar_modal: true`.
- Destinatarios explícitos: los 11 comercios con `activo = true` al realizar el envío.
- Verificación: 11 destinatarios, cero comercios inactivos incluidos y cero comercios activos sin aviso. Título y mensaje coinciden con el texto aprobado.
- Guardado del aviso y sus destinatarios en una transacción, con clave de envío y bloqueo para evitar duplicados ante reintentos. No se marcaron notificaciones como leídas ni modales como cerrados.

El modal sigue el circuito existente: administradores de comercios activos, en Inicio, Caja o Notificaciones, respetando avisos previos y bloqueos de la interfaz. El cierre del modal se registra cuando lo realiza el usuario; distribuirlo no demuestra que ya haya sido visto por todos.

## Verificación local

Build de producción correcto. Pasaron las pruebas SQL locales de costos; las pruebas de código único, contrato de filtros, permisos de rutas y apertura de pantalla; y la comprobación de ayuda de 160 pantallas. `npx tsc --noEmit` finalizó correctamente. Estas pruebas no se usaron para modificar precios ni registrar operaciones comerciales reales en producción.
