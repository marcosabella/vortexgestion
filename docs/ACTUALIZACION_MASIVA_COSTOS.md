# Actualización masiva de costos e historial

Estado actual: frontend publicado en Netlify el 10/12/2026 por autorización expresa, deploy `6b1a920c06a868d04857cb3e`. La migración ya estaba aplicada y se verificó sin repetirla. Se notificó a los 11 comercios activos con modal habilitado. Ver `docs/PUBLICACION_COSTOS_AYUDA_20261210.md` para el registro de publicación; las menciones de no publicación en las verificaciones anteriores describen su estado en ese momento.

## Uso

Los accesos generales están en Inventario → Actualización de costos e Inventario → Historial de actualizaciones. Se retiraron ambos botones del encabezado de Productos; se conserva el historial individual en la fila de cada producto.

Los selectores ofrecen únicamente maestros con productos asociados al comercio, acotados por los otros selectores (rubro, subrubro, marca y proveedor). Descripción y Código se aplican al previsualizar. Las consultas paginan maestros con asociaciones `inner` y devuelven como máximo un producto asociado por opción, sin descargar el catálogo. No requiere otra migración. Las pruebas de consultas usan el cliente Supabase real con transporte simulado; no reemplazan la validación manual integrada. Las pruebas específicas de rutas comprueban edición para actualizar y consulta para historiales. La prueba general antigua `test-usuarios-rutas.mjs` falla por su comparación de catálogo contra una migración anterior a Remitos, ajena a este cambio.

Desde Inventario → Actualización de costos se combinan código, descripción, rubro, subrubro, marca y proveedor. Sin filtros se incluyen todos los productos del comercio. Cada operación admite hasta 10.000 productos; por encima de ese límite se deben acotar los filtros. Un código o prefijo busca por comienzo; varios códigos separados por espacios, saltos de línea, coma o punto y coma buscan coincidencias exactas.

Elegir aumentar o disminuir e ingresar un porcentaje positivo. Las disminuciones deben ser menores al 100%; el máximo de aumento admitido es 10.000%. Previsualizar calcula en PostgreSQL el costo nuevo redondeado a dos decimales y la venta derivada del mismo, manteniendo IVA, utilidad, descuento y moneda. Las casillas permiten excluir productos, conservando la selección entre páginas. Confirmar aplica el conjunto en una transacción.

Se reutilizan los permisos centrales de Productos: **editar** para previsualizar/aplicar y **consultar** para historial. La comprobación se repite en backend. Se comprueban comercio y versión completa de cada producto; cualquier cambio concurrente rechaza toda la operación y obliga a previsualizar nuevamente. Los reintentos de una misma solicitud conservan su identificador para impedir duplicar el ajuste. Frente a un error de red se bloquea la modificación de la selección y se permite reintentar esa misma operación.

## Historial

El botón de historial de cada producto abre su evolución cronológica, con costos y ventas anteriores/nuevos, monedas, variación del costo, actor y origen. El trigger registra cambios desde cualquier actualización de productos, incluyendo ediciones, compras y operaciones masivas. La identificación de compras usa el contexto de ejecución de las funciones de compra; otros procesos se muestran como individual/otro proceso. Los usuarios sin nombre configurado se identifican por su ID. No se registran cambios que mantengan iguales costo, venta y moneda.

Inventario → Historial de actualizaciones permite consultar las operaciones masivas y sus productos modificados. El total de productos procesados puede superar los cambios efectivos (por ejemplo, un costo cero no cambia al aplicar un porcentaje). El historial es de consulta: no admite edición ni eliminación, no reconstruye cambios anteriores a su habilitación y no altera los comprobantes existentes. El identificador, código y descripción del producto se conservan en el historial aunque se elimine el artículo. No incluye reversión automática.

## Activación y verificaciones

La migración `supabase/migrations/20261210120000_productos_costos_historial.sql` crea auditoría, operaciones, políticas RLS, RPC y amplía el catálogo de autorización API vigente. No contiene reparaciones ni actualizaciones de datos existentes.

**Aplicada el 10/12/2026 al Supabase remoto `zhtqkygjvaaizbdwwsbi`, por pedido expreso del usuario.** Se ejecutó exclusivamente esta migración en una transacción y se registró su versión en `supabase_migrations.schema_migrations`. Se verificaron las dos tablas con RLS, las políticas de consulta, el trigger activo, las cinco funciones con `search_path` limitado, el catálogo API y los permisos de ejecución. Se solicitó recargar el esquema de PostgREST. No se cambiaron precios ni se realizaron operaciones comerciales de prueba en remoto. **No se publicó el frontend en Netlify.**

`node scripts/test-producto-costos-sql.mjs` ejecuta la migración en PostgreSQL temporal local (PostgreSQL 17; `PG_BIN` opcional). Cubre aumentos/disminuciones, cálculo de venta, filtros, aislamiento, permisos, RLS, rollback por conflicto, duplicados, idempotencia, auditoría y consulta de historial. Las pruebas usan un esquema mínimo y un sustituto de la comprobación central de permisos; no reemplazan la validación integrada contra un entorno Supabase con las migraciones del proyecto.

Verificación funcional pendiente en un entorno de prueba con la migración aplicada: selección entre páginas, confirmación, error de red/reintento, acceso desde móvil, compra que actualiza costo y consulta de ambos historiales con roles de edición y consulta.

## Corrección de apertura por HTTP

Se reprodujo una pantalla en blanco cuando `crypto.randomUUID` no está disponible: el inicializador del identificador de operación lanzaba una excepción durante el render. La página ahora reutiliza `generarUuid`, que conserva UUID v4 con `getRandomValues` cuando no existe `randomUUID`, tanto al abrir como al cambiar filtros o selección. `node scripts/test-producto-costos-render.mjs` verifica el render real de la página en ambos escenarios con hooks simulados y sin conexiones externas. También pasan las pruebas de la utilidad UUID, el lint de los archivos del arreglo y `npx tsc --noEmit`. No se publicó en Netlify ni se requirió otra migración.
