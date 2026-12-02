import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type { RemitosVentaVinculo } from '@/types/remitos';
import { PagoVenta, Venta, VentaItem } from "@/types/venta";
import { useToast } from "@/hooks/use-toast";
import { useComercio } from "@/hooks/useComercio";
import { useAfipConfig } from "@/hooks/useAfipConfig";
import { rpcEmisorFiscal } from "@/hooks/useEmisoresFiscales";
import { isLegacyDeletedClient, isLegacyDeletedClientName } from "@/utils/legacyVisibility";

type VentaNueva = Omit<Venta, "id" | "created_at" | "updated_at">;
type VentaItemNuevo = Omit<VentaItem, "id" | "venta_id" | "created_at" | "updated_at">;
type PagoVentaNuevo = Omit<PagoVenta, "id" | "venta_id" | "created_at" | "updated_at">;

type CrearVentaPayload = {
  venta: VentaNueva;
  items: VentaItemNuevo[];
  pagos?: PagoVentaNuevo[];
  idempotencyKey: string;
  mercadoPago?: boolean;
  numeroManual?: string;
  origenRemitos?: RemitosVentaVinculo[];
};

const getRpcErrorMessage = (error: unknown) => {
  const message = error instanceof Error
    ? error.message
    : error && typeof error === "object" && "message" in error
      ? String(error.message)
      : String(error);

  if (message.includes("ventas_numeracion_no_disponible")) {
    return "No se pudo asignar un número de comprobante. Intente nuevamente.";
  }
  if (message.includes("ventas_numero_manual_no_habilitado")) {
    return "La numeración manual no está habilitada para este comercio.";
  }
  if (message.includes("ventas_numero_manual_invalido")) {
    return "El número manual debe respetar el formato 0000 - 00000000.";
  }
  if (message.includes("ventas_numero_manual_duplicado") || message.includes("ventas_numeracion_canonica_unica")) {
    return "El número de comprobante ingresado ya existe para este tipo de comprobante.";
  }
  if (message.includes("ventas_idempotency_conflicto")) {
    return "Este intento de venta ya fue procesado con datos diferentes. Inicie una venta nueva.";
  }
  if (message.includes("Stock insuficiente")) {
    return "Stock insuficiente para el producto seleccionado.";
  }
  if (message.includes("ventas_stock_variantes_desajustado")) {
    return "El stock por talle/color no coincide con el stock de Gestión. Revisá la distribución por variantes antes de vender; el stock total no fue modificado.";
  }
  if (message.includes("ventas_variante_requerida")) {
    return "Seleccioná el talle y color del producto antes de guardar la venta.";
  }
  if (message.includes("ventas_variante_no_disponible")) {
    return "El talle/color seleccionado no pertenece al producto o comercio de la venta.";
  }
  if (message.includes("venta_items_stock_coherente") || message.includes("ventas_item_invalido")) {
    return "Revise los ítems: los conceptos manuales no afectan stock y los productos requieren cantidades enteras.";
  }
  if (message.includes("ventas_detalle_requerido")) {
    return "La venta debe tener al menos un ítem y un medio de pago.";
  }
  if (message.includes("actualizar_venta_transaccional") && message.includes("schema cache")) {
    return "La actualización segura de ventas todavía no está disponible en el servidor. La venta conserva sus datos.";
  }
  if (message.includes("ventas_pago_") || message.includes("ventas_pagos_no_coinciden")) {
    return "Los pagos informados no son válidos o no coinciden con el total calculado.";
  }
  if (
    message.includes("ventas_no_disponible") ||
    message.includes("ventas_auth_requerida") ||
    message.includes("ventas_cliente_no_disponible") ||
    message.includes("ventas_producto_no_disponible")
  ) {
    return "No tiene permisos para registrar esta venta o para usar los datos seleccionados.";
  }

  return message || "No se pudo registrar la venta.";
};

const assertVentaSinCAE = async (ventaId: string, comercioId: string) => {
  const { data, error } = await supabase
    .from("ventas")
    .select("cae")
    .eq("id", ventaId)
    .eq("comercio_id", comercioId)
    .single();

  if (error) throw error;

  if (data.cae?.trim()) {
    throw new Error("La venta tiene CAE y no puede editarse ni eliminarse");
  }
};

