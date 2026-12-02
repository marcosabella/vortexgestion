# Remitos E/S

Módulo opcional de Vortex Gestión, disponible en Ventas → Remitos E/S. Desactivado por defecto para todos los comercios, tanto en el frontend como en PostgreSQL.

## Habilitación

1. Aplicar, con autorización expresa, `supabase/migrations/20261202120000_remitos_es.sql`. Esta migración crea la estructura, las funciones y los permisos; no habilita comercios ni modifica datos operativos existentes.
   Para el flujo de Nueva venta precargada, aplicar también `20261203120000_remitos_nueva_venta.sql`. Agrega una RPC de registro atómico y su entrada en el control de permisos. Ambas migraciones fueron aplicadas al proyecto vinculado con autorización del usuario.
2. En Administración → Comercios → Parametrización, habilitar **Remitos E/S** únicamente en el comercio que lo utilizará. Mantener **Ventas** habilitado para convertir conceptos.
3. En Configuración → Usuarios y permisos, conceder Consultar, Crear, Editar, Eliminar y/o Facturar según la función de cada persona. Para generar ventas se necesitan además permisos de Ventas → Crear. Para continuar con CAE y cobros se usan los permisos existentes de Ventas y Cuenta corriente. Los administradores conservan su acceso habitual.
4. Publicar el frontend únicamente con autorización expresa. No requiere cambios en Edge Functions ni instalar dependencias.

## Operación

- Nuevo remito: cliente registrado elegido con botón Buscar y modal de selección, fecha, observaciones y uno o más conceptos. La carga sigue el flujo de Nueva venta: escribir una descripción manual o buscar un producto, completar cantidad, precio unitario sin IVA (cero permitido) y alícuota, y presionar Agregar para incorporarlo a la grilla. Limpiar está al lado de Agregar. La grilla permite editar y quitar conceptos pendientes; no incluye una acción Ver por concepto.
- Elegir un producto completa su descripción, alícuota y precio sin IVA a partir del precio final de catálogo. Por ejemplo, $121 con IVA 21% carga $100 netos. El precio continúa editable y puede reemplazarse por cero u otro importe; los conceptos manuales también admiten cero.
- Entrada/salida se conserva únicamente como dato interno compatible con registros anteriores; no se solicita al usuario ni se muestra como filtro o columna. Los nuevos remitos guardan el valor interno predeterminado sin afectar la facturación.
- El listado permite buscar remito, cliente, concepto o número de venta y filtrar por cliente, fechas y estado, con los controles alineados. La selección de clientes y de remitos se realiza con botón Buscar y modal. Con pendientes incluye los parcialmente facturados.
- El detalle del remito se abre sobre el listado en un modal con el formato de Detalle de Venta. Permite Imprimir, PDF y WhatsApp. Las tres salidas usan la misma plantilla de comprobantes de Ventas, con encabezado y logo del comercio, colores, grilla y datos completos del cliente; se identifican como Remito y conservan sus importes sin IVA. PDF abre el diálogo de impresión para Guardar como PDF, igual que Ventas. WhatsApp comparte el archivo preparado o descarga el PDF y abre el chat para adjuntarlo.
- La consulta de precios de catálogo y de datos completos del destinatario reutiliza Productos y Clientes, con sus permisos de consulta existentes. No se solicitan cambios remotos para estos ajustes de interfaz y documentos.
- Pasar a facturación permite elegir algunos o todos los conceptos pendientes de varios remitos de un mismo cliente. **Facturar** abre Nueva venta con el cliente, conceptos e IVA precargados. La selección inicial no guarda cambios ni genera ventas. Desde el detalle de un remito, **Pasar a facturación** abre Nueva venta directamente con todos sus conceptos pendientes; excluye los ya facturados.
- Nueva venta conserva las opciones habituales de comprobante, fecha, emisor, numeración, descuentos, recargos y medios de pago. Los conceptos de remito permiten editar descripción, cantidad, precio final con IVA y alícuota. Sus campos numéricos se alinean a la derecha con los encabezados de la grilla. Se pueden quitar conceptos: seguirán pendientes. Cancelar vuelve a la selección y conserva el estado pendiente.
- Cada concepto seleccionado requiere precio neto mayor a cero. La conversión agrega IVA y utiliza la RPC transaccional existente de Gestión: precio final unitario con hasta cuatro decimales e importes de línea redondeados a centavos.
- La venta se registra en ARS y con los medios de pago elegidos, incluida cuenta corriente y pagos mixtos según las reglas de Ventas. En Mercado Pago se conserva el circuito de QR pendiente y el pago se incorpora cuando lo confirma la integración. El registro y la asociación a remitos se realizan en una única transacción. La solicitud de CAE se completa desde Ventas; registrar una venta no significa que ARCA ya la haya autorizado.
- El concepto queda asociado a su venta y deja de ser seleccionable. El detalle del remito permite abrir esa venta. Los restantes conceptos continúan pendientes.
- Los cambios de encabezado y los conceptos pendientes se pueden editar. El cliente no se puede cambiar si existen ventas asociadas. Los conceptos ya facturados y los importes de sus ventas conservan sus datos: las correcciones contables requieren el circuito de notas de crédito.
- Eliminar solicita confirmación y realiza una baja lógica con historial. Se rechaza si existe algún concepto facturado.
- Este circuito registra conceptos y no realiza movimientos de stock, ni al guardar remitos ni al facturar. Conserva la referencia al producto en el remito y su descripción editable en la venta.

## Seguridad y verificación

Las escrituras se realizan exclusivamente por RPC, con controles de comercio, módulo y permisos. Las lecturas tienen RLS. Las relaciones validan cliente, producto y venta del mismo comercio. La conversión y la asociación a venta son atómicas; los reintentos usan una clave de idempotencia. La versión del remito impide guardar sobre cambios concurrentes. Se conservan eventos de creación, edición, baja y facturación.

Pruebas locales:

- `node scripts/test-remitos-es.mjs`: PostgreSQL temporal, migración real y RPC real de ventas; controles de precio, IVA, facturación parcial, tenant, permisos, versiones, reintentos, protección contable y baja con historial. El fixture simula parte de las dependencias de autorización y emisores; no reemplaza una prueba en homologación con todos los módulos.
- `node scripts/test-remitos-es-ui.mjs`: páginas React reales en Chrome, con datos y servidor simulados. Alta con precio cero, edición de pendientes, conceptos facturados protegidos, conservación ante errores, selección pendiente, precio obligatorio, IVA, vínculo a venta y permisos de consulta.
- `node scripts/test-remitos-venta-hook.mjs`: preparación de la selección, versiones, duplicados y normalización de pagos/procedencia enviados por una sola RPC, sin fallback a escrituras separadas.

Estas pruebas no se conectan a Supabase ni emiten comprobantes fiscales. Queda pendiente la comprobación visual manual y la validación en un entorno de homologación autorizado antes de su uso productivo.
