# Ayuda contextual de Vortex

Revisión del 10/12/2026. La ayuda accesible desde la aplicación debe acompañar cada cambio funcional; no se obtiene automáticamente leyendo el código de los módulos.

## Fuentes y resolución

- `src/config/moduleHelp.ts`: tipos, guías generales y resolución de rutas.
- `src/config/moduleHelpGuides.ts`: guías de los flujos operativos y sus páginas, incluidas altas, detalles e historiales.
- `src/components/ModuleHelp.tsx`: panel de ayuda. Funciones principales, Cómo utilizarlo y Recomendaciones comienzan contraídas; al cambiar de página vuelven a su estado inicial. El contenido tiene desplazamiento independiente del encabezado.
- `src/pages/MiMembresia.tsx`: acceso a la misma ayuda desde el portal de membresía, que tiene un diseño separado del resto de Gestión.

La resolución prioriza segmentos literales sobre parámetros y después el alcance más específico. Así, `/productos/costos/historial` abre la guía de operaciones masivas y `/productos/:productoId/historial` abre la evolución del artículo. Se conservan guías compartidas para formularios y detalles que pertenecen al mismo flujo.

## Revisión realizada

Se contrastaron las rutas de la aplicación y del menú, los catálogos de navegación de módulos, las pantallas y los documentos funcionales disponibles. Se actualizaron o incorporaron guías de actualización de costos, sus dos historiales, Productos, Compras, cuenta de proveedores y clientes, Ventas, Presupuestos, Gastos, Caja, Usuarios, Campo, Transporte, Apícola, Remitos, pedidos y configuración de tienda, Extintores, ARCA, Mi comercio, Membresía, informes y herramientas administrativas. Se revisaron también las guías generales conservadas de clientes, bancos, tarjetas, WhatsApp, Mercado Pago, Restaurante, Distribución, Taller, Utilidades y notificaciones.

Se retiraron las instrucciones de Campo que anunciaban altas, lotes o vinculación de usuarios como futuras. Las cuentas se remiten a Usuarios y permisos. La guía de costos refleja el campo único Código, la ausencia de filtro Moneda, % Porc., Limpiar filtros, la selección entre páginas y el modal con cantidad, porcentaje y aumento/disminución. Las guías de Transporte distinguen kilómetros facturables del recorrido operativo y la carga administrativa del seguimiento del chofer. Apícola distingue stock físico, comprobantes e imputaciones económicas.

La revisión corresponde a las funciones presentes en el código; su disponibilidad sigue dependiendo de los módulos y permisos del comercio y de las migraciones requeridas. Las páginas públicas legales y de inicio de sesión y las terminales específicas no se incorporaron al panel general por esta tarea.

## Mantenimiento obligatorio

La regla quedó incorporada a `AGENTS.md`: cada funcionalidad nueva o modificada debe actualizar su guía en la misma entrega, incluidos nombres de menú, campos, acciones, pasos, permisos y restricciones. No se deben documentar funciones futuras como disponibles ni conservar instrucciones de etapas superadas.

Al intervenir un flujo:

1. Revisar la pantalla y sus operaciones reales, sin basarse únicamente en esta documentación.
2. Ajustar la guía del módulo y las de los flujos relacionados; agregar un alcance específico si una guía general deja de explicar la página.
3. Ejecutar `node scripts/test-module-help.mjs` y el lint de los archivos modificados.
4. Revisar la presentación y distinguir los resultados de pruebas automáticas de una validación manual funcional.

## Verificación

`node scripts/test-module-help.mjs` comprueba actualmente 160 rutas/pantallas y 98 alcances de guía sin duplicados, su contenido mínimo, prioridad entre rutas estáticas y dinámicas y el estado inicial contraído de las tres secciones mediante renderizado del Accordion real. Las rutas se obtienen del diseño autenticado, del menú y de los catálogos de navegación; una ruta de módulo sin guía deja de pasar la comprobación.

La prueba no conecta a Supabase, no realiza operaciones comerciales y no demuestra por sí sola que una explicación siga coincidiendo con una funcionalidad futura. La revisión del contenido sigue siendo parte obligatoria del cambio. El panel se verifica con un contenedor de Sheet simulado; no se afirma una revisión manual en todos los módulos ni un ensayo de todas sus operaciones reales.

La ayuda se publicó posteriormente por autorización expresa en el deploy `6b1a920c06a868d04857cb3e` del 10/12/2026. La distribución del aviso a los comercios activos y las verificaciones están documentadas en `docs/PUBLICACION_COSTOS_AYUDA_20261210.md`.