export const useVentas = ({ ventaId }: { ventaId?: string } = {}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { comercio } = useComercio();
  const comercioId = comercio?.id;
  const afipConfig = useAfipConfig(null);

  const {
    data: ventas = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["ventas", comercioId, ventaId ?? "todas"],
    staleTime: 15_000,
    enabled: Boolean(comercioId),
    queryFn: async () => {
      let query = supabase
        .from("ventas")
        .select(`
          *,
          cliente:clientes(nombre, apellido, cuit, calle, numero, codigo_postal, localidad, provincia, telefono, situacion_afip, tipo_persona),
          banco:bancos(nombre_banco, numero_cuenta),
          tarjeta:tarjetas_credito(nombre),
          venta_items(
            *,
            producto:productos(cod_producto, descripcion, precio_venta, porcentaje_iva),
            variante:producto_variantes(color:producto_colores(nombre), talle:producto_talles(nombre))
          ),
          pagos_venta(
            *,
            banco:bancos(nombre_banco),
            tarjeta:tarjetas_credito(nombre),
            cheque:cheques(numero_cheque, monto, banco_emisor)
          )
        `)
        .eq("comercio_id", comercioId!)
        .order("fecha_venta", { ascending: false })
        .order("created_at", { ascending: false });
      if (ventaId) query = query.eq("id", ventaId);
      const { data, error } = await query;

      if (error) throw error;
      return (data as unknown as Venta[]).filter((venta) =>
        !isLegacyDeletedClient(venta.cliente) && !isLegacyDeletedClientName(venta.cliente_nombre)
      );
    },
  });

  const createVentaMutation = useMutation({
    mutationFn: async ({ venta, items, pagos = [], idempotencyKey, mercadoPago = false, numeroManual, origenRemitos }: CrearVentaPayload) => {
      // Mercado Pago conserva su alta previa: la venta se crea antes de solicitar
      // el QR y ese flujo no forma parte de la RPC transaccional normal.
      if (mercadoPago && !origenRemitos) {
        const { data: ventaData, error: ventaError } = await supabase
          .from("ventas")
          .insert([venta])
          .select()
          .single();

        if (ventaError) throw ventaError;

        if (items.length > 0) {
          const { error: itemsError } = await supabase
            .from("venta_items")
            .insert(items.map((item) => ({ ...item, afecta_stock: Boolean(item.producto_id), venta_id: ventaData.id })));

          if (itemsError) throw itemsError;
        }

        if (pagos.length > 0) {
          const { error: pagosError } = await supabase
            .from("pagos_venta")
            .insert(pagos.map((pago) => ({ ...pago, venta_id: ventaData.id })));

          if (pagosError) throw pagosError;

          const pagosCuentaCorriente = pagos.filter((pago) => pago.tipo_pago === "cta_cte");
          if (pagosCuentaCorriente.length > 0 && venta.cliente_id) {
            const { error: cuentaError } = await supabase
              .from("cuenta_corriente")
              .insert(pagosCuentaCorriente.map((pago) => ({
                cliente_id: venta.cliente_id,
                tipo_movimiento: "debito",
                monto: pago.monto,
                concepto: "pago_cuenta_corriente",
                venta_id: ventaData.id,
                fecha_movimiento: venta.fecha_venta,
              })));

            if (cuentaError) throw cuentaError;
          }
        }

        return ventaData;
      }

      if (!comercio?.id) throw new Error("Seleccione un comercio antes de registrar la venta.");
      const puntoVentaConfigurado = venta.emisor_fiscal_id ? venta.punto_venta : afipConfig.data?.punto_venta;
      const puntoVenta =
        typeof puntoVentaConfigurado === "number" && Number.isInteger(puntoVentaConfigurado) && puntoVentaConfigurado > 0
          ? puntoVentaConfigurado
          : 1;

      const pagosCuentaCorriente = pagos.filter((pago) => pago.tipo_pago === "cta_cte");
      const esCuentaCorriente = pagosCuentaCorriente.length > 0;
      if (esCuentaCorriente && pagosCuentaCorriente.length !== pagos.length) {
        throw new Error("La cuenta corriente no puede combinarse con otros medios de pago.");
      }

      const rpcItems: Json = items.map((item) => {
        const productoId = item.producto_id || undefined;
        const descripcionManual = item.descripcion_manual?.trim();

        if (!productoId && !descripcionManual) {
          throw new Error("Cada ítem manual debe incluir una descripción.");
        }

        return {
          ...(productoId ? { producto_id: productoId } : { descripcion_manual: descripcionManual }),
          ...(productoId && item.producto_variante_id ? { producto_variante_id: item.producto_variante_id } : {}),
          ...(item.codigo_manual?.trim() ? { codigo_manual: item.codigo_manual.trim() } : {}),
          cantidad: Number(item.cantidad),
          precio_unitario: Number(item.precio_unitario),
          porcentaje_iva: Number(item.porcentaje_iva),
          porcentaje_descuento: Number(item.porcentaje_descuento || 0),
          monto_descuento: Number(item.monto_descuento || 0),
          porcentaje_recargo: Number(item.porcentaje_recargo || 0),
          monto_recargo: Number(item.monto_recargo || 0),
          afecta_stock: Boolean(productoId),
        };
      });

      const rpcPagos: Json = esCuentaCorriente
        ? []
        : pagos.map((pago) => ({
            tipo_pago: pago.tipo_pago,
            monto: Number(pago.monto),
            ...(pago.banco_id ? { banco_id: pago.banco_id } : {}),
            ...(pago.tarjeta_id ? { tarjeta_id: pago.tarjeta_id } : {}),
            ...(pago.cuotas ? { cuotas: Number(pago.cuotas) } : {}),
            ...(pago.recargo_cuotas ? { recargo_cuotas: Number(pago.recargo_cuotas) } : {}),
            ...(pago.cheque_id ? { cheque_id: pago.cheque_id } : {}),
          }));

      const rpcArgs = {
        p_comercio_id: comercio.id,
        p_tipo_comprobante: venta.tipo_comprobante,
        p_punto_venta: puntoVenta,
        p_cliente_id: venta.cliente_id || null,
        p_cliente_nombre: venta.cliente_nombre,
        p_moneda: "ARS",
        p_modalidad: esCuentaCorriente ? "cta_cte" : "contado",
        p_items: rpcItems,
        p_pagos: rpcPagos,
        p_idempotency_key: idempotencyKey,
        p_fecha_venta: venta.fecha_venta,
        p_observaciones: venta.observaciones || null,
        p_porcentaje_descuento: Number(venta.porcentaje_descuento || 0),
        p_monto_descuento: Number(venta.monto_descuento || 0),
        p_porcentaje_recargo: Number(venta.porcentaje_recargo || 0),
        p_monto_recargo: Number(venta.monto_recargo || 0),
      };
      const { data: ventaData, error: ventaError } = origenRemitos
        ? await rpcEmisorFiscal<Venta>('registrar_venta_desde_remitos', {
            p_comercio_id: comercio.id,
            p_venta: { ...rpcArgs, p_emisor_fiscal_id: venta.emisor_fiscal_id || null, p_numero_comprobante: numeroManual || null },
            p_origen: origenRemitos,
          })
        : venta.emisor_fiscal_id
        ? await rpcEmisorFiscal<Venta>("registrar_venta_emisor_transaccional", { ...rpcArgs, p_emisor_fiscal_id: venta.emisor_fiscal_id, p_numero_comprobante: numeroManual || null })
        : numeroManual
        ? await supabase.rpc("registrar_venta_manual_transaccional", {
            ...rpcArgs,
            p_numero_comprobante: numeroManual,
          })
        : await supabase.rpc("registrar_venta_transaccional", rpcArgs);

      if (ventaError) {
        if (origenRemitos && ventaError.message.includes('Could not find the function')) throw new Error('Falta aplicar la migración de Nueva venta desde remitos en esta base de datos. No se registró la venta.');
        throw new Error(getRpcErrorMessage(ventaError));
      }
      if (!ventaData) throw new Error("La venta no devolvió una confirmación.");

      return ventaData;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ventas"] });
      queryClient.invalidateQueries({ queryKey: ["caja-diaria-ventas"] });
      queryClient.invalidateQueries({ queryKey: ["cajas-diarias"] });
      queryClient.invalidateQueries({ queryKey: ["productos"] });
      queryClient.invalidateQueries({ queryKey: ["productos-report"] });
      queryClient.invalidateQueries({ queryKey: ['remitos-es'] });
      queryClient.invalidateQueries({ queryKey: ['cuenta-corriente'] });
      toast({
        title: "Éxito",
        description: "Venta registrada correctamente",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: `Error al registrar venta: ${getRpcErrorMessage(error)}`,
        variant: "destructive",
      });
    },
  });

  const updateVentaMutation = useMutation({
    mutationFn: async ({ 
      ventaId, 
      venta, 
      items,
      pagos = []
    }: { 
      ventaId: string; 
      venta: Omit<Venta, "id" | "created_at" | "updated_at">; 
      items: Omit<VentaItem, "id" | "venta_id" | "created_at" | "updated_at">[]; 
      pagos?: PagoVentaNuevo[]
    }) => {
      if (!comercioId) throw new Error("Seleccione un comercio antes de modificar la venta.");
      if (!items.length || !pagos.length) throw new Error("La venta debe tener al menos un ítem y un medio de pago.");

      // Una única RPC: PostgreSQL revierte cabecera, detalle, stock y pagos
      // juntos si falla cualquiera de los pasos. No usar escrituras separadas.
      const { data, error } = await supabase.rpc("actualizar_venta_transaccional", {
        p_comercio_id: comercioId,
        p_venta_id: ventaId,
        p_venta: venta as unknown as Json,
        p_items: items.map(item => ({ ...item, afecta_stock: Boolean(item.producto_id) })) as Json,
        p_pagos: pagos as unknown as Json,
      });
      if (error) throw new Error(getRpcErrorMessage(error));
      if (!data) throw new Error("La actualización no devolvió una confirmación.");
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ventas"] });
      queryClient.invalidateQueries({ queryKey: ["caja-diaria-ventas"] });
      queryClient.invalidateQueries({ queryKey: ["cajas-diarias"] });
      queryClient.invalidateQueries({ queryKey: ["productos"] });
      queryClient.invalidateQueries({ queryKey: ["productos-report"] });
      queryClient.invalidateQueries({ queryKey: ["cuenta-corriente"] });
      toast({
        title: "Éxito",
        description: "Venta actualizada correctamente",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Error al actualizar venta: ${getRpcErrorMessage(error)}`,
        variant: "destructive",
      });
    },
  });

  const deleteVentaMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!comercioId) throw new Error("Seleccione un comercio antes de eliminar la venta.");
      await assertVentaSinCAE(id, comercioId);

      // First delete related cuenta corriente movements
      const { error: cuentaError } = await supabase
        .from("cuenta_corriente")
        .delete()
        .eq("venta_id", id)
        .eq("comercio_id", comercioId);
      
      if (cuentaError) throw cuentaError;

      // Delete related cash movements so the sale does not become a manual movement
      const { error: cajaError } = await supabase
        .from("caja_movimientos")
        .delete()
        .eq("venta_id", id);

      if (cajaError) throw cajaError;

      // Las operaciones QR pertenecen a la venta. Deben eliminarse antes porque
      // su restriccion exige conservar una venta o un pedido asociado.
      const { error: mercadoPagoError } = await supabase
        .from("mercadopago_operaciones")
        .delete()
        .eq("venta_id", id);

      if (mercadoPagoError) throw mercadoPagoError;

      // Then delete the sale
      const { error } = await supabase.from("ventas").delete().eq("id", id).eq("comercio_id", comercioId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ventas"] });
      queryClient.invalidateQueries({ queryKey: ["caja-diaria-ventas"] });
      queryClient.invalidateQueries({ queryKey: ["cajas-diarias"] });
      queryClient.invalidateQueries({ queryKey: ["productos"] });
      queryClient.invalidateQueries({ queryKey: ["productos-report"] });
      queryClient.invalidateQueries({ queryKey: ["cuenta-corriente"] });
      queryClient.invalidateQueries({ queryKey: ["presupuestos"] });
      toast({
        title: "Éxito",
        description: "Venta eliminada correctamente",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: `Error al eliminar venta: ${error.message}`,
        variant: "destructive",
      });
    },
  });

  return {
    ventas,
    isLoading,
    error,
    createVenta: createVentaMutation.mutate,
    createVentaAsync: createVentaMutation.mutateAsync,
    updateVenta: updateVentaMutation.mutateAsync,
    deleteVenta: deleteVentaMutation.mutate,
    isCreating: createVentaMutation.isPending,
    isUpdating: updateVentaMutation.isPending,
    isDeleting: deleteVentaMutation.isPending,
  };
};

export const useObtenerCAE = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (solicitud: string | { ventaId: string; periodoAsociado: { desde: string; hasta: string } }) => {
      const { ventaId, ...asociacion } = typeof solicitud === 'string' ? { ventaId: solicitud } : solicitud;
      console.log('Solicitando CAE para venta:', ventaId);
      
      const { data, error } = await supabase.functions.invoke('obtener-cae-afip', {
        body: { ventaId, ...asociacion },
      });

      if (error) {
        console.error('Error al invocar función:', error);
        let errorMessage = error.message || 'Error al obtener CAE';
        const context: unknown = error.context;

        if (context instanceof Response) {
          try {
            const errorBody = await context.json();
            errorMessage = errorBody?.error || errorMessage;
          } catch (parseError) {
            console.error("No se pudo leer el detalle del error CAE:", parseError);
          }
        }

        throw new Error(errorMessage);
      }

      if (!data.success) {
        console.error('Error en respuesta:', data.error);
        throw new Error(data.error || 'Error al obtener CAE');
      }

      console.log('CAE obtenido exitosamente:', data);
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['ventas'] });
      toast({
        title: "CAE obtenido",
        description: data.numero_comprobante
          ? `${data.mensaje || "CAE obtenido"} - Comprobante ${data.numero_comprobante}`
          : data.mensaje || `CAE: ${data.cae}`,
      });
    },
    onError: (error: Error) => {
      console.error('Error en mutación:', error);
      // La reserva fiscal puede haber conciliado numeros antes de un rechazo.
      queryClient.invalidateQueries({ queryKey: ['ventas'] });
      toast({
        title: "Error al obtener CAE",
        description: error.message || "No se pudo obtener el CAE. Revise la configuracion ARCA y vuelva a intentar.",
        variant: "destructive",
      });
    },
  });
};
