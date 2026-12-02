import { mostrarEnMayusculas } from "@/utils/textoPresentacion";
import React, { useEffect, useRef, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { format } from "date-fns"
import QRCode from "qrcode"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { supabase } from "@/integrations/supabase/client"
import type { SupabaseClient } from '@supabase/supabase-js'
import { useVentas } from "@/hooks/useVentas"
import { usePresupuestos } from "@/hooks/usePresupuestos"
import { useClientes } from "@/hooks/useClientes"
import { useProductos } from "@/hooks/useProductos"
import { useComercioParametrizacion } from "@/hooks/useComercioParametrizacion"
import { useComercio } from "@/hooks/useComercio"
import { useAfipConfig } from "@/hooks/useAfipConfig"
import { useEmisoresFiscales, rpcEmisorFiscal } from "@/hooks/useEmisoresFiscales"
import { emisorFiscalLabel, datosFiscalesVenta } from "@/utils/emisorFiscal"
import { useMercadoPago } from "@/hooks/useMercadoPago"
import { useAuth } from "@/contexts/AuthContext"
import { useQuery } from "@tanstack/react-query"
import { Venta, VentaItem, PagoVenta, TIPOS_COMPROBANTE, discriminaIvaEnComprobante, getTotalPagosBase, getVentaItemDescripcion } from "@/types/venta"
import { useToast } from "@/hooks/use-toast"
import { generarQRAfip } from "@/utils/afipQr"
import { buildFacturaWhatsAppPdfFile } from "@/utils/facturaWhatsAppPdf"
import { enviarComprobantePorWhatsApp } from "@/hooks/useWhatsAppComprobante"
import { Trash2, Plus, Search, QrCode } from "lucide-react"
import { PagosVentaManager } from "@/components/PagosVentaManager"
import type { RemitosVentaOrigen } from '@/types/remitos'

const ventaSchema = z.object({
  numero_comprobante: z.string().min(1, "Número de comprobante requerido"),
  fecha_venta: z.string().min(1, "Fecha requerida"),
  tipo_comprobante: z.enum([
    "factura_a", "factura_b", "factura_c", "nota_credito_a", "nota_credito_b", 
    "nota_credito_c", "nota_debito_a", "nota_debito_b", "nota_debito_c", 
    "recibo_a", "recibo_b", "recibo_c", "recibo_x", "ticket_fiscal", "factura_exportacion"
  ]),
  cliente_id: z.string().optional(),
  cliente_nombre: z.string().min(1, "Nombre del cliente requerido"),
  porcentaje_descuento: z.number().min(0, "El descuento no puede ser negativo").default(0),
  monto_descuento: z.number().min(0, "El descuento no puede ser negativo").default(0),
  porcentaje_recargo: z.number().min(0, "El recargo no puede ser negativo").default(0),
  monto_recargo: z.number().min(0, "El recargo no puede ser negativo").default(0),
  subtotal: z.number().min(0, "Subtotal debe ser mayor a 0"),
  total_iva: z.number().min(0, "IVA debe ser mayor o igual a 0"),
  total: z.number().min(0, "Total debe ser mayor a 0"),
  observaciones: z.string().optional(),
});

type VentaFormData = z.infer<typeof ventaSchema>;

type VentaFormProps = {
  venta?: Venta | null
  onSuccess: () => void
  onCancel?: () => void
  remitosInicial?: RemitosVentaOrigen
  showTitle?: boolean
  modo?: "venta" | "presupuesto"
  ordenTrabajoInicial?: { clienteId: string; productos: Array<{ productoId?: string | null; cantidad: number; descripcion?: string | null }> }
}

type VentaItemDraft = Omit<VentaItem, "id" | "venta_id" | "created_at" | "updated_at"> & { remito_item_id?: string; remito_version?: number };

const formatDateTimeLocalInput = (value?: string | null) => {
  const date = value ? new Date(value) : new Date()
  if (Number.isNaN(date.getTime())) return ""

  return format(date, "yyyy-MM-dd'T'HH:mm")
}

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100
const observacionesRemitos = (numeros: number[]) => {
  const unicos = [...new Set(numeros)].sort((a, b) => a - b)
  return unicos.length ? `${unicos.length === 1 ? 'Remito asociado' : 'Remitos asociados'} N° ${unicos.join(', ')}` : ''
}

const normalizeNumeroComprobante = (value: string) => value.replace(/\s/g, "")

const formatNumeroComprobanteInput = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 12)
  return digits.length <= 4 ? digits : `${digits.slice(0, 4)} - ${digits.slice(4)}`
}

const numeroComprobanteManualValido = (value: string) => {
  const normalized = normalizeNumeroComprobante(value)
  if (!/^\d{4}-\d{8}$/.test(normalized)) return false
  const [puntoVenta, numero] = normalized.split("-")
  return Number(puntoVenta) > 0 && Number(numero) > 0
}

const calcularMontoAjuste = (base: number, porcentaje?: number, monto?: number) =>
  roundMoney((base * Number(porcentaje || 0)) / 100 + Number(monto || 0))

const calcularItemVenta = (
  item: Pick<VentaItemDraft, "cantidad" | "precio_unitario" | "porcentaje_iva" | "porcentaje_descuento" | "monto_descuento" | "porcentaje_recargo" | "monto_recargo">
) => {
  const totalConIva = Number(item.precio_unitario || 0) * Number(item.cantidad || 0)
  const descuento = Math.min(calcularMontoAjuste(totalConIva, item.porcentaje_descuento, item.monto_descuento), totalConIva)
  const recargo = calcularMontoAjuste(totalConIva, item.porcentaje_recargo, item.monto_recargo)
  const total = roundMoney(Math.max(totalConIva - descuento + recargo, 0))
  const alicuotaIva = Number(item.porcentaje_iva || 0)
  const subtotal = roundMoney(alicuotaIva > 0 ? total / (1 + alicuotaIva / 100) : total)
  const montoIva = roundMoney(total - subtotal)

  return {
    monto_descuento: descuento,
    monto_recargo: recargo,
    subtotal,
    monto_iva: montoIva,
    total,
  }
}

const calcularTotalesVenta = (
  items: VentaItemDraft[],
  porcentajeDescuento = 0,
  montoDescuento = 0,
  porcentajeRecargo = 0,
  montoRecargo = 0
) => {
  const subtotalItems = items.reduce((sum, item) => sum + Number(item.subtotal || 0), 0)
  const totalItems = items.reduce((sum, item) => sum + Number(item.total || 0), 0)
  const descuentoVenta = Math.min(calcularMontoAjuste(totalItems, porcentajeDescuento, montoDescuento), totalItems)
  const recargoVenta = calcularMontoAjuste(totalItems, porcentajeRecargo, montoRecargo)
  const total = roundMoney(Math.max(totalItems - descuentoVenta + recargoVenta, 0))
  const factor = totalItems > 0 ? total / totalItems : 1
  const subtotal = roundMoney(subtotalItems * factor)
  const totalIva = roundMoney(total - subtotal)

  return {
    subtotal,
    total_iva: totalIva,
    total,
  }
}

