# Alta desde la landing y membresía automática

## Punto de retorno

La landing previa está en el commit `ddebcaf` de `master`, enviado a GitHub. La etiqueta anotada `hito-antes-autoregistro-membresias-20261204` apunta a ese mismo commit y también está en GitHub. La implementación posterior se desarrolla en la rama local `feature/alta-landing-membresias`.

El frontend se publicó en Netlify el 04/12/2026 por pedido expreso, en https://vortexgestion.netlify.app, despliegue `6b12c2497de0e1edf0e64b8b`. Incluye la landing actualizada y el diseño de registro, manteniendo `VITE_LANDING_REGISTRO_ENABLED=false`: el alta automática, sus accesos y los cobros reales continúan deshabilitados. La página de registro informa que todavía no está habilitado. Se conservaron las cuatro funciones existentes de Netlify, verificando sus hashes, runtimes y modos de invocación; JavaScript y CSS publicados coinciden con el build local por SHA-256. Se comprobaron las rutas de registro, membresía, login, administración, remitos y nueva venta. No se ejecutó la migración ni se desplegaron funciones en Supabase. El deploy anterior es `6b101b0b77fd4756c8ba9dfd`.

El build publicado parte del commit local `c646c92` e incorpora los cambios de diseño y texto pendientes en el árbol de trabajo, incluida la contraseña mínima de ocho caracteres. Netlify no tiene un repositorio conectado para despliegues automáticos. Para descartar esta propuesta se puede volver al hito preservando primero cualquier trabajo pendiente; no se debe ejecutar un reset destructivo sobre cambios locales.

## Probar el recorrido sin datos reales

Con Vite en desarrollo, abrir `/registro-comercio?demo=1`. En la sesión de implementación se dejó disponible en `http://127.0.0.1:5189/registro-comercio?demo=1`.

1. Ingresar un correo de ejemplo y una contraseña ficticia de al menos 8 caracteres; simular la verificación.
2. Usar el CUIT de ejemplo `30545766678` y pulsar **Simular consulta ARCA**. El nombre y domicilio son ficticios; no se consulta el padrón real.
3. Completar teléfono, revisar el proporcional y aceptar las condiciones de la simulación.
4. Registrar y continuar a **Mi membresía**. No se crea ninguna identidad ni comercio remoto.
5. Pulsar **Pagar** y simular aprobación, pendiente o rechazo. El pendiente no activa el acceso.
6. Después de aprobar el alta, avanzar la fecha al mes siguiente y probar los días 10, 11, 13 y 14. El mes nuevo se cobra completo y la simulación muestra el bloqueo desde el 14.
7. Aprobar el período para comprobar la reactivación. El estado de esta demo queda únicamente en sessionStorage y se pierde al cerrar la sesión de pestañas.

La demo sólo existe con `import.meta.env.DEV`; `?demo=1` no habilita funciones en un build publicado. No verifica visualmente un checkout real, envío de correo ni comunicación con ARCA.

## Separación de modalidades

- Las filas de `landing_membresias` son la autoridad del origen landing. No se toma el origen de localStorage, metadata del usuario ni campos del formulario.
- El registro de la landing crea comercio, vínculo administrador, acceso central, parametrización y primer período en una transacción.
- Las altas del administrador no insertan esa fila. No se convierten comercios históricos ni se alteran sus períodos o datos.
- `comercio_acceso_vigente` conserva la regla administrativa anterior para todo comercio que no provenga de la landing.
- La sincronización administrativa de vencimientos excluye las altas de la landing cuando se habilita la nueva modalidad; las renovaciones tradicionales remiten al panel específico en esos casos.
- Un pago no modifica `comercio.activo`, no habilita usuarios desactivados ni levanta una restricción manual.
- La nueva administración permite modificar el importe para períodos futuros, registrar una prórroga y regularizar un período por efectivo, transferencia o bonificación, con motivo y actor. No convierte un alta administrativa en automática ni ejecuta movimientos financieros externos.

## Padrón de ARCA

Se reutiliza el webservice oficial del alta administrativa. La nueva opción `registroLanding` requiere sesión con correo confirmado, bandera backend habilitada y una cuenta fuente configurada que pertenezca a un administrador de plataforma. El navegador no puede elegir esa cuenta ni obtener sus certificados. La consulta está limitada a diez intentos por usuario en 24 horas y separada por al menos diez segundos; no usa fuentes alternativas si falla ARCA.

El formulario público verifica primero el correo para proteger el acceso al padrón. Los datos oficiales de cada consulta quedan asociados al usuario y CUIT durante el alta. El registro sólo acepta una consulta oficial exitosa de las últimas 24 horas y recupera de ella razón social y condición fiscal. Completar un CUIT no acredita representación de su titular; si ya existe un comercio, se solicita recuperar acceso o contactar a soporte.

No se copian certificados ni autorizaciones de la plataforma al comercio nuevo. La facturación ARCA queda deshabilitada en sus funciones iniciales hasta configurar el circuito fiscal propio.

## Períodos y pagos

El alta incluye el día inicial y el último día del mes. Se calcula sobre días reales y se redondea una sola vez a centavos. Ejemplo: $80.000 el 20 de noviembre → 11/30 → $29.333,33. Es un importe ilustrativo de la demo, no una nueva tarifa comercial aprobada.

