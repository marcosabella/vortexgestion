import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useProductoPrecioHistorial } from '@/hooks/useProductoCostos';

const importe = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function ProductoHistorial() {
  const { id } = useParams();
  const [pagina, setPagina] = useState(1);
  const query = useProductoPrecioHistorial(id, pagina);
  return <div className="container mx-auto p-6 space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">Historial de precios</h1><Button variant="outline" asChild><Link to="/productos">Volver al listado</Link></Button></div>
    <p className="font-medium">{query.data?.nombre}</p>
    <p className="text-muted-foreground">Cambios registrados desde la habilitación del historial. La variación porcentual se calcula sobre el costo anterior; no se compara entre monedas diferentes ni cuando el costo anterior es cero.</p>
    {query.error && <p role="alert" className="text-destructive">No se pudo cargar el historial: {query.error.message} <Button variant="outline" onClick={() => query.refetch()}>Reintentar</Button></p>}
    <Card><CardContent className="p-0"><Table><TableHeader><TableRow>{['Fecha', 'Código', 'Costo anterior', 'Costo nuevo', 'Variación', 'Venta anterior', 'Venta nueva', 'Moneda anterior → nueva', 'Origen', 'Usuario', 'Acciones'].map(t => <TableHead key={t} className={t === 'Acciones' ? 'sticky right-0 bg-background' : ''}>{t}</TableHead>)}</TableRow></TableHeader><TableBody>
      {query.isFetching ? <TableRow><TableCell colSpan={11}>Cargando historial...</TableCell></TableRow> : query.data?.items.map(h => <TableRow key={h.id}>
        <TableCell className="whitespace-nowrap">{new Date(h.fecha).toLocaleString('es-AR')}</TableCell><TableCell>{h.codigo}</TableCell><TableCell>{importe(h.costo_anterior)}</TableCell><TableCell>{importe(h.costo_nuevo)}</TableCell><TableCell>{h.variacion === null ? '—' : `${importe(h.variacion)}%`}</TableCell><TableCell>{importe(h.venta_anterior)}</TableCell><TableCell>{importe(h.venta_nueva)}</TableCell><TableCell>{h.moneda_anterior} → {h.moneda}</TableCell><TableCell>{({ masiva: 'Actualización masiva', individual: 'Individual / otro proceso', compra: 'Compra' })[h.origen] || h.origen}</TableCell><TableCell title={h.usuario_id || ''}>{h.usuario_nombre || h.usuario_id || 'Proceso del sistema'}</TableCell><TableCell className="sticky right-0 bg-background">{h.operacion_id ? <Button asChild size="sm" variant="outline" title="Ver actualización masiva"><Link to={`/productos/costos/historial/${h.operacion_id}`} aria-label="Ver detalle de la actualización masiva"><Eye className="h-4 w-4" /></Link></Button> : '—'}</TableCell>
      </TableRow>)}
      {!query.isFetching && !query.error && !query.data?.items.length && <TableRow><TableCell colSpan={11}>Este producto todavía no tiene cambios registrados.</TableCell></TableRow>}
    </TableBody></Table></CardContent></Card>
    <div className="flex items-center gap-3"><Button variant="outline" disabled={pagina === 1 || query.isFetching} onClick={() => setPagina(p => p - 1)}>Anterior</Button><span>Página {pagina} · {query.data?.total ?? 0} cambios</span><Button variant="outline" disabled={!query.data || pagina * 50 >= query.data.total || query.isFetching} onClick={() => setPagina(p => p + 1)}>Siguiente</Button></div>
  </div>;
}
