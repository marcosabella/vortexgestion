# Nota de crédito duplicada en cuenta corriente

Consulta de solo lectura del 19/12/2026: AROLDO GERMAN FORTUNA, comercio
`b1c0f870-5c5d-4a83-965a-8676ea6746fa`, cliente
`aa9bb3f9-9ba4-405c-9d32-ad077f550fd2`.

Existe una sola Nota de Crédito A `0002-00000111`, por $1.650.000, con CAE,
venta `94bac394-b9be-42a5-9f60-73a43271791b`, fecha 18/12/2026 21:57 UTC.
Sus dos movimientos son créditos ARS por el total, concepto `nota_credito`,
sin cheque, tarjeta ni observaciones:

| Movimiento | Creado (UTC) | Tratamiento preparado |
| --- | --- | --- |
| `d769823c-6bc7-4c01-9d9c-37ca17873582` | 18/12/2026 22:00:08.462210 | Conservar |
| `256baa75-bef7-4f82-ae4d-072f576e76f7` | 18/12/2026 22:04:27.005893 | Retirar duplicado |

La función remota `actualizar_venta_transaccional` elimina únicamente débitos
con concepto `pago_cuenta_corriente` antes de regenerarlos. El trigger normaliza
las notas de crédito como `credito / nota_credito`: ese asiento queda fuera de
la eliminación y una edición puede generar otro. La causa se reproduce con
las funciones reales en PostgreSQL temporal.

Con los datos al momento de la consulta, el saldo total es -$1.446.000
(a favor del cliente); al retirar un crédito de $1.650.000 resulta $204.000
de deuda. Los saldos acumulados de las filas informadas no representan
necesariamente el saldo final de todos los movimientos.

La corrección estructural está en
`supabase/migrations/20261219010000_edicion_notas_sin_duplicar_cuenta_corriente.sql`.
Reemplaza los asientos del comprobante por concepto, conservando cobros y ajustes.
Mantiene los permisos, RLS, transacción y bloqueo de edición con CAE existentes.
No repara datos históricos automáticamente.

La reparación de datos está separada en `docs/sql/reparar-nc-fortuna-111.sql`.
Valida venta, comercio, cliente, importe, ambos identificadores y equivalencia
de todos los campos operativos de los movimientos. Conserva el primer asiento,
registra la fila retirada mediante NOTICE y comprueba la diferencia del saldo.
Es idempotente. La suspensión del trigger de protección CAE y su restauración
ocurren dentro de la misma transacción con bloqueo de escrituras; cualquier
fallo debe causar rollback. Ejecutar con un cliente configurado para detenerse
ante el primer error (por ejemplo, psql con ON_ERROR_STOP=1).

Ambas operaciones fueron aplicadas en producción el 19/12/2026, con autorización
expresa del usuario posterior al diagnóstico. La migración `20261219010000`
quedó registrada. Se preservó la mejora de permisos existente en el servidor:
la migración cambia únicamente la condición de reemplazo de los asientos.

Verificación posterior: un único crédito de $1.650.000, saldo deudor de $204.000,
comprobante fiscal completo sin modificaciones y protección CAE activa.
La comparación de los movimientos anteriores y posteriores confirmó que
el único cambio de datos fue retirar `256baa75-bef7-4f82-ae4d-072f576e76f7`.
Los respaldos privados anteriores y posteriores quedaron en
`private-backups/incidente-nc-fortuna-111/` (fuera de Git).
La suite local de edición terminó con 34 pruebas de integración correctas.
