export type ModuloSistema =
  | "remitos"
  | "caja"
  | "clientes"
  | "proveedores"
  | "compras"
  | "productos"
  | "ventas"
  | "presupuestos"
  | "cuenta_corriente"
  | "cheques"
  | "bancos"
  | "tarjetas"
  | "afip"
  | "seguridad"
  | "listados"
  | "pedidos_online"
  | "mercado_pago"
  | "whatsapp"
  | "gastos_egresos"
  | "extintores"
  | "campo"
  | "apicola"
  | "distribucion"
  | "restaurante"
  | "taller"
  | "transporte"
  | "utilidades";

export type FuncionSistema =
  | "multiples_cuit"
  | "venta_items_manuales"
  | "ingreso_manual_numero_comprobante"
  | "descuentos_recargos"
  | "facturacion_afip"
  | "impresion_comprobantes"
  | "impresion_etiquetas_productos"
  | "imagenes_productos"
  | "publicacion_tienda_online"
  | "descripcion_enriquecida_productos"
  | "talles_colores_productos"
  | "exportacion_pdf"
  | "whatsapp_envio_automatico_comprobantes";

export type FormatoComprobante = "a4" | "58mm";

export type ComercioParametrizacion = {
  modulos: Record<ModuloSistema, boolean>;
  funciones: Record<FuncionSistema, boolean>;
  inicio: {
    habilitado: boolean;
    tarjetas: {
      ventas_hoy: boolean;
      caja_actual: boolean;
      stock_critico: boolean;
      cuenta_corriente: boolean;
      cheques_proximos: boolean;
    };
  };
  impresion: {
    formato_comprobante: FormatoComprobante;
  };
};

export const MODULOS_SISTEMA: Array<{ key: ModuloSistema; label: string; description: string }> = [
  { key: "remitos", label: "Remitos E/S", description: "Remitos de entrada y salida con conceptos pendientes y conversión a ventas." },
  { key: "transporte", label: "Vortex Transporte", description: "Auxilio mecánico, transporte de maquinaria, kilómetros, gastos y mantenimiento integrados con Gestión." },
  { key: "utilidades", label: "Utilidades", description: "Billetes del Banco Nación y consultas BCRA: divisas, Central de Deudores y cheques." },
  { key: "caja", label: "Caja diaria", description: "Apertura, movimientos y cierre de caja." },
  { key: "clientes", label: "Clientes", description: "Alta, edicion y consulta de clientes." },
  { key: "proveedores", label: "Proveedores", description: "Gestion de proveedores." },
  { key: "compras", label: "Compras y reposicion", description: "Ordenes de compra, recepcion de mercaderia y actualizacion de costos." },
  { key: "productos", label: "Productos", description: "Catalogo, stock, marcas, rubros y subrubros." },
  { key: "ventas", label: "Ventas", description: "Registro y consulta de ventas." },
  { key: "presupuestos", label: "Presupuestos", description: "Emision de presupuestos y conversion a ventas." },
  { key: "cuenta_corriente", label: "Cuenta corriente", description: "Movimientos e informes de cuenta corriente." },
  { key: "cheques", label: "Cartera de cheques", description: "Carga y seguimiento de cheques." },
  { key: "bancos", label: "Bancos", description: "Cuentas bancarias para pagos y transferencias." },
  { key: "tarjetas", label: "Tarjetas", description: "Tarjetas y planes de cuotas." },
  { key: "afip", label: "ARCA", description: "Configuracion fiscal y certificados." },
  { key: "seguridad", label: "Seguridad", description: "Cambio de contrasena del comercio." },
  { key: "listados", label: "Listados", description: "Reportes imprimibles y exportables." },
  { key: "pedidos_online", label: "Pedidos online", description: "Gestion de pedidos recibidos desde la tienda online." },
  { key: "mercado_pago", label: "Mercado Pago", description: "Checkout online, cobros QR y conciliacion por comercio." },
  { key: "whatsapp", label: "WhatsApp API", description: "Envio oficial de comprobantes mediante WhatsApp Business." },
  { key: "gastos_egresos", label: "Gastos y egresos", description: "Registro de gastos, pagos y obligaciones del comercio." },
  { key: "extintores", label: "Extintores", description: "Asignacion y seguimiento de extintores por cliente." },
  { key: "campo", label: "Vortex Campo", description: "Consulta de establecimientos y lotes del comercio." },
  { key: "apicola", label: "Vortex Apícola", description: "Campañas, apiarios, colmenas, cuaderno de visitas, sanidad, existencias y agenda." },
  { key: "distribucion", label: "Vortex Distribución", description: "Pedidos, preparación, reparto, entregas parciales, devoluciones y rendición." },
  { key: "restaurante", label: "Vortex Restaurante / Delivery", description: "Mesas, pedidos, comandas, cocina, entregas, cobros y cierre." },
  { key: "taller", label: "Vortex Taller", description: "Vehículos, órdenes, repuestos, mano de obra, turnos e historial integrados con presupuestos y ventas." },
];