Desde el siguiente mes se generan períodos completos con vencimiento el día 10 inclusive. Los días 11 a 13 son gracia; desde el 14 a las 00:00 de Argentina se suspende la operación. Los períodos impagos anteriores mantienen la suspensión. La regla detecta períodos ausentes aunque cron no haya corrido.

Cada checkout tiene una cotización inmutable. Un alta abandonada se recalcula al iniciar un nuevo intento otro día, sin modificar los términos de intentos anteriores. Si una acreditación llega tarde se reconoce el período y el importe originalmente aceptados, y se generan los meses siguientes que correspondan. No se cobra dos veces un período aprobado. Pagos duplicados distintos requieren conciliación administrativa.

La cuenta receptora se obtiene de la conexión Mercado Pago de la plataforma y se comprueba con `/users/me`: debe corresponder a `ms_abella@hotmail.com`. No se toma del formulario. El servidor decide precio, moneda, referencia y destinatario. Un retorno de checkout no aprueba el pago. Se valida la firma del webhook y se consulta el pago remoto, su receptor, modo real, referencia, importe y moneda. Los estados reembolsado y contracargo no se revierten por una aprobación tardía.

La página `/mi-membresia` funciona fuera de las rutas operativas y se conserva durante la suspensión. Las tablas de membresía están cerradas al navegador mediante RLS y permisos; las acciones se realizan mediante funciones que validan sesión, responsable y tenant. Se reutiliza el control central de usuarios. El historial de períodos/pagos no sustituye la factura fiscal; la emisión fiscal sigue el circuito de licencias existente y requiere configuración del emisor.

## Recordatorios y conciliación

La tarea privada concilia pagos pendientes, genera períodos y prepara avisos los días 1, 7, 10, 11, 13 y 14, además de confirmaciones de pago. La cola usa una clave única por período, fecha y aviso; cancela avisos al aprobar, usa bloqueo de filas para concurrencia y reintentos con espera. El envío se implementó mediante la API HTTP de Resend, sin agregar dependencias. Requiere cuenta remitente y dominio verificados antes de habilitarla. La propuesta de correo debe probarse con un destinatario autorizado, sin enviar mensajes durante esta implementación.

No se creó un cron remoto. Antes de producción hay que configurar su invocación privada y comprobar el procesamiento dentro de los límites de ejecución y volumen. La conciliación automática está acotada a 100 períodos por ejecución, priorizando los que todavía no se verificaron o se verificaron hace más tiempo; antes de escalar deberá revisarse la capacidad de procesamiento.

## Configuración pendiente de autorización

Todas las banderas están apagadas por defecto. Ninguna variable secreta se incorpora al frontend.

Frontend: `VITE_LANDING_REGISTRO_ENABLED=true`, únicamente después de preparar y validar el backend.

Backend:

- `LANDING_REGISTRO_ENABLED=true`.
- `LANDING_APP_URL`: origen HTTPS exacto, sin barra final.
- `LANDING_ARCA_COMERCIO_ID`: comercio propio del administrador que aporta sólo la consulta de padrón.
- `LANDING_RECEPTOR_COMERCIO_ID`: conexión Mercado Pago autorizada de la plataforma.
- `LANDING_PLANES_JSON`: planes disponibles, con identificador, nombre, importe mensual final y módulos permitidos. Ejemplo de forma: `[{"id":"gestion","nombre":"Vortex Gestión","mensual":80000,"modulos":[]}]`. Definir precios antes de habilitar.
- `MP_CHECKOUT_WEBHOOK_SECRET`: firma de notificaciones de la aplicación Mercado Pago.
- `LANDING_TAREAS_SECRET`: credencial privada del scheduler.
- `LANDING_EMAIL_API_KEY` y `LANDING_EMAIL_FROM`: correo transaccional.

Antes de abrir al público: revisar textos comerciales y condiciones, habilitar verificación obligatoria de correo y protección antiabuso de Supabase Auth, autorizar la migración, desplegar las funciones nuevas y las dos funciones existentes intervenidas (`admin-comercios`, `consultar-padron-afip`), configurar receptor, padrón, webhooks, correos y tarea programada. Hacer una validación integral autorizada en un entorno aislado antes de publicar. No usar la demo como evidencia de integración remota verificada.

## Verificaciones locales

- `node scripts/test-landing-membresias.mjs`: PostgreSQL temporal y reglas reales de fechas, pagos, acceso, aislamiento de modalidad y permisos. No usa producción.
- `node scripts/test-landing-membresias-api.mjs`: handler real con transportes simulados; sesión, correo, origen, actor, precio, tenant, receptor, firma y pago.
- `node scripts/test-arca-alta-comercio.mjs`: regresión del alta administrativa con transporte simulado.
- `node scripts/check-landing-quality.mjs`: compara ESLint de archivos intervenidos con el hito.
- Build de Vite y `deno check --no-lock` para funciones.
- `npx tsc --noEmit` continúa pasando. La comprobación ampliada con `-p tsconfig.app.json` conserva errores previos fuera de esta implementación; no se declara TypeScript completo limpio.
- La herramienta de navegador no estuvo disponible. Está pendiente inspección visual y recorrido manual, incluido celular, desde el enlace local.
