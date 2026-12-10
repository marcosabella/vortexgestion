import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useProductoCostos, type FiltrosCostos, type VistaCosto } from '@/hooks/useProductoCostos';
import { useFiltrosProductoCostos } from '@/hooks/useFiltrosProductoCostos';
import { useAccesoComercio } from '@/hooks/useUsuariosComercio';
import { tienePermiso } from '@/config/usuariosPermisos';
import { useToast } from '@/hooks/use-toast';
import { useComercio } from '@/hooks/useComercio';
import { generarUuid } from '@/utils/uuid';

const inicial: FiltrosCostos = { rubro_id: '', subrubro_id: '', proveedor_id: '', marca_id: '', descripcion: '', codigo: '' };
const importe = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function ProductoCostos() {
  const { comercio } = useComercio();
  return <EditorCostos key={comercio?.id || 'sin-comercio'} />;
}
function EditorCostos() {
  const { comercioId, preview, aplicar } = useProductoCostos();
  const acceso = useAccesoComercio();
  const { toast } = useToast();
  const [filtros, setFiltros] = useState(inicial);
  const opciones = useFiltrosProductoCostos(filtros);
  const [porcentaje, setPorcentaje] = useState('');
  const [sentido, setSentido] = useState('aumentar');
  const [vista, setVista] = useState<{ comercio: string; filtros: FiltrosCostos; porcentaje: number; items: VistaCosto[] } | null>(null);
  const [excluidos, setExcluidos] = useState<Set<string>>(new Set());
  const [pagina, setPagina] = useState(1);
  const [confirmar, setConfirmar] = useState(false);
  // Una clave por selección: reintentar la misma solicitud nunca duplica el aumento.
  const [clave, setClave] = useState(() => generarUuid());
  const [reintento, setReintento] = useState(false);
  const ocupado = preview.isPending || aplicar.isPending;
  const permitido = tienePermiso(acceso.data, 'productos', 'editar');
  const vigente = vista?.comercio === comercioId ? vista : null;
  const seleccion = vigente?.items.filter(p => !excluidos.has(p.id)) ?? [];
  const invalidar = () => { setVista(null); setReintento(false); setClave(generarUuid()); };
  const limpiarFiltros = () => {
    invalidar();
    setFiltros({ ...inicial });
    setExcluidos(new Set());
    setPagina(1);
    setConfirmar(false);
  };
  const cambiar = (key: keyof FiltrosCostos, value: string) => { invalidar(); setFiltros(f => ({ ...f, [key]: value, ...(key === 'rubro_id' ? { subrubro_id: '' } : {}) })); };
  const previsualizar = async () => {
    invalidar();
    try {
      const valor = Number(porcentaje) * (sentido === 'disminuir' ? -1 : 1);
      if (!Number.isFinite(valor) || Number(porcentaje) <= 0 || valor > 10000 || (sentido === 'disminuir' && Number(porcentaje) >= 100)) throw Error('Ingresá un porcentaje positivo hasta 10.000; para disminuir debe ser menor a 100.');
      const comercioSolicitud = comercioId!;
      const items = await preview.mutateAsync({ filtros, porcentaje: valor });
      setVista({ comercio: comercioSolicitud, filtros, porcentaje: valor, items }); setExcluidos(new Set()); setPagina(1);
    } catch (error) { toast({ title: 'No se pudo previsualizar', description: error instanceof Error ? error.message : String(error), variant: 'destructive' }); }
  };
  const guardar = async () => {
    if (!vigente || !seleccion.length) return;
    setConfirmar(false);
    try {
      const cantidad = await aplicar.mutateAsync({ id: clave, filtros: vigente.filtros, porcentaje: vigente.porcentaje, items: seleccion });
      invalidar(); toast({ title: 'Costos actualizados', description: `${cantidad} productos procesados. Los cambios de precio quedaron registrados en el historial.` });
    } catch (error) {
      const rechazo = error && typeof error === 'object' && 'code' in error && /^[0-9A-Z]{5}$/.test(String(error.code));
      if (rechazo) invalidar(); else setReintento(true);
      toast({ title: 'No se confirmó la actualización', description: `${error instanceof Error ? error.message : String(error)} ${rechazo ? 'Volvé a previsualizar antes de aplicar.' : 'Podés reintentar la misma operación de forma segura.'}`, variant: 'destructive' });
    }
  };
  const lista = (key: 'rubro_id' | 'subrubro_id' | 'marca_id' | 'proveedor_id', label: string) => <div className="min-w-0 space-y-1.5" key={key}><Label htmlFor={key}>{label}</Label><Select value={filtros[key] || 'todos'} onValueChange={v => cambiar(key, v === 'todos' ? '' : v)} disabled={ocupado || reintento || opciones.isFetching || Boolean(opciones.error)}><SelectTrigger id={key}><SelectValue placeholder={opciones.isFetching ? 'Cargando...' : 'Todos'} /></SelectTrigger><SelectContent><SelectItem value="todos">Todos</SelectItem>{(opciones.data?.[key] ?? []).map(o => <SelectItem key={o.id} value={o.id}>{o.nombre}</SelectItem>)}</SelectContent></Select></div>;
  return <div className="container mx-auto p-6 space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">Actualización masiva de costos</h1><Button variant="outline" asChild><Link to="/productos">Volver al listado</Link></Button></div>
    {!permitido && <p role="alert">Se requiere permiso para editar productos.</p>}
    {opciones.error && <p role="alert" className="text-destructive">No se pudieron cargar los filtros con productos asociados. <Button variant="outline" size="sm" onClick={() => opciones.refetch()}>Reintentar</Button></p>}
    <Card><CardContent className="grid grid-cols-1 items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_repeat(5,minmax(0,1fr))_minmax(4.5rem,0.4fr)]">
      <div className="min-w-0 space-y-1.5"><Label htmlFor="codigo">Código</Label><Input id="codigo" placeholder="Código o prefijo" title="Un código o prefijo busca por comienzo. Para varios códigos exactos, separalos por comas, espacios o punto y coma." disabled={ocupado || reintento} value={filtros.codigo} onChange={e => cambiar('codigo', e.target.value)} /></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor="descripcion">Descripción</Label><Input id="descripcion" placeholder="Contiene..." disabled={ocupado || reintento} value={filtros.descripcion} onChange={e => cambiar('descripcion', e.target.value)} /></div>
      {lista('rubro_id', 'Rubro')}{lista('subrubro_id', 'Subrubro')}
      {lista('marca_id', 'Marca')}{lista('proveedor_id', 'Proveedor')}
      <div className="min-w-0 space-y-1.5"><Label htmlFor="sentido">Operación</Label><Select value={sentido} disabled={ocupado || reintento} onValueChange={v => { invalidar(); setSentido(v); }}><SelectTrigger id="sentido"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="aumentar">Aumentar costo</SelectItem><SelectItem value="disminuir">Disminuir costo</SelectItem></SelectContent></Select></div>
      <div className="min-w-0 space-y-1.5"><Label htmlFor="porcentaje">% Porc.</Label><Input id="porcentaje" type="number" min="0.01" step="0.01" value={porcentaje} disabled={ocupado || reintento} onChange={e => { invalidar(); setPorcentaje(e.target.value); }} /></div>
      <div className="col-span-full flex flex-wrap justify-end gap-2">
        <Button type="button" className="w-full sm:w-auto" variant="outline" onClick={limpiarFiltros} disabled={ocupado || reintento}>Limpiar filtros</Button>
        <Button className="w-full sm:w-auto" onClick={previsualizar} disabled={ocupado || !permitido || reintento}>{preview.isPending ? 'Calculando...' : 'Previsualizar'}</Button>
      </div>
    </CardContent></Card>
    {vigente && <><p>{seleccion.length} de {vigente.items.length} productos seleccionados · {vigente.porcentaje > 0 ? '+' : ''}{vigente.porcentaje}% sobre costo</p>
      <Card><CardContent className="p-0"><Table><TableHeader><TableRow><TableHead><Checkbox aria-label="Seleccionar todos los resultados" disabled={ocupado || reintento} checked={vigente.items.length > 0 && !excluidos.size} onCheckedChange={v => { setExcluidos(v ? new Set() : new Set(vigente.items.map(p => p.id))); setClave(generarUuid()); }} /></TableHead>{['Código', 'Producto', 'Moneda', 'Costo actual', 'Venta actual', 'Costo nuevo', 'Venta nueva'].map(t => <TableHead key={t}>{t}</TableHead>)}</TableRow></TableHeader><TableBody>
        {vigente.items.slice((pagina - 1) * 50, pagina * 50).map(p => <TableRow key={p.id}><TableCell><Checkbox aria-label={`Incluir ${p.cod_producto}`} checked={!excluidos.has(p.id)} disabled={ocupado || reintento} onCheckedChange={v => { setExcluidos(old => { const next = new Set(old); if (v) next.delete(p.id); else next.add(p.id); return next; }); setClave(generarUuid()); }} /></TableCell><TableCell>{p.cod_producto}</TableCell><TableCell>{p.descripcion}</TableCell><TableCell>{p.tipo_moneda}</TableCell>{[p.precio_costo, p.precio_venta, p.costo_nuevo, p.venta_nueva].map((v, i) => <TableCell key={i}>{importe(v)}</TableCell>)}</TableRow>)}
        {!vigente.items.length && <TableRow><TableCell colSpan={8}>No se encontraron productos.</TableCell></TableRow>}
      </TableBody></Table></CardContent></Card>
      <div className="flex items-center gap-3"><Button variant="outline" disabled={pagina === 1} onClick={() => setPagina(p => p - 1)}>Anterior</Button><span>Página {pagina} de {Math.max(1, Math.ceil(vigente.items.length / 50))}</span><Button variant="outline" disabled={pagina * 50 >= vigente.items.length} onClick={() => setPagina(p => p + 1)}>Siguiente</Button></div>
      <div className="flex justify-end"><Button disabled={!seleccion.length || ocupado || !permitido} onClick={() => setConfirmar(true)}>{aplicar.isPending ? 'Aplicando...' : reintento ? 'Reintentar misma operación' : 'Confirmar actualización'}</Button></div>
    </>}
    <AlertDialog open={confirmar && Boolean(vigente)} onOpenChange={setConfirmar}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Confirmar actualización de productos</AlertDialogTitle><AlertDialogDescription>¿Deseás actualizar {seleccion.length === 1 ? "el producto seleccionado" : `los ${seleccion.length} productos seleccionados`} con un {Math.abs(vigente?.porcentaje ?? 0)}% de {(vigente?.porcentaje ?? 0) < 0 ? "disminución" : "aumento"} en el costo?</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction disabled={ocupado || !permitido || !seleccion.length} onClick={guardar}>Confirmar actualización</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