const VentaForm: React.FC<VentaFormProps> = ({ venta, onSuccess, onCancel, showTitle = true, modo = "venta", ordenTrabajoInicial, remitosInicial }) => {
  const { toast } = useToast()
  const { createVentaAsync, updateVenta, isCreating, isUpdating } = useVentas()
  const { status: mercadoPagoStatus, run: runMercadoPago, isWorking: mercadoPagoWorking } = useMercadoPago()
  const { createPresupuesto, updatePresupuesto } = usePresupuestos()
  const { comercio } = useComercio()
  const { user } = useAuth()
  const { data: parametrizacion } = useComercioParametrizacion()
  const multipleCuit = parametrizacion.funciones.multiples_cuit && modo !== "presupuesto"
  const [emisorFiscalId, setEmisorFiscalId] = useState(venta?.emisor_fiscal_id || "")
  const emisoresQuery = useEmisoresFiscales(multipleCuit)
  const emisorSeleccionado = emisoresQuery.data?.find((e) => e.id === emisorFiscalId && e.activo)
  const afipConfigQuery = useAfipConfig(modo === "presupuesto" ? null : venta ? venta.emisor_fiscal_id || null : emisorFiscalId || undefined)
  const afipConfig = afipConfigQuery.data
  const esPresupuesto = modo === "presupuesto"
  const nombreDocumento = esPresupuesto ? "presupuesto" : "venta"
  const { data: clientes = [] } = useClientes()
  const { productos } = useProductos()
  const permiteItemsManuales = esPresupuesto || parametrizacion.funciones.venta_items_manuales
  const permiteAjustes = parametrizacion.funciones.descuentos_recargos
  const permiteNumeracionManual = !esPresupuesto && !venta && parametrizacion.funciones.ingreso_manual_numero_comprobante

  const enviarComprobanteAutomatico = async (ventaId: string) => {
    if (!parametrizacion.modulos.whatsapp || !parametrizacion.funciones.whatsapp_envio_automatico_comprobantes || !comercio?.id) return
    try {
      const { data: ventaCompleta, error } = await supabase.from("ventas").select(`
        *, cliente:clientes(nombre, apellido, cuit, calle, numero, codigo_postal, localidad, provincia, telefono, situacion_afip, tipo_persona),
        venta_items(*, producto:productos(cod_producto, descripcion, precio_venta, porcentaje_iva), variante:producto_variantes(color:producto_colores(nombre), talle:producto_talles(nombre))),
        pagos_venta(*)
      `).eq("id", ventaId).maybeSingle()
      if (error || !ventaCompleta || !(ventaCompleta as unknown as Venta).cliente?.telefono) return

      const ventaWhatsApp = ventaCompleta as unknown as Venta
      let qrDataUrl = ""
      const fiscal = datosFiscalesVenta(ventaWhatsApp, comercio, afipConfig)
      if (ventaWhatsApp.cae?.trim() && fiscal.afipConfig && fiscal.comercio) {
        qrDataUrl = await generarQRAfip({
          fecha: ventaWhatsApp.fecha_venta,
          cuit: fiscal.comercio.cuit,
          puntoVenta: fiscal.afipConfig.punto_venta,
          tipoComprobante: ventaWhatsApp.tipo_comprobante,
          numeroComprobante: ventaWhatsApp.numero_comprobante,
          importe: ventaWhatsApp.total,
          cae: ventaWhatsApp.cae,
          cuitReceptor: ventaWhatsApp.cliente?.cuit,
        })
      }
      const file = await buildFacturaWhatsAppPdfFile({ venta: ventaWhatsApp, comercio, afipConfig, qrDataUrl })
      await enviarComprobantePorWhatsApp({
        ventaId,
        comercioId: comercio.id,
        file,
        caption: `${TIPOS_COMPROBANTE.find((tipo) => tipo.value === ventaWhatsApp.tipo_comprobante)?.label || "Comprobante"} ${ventaWhatsApp.numero_comprobante}`,
      })
      toast({ title: "Comprobante enviado", description: "La factura fue enviada por WhatsApp automáticamente." })
    } catch (error) {
      console.error("No se pudo enviar automáticamente el comprobante por WhatsApp:", error)
      toast({ title: "Venta registrada", description: "No se pudo enviar el comprobante por WhatsApp. Podés reenviarlo desde el detalle de la venta.", variant: "destructive" })
    }
  }
  
  // Estado para items de venta
  const [ventaItems, setVentaItems] = useState<VentaItemDraft[]>([])
  const [selectedProductoId, setSelectedProductoId] = useState<string>("")
  const [selectedProducto, setSelectedProducto] = useState<{ id: string; cod_producto: string; descripcion: string; precio_venta: number; porcentaje_iva: number; stock: number } | null>(null)
  const [variantesProducto, setVariantesProducto] = useState<Array<{ id: string; stock: number; color?: string; talle?: string }>>([])
  const [selectedVarianteId, setSelectedVarianteId] = useState("")
  const [estadoVariantes, setEstadoVariantes] = useState<"idle" | "cargando" | "listo" | "error">("idle")
  const variantesRequest = useRef(0)
  const [itemDescripcion, setItemDescripcion] = useState("")
  const [itemCantidad, setItemCantidad] = useState<number>(1)
  const [itemPrecioUnitario, setItemPrecioUnitario] = useState<number>(0)
  const [itemPorcentajeIva, setItemPorcentajeIva] = useState<number>(0)
  const [itemPorcentajeDescuento, setItemPorcentajeDescuento] = useState<number>(0)
  const [itemMontoDescuento, setItemMontoDescuento] = useState<number>(0)
  const [itemPorcentajeRecargo, setItemPorcentajeRecargo] = useState<number>(0)
  const [itemMontoRecargo, setItemMontoRecargo] = useState<number>(0)
  const [productSearchOpen, setProductSearchOpen] = useState(false)
  const [productSearchTerm, setProductSearchTerm] = useState("")
  
  // Estado para búsqueda de clientes
  const [clienteSearchOpen, setClienteSearchOpen] = useState(false)
  const [clienteSearchTerm, setClienteSearchTerm] = useState("")
  const [selectedCliente, setSelectedCliente] = useState<{ id: string; nombre: string; apellido: string; cuit: string } | null>(null)
  
  // Estado para pagos
  const [pagosVenta, setPagosVenta] = useState<Omit<PagoVenta, "id" | "venta_id" | "created_at" | "updated_at">[]>([])
  const [finalizarDialogOpen, setFinalizarDialogOpen] = useState(false)
  const [mercadoPagoCajaId, setMercadoPagoCajaId] = useState("")
  const [qrCobro, setQrCobro] = useState<{ image: string; ventaId: string; operacionId: string; importe: number } | null>(null)
  const [ventaMercadoPagoPendienteId, setVentaMercadoPagoPendienteId] = useState("")
  const [cancelarMercadoPagoTarget, setCancelarMercadoPagoTarget] = useState<"qr" | "pendiente" | null>(null)
  const [numeroComprobanteEditado, setNumeroComprobanteEditado] = useState(false)
  const usaNumeracionManual = permiteNumeracionManual && numeroComprobanteEditado
  const idempotencyKeyRef = useRef<string | null>(null)
  useEffect(() => {
    setEmisorFiscalId(venta?.emisor_fiscal_id || "")
    idempotencyKeyRef.current = null
  }, [comercio?.id, venta?.id, venta?.emisor_fiscal_id])
  useEffect(() => {
    if (!venta && multipleCuit && !emisorFiscalId) {
      const predeterminado = emisoresQuery.data?.find((e) => e.activo && e.predeterminado)
      if (predeterminado) setEmisorFiscalId(predeterminado.id)
    }
  }, [venta, multipleCuit, emisorFiscalId, emisoresQuery.data])
  const mercadoPagoData = mercadoPagoStatus.data || {}
  const mercadoPagoCajas = React.useMemo(() => mercadoPagoData.cajas || [], [mercadoPagoData.cajas])
  const mercadoPagoHabilitado = !esPresupuesto && !venta

  useEffect(() => {
    if (!mercadoPagoCajaId && mercadoPagoCajas[0]?.id) setMercadoPagoCajaId(mercadoPagoCajas[0].id)
  }, [mercadoPagoCajaId, mercadoPagoCajas])

  useEffect(() => {
    if (!qrCobro) return
    const timer = window.setInterval(() => void mercadoPagoStatus.refetch(), 3000)
    return () => window.clearInterval(timer)
  }, [qrCobro, mercadoPagoStatus])

  const operacionQr = qrCobro
    ? (mercadoPagoData.operaciones || []).find((operacion: { id: string }) => operacion.id === qrCobro.operacionId)
    : null
  const pagoQrAprobado = operacionQr?.estado === "aprobado"
  const operacionPendienteVenta = venta?.id
    ? (mercadoPagoData.operaciones || []).find((operacion: { venta_id: string; estado: string }) =>
      operacion.venta_id === venta.id && ["pendiente", "procesando"].includes(operacion.estado)
    )
    : null

  const cerrarCobroQr = () => {
    setQrCobro(null)
    onSuccess()
  }

  const cancelarCobroQr = async () => {
    if (!qrCobro) return
    await runMercadoPago({ action: "cancel_qr", operacionId: qrCobro.operacionId })
    setCancelarMercadoPagoTarget(null)
    cerrarCobroQr()
  }

  const mostrarCobroPendiente = async () => {
    if (!operacionPendienteVenta?.qr_data || !venta?.id) return
    const qrData = String(operacionPendienteVenta.qr_data)
    const image = /^https?:\/\//i.test(qrData) ? qrData : await QRCode.toDataURL(qrData, { width: 360, margin: 2 })
    setQrCobro({ image, ventaId: venta.id, operacionId: operacionPendienteVenta.id, importe: Number(operacionPendienteVenta.importe) })
  }

  const cancelarCobroPendiente = async () => {
    if (!operacionPendienteVenta) return
    await runMercadoPago({ action: "cancel_qr", operacionId: operacionPendienteVenta.id })
    setCancelarMercadoPagoTarget(null)
    await mercadoPagoStatus.refetch()
  }

  const confirmarCancelacionMercadoPago = async () => {
    if (cancelarMercadoPagoTarget === "qr") await cancelarCobroQr()
    if (cancelarMercadoPagoTarget === "pendiente") await cancelarCobroPendiente()
  }

  const form = useForm<VentaFormData>({
    resolver: zodResolver(ventaSchema),
    defaultValues: {
      numero_comprobante: "",
      fecha_venta: formatDateTimeLocalInput(),
      tipo_comprobante: "recibo_x",
      cliente_nombre: "Consumidor Final",
      porcentaje_descuento: 0,
      monto_descuento: 0,
      porcentaje_recargo: 0,
      monto_recargo: 0,
      subtotal: 0,
      total_iva: 0,
      total: 0,
      observaciones: "",
    },
  })

  const remitosCargados = useRef(false)
  useEffect(() => {
    if (!remitosInicial || venta || remitosCargados.current || comercio?.id !== remitosInicial.comercioId) return
    const items: VentaItemDraft[] = remitosInicial.items.map(item => {
      const precio = Math.round((item.precio_neto * (1 + item.iva / 100) + Number.EPSILON) * 10000) / 10000
      const base = { cantidad: Number(item.cantidad), precio_unitario: precio, porcentaje_iva: Number(item.iva), porcentaje_descuento: 0, monto_descuento: 0, porcentaje_recargo: 0, monto_recargo: 0 }
      return { ...base, ...calcularItemVenta(base), producto_id: null, descripcion_manual: item.concepto, codigo_manual: `RE/S-${item.numero}`, remito_item_id: item.id, remito_version: item.version }
    })
    setVentaItems(items)
    form.setValue('cliente_id', remitosInicial.clienteId)
    form.setValue('cliente_nombre', remitosInicial.clienteNombre)
    form.setValue('observaciones', observacionesRemitos(remitosInicial.items.map(item => item.numero)))
    remitosCargados.current = true
  }, [remitosInicial, venta, comercio?.id, form])

  const actualizarConceptoRemito = (index: number, cambios: Partial<VentaItemDraft>) => {
    setVentaItems(prev => prev.map((item, i) => {
      if (i !== index || !item.remito_item_id) return item
      const nuevo = { ...item, ...cambios }
      return { ...nuevo, ...calcularItemVenta(nuevo) }
    }))
  }

  useEffect(() => {
    if (venta || !ordenTrabajoInicial || !clientes.length) return
    const cliente = clientes.find((item) => item.id === ordenTrabajoInicial.clienteId)
    if (!cliente) return
    const items = ordenTrabajoInicial.productos.map((item) => {
      const producto = productos.find((p) => p.id === item.productoId)
      const cantidad = Number(item.cantidad || 1)
      const precio = Number(producto?.precio_venta || 0)
      const iva = Number(producto?.porcentaje_iva || 0)
      const ajustes = calcularItemVenta({ cantidad, precio_unitario: precio, porcentaje_iva: iva, porcentaje_descuento: 0, monto_descuento: 0, porcentaje_recargo: 0, monto_recargo: 0 })
      return { producto_id: producto?.id || null, descripcion_manual: producto ? null : item.descripcion || "Producto de orden de trabajo", codigo_manual: null, cantidad, precio_unitario: precio, porcentaje_iva: iva, porcentaje_descuento: 0, monto_descuento: 0, porcentaje_recargo: 0, monto_recargo: 0, ...ajustes }
    })
    setSelectedCliente({ id: cliente.id!, nombre: cliente.nombre, apellido: cliente.apellido, cuit: cliente.cuit || "" })
    setVentaItems(items)
    const totals = calcularTotalesVenta(items)
    form.reset({ ...form.getValues(), cliente_id: cliente.id, cliente_nombre: `${cliente.nombre} ${cliente.apellido}`, ...totals, observaciones: "Generada desde orden de trabajo finalizada." })
  }, [venta, ordenTrabajoInicial, clientes, productos, form])

  const watchTipoComprobante = form.watch("tipo_comprobante")
  const discriminaIva = discriminaIvaEnComprobante(watchTipoComprobante)
  const watchPorcentajeDescuento = form.watch("porcentaje_descuento")
  const watchMontoDescuento = form.watch("monto_descuento")
  const watchPorcentajeRecargo = form.watch("porcentaje_recargo")
  const watchMontoRecargo = form.watch("monto_recargo")
  const puntoVentaConfigurado = afipConfig?.punto_venta
  const puntoVenta =
    typeof puntoVentaConfigurado === "number" && Number.isInteger(puntoVentaConfigurado) && puntoVentaConfigurado > 0
      ? puntoVentaConfigurado
      : 1
  const puedePrevisualizarNumero =
    !venta &&
    !esPresupuesto &&
    Boolean(comercio?.id && user?.id && watchTipoComprobante && (!multipleCuit || emisorSeleccionado))
  const numeroPreview = useQuery({
    queryKey: ["ventas", comercio?.id ?? null, "numero-preview", watchTipoComprobante, puntoVenta ?? null, multipleCuit ? emisorFiscalId : null],
    enabled: puedePrevisualizarNumero,
    queryFn: async () => {
      if (!comercio?.id || !user?.id || !watchTipoComprobante) {
        throw new Error("No está disponible la información necesaria para generar el comprobante.")
      }

      const { data: membership, error: membershipError } = await supabase
        .from("comercio_usuarios")
        .select("rol")
        .eq("comercio_id", comercio.id)
        .eq("user_id", user.id)
        .eq("activo", true)
        .maybeSingle()

      if (membershipError || membership?.rol !== "admin") {
        throw new Error("No tiene permisos para consultar la numeración.")
      }

      const { data, error } = multipleCuit
        ? await rpcEmisorFiscal<string>("previsualizar_numero_venta_emisor", { p_comercio_id: comercio.id, p_emisor_fiscal_id: emisorFiscalId, p_tipo_comprobante: watchTipoComprobante })
        : await supabase.rpc("previsualizar_numero_venta", {
        p_comercio_id: comercio.id,
        p_tipo_comprobante: watchTipoComprobante,
        p_punto_venta: puntoVenta,
      })

      if (error || !data) throw error ?? new Error("No se pudo previsualizar la numeración.")
      return data
    },
  })
  const numeroPreviewEnCarga =
    afipConfigQuery.isLoading || (puedePrevisualizarNumero && numeroPreview.isFetching)

  useEffect(() => {
    if (permiteAjustes) return

    form.setValue("porcentaje_descuento", 0)
    form.setValue("monto_descuento", 0)
    form.setValue("porcentaje_recargo", 0)
    form.setValue("monto_recargo", 0)
    setItemPorcentajeDescuento(0)
    setItemMontoDescuento(0)
    setItemPorcentajeRecargo(0)
    setItemMontoRecargo(0)
  }, [form, permiteAjustes])

  useEffect(() => {
    if (!venta && !esPresupuesto && !usaNumeracionManual && numeroPreview.data) {
      form.setValue("numero_comprobante", formatNumeroComprobanteInput(numeroPreview.data), { shouldValidate: false })
    }
  }, [esPresupuesto, form, numeroPreview.data, usaNumeracionManual, venta])

  // Los presupuestos conservan su numeración propia. Las ventas reciben el número
  // definitivo de la RPC, que lo reserva de forma concurrente.
  useEffect(() => {
    const generarNumeroComprobante = async () => {
      if (venta) return;

      if (!esPresupuesto) {
        return
      }
      
      const tipoComprobante = watchTipoComprobante;
      if (!tipoComprobante) return;

      try {
        const puntoVenta = "P";
        
        // La tabla se incorpora en la migracion de presupuestos y aun no forma parte del tipo generado.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const numeroRequest = (supabase as any)
          .from("presupuestos")
          .select("numero_comprobante");

        const { data, error } = await numeroRequest
          .like("numero_comprobante", `${puntoVenta}-%`)
          .order("numero_comprobante", { ascending: false })
          .limit(1);

        if (error) throw error;

        let nuevoNumero = "00000001";
        if (data && data.length > 0) {
          const partes = data[0].numero_comprobante.split("-");
          if (partes.length === 2) {
            const ultimoNumero = parseInt(partes[1]) || 0;
            nuevoNumero = String(ultimoNumero + 1).padStart(8, "0");
          }
        }

        form.setValue("numero_comprobante", `${puntoVenta}-${nuevoNumero}`);
      } catch (error) {
        console.error("Error generando número de comprobante:", error);
      }
    };

    generarNumeroComprobante();
  }, [watchTipoComprobante, venta, form, esPresupuesto]);

  useEffect(() => {
    if (venta) {
      form.reset({
        numero_comprobante: venta.numero_comprobante,
        fecha_venta: formatDateTimeLocalInput(venta.fecha_venta),
        tipo_comprobante: venta.tipo_comprobante,
        cliente_id: venta.cliente_id || undefined,
        cliente_nombre: venta.cliente_nombre,
        porcentaje_descuento: Number(venta.porcentaje_descuento || 0),
        monto_descuento: Number(venta.monto_descuento || 0),
        porcentaje_recargo: Number(venta.porcentaje_recargo || 0),
        monto_recargo: Number(venta.monto_recargo || 0),
        subtotal: Number(venta.subtotal),
        total_iva: Number(venta.total_iva),
        total: Number(venta.total),
        observaciones: venta.observaciones || "",
      })
      
      if (venta.venta_items) {
        setVentaItems(venta.venta_items.map(item => ({
          producto_id: item.producto_id,
          producto_variante_id: item.producto_variante_id || null,
          variante: item.variante,
          producto: item.producto,
          descripcion_manual: item.descripcion_manual,
          codigo_manual: item.codigo_manual,
          cantidad: item.cantidad,
          precio_unitario: item.precio_unitario,
          porcentaje_iva: item.porcentaje_iva,
          porcentaje_descuento: Number(item.porcentaje_descuento || 0),
          monto_descuento: Number(item.monto_descuento || 0),
          porcentaje_recargo: Number(item.porcentaje_recargo || 0),
          monto_recargo: Number(item.monto_recargo || 0),
          monto_iva: item.monto_iva,
          subtotal: item.subtotal,
          total: item.total,
        })))
      }
      
      if (venta.pagos_venta) {
        setPagosVenta(venta.pagos_venta.map(pago => ({
          tipo_pago: pago.tipo_pago,
          monto: pago.monto,
          banco_id: pago.banco_id,
          tarjeta_id: pago.tarjeta_id,
          cuotas: pago.cuotas,
          recargo_cuotas: pago.recargo_cuotas,
          porcentaje_comision_aplicado: pago.porcentaje_comision_aplicado,
          monto_comision_estimado: pago.monto_comision_estimado,
          monto_neto_estimado: pago.monto_neto_estimado,
          comision_snapshot_at: pago.comision_snapshot_at,
          cheque_id: pago.cheque_id,
        })))
      }
    }
  }, [venta, form])

  useEffect(() => {
    if (!venta?.cliente_id) {
      setSelectedCliente(null)
      return
    }

    const cliente = clientes.find(cliente => cliente.id === venta.cliente_id)

    if (cliente) {
      setSelectedCliente({
        id: cliente.id!,
        nombre: cliente.nombre,
        apellido: cliente.apellido,
        cuit: cliente.cuit || "",
      })
      return
    }

    if (venta.cliente) {
      setSelectedCliente({
        id: venta.cliente_id,
        nombre: venta.cliente.nombre,
        apellido: venta.cliente.apellido,
        cuit: venta.cliente.cuit || "",
      })
    }
  }, [venta, clientes])

  // Calcular totales cuando cambian los items o ajustes generales
  useEffect(() => {
    const totales = calcularTotalesVenta(
      ventaItems,
      watchPorcentajeDescuento,
      watchMontoDescuento,
      watchPorcentajeRecargo,
      watchMontoRecargo
    )
    
    form.setValue("subtotal", totales.subtotal)
    form.setValue("total_iva", totales.total_iva)
    form.setValue("total", totales.total)
  }, [ventaItems, watchPorcentajeDescuento, watchMontoDescuento, watchPorcentajeRecargo, watchMontoRecargo, form])

  // Filtrar productos por término de búsqueda
  const filteredProductos = productos.filter(producto =>
    producto.descripcion.toLowerCase().includes(productSearchTerm.toLowerCase()) ||
    producto.cod_producto.toLowerCase().includes(productSearchTerm.toLowerCase())
  )
  
  // Filtrar clientes por término de búsqueda
  const filteredClientes = clientes.filter(cliente =>
    cliente.nombre.toLowerCase().includes(clienteSearchTerm.toLowerCase()) ||
    cliente.apellido.toLowerCase().includes(clienteSearchTerm.toLowerCase()) ||
    cliente.cuit.includes(clienteSearchTerm)
  )

  const getItemDescripcion = (item: VentaItemDraft) => {
    const producto = item.producto || (item.producto_id ? productos.find(p => p.id === item.producto_id) : undefined)
    const descripcion = getVentaItemDescripcion({ ...item, producto })
    return producto ? `${producto.cod_producto} - ${descripcion}` : descripcion
  }

  // Función para agregar producto
  const limpiarItemActual = () => {
    variantesRequest.current++
    setEstadoVariantes("idle")
    setSelectedProductoId("")
    setSelectedProducto(null)
    setVariantesProducto([])
    setSelectedVarianteId("")
    setItemDescripcion("")
    setItemCantidad(1)
    setItemPrecioUnitario(0)
    setItemPorcentajeIva(0)
    setItemPorcentajeDescuento(0)
    setItemMontoDescuento(0)
    setItemPorcentajeRecargo(0)
    setItemMontoRecargo(0)
  }

  const seleccionarProducto = (producto: typeof productos[number]) => {
    const request = ++variantesRequest.current
    setEstadoVariantes("cargando")
    setSelectedProductoId(producto.id)
    setSelectedProducto({
      id: producto.id,
      cod_producto: producto.cod_producto,
      descripcion: producto.descripcion,
      precio_venta: Number(producto.precio_venta),
      porcentaje_iva: Number(producto.porcentaje_iva),
      stock: Number(producto.stock)
    })
    setItemDescripcion(producto.descripcion)
    setItemPrecioUnitario(Number(producto.precio_venta))
    setItemPorcentajeIva(Number(producto.porcentaje_iva))
    setSelectedVarianteId("")
    setVariantesProducto([])
    void (async () => {
      try {
        const { data, error } = await (supabase as unknown as SupabaseClient).from("producto_variantes").select("id, stock, producto_colores(nombre), producto_talles(nombre)").eq("producto_id", producto.id).order("created_at")
        if (request !== variantesRequest.current) return
        if (error) throw error
        setVariantesProducto(((data || []) as unknown as Array<{ id: string; stock: number; producto_colores: { nombre: string } | null; producto_talles: { nombre: string } | null }>).map(variante => ({ id: variante.id, stock: Number(variante.stock), color: variante.producto_colores?.nombre, talle: variante.producto_talles?.nombre })))
        setEstadoVariantes("listo")
      } catch (error) {
        if (request !== variantesRequest.current) return
        setEstadoVariantes("error")
        toast({ title: "No se pudieron cargar las variantes", description: error instanceof Error ? error.message : "Volvé a seleccionar el producto para reintentar.", variant: "destructive" })
      }
    })()
    setProductSearchOpen(false)
    setProductSearchTerm("")
  }

  const agregarItemVenta = () => {
    const descripcion = itemDescripcion.trim()
    const cantidadItem = Number(itemCantidad)
    const precioUnitario = Number(itemPrecioUnitario)
    const porcentajeIva = Number(itemPorcentajeIva || 0)
    const porcentajeDescuento = permiteAjustes ? Number(itemPorcentajeDescuento || 0) : 0
    const montoDescuento = permiteAjustes ? Number(itemMontoDescuento || 0) : 0
    const porcentajeRecargo = permiteAjustes ? Number(itemPorcentajeRecargo || 0) : 0
    const montoRecargo = permiteAjustes ? Number(itemMontoRecargo || 0) : 0

    if (
      !descripcion ||
      cantidadItem <= 0 ||
      precioUnitario < 0 ||
      porcentajeIva < 0 ||
      porcentajeDescuento < 0 ||
      montoDescuento < 0 ||
      porcentajeRecargo < 0 ||
      montoRecargo < 0
    ) {
      toast({
        title: "Error",
        description: "Ingrese descripcion, cantidad, precio, IVA y ajustes validos",
        variant: "destructive",
      })
      return
    }

    if (!selectedProductoId && !permiteItemsManuales) {
      toast({
        title: "Funcion no habilitada",
        description: "Este comercio no tiene habilitada la carga de items manuales.",
        variant: "destructive",
      })
      return
    }

    if (selectedProductoId) {
      if (estadoVariantes !== "listo") {
        toast({ title: "Verificar talle y color", description: estadoVariantes === "error" ? "Volvé a seleccionar el producto para consultar sus variantes." : "Esperá a que termine la consulta de variantes antes de agregar el producto.", variant: "destructive" })
        return
      }
      const producto = productos.find(p => p.id === selectedProductoId)
      if (!producto) return

      if (variantesProducto.length && !selectedVarianteId) {
        toast({ title: "Seleccione talle y color", description: "Este producto se controla por variantes.", variant: "destructive" })
        return
      }
      const stockBase = selectedVarianteId ? Number(variantesProducto.find((variante) => variante.id === selectedVarianteId)?.stock || 0) : Number(producto.stock)
      const cantidadYaAgregada = ventaItems
        .filter(item => selectedVarianteId ? item.producto_variante_id === selectedVarianteId : item.producto_id === selectedProductoId && !item.producto_variante_id)
        .reduce((sum, item) => sum + item.cantidad, 0)
      const cantidadDisponible = stockBase - cantidadYaAgregada

      if (!esPresupuesto && cantidadItem > cantidadDisponible) {
        toast({
          title: "Stock insuficiente",
          description: `Stock disponible para este producto: ${Math.max(cantidadDisponible, 0)}`,
          variant: "destructive",
        })
        return
      }
    }

    const ajustes = calcularItemVenta({
      cantidad: cantidadItem,
      precio_unitario: precioUnitario,
      porcentaje_iva: porcentajeIva,
      porcentaje_descuento: porcentajeDescuento,
      monto_descuento: montoDescuento,
      porcentaje_recargo: porcentajeRecargo,
      monto_recargo: montoRecargo,
    })

    const varianteSeleccionada = variantesProducto.find(v => v.id === selectedVarianteId)
    const nuevoItem: VentaItemDraft = {
      producto_id: selectedProductoId || null,
      producto_variante_id: selectedVarianteId || null,
      producto: selectedProducto || undefined,
      variante: selectedVarianteId ? {
        color: varianteSeleccionada?.color ? { nombre: varianteSeleccionada.color } : null,
        talle: varianteSeleccionada?.talle ? { nombre: varianteSeleccionada.talle } : null,
      } : null,
      descripcion_manual: selectedProductoId ? (selectedVarianteId ? [variantesProducto.find((variante) => variante.id === selectedVarianteId)?.color, variantesProducto.find((variante) => variante.id === selectedVarianteId)?.talle].filter(Boolean).join(" / ") : null) : descripcion,
      codigo_manual: null,
      cantidad: cantidadItem,
      precio_unitario: precioUnitario,
      porcentaje_iva: porcentajeIva,
      porcentaje_descuento: porcentajeDescuento,
      monto_descuento: ajustes.monto_descuento,
      porcentaje_recargo: porcentajeRecargo,
      monto_recargo: ajustes.monto_recargo,
      monto_iva: ajustes.monto_iva,
      subtotal: ajustes.subtotal,
      total: ajustes.total,
    }

    setVentaItems([...ventaItems, nuevoItem])
    limpiarItemActual()
  }
  const eliminarProducto = (index: number) => {
    const nuevosItems = ventaItems.filter((_, i) => i !== index)
    if (remitosInicial) {
      const numeros = (items: VentaItemDraft[]) => remitosInicial.items.filter(origen => items.some(item => item.remito_item_id === origen.id)).map(item => item.numero)
      if (form.getValues('observaciones') === observacionesRemitos(numeros(ventaItems))) {
        form.setValue('observaciones', observacionesRemitos(numeros(nuevosItems)))
      }
    }
    setVentaItems(nuevosItems)
  }

  const abrirFinalizacion = async () => {
    if (remitosInicial && ventaItems.some(item => item.remito_item_id && item.precio_unitario <= 0)) {
      toast({ title: 'Completar precios de remitos', description: 'Complete los precios en cero antes de continuar.', variant: 'destructive' })
      return
    }
    if (!esPresupuesto && !venta) {
      if (usaNumeracionManual) {
        const numeroManual = form.getValues("numero_comprobante")
        if (!numeroComprobanteManualValido(numeroManual)) {
          form.setError("numero_comprobante", {
            message: "Ingrese un número válido con formato 0000 - 00000000.",
          })
          return
        }
      }

      if (!usaNumeracionManual) {
        const numeroComprobante = numeroPreview.data || (await numeroPreview.refetch()).data
        if (!numeroComprobante) {
          toast({
            title: "No se pudo generar el número",
            description: "No se pudo consultar la numeración del comprobante. Intentá nuevamente.",
            variant: "destructive",
          })
          return
        }

        form.setValue("numero_comprobante", formatNumeroComprobanteInput(numeroComprobante), {
          shouldDirty: false,
          shouldValidate: true,
        })
      }
    }

    const datosValidos = await form.trigger()
    if (!datosValidos) return

    if (ventaItems.length === 0) {
      toast({
        title: "Error",
        description: `Debe agregar al menos un producto al ${nombreDocumento}`,
        variant: "destructive",
      })
      return
    }

    setFinalizarDialogOpen(true)
  }

  const onSubmit = async (data: VentaFormData) => {
    if (isCreating || isUpdating) return
    if (remitosInicial && (comercio?.id !== remitosInicial.comercioId || data.cliente_id !== remitosInicial.clienteId || !ventaItems.some(item => item.remito_item_id))) {
      toast({ title: 'Revisar remitos', description: 'La venta debe conservar el comercio, el cliente y al menos un concepto seleccionado.', variant: 'destructive' })
      return
    }
    if (remitosInicial && ventaItems.some(item => item.remito_item_id && (!Number.isFinite(item.precio_unitario) || item.precio_unitario <= 0 || !item.descripcion_manual?.trim()))) {
      toast({ title: 'Completar conceptos de remitos', description: 'Cargá un precio mayor a cero y una descripción para cada concepto antes de registrar la venta.', variant: 'destructive' })
      return
    }
    if (multipleCuit && !venta && !emisorSeleccionado) {
      toast({ title: "Seleccione un emisor fiscal activo", description: emisoresQuery.error?.message || "Configurá el CUIT y su punto de venta antes de guardar.", variant: "destructive" })
      return
    }
    if (usaNumeracionManual && !numeroComprobanteManualValido(data.numero_comprobante)) {
      form.setError("numero_comprobante", {
        message: "Ingrese un número válido con formato 0000 - 00000000.",
      })
      return
    }

    if (ventaItems.length === 0) {
      toast({
        title: "Error",
        description: `Debe agregar al menos un producto al ${nombreDocumento}`,
        variant: "destructive",
      })
      return
    }

    if (pagosVenta.length === 0) {
      toast({
        title: "Error",
        description: "Debe agregar al menos un método de pago",
        variant: "destructive",
      })
      return
    }

    if (pagosVenta.some(pago => pago.tipo_pago === "cta_cte") && !data.cliente_id) {
      toast({
        title: "Error",
        description: "Debe seleccionar un cliente para registrar pagos en cuenta corriente",
        variant: "destructive",
      })
      return
    }

    const totalPagosBase = getTotalPagosBase(pagosVenta)
    if (Math.abs(totalPagosBase - data.total) > 0.01) {
      toast({
        title: "Error",
        description: `El total de pagos ($${totalPagosBase.toFixed(2)}) debe coincidir con el total del ${nombreDocumento} ($${data.total.toFixed(2)})`,
        variant: "destructive",
      })
      return
    }

    try {
      const pagoMercadoPago = pagosVenta.find(pago => pago.tipo_pago === "mercado_pago")
      if (pagoMercadoPago && !mercadoPagoCajaId) {
        throw new Error("Debe seleccionar una caja de Mercado Pago")
      }
      const totalFinal = roundMoney(pagosVenta.reduce((sum, pago) => sum + Number(pago.monto || 0), 0))
      const factorTotalFinal = data.total > 0 ? totalFinal / data.total : 1
      const subtotalFinal = roundMoney(data.subtotal * factorTotalFinal)
      const totalIvaFinal = roundMoney(totalFinal - subtotalFinal)

      const ventaData: Omit<Venta, "id" | "created_at" | "updated_at"> = {
        ...(multipleCuit ? { emisor_fiscal_id: emisorFiscalId, punto_venta: puntoVenta } : {}),
        numero_comprobante: normalizeNumeroComprobante(data.numero_comprobante),
        fecha_venta: new Date(data.fecha_venta).toISOString(),
        tipo_pago: pagosVenta[0].tipo_pago, // Por compatibilidad, usar el primer método de pago
        tipo_comprobante: data.tipo_comprobante,
        cliente_nombre: data.cliente_nombre,
        porcentaje_descuento: data.porcentaje_descuento,
        monto_descuento: data.monto_descuento,
        porcentaje_recargo: data.porcentaje_recargo,
        monto_recargo: data.monto_recargo,
        subtotal: subtotalFinal,
        total_iva: totalIvaFinal,
        total: totalFinal,
        cliente_id: data.cliente_id || undefined,
        observaciones: data.observaciones,
        origen_orden_trabajo: Boolean(ordenTrabajoInicial),
      }

      const itemsGuardar = ventaItems.map(item => {
        const payload = { ...item }
        delete payload.producto
        delete payload.variante
        return payload
      })
      if (esPresupuesto && venta?.id) {
        await updatePresupuesto({
          presupuestoId: venta.id,
          venta: ventaData,
          items: itemsGuardar,
          pagos: pagosVenta,
        })
      } else if (esPresupuesto) {
        await createPresupuesto({ venta: ventaData, items: itemsGuardar, pagos: pagosVenta })
      } else if (venta?.id) {
        await updateVenta({
          ventaId: venta.id,
          venta: ventaData,
          items: itemsGuardar,
          pagos: pagosVenta
        })
      } else {
        const pagosConfirmados = pagosVenta.filter(pago => pago.tipo_pago !== "mercado_pago")
        const nuevaVenta = ventaMercadoPagoPendienteId
          ? { id: ventaMercadoPagoPendienteId }
          : await createVentaAsync({
              venta: ventaData,
              items: itemsGuardar,
              pagos: remitosInicial ? pagosVenta : pagosConfirmados,
              origenRemitos: remitosInicial ? itemsGuardar.flatMap((item, posicion) => item.remito_item_id ? [{ id: item.remito_item_id, version: item.remito_version!, posicion }] : []) : undefined,
              idempotencyKey: idempotencyKeyRef.current ?? (idempotencyKeyRef.current = crypto.randomUUID()),
              mercadoPago: Boolean(pagoMercadoPago),
              numeroManual:
                permiteNumeracionManual &&
                normalizeNumeroComprobante(data.numero_comprobante) !== normalizeNumeroComprobante(numeroPreview.data || "")
                  ? normalizeNumeroComprobante(data.numero_comprobante)
                  : undefined,
            })
        idempotencyKeyRef.current = null
        if (!pagoMercadoPago && "numero_comprobante" in nuevaVenta && typeof nuevaVenta.numero_comprobante === "string") {
          form.setValue("numero_comprobante", nuevaVenta.numero_comprobante)
        }
        if (pagoMercadoPago) {
          setVentaMercadoPagoPendienteId(nuevaVenta.id)
          try {
            const importeMercadoPago = getTotalPagosBase([pagoMercadoPago])
            const result = await runMercadoPago({
              action: "create_qr",
              ventaId: nuevaVenta.id,
              cajaId: mercadoPagoCajaId,
              importe: importeMercadoPago,
            })
            if (!result.operacion?.qr_data) throw new Error("Mercado Pago no devolvio el codigo QR")
            const qrData = String(result.operacion.qr_data)
            const image = /^https?:\/\//i.test(qrData) ? qrData : await QRCode.toDataURL(qrData, { width: 360, margin: 2 })
            setFinalizarDialogOpen(false)
            setQrCobro({ image, ventaId: nuevaVenta.id, operacionId: result.operacion.id, importe: importeMercadoPago })
            return
          } catch (error) {
            throw new Error(`La venta fue registrada, pero no se pudo generar el QR: ${error instanceof Error ? error.message : "error desconocido"}`)
          }
        }
        if (!ventaMercadoPagoPendienteId) {
          await enviarComprobanteAutomatico(nuevaVenta.id)
        }
      }
      
      onSuccess()
    } catch (error) {
      console.error(`Error al guardar el ${nombreDocumento}:`, error)
      toast({
        title: "Error",
        description: error instanceof Error
          ? `No se pudo guardar el ${nombreDocumento}: ${error.message}`
          : `Ocurrio un error al guardar el ${nombreDocumento}.`,
        variant: "destructive",
      })
    }
  }

  return (
    <Card>
      {showTitle && (
        <CardHeader>
          <CardTitle>{venta ? `Editar ${esPresupuesto ? "Presupuesto" : "Venta"}` : `Nueva ${esPresupuesto ? "Presupuesto" : "Venta"}`}</CardTitle>
        </CardHeader>
      )}
      <CardContent className={showTitle ? undefined : "pt-6"}>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {multipleCuit && <div className="space-y-2 rounded-lg border p-4"><Label htmlFor="venta-emisor-fiscal">Facturar con</Label><Select value={emisorFiscalId} disabled={Boolean(venta?.id) || Boolean(ventaMercadoPagoPendienteId)} onValueChange={(value) => { setEmisorFiscalId(value); setNumeroComprobanteEditado(false); idempotencyKeyRef.current = null; }}><SelectTrigger id="venta-emisor-fiscal"><SelectValue placeholder="Seleccionar razón social / CUIT" /></SelectTrigger><SelectContent>{(emisoresQuery.data || []).filter((e) => e.activo).map((e) => <SelectItem key={e.id} value={e.id}>{emisorFiscalLabel(e)} · PV {String(e.punto_venta).padStart(4,"0")}</SelectItem>)}</SelectContent></Select>{emisoresQuery.error && <p role="alert" className="text-sm text-destructive">{emisoresQuery.error.message}</p>}{!emisoresQuery.isLoading && !emisoresQuery.error && !emisorSeleccionado && <p className="text-sm text-muted-foreground">Configurá y seleccioná un emisor fiscal antes de guardar la venta.</p>}</div>}
            
            {/* Datos principales */}
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(10.5rem,0.85fr)_minmax(11rem,1fr)_minmax(10.5rem,0.85fr)_minmax(22rem,2.3fr)]">
              <FormField
                control={form.control}
                name="fecha_venta"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha y Hora</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="tipo_comprobante"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tipo de Comprobante</FormLabel>
                    <Select
                      onValueChange={(value) => {
                        setNumeroComprobanteEditado(false)
                        form.clearErrors("numero_comprobante")
                        if (!venta && !esPresupuesto) {
                          form.setValue("numero_comprobante", "", { shouldDirty: false, shouldValidate: false })
                        }
                        field.onChange(value)
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar tipo" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {TIPOS_COMPROBANTE.filter(tipo => !remitosInicial || !tipo.value.startsWith('nota_')).map((tipo) => (
                          <SelectItem key={tipo.value} value={tipo.value}>
                            {tipo.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="numero_comprobante"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Número de Comprobante</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={
                          permiteNumeracionManual || esPresupuesto || venta
                            ? field.value
                            : numeroPreviewEnCarga
                              ? "..."
                              : numeroPreview.isError
                                ? "No disponible"
                                : numeroPreview.data
                                  ? formatNumeroComprobanteInput(numeroPreview.data)
                                  : "..."
                        }
                        onChange={(event) => {
                          if (!permiteNumeracionManual) return
                          setNumeroComprobanteEditado(true)
                          form.clearErrors("numero_comprobante")
                          field.onChange(formatNumeroComprobanteInput(event.target.value))
                        }}
                        placeholder="0000 - 00000000"
                        inputMode={permiteNumeracionManual ? "numeric" : undefined}
                        readOnly={!permiteNumeracionManual || esPresupuesto || Boolean(venta)}
                        className={permiteNumeracionManual ? "font-mono" : "bg-muted font-mono"}
                      />
                    </FormControl>
                    {!esPresupuesto && !venta && !numeroPreviewEnCarga && numeroPreview.isError && (
                      <p className="text-sm text-destructive">No se pudo consultar la numeración.</p>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="cliente_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cliente</FormLabel>
                    <div className="flex gap-2">
                      <FormControl>
                        <Input
                          value={
                            selectedCliente
                              ? `${selectedCliente.nombre} ${selectedCliente.apellido} - ${selectedCliente.cuit}`
                              : field.value
                                ? form.watch("cliente_nombre")
                                : "Consumidor Final"
                          }
                          readOnly
                          className="uppercase"
                          placeholder="Seleccionar cliente..."
                        />
                      </FormControl>
                      <Dialog open={clienteSearchOpen} onOpenChange={setClienteSearchOpen}>
                        <Button
                          type="button"
                          variant="outline"
                            disabled={Boolean(remitosInicial)}
                            onClick={() => setClienteSearchOpen(true)}
                        >
                          <Search className="h-4 w-4 mr-2" />
                          Buscar
                        </Button>
                        <DialogContent className="max-w-4xl">
                          <DialogHeader>
                            <DialogTitle>Seleccionar Cliente</DialogTitle>
                          </DialogHeader>
                          <div className="space-y-4">
                            <div className="relative">
                              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                              <Input
                                placeholder="Buscar por nombre, apellido o CUIT..."
                                value={clienteSearchTerm}
                                onChange={(e) => setClienteSearchTerm(e.target.value)}
                                className="pl-8"
                              />
                            </div>
                            <div className="max-h-96 overflow-y-auto rounded-md border">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead>Cliente</TableHead>
                                    <TableHead>CUIT</TableHead>
                                    <TableHead>Localidad</TableHead>
                                    <TableHead>Provincia</TableHead>
                                    <TableHead className="w-24 text-right">Accion</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  <TableRow>
                                    <TableCell className="font-medium">Consumidor Final</TableCell>
                                    <TableCell>-</TableCell>
                                    <TableCell>-</TableCell>
                                    <TableCell>-</TableCell>
                                    <TableCell className="text-right">
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                          field.onChange(undefined);
                                          form.setValue("cliente_nombre", "Consumidor Final");
                                          setSelectedCliente(null);
                                          setClienteSearchOpen(false);
                                          setClienteSearchTerm("");
                                        }}
                                      >
                                        Elegir
                                      </Button>
                                    </TableCell>
                                  </TableRow>
                                  {filteredClientes.map((cliente) => (
                                    <TableRow key={cliente.id}>
                                      <TableCell className="font-medium">{mostrarEnMayusculas(cliente.nombre)} {mostrarEnMayusculas(cliente.apellido)}</TableCell>
                                      <TableCell>{cliente.cuit}</TableCell>
                                      <TableCell>{mostrarEnMayusculas(cliente.localidad) || "-"}</TableCell>
                                      <TableCell>{cliente.provincia || "-"}</TableCell>
                                      <TableCell className="text-right">
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() => {
                                            field.onChange(cliente.id);
                                            form.setValue("cliente_nombre", `${cliente.nombre} ${cliente.apellido}`);
                                            setSelectedCliente({
                                              id: cliente.id!,
                                              nombre: cliente.nombre,
                                              apellido: cliente.apellido,
                                              cuit: cliente.cuit
                                            });
                                            setClienteSearchOpen(false);
                                            setClienteSearchTerm("");
                                          }}
                                        >
                                          Elegir
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                  ))}
                              {filteredClientes.length === 0 && clienteSearchTerm && (
                                <TableRow>
                                  <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                                  No se encontraron clientes que coincidan con la búsqueda
                                  </TableCell>
                                </TableRow>
                              )}
                                </TableBody>
                              </Table>
                            </div>
                          </div>
                        </DialogContent>
                      </Dialog>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Selección de Productos */}
            <Card className="bg-muted">
              <CardHeader>
                <CardTitle className="text-lg">Productos de la {esPresupuesto ? "cotizacion" : "venta"}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-md border bg-background p-4">
                  <div className="mb-3 text-sm font-medium">Item de venta</div>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-[minmax(14rem,1fr)_4.25rem_8.5rem_repeat(5,3.5rem)_6.5rem] xl:items-start">
                    <div className="col-span-2 md:col-span-4 xl:col-span-1">
                      <label className="text-sm font-medium">Producto / Descripcion</label>
                      <div className="flex gap-2">
                        <Input
                          value={itemDescripcion}
                          onChange={(e) => {
                            setItemDescripcion(e.target.value)
                            if (selectedProductoId) {
                              variantesRequest.current++
                              setEstadoVariantes("idle")
                              setVariantesProducto([])
                              setSelectedVarianteId("")
                              setSelectedProductoId("")
                              setSelectedProducto(null)
                            }
                          }}
                          placeholder={permiteItemsManuales ? "Buscar producto o ingresar item manual..." : "Buscar producto..."}
                        />
                        <Dialog open={productSearchOpen} onOpenChange={setProductSearchOpen}>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={() => setProductSearchOpen(true)}
                          >
                            <Search className="h-4 w-4" />
                          </Button>
                          <DialogContent className="max-w-4xl">
                            <DialogHeader>
                              <DialogTitle>Seleccionar Producto</DialogTitle>
                            </DialogHeader>
                            <div className="space-y-4">
                              <div className="relative">
                                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                  placeholder="Buscar por codigo o descripcion..."
                                  value={productSearchTerm}
                                  onChange={(e) => setProductSearchTerm(e.target.value)}
                                  className="pl-8"
                                />
                              </div>
                              <div className="max-h-96 overflow-y-auto rounded-md border">
                                <Table>
                                  <TableHeader>
                                    <TableRow>
                                      <TableHead>Codigo</TableHead>
                                      <TableHead>Descripcion</TableHead>
                                      <TableHead className="text-right">Precio final</TableHead>
                                      <TableHead className="text-right">IVA %</TableHead>
                                      <TableHead className="text-right">Stock</TableHead>
                                      <TableHead className="w-24 text-right">Accion</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {filteredProductos.map((producto) => (
                                      <TableRow key={producto.id}>
                                        <TableCell className="font-medium">{producto.cod_producto}</TableCell>
                                        <TableCell>{producto.descripcion}</TableCell>
                                        <TableCell className="text-right">
                                          ${Number(producto.precio_venta).toFixed(2)}
                                        </TableCell>
                                        <TableCell className="text-right">{producto.porcentaje_iva}%</TableCell>
                                        <TableCell className="text-right">{producto.stock}</TableCell>
                                        <TableCell className="text-right">
                                          <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => seleccionarProducto(producto)}
                                          >
                                            Elegir
                                          </Button>
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                    {filteredProductos.length === 0 && productSearchTerm && (
                                      <TableRow>
                                        <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                                          No se encontraron productos que coincidan con la busqueda
                                        </TableCell>
                                      </TableRow>
                                    )}
                                  </TableBody>
                                </Table>
                              </div>
                            </div>
                          </DialogContent>
                        </Dialog>
                      </div>
                      {selectedProducto && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Codigo: {selectedProducto.cod_producto} | Stock: {selectedProducto.stock}
                        </p>
                      )}
                      {selectedProducto && estadoVariantes === "cargando" && <p role="status" className="mt-1 text-xs text-muted-foreground">Consultando talles y colores...</p>}
                      {selectedProducto && estadoVariantes === "error" && <p role="alert" className="mt-1 text-xs text-destructive">Volvé a seleccionar el producto para verificar sus talles y colores.</p>}
                      {variantesProducto.length > 0 && (
                        <div className="mt-2">
                          <label className="text-xs font-medium">Color / talle *</label>
                          <Select value={selectedVarianteId} onValueChange={setSelectedVarianteId}>
                            <SelectTrigger className="mt-1 h-9"><SelectValue placeholder="Elegir variante" /></SelectTrigger>
                            <SelectContent>{variantesProducto.map((variante) => <SelectItem key={variante.id} value={variante.id}>{[variante.color, variante.talle].filter(Boolean).join(" / ")} — Stock: {variante.stock}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="text-sm font-medium">Cant.</label>
                      <Input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={itemCantidad}
                        onChange={(e) => setItemCantidad(Number(e.target.value))}
                      />
                    </div>

                    <div>
                      <label className="text-sm font-medium">Prec. Un. IVA incl.</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={itemPrecioUnitario}
                        onChange={(e) => setItemPrecioUnitario(Number(e.target.value))}
                      />
                    </div>

                    <div>
                      <label className="text-sm font-medium">IVA %</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={itemPorcentajeIva}
                        onChange={(e) => setItemPorcentajeIva(Number(e.target.value))}
                      />
                    </div>

                    {permiteAjustes && (
                      <>
                    <div>
                      <label className="text-sm font-medium">Desc. %</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={itemPorcentajeDescuento}
                        onChange={(e) => setItemPorcentajeDescuento(Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Desc. $</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={itemMontoDescuento}
                        onChange={(e) => setItemMontoDescuento(Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Rec. %</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={itemPorcentajeRecargo}
                        onChange={(e) => setItemPorcentajeRecargo(Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="text-sm font-medium">Rec. $</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={itemMontoRecargo}
                        onChange={(e) => setItemMontoRecargo(Number(e.target.value))}
                      />
                    </div>
                      </>
                    )}
                    <div className="col-span-2 flex items-end md:col-span-1 xl:pt-5">
                      <Button type="button" variant="new" onClick={agregarItemVenta} className="w-full">
                        <Plus className="mr-2 h-4 w-4" />
                        Agregar
                      </Button>
                    </div>
                  </div>
                </div>
                {/* Tabla de items */}
                {ventaItems.length > 0 && (
                  <div className="border rounded-lg bg-background">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Producto</TableHead>
                          <TableHead className="text-right">Cant.</TableHead>
                          <TableHead className="text-right">Precio Unit. IVA incl.</TableHead>
                          <TableHead className="text-right">Desc.</TableHead>
                          <TableHead className="text-right">Rec.</TableHead>
                          {(discriminaIva || remitosInicial) && <TableHead className="text-right">IVA %</TableHead>}
                          {discriminaIva && <TableHead className="text-right">Subtotal neto</TableHead>}
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead className="w-[50px]"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {ventaItems.map((item, index) => {
                          return (
                            <TableRow key={index}>
                              <TableCell>
                                {item.remito_item_id ? <Input aria-label={`Concepto de remito ${index + 1}`} value={item.descripcion_manual || ''} onChange={e => actualizarConceptoRemito(index, { descripcion_manual: e.target.value })} /> : getItemDescripcion(item)}
                              </TableCell>
                              <TableCell className="text-right">{item.remito_item_id ? <Input aria-label={`Cantidad de remito ${index + 1}`} className="ml-auto h-9 w-24 text-right" type="number" min="0.001" step="0.001" value={item.cantidad} onChange={e => actualizarConceptoRemito(index, { cantidad: Number(e.target.value) })} /> : item.cantidad}</TableCell>
                              <TableCell className="text-right">{item.remito_item_id ? <Input aria-label={`Precio con IVA de remito ${index + 1}`} className="ml-auto h-9 w-32 text-right" type="number" min="0.0001" step="0.0001" value={item.precio_unitario} onChange={e => actualizarConceptoRemito(index, { precio_unitario: Number(e.target.value) })} /> : `$${item.precio_unitario.toFixed(2)}`}</TableCell>
                              <TableCell className="text-right">${Number(item.monto_descuento || 0).toFixed(2)}</TableCell>
                              <TableCell className="text-right">${Number(item.monto_recargo || 0).toFixed(2)}</TableCell>
                              {(discriminaIva || remitosInicial) && <TableCell className="text-right">{item.remito_item_id ? <Input aria-label={`IVA de remito ${index + 1}`} className="ml-auto h-9 w-24 text-right" type="number" min="0" max="100" step="0.01" value={item.porcentaje_iva} onChange={e => actualizarConceptoRemito(index, { porcentaje_iva: Number(e.target.value) })} /> : `${item.porcentaje_iva}%`}</TableCell>}
                              {discriminaIva && <TableCell className="text-right">${item.subtotal.toFixed(2)}</TableCell>}
                              <TableCell className="text-right font-semibold">${item.total.toFixed(2)}</TableCell>
                              <TableCell>
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  onClick={() => eliminarProducto(index)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
                
                {/* Totales */}
                <div className={`grid gap-4 pt-4 ${discriminaIva ? "grid-cols-3" : "grid-cols-1"}`}>
                  {discriminaIva && (
                    <div>
                      <label className="text-sm font-medium">Subtotal neto</label>
                      <Input
                        type="number"
                        value={form.watch("subtotal").toFixed(2)}
                        disabled
                        className="bg-muted"
                      />
                    </div>
                  )}

                  {discriminaIva && (
                    <div>
                      <label className="text-sm font-medium">IVA</label>
                      <Input
                        type="number"
                        value={form.watch("total_iva").toFixed(2)}
                        disabled
                        className="bg-muted"
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-sm font-medium">Total</label>
                    <Input
                      type="number"
                      value={form.watch("total").toFixed(2)}
                      disabled
                      className="bg-muted font-semibold text-lg"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Observaciones */}
            <FormField
              control={form.control}
              name="observaciones"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observaciones</FormLabel>
                  <FormControl>
                    <Textarea {...field} rows={3} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {operacionPendienteVenta && (
              <Card className="border-amber-300 bg-amber-50">
                <CardContent className="flex flex-col gap-3 pt-6 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="font-semibold text-amber-900">Cobro Mercado Pago pendiente</p>
                    <p className="text-sm text-amber-800">Importe: ${Number(operacionPendienteVenta.importe).toFixed(2)}. Todavia no fue registrado como pago de la venta.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" onClick={mostrarCobroPendiente}>Volver a mostrar QR</Button>
                    <Button type="button" variant="destructive" disabled={mercadoPagoWorking} onClick={() => setCancelarMercadoPagoTarget("pendiente")}>Cancelar cobro</Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Botones de acción */}
            <div className="flex gap-4 justify-end">
              <Button type="button" variant="cancel" onClick={onCancel || onSuccess}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="success"
                disabled={!esPresupuesto && !venta && numeroPreviewEnCarga}
                onClick={abrirFinalizacion}
              >
                {!esPresupuesto && !venta && numeroPreviewEnCarga
                  ? "Generando número..."
                  : venta
                    ? `Actualizar ${esPresupuesto ? "Presupuesto" : "Venta"}`
                    : esPresupuesto
                      ? "Guardar Presupuesto"
                      : "Registrar Venta"}
              </Button>
            </div>

            <Dialog open={finalizarDialogOpen} onOpenChange={setFinalizarDialogOpen}>
              <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>{venta ? `Finalizar actualizacion de ${nombreDocumento}` : `Finalizar ${nombreDocumento}`}</DialogTitle>
                </DialogHeader>

                <div className="space-y-6">
                  {permiteAjustes && (
                  <div className="rounded-md border bg-background p-4">
                    <div className="mb-3 text-sm font-medium">Descuentos y recargos sobre el total</div>
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                      <FormField
                        control={form.control}
                        name="porcentaje_descuento"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Desc. % total</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                {...field}
                                onChange={(e) => field.onChange(Number(e.target.value))}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="monto_descuento"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Desc. $ total</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                {...field}
                                onChange={(e) => field.onChange(Number(e.target.value))}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="porcentaje_recargo"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Rec. % total</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                {...field}
                                onChange={(e) => field.onChange(Number(e.target.value))}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="monto_recargo"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Rec. $ total</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                {...field}
                                onChange={(e) => field.onChange(Number(e.target.value))}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                  )}

                  <PagosVentaManager
                    totalVenta={form.watch("total")}
                    clienteId={form.watch("cliente_id")}
                    pagos={pagosVenta}
                    onChange={setPagosVenta}
                    mercadoPagoHabilitado={mercadoPagoHabilitado}
                    mercadoPagoCajas={mercadoPagoCajas}
                    mercadoPagoCajaId={mercadoPagoCajaId}
                    onMercadoPagoCajaChange={setMercadoPagoCajaId}
                  />
                </div>

                <DialogFooter className="gap-2">
                  <Button type="button" variant="cancel" onClick={() => setFinalizarDialogOpen(false)}>
                    Volver
                  </Button>
                  <Button type="button" variant="success" disabled={mercadoPagoWorking || isCreating || isUpdating} onClick={form.handleSubmit(onSubmit)}>
                    {mercadoPagoWorking ? "Generando QR..." : venta ? "Confirmar actualizacion" : esPresupuesto ? "Guardar presupuesto" : "Confirmar venta"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Dialog open={Boolean(qrCobro)} onOpenChange={(open) => { if (!open) cerrarCobroQr() }}>
              <DialogContent className="max-w-md text-center">
                <DialogHeader>
                  <DialogTitle className="flex items-center justify-center gap-2"><QrCode className="h-5 w-5" />Cobro con Mercado Pago</DialogTitle>
                </DialogHeader>
                {qrCobro && <div className="space-y-4"><p>{pagoQrAprobado ? "El pago fue confirmado correctamente." : "La venta fue registrada. El cliente debe escanear el QR fijo de la caja para pagar."}</p><img className="mx-auto w-full max-w-[360px]" src={qrCobro.image} alt="QR de cobro Mercado Pago"/><p className="text-2xl font-bold">${qrCobro.importe.toFixed(2)}</p><div className={`rounded-md p-3 font-semibold ${pagoQrAprobado ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>{pagoQrAprobado ? "Pago confirmado" : "Esperando confirmacion de Mercado Pago..."}</div></div>}
                <DialogFooter className="flex-col gap-2 sm:flex-col">{pagoQrAprobado ? <Button className="w-full" type="button" onClick={cerrarCobroQr}>Finalizar venta</Button> : <><Button className="w-full" variant="outline" type="button" onClick={cerrarCobroQr}>Cerrar y dejar pago pendiente</Button><Button className="w-full" variant="destructive" type="button" disabled={mercadoPagoWorking} onClick={() => setCancelarMercadoPagoTarget("qr")}>Cancelar cobro</Button></>}</DialogFooter>
              </DialogContent>
            </Dialog>
            <AlertDialog open={cancelarMercadoPagoTarget !== null} onOpenChange={(open) => { if (!open) setCancelarMercadoPagoTarget(null) }}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Cancelar cobro de Mercado Pago</AlertDialogTitle>
                  <AlertDialogDescription>
                    Se cancelará el cobro pendiente. La venta permanecerá registrada sin ese pago.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={mercadoPagoWorking}>Volver</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={mercadoPagoWorking}
                    onClick={(event) => {
                      event.preventDefault()
                      void confirmarCancelacionMercadoPago()
                    }}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {mercadoPagoWorking ? "Cancelando..." : "Sí, cancelar cobro"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}

export default VentaForm
