import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useOperacionesCosto } from '@/hooks/useProductoCostos';

const importe = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function ProductoCostoOperaciones() {
  const { operacionId } = useParams();
  return <Operaciones key={operacionId || 'listado'} id={operacionId} />;
}
function Operaciones({ id }: { id?: string }) {
  const [pagina, setPagina] = useState(1);
  const query = useOperacionesCosto(id, pagina);
  const columnas = id ? ['Código', 'Producto', 'Moneda', 'Costo anterior', 'Costo nuevo', 'Venta anterior', 'Venta nueva', 'Acciones'] : ['Fecha', 'Variación de costo', 'Productos procesados', 'Usuario', 'Acciones'];
  return <div className="container mx-auto p-6 space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">{id ? 'Detalle de actualización de costos' : 'Historial de actualizaciones masivas'}</h1><Button variant="outline" asChild><Link to={id ? '/productos/costos/historial' : '/productos'}>Volver al listado</Link></Button></div>
    {query.data?.operacion && <p>{new Date(query.data.operacion.fecha).toLocaleString('es-AR')} · Variación: {query.data.operacion.porcentaje}% · {query.data.operacion.cantidad} productos procesados. Se muestran los productos cuyos precios cambiaron.</p>}
    <p className="text-muted-foreground">Historial de consulta. Se conserva para mantener la trazabilidad de los cambios.</p>
    {query.error && <p role="alert" className="text-destructive">{query.error.message} <Button variant="outline" onClick={() => query.refetch()}>Reintentar</Button></p>}
    <Card><CardContent className="p-0"><Table><TableHeader><TableRow>{columnas.map(t => <TableHead key={t} className={t === 'Acciones' ? 'sticky right-0 bg-background' : ''}>{t}</TableHead>)}</TableRow></TableHeader><TableBody>
      {query.isFetching ? <TableRow><TableCell colSpan={columnas.length}>Cargando historial...</TableCell></TableRow> : query.data?.items.map(o => <TableRow key={o.id}>{'codigo' in o ? <>
        <TableCell>{o.codigo}</TableCell><TableCell>{o.descripcion}</TableCell><TableCell>{o.moneda}</TableCell>{[o.costo_anterior, o.costo_nuevo, o.venta_anterior, o.venta_nueva].map((n, i) => <TableCell key={i}>{importe(n)}</TableCell>)}
        <TableCell className="sticky right-0 bg-background"><Button asChild variant="outline" size="sm" title="Historial del producto"><Link to={`/productos/${o.producto_id}/historial`} aria-label={`Historial de ${o.descripcion}`}><Eye className="h-4 w-4" /></Link></Button></TableCell>
      </> : <><TableCell>{new Date(o.fecha).toLocaleString('es-AR')}</TableCell><TableCell>{o.porcentaje}%</TableCell><TableCell>{o.cantidad}</TableCell><TableCell>{o.usuario_nombre || o.usuario_id}</TableCell><TableCell className="sticky right-0 bg-background"><Button asChild variant="outline" size="sm" title="Ver detalle"><Link to={`/productos/costos/historial/${o.id}`} aria-label="Ver detalle de la actualización"><Eye className="h-4 w-4" /></Link></Button></TableCell></>}</TableRow>)}
      {!query.isFetching && !query.error && !query.data?.items.length && <TableRow><TableCell colSpan={columnas.length}>No hay cambios registrados.</TableCell></TableRow>}
    </TableBody></Table></CardContent></Card>
    <div className="flex items-center gap-3"><Button variant="outline" disabled={pagina === 1 || query.isFetching} onClick={() => setPagina(p => p - 1)}>Anterior</Button><span>Página {pagina} · {query.data?.total ?? 0} registros</span><Button variant="outline" disabled={!query.data || pagina * 50 >= query.data.total || query.isFetching} onClick={() => setPagina(p => p + 1)}>Siguiente</Button></div>
  </div>;
}