export const FUNCIONES_SISTEMA: Array<{ key: FuncionSistema; label: string; description: string }> = [
  { key: "multiples_cuit", label: "Múltiples CUIT", description: "Permite facturar con distintos emisores fiscales del mismo comercio. Las cuentas corrientes permanecen unificadas." },
  { key: "venta_items_manuales", label: "Items manuales en ventas", description: "Permite agregar conceptos sin producto asociado." },
  { key: "ingreso_manual_numero_comprobante", label: "Numeración manual de comprobantes", description: "Permite editar el número automático respetando el formato 0000 - 00000000." },
  { key: "descuentos_recargos", label: "Descuentos y recargos", description: "Habilita ajustes por item y sobre el total de la venta." },
  { key: "facturacion_afip", label: "Facturacion ARCA", description: "Permite solicitar CAE y operar con comprobantes fiscales." },
  { key: "impresion_comprobantes", label: "Impresion de comprobantes", description: "Permite imprimir comprobantes desde ventas." },
  { key: "impresion_etiquetas_productos", label: "Impresion de etiquetas de productos", description: "Permite generar etiquetas A4 con codigo de barras desde productos." },
  { key: "imagenes_productos", label: "Imagenes de productos", description: "Permite cargar hasta cinco imagenes por producto." },
  { key: "publicacion_tienda_online", label: "Publicacion en tienda online", description: "Permite indicar si un producto se muestra en la tienda online." },
  { key: "descripcion_enriquecida_productos", label: "Descripcion enriquecida de productos", description: "Permite editar la descripcion publica con formato para la tienda online." },
  { key: "talles_colores_productos", label: "Talles y colores de productos", description: "Permite asignar talles y colores al producto y publicarlos en la tienda online." },
  { key: "exportacion_pdf", label: "Exportacion PDF", description: "Permite generar PDFs de comprobantes y listados." },
  { key: "whatsapp_envio_automatico_comprobantes", label: "Envio automatico de comprobantes por WhatsApp", description: "Envia el comprobante al guardar una venta si el cliente tiene telefono registrado." },
];

export const DEFAULT_PARAMETRIZACION: ComercioParametrizacion = {
  modulos: {
    ...MODULOS_SISTEMA.reduce(
      (acc, modulo) => ({ ...acc, [modulo.key]: true }),
      {} as Record<ModuloSistema, boolean>,
    ),
    pedidos_online: false,
    remitos: false,
    compras: false,
    mercado_pago: true,
    whatsapp: false,
    extintores: false,
    campo: false,
    apicola: false,
    distribucion: false,
    taller: false,
    transporte: false,
    restaurante: false,
    utilidades: false,
  },
  funciones: {
    ...FUNCIONES_SISTEMA.reduce(
      (acc, funcion) => ({ ...acc, [funcion.key]: true }),
      {} as Record<FuncionSistema, boolean>,
    ),
    ingreso_manual_numero_comprobante: false,
    multiples_cuit: false,
    publicacion_tienda_online: false,
    descripcion_enriquecida_productos: false,
    talles_colores_productos: false,
    whatsapp_envio_automatico_comprobantes: false,
  },
  impresion: {
    formato_comprobante: "a4",
  },
  inicio: {
    // Se mantiene apagado para no cambiar el ingreso de comercios existentes.
    habilitado: false,
    tarjetas: {
      ventas_hoy: true,
      caja_actual: true,
      stock_critico: true,
      cuenta_corriente: true,
      cheques_proximos: true,
    },
  },
};

export function normalizeParametrizacion(value?: Partial<ComercioParametrizacion> | null): ComercioParametrizacion {
  return {
    modulos: {
      ...DEFAULT_PARAMETRIZACION.modulos,
      ...(value?.modulos || {}),
    },
    funciones: {
      ...DEFAULT_PARAMETRIZACION.funciones,
      ...(value?.funciones || {}),
    },
    inicio: {
      habilitado: value?.inicio?.habilitado === true,
      tarjetas: {
        ...DEFAULT_PARAMETRIZACION.inicio.tarjetas,
        ...(value?.inicio?.tarjetas || {}),
      },
    },
    impresion: {
      formato_comprobante: value?.impresion?.formato_comprobante === "58mm" ? "58mm" : "a4",
    },
  };
}
