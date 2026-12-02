import { mostrarEnMayusculas } from "@/utils/textoPresentacion";
import { format } from "date-fns";
import { AfipConfig } from "@/types/afip";
import { Comercio } from "@/types/comercio";
import { discriminaIvaEnComprobante, getTotalRecargoPagos, getVentaItemCodigo, getVentaItemDescripcion, getVentaTipoPagoLabel, getVentaTotalFinal, Venta } from "@/types/venta";
import { FormatoComprobante } from "@/config/parametrizacion";
import type { TallerOrden } from "@/types/taller";
import { ESTADOS_TALLER } from "@/types/taller";
import { datosFiscalesVenta } from "@/utils/emisorFiscal";
import { identidadComercioHtml, telefonoComercioHtml } from "@/utils/comercioEncabezado";
import { LEYENDA_SISTEMA } from "@/config/marcaSistema";

export type TipoDocumentoImpresion = "venta" | "presupuesto" | "orden_taller" | "remito";
export type DatosOrdenImpresion = { orden: TallerOrden; responsable: string };

interface FacturaPrintOptions {
  venta: Venta;
  comercio?: Comercio | null;
  afipConfig?: AfipConfig | null;
  qrDataUrl?: string;
  documentType?: TipoDocumentoImpresion;
  ordenTaller?: DatosOrdenImpresion;
  formato?: FormatoComprobante;
}

interface FacturaHtmlOptions {
  autoPrint?: boolean;
}

const CODIGOS_COMPROBANTE: Record<string, string> = {
  factura_a: "001",
  factura_b: "006",
  factura_c: "011",
  nota_credito_a: "003",
  nota_credito_b: "008",
  nota_credito_c: "013",
  nota_debito_a: "002",
  nota_debito_b: "007",
  nota_debito_c: "012",
  recibo_a: "004",
  recibo_b: "009",
  recibo_c: "015",
  recibo_x: "000",
  ticket_fiscal: "083",
  factura_exportacion: "019",
};

const MONEDA_FORMATTER = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const escapeHtml = (value?: string | number | null) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const formatMoney = (value?: number | null) => MONEDA_FORMATTER.format(Number(value || 0));

const formatDate = (value?: string | null) => {
  if (!value) return "N/A";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "N/A";

  return format(date, "dd/MM/yyyy");
};

const sanitizeFilename = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);


export const getFacturaPrintStyles = (formato: FormatoComprobante = "a4") => `
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  body {
    color: #000;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 10px;
    line-height: 1.35;
    padding: 12px;
  }

  .factura-container {
    border: 1px solid #000;
    margin: 0 auto;
    max-width: 800px;
    min-height: 1080px;
    padding-bottom: 178px;
    position: relative;
    width: 100%;
  }

  .factura-container.sin-cae {
    padding-bottom: 72px;
  }

  .comprobante-documento { margin: 0 auto; max-width: 800px; }
  .comprobante-documento .factura-container { min-height: 1060px; }
  .comprobante-marca { break-before: avoid; color: #555; font-size: 8px; line-height: 12px; margin-top: 4px; text-align: center; }

  .copy-indicator {
    font-size: 12px;
    font-weight: 700;
    padding: 6px;
    text-align: center;
  }

  .header {
    border-bottom: 1px solid #000;
    border-top: 1px solid #000;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 82px minmax(0, 1fr);
    min-height: 154px;
  }

  .header-left,
  .header-right {
    padding: 10px 12px;
  }

  .header-left {
    border-right: 2px solid #000;
    text-align: center;
  }

  .header-right {
    border-left: 2px solid #000;
  }

  .header-center {
    align-items: center;
    display: flex;
    flex-direction: column;
    justify-content: center;
    position: relative;
  }

  .comercio-nombre {
    font-size: 17px;
    font-weight: 700;
    line-height: 1.1;
    margin-bottom: 8px;
    text-transform: uppercase;
  }

  .comercio-logo {
    display: block;
    height: 82px;
    margin: 0 auto 10px;
    max-width: 240px;
    object-fit: contain;
    object-position: center;
    width: auto;
  }

  .comercio-identidad-completa .comercio-logo {
    height: 60px;
    margin-bottom: 6px;
  }

  .comercio-identidad-completa .comercio-nombre {
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  .info-line {
    margin-bottom: 4px;
  }

  .comercio-datos {
    font-size: 11px;
    line-height: 1.35;
  }

  .tipo-letra {
    font-size: 38px;
    font-weight: 700;
    line-height: 1;
  }

  .tipo-codigo {
    font-size: 9px;
    font-weight: 700;
    margin-top: 3px;
  }

  .factura-titulo {
    font-size: 18px;
    font-weight: 700;
    margin-bottom: 10px;
    text-transform: uppercase;
  }

  .factura-info strong {
    display: inline-block;
    min-width: 118px;
  }

  .numero-line strong span {
    display: inline-block;
    font-size: 25px;
    font-weight: 700;
    margin-right: 16px;
    padding: 15px;
  }

  .numero-line .presupuesto-numero {
    font-size: 16px;
    padding: 10px 0;
    white-space: nowrap;
  }

  .periodo-section {
    border-bottom: 1px solid #000;
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .periodo-item {
    padding: 6px 10px;
  }

  .periodo-item:first-child {
    border-right: 1px solid #000;
  }

  .cliente-section {
    border-bottom: 1px solid #000;
    padding: 8px 10px;
  }

  .cliente-row {
    display: grid;
    gap: 14px;
    grid-template-columns: 1fr 2fr;
    margin-bottom: 5px;
  }

  .cliente-row.full {
    grid-template-columns: 1fr;
  }

  .presupuesto-observaciones {
    padding: 8px 10px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .items-table {
    width: 100%;
  }

  .items-table th {
    background: #d9edf7;
    border-bottom: 1px solid #000;
    border-right: 1px solid #000;
    font-size: 9px;
    font-weight: 700;
    padding: 6px 4px;
    text-align: center;
  }

  .items-table th:last-child,
  .items-table td:last-child {
    border-right: none;
  }

  .items-table td {
    font-size: 9px;
    padding: 6px 4px;
    vertical-align: top;
  }

  .empty-rows td {
    border-bottom: none !important;
    height: 120px;
  }

  .text-right {
    text-align: right;
  }

  .text-center {
    text-align: center;
  }

  .totales-section {
    background: #fff;
    border-right: 1px solid #000;
    bottom: 178px;
    left: 0;
    padding: 8px 10px;
    position: absolute;
    right: -1px;
  }

  .sin-cae .totales-section {
    bottom: 42px;
  }

  .totales-grid {
    margin-left: auto;
    margin-right: 10px;
    width: 310px;
  }

  .totales-row {
    display: grid;
    gap: 10px;
    grid-template-columns: 1fr 120px;
    margin-bottom: 4px;
  }

  .totales-row.total-final {
    border-top: 1px solid #000;
    font-size: 13px;
    font-weight: 700;
    margin-top: 6px;
    padding-top: 5px;
  }

  .footer-section {
    border-top: 1px solid #000;
    bottom: 20px;
    display: grid;
    gap: 14px;
    grid-template-columns: 120px 1fr 220px;
    left: 0;
    min-height: 136px;
    padding: 10px;
    position: absolute;
    right: 0;
  }

  .qr-container {
    align-items: center;
    border: 1px solid #bbb;
    display: flex;
    height: 104px;
    justify-content: center;
    overflow: hidden;
    width: 104px;
  }

  .qr-container img {
    height: 100%;
    object-fit: contain;
    width: 100%;
  }

  .arca-logo {
    font-size: 20px;
    font-weight: 700;
    letter-spacing: 0;
    margin-bottom: 4px;
  }

  .arca-caption {
    font-size: 8px;
    max-width: 230px;
  }

  .footer-center {
    align-self: end;
  }

  .cae-info {
    align-self: end;
    font-size: 11px;
    text-align: right;
  }

  .cae-info div {
    margin-bottom: 4px;
  }

  .disclaimer-full {
    border-top: 1px solid #ccc;
    bottom: 0;
    color: #555;
    font-size: 7px;
    left: 0;
    padding: 4px 10px;
    position: absolute;
    right: 0;
    text-align: center;
  }

  .page-number {
    bottom: 4px;
    font-size: 8px;
    left: 10px;
    position: absolute;
  }

  @media print {
    @page {
      margin: 8mm;
      size: A4;
    }

    body {
      padding: 0;
    }

    .factura-container {
      min-height: calc(297mm - 16mm);
    }
    .comprobante-documento .factura-container { min-height: calc(297mm - 22mm); }
  }

  ${formato === "58mm" ? `
    @page { margin: 2mm; size: 58mm auto; }
    body { font-family: "Courier New", monospace; font-size: 8px; padding: 2mm; width: 58mm; }
    .factura-container, .factura-container.sin-cae { border: 0; max-width: none; min-height: 0; padding: 0 0 3mm; width: 54mm; }
    .copy-indicator { border-bottom: 1px dashed #000; font-size: 9px; padding: 2mm 0; }
    .header { border: 0; border-bottom: 1px dashed #000; display: flex; flex-direction: column; min-height: 0; padding: 2mm 0; }
    .header-left, .header-right { border: 0; padding: 1mm 0; text-align: center; }
    .header-center { order: 2; }
    .header-right { order: 3; }
    .comercio-nombre { font-size: 13px; margin-bottom: 1mm; }
    .comercio-logo { height: 18mm; margin-bottom: 1mm; max-width: 48mm; }
    .comercio-identidad-completa .comercio-logo { height: 16mm; }
    .comercio-identidad-completa .comercio-nombre { font-size: 10px; }
    .comercio-datos { font-size: 8px; }
    .tipo-letra { border: 1px solid #000; font-size: 18px; margin: 1mm auto; padding: 1mm; }
    .tipo-codigo { font-size: 7px; }
    .factura-titulo { font-size: 12px; margin-bottom: 1mm; }
    .factura-info strong { min-width: 0; }
    .numero-line strong span, .numero-line .presupuesto-numero { font-size: 11px; margin: 0; padding: 1mm 0; }
    .periodo-section { display: none; }
    .cliente-section { border-bottom: 1px dashed #000; padding: 2mm 0; }
    .cliente-row, .cliente-row.full { display: block; margin: 0; }
    .cliente-row > div { margin-bottom: 1mm; }
    .items-table { table-layout: fixed; }
    .items-table th, .items-table td { font-size: 7px; overflow-wrap: anywhere; padding: 1.5mm .5mm; }
    .items-table th { background: transparent; border-bottom: 1px dashed #000; border-right: 0; }
    .ticket-hide { display: none; }
    .empty-rows { display: none; }
    .totales-section, .sin-cae .totales-section { border: 0; border-top: 1px dashed #000; padding: 2mm 0; position: static; }
    .totales-grid { margin: 0; width: 100%; }
    .totales-row { grid-template-columns: 1fr auto; }
    .footer-section { border-top: 1px dashed #000; display: block; min-height: 0; padding: 2mm 0; position: static; text-align: center; }
    .qr-container { height: 30mm; margin: 0 auto 1mm; width: 30mm; }
    .footer-center { margin: 1mm 0; }
    .cae-info { font-size: 8px; text-align: center; }
    .arca-logo { font-size: 12px; }
    .arca-caption { font-size: 6px; margin: auto; }
    .disclaimer-full { border-top: 1px dashed #000; font-size: 6px; padding: 2mm 0; position: static; }
    .page-number { display: none; }
    .comprobante-documento { max-width: none; width: 54mm; }
    .comprobante-documento .factura-container { min-height: 0; }
    .comprobante-marca { font-size: 6px; line-height: 1.3; margin-top: 1mm; }
    @media print { body { padding: 0; width: 54mm; } .factura-container { min-height: 0; } .comprobante-documento .factura-container { min-height: 0; } }
  ` : ""}
`;

const getTipoComprobanteLetra = (tipo: string) => {
  if (tipo.includes("_a")) return "A";
  if (tipo.includes("_b")) return "B";
  if (tipo.includes("_c")) return "C";
  return "X";
};

const getTipoComprobanteNombre = (tipo: string) => {
  if (tipo.includes("factura") && !tipo.includes("exportacion")) return "FACTURA";
  if (tipo.includes("nota_credito")) return "NOTA DE CREDITO";
  if (tipo.includes("nota_debito")) return "NOTA DE DEBITO";
  if (tipo.includes("recibo")) return "RECIBO";
  if (tipo === "ticket_fiscal") return "TICKET FISCAL";
  if (tipo === "factura_exportacion") return "FACTURA DE EXPORTACION";
  return "COMPROBANTE";
};

const formatNumeroComprobante = (venta: Venta, afipConfig?: AfipConfig | null) => {
  const parts = venta.numero_comprobante.split("-");
  const numero = (parts.length === 2 ? parts[1] : venta.numero_comprobante).trim().padStart(8, "0");

  if (venta.tipo_comprobante === "recibo_x") {
    return { puntoVenta: "000X", numero };
  }

  if (parts.length === 2) {
    return {
      puntoVenta: parts[0].padStart(5, "0"),
      numero,
    };
  }

  return {
    puntoVenta: afipConfig?.punto_venta?.toString().padStart(5, "0") || "00001",
    numero,
  };
};

const getTipoPagoLabel = (venta: Venta) => {
  const pagoLabel = getVentaTipoPagoLabel(venta);
  if (pagoLabel === "Pago Mixto") return pagoLabel;
  if (venta.tipo_pago === "transferencia") return "Transferencia Bancaria";
  if (venta.tipo_pago === "tarjeta") return "Tarjeta de Credito/Debito";
  return pagoLabel;
};

export const buildFacturaPrintBody = ({ venta, comercio, afipConfig, qrDataUrl = "", documentType = "venta", ordenTaller }: FacturaPrintOptions) => {
  if (documentType === "venta") { const fiscal = datosFiscalesVenta(venta, comercio, afipConfig); comercio = fiscal.comercio; afipConfig = fiscal.afipConfig; }
  const isPresupuesto = documentType === "presupuesto";
  const isOrden = documentType === "orden_taller";
  const isRemito = documentType === "remito";
  const mostrarMarcaSistema = documentType === "venta" || isPresupuesto || isRemito;
  const hasCae = !isPresupuesto && !isOrden && !isRemito && Boolean(venta.cae?.trim());
  const discriminaIva = discriminaIvaEnComprobante(venta.tipo_comprobante);
  const totalFinal = getVentaTotalFinal(venta);
  const recargoPagos = getTotalRecargoPagos(venta.pagos_venta || []);
  const numComprobante = isPresupuesto
    ? { puntoVenta: "PRESUPUESTO", numero: venta.numero_comprobante.replace(/^P-/, "") }
    : formatNumeroComprobante(venta, afipConfig);
  const fechaVenta = formatDate(venta.fecha_venta);
  const isPrintableComercioValue = (value?: string | null) => {
    const trimmed = value?.trim() || "";
    return trimmed.length > 0 && !/^[.\s]+$/.test(trimmed);
  };
  const comercioDireccion = [
    comercio?.calle,
    comercio?.numero,
    comercio?.localidad,
    comercio?.provincia,
  ]
    .filter(isPrintableComercioValue)
    .join(" ");
  const clienteDireccion = [
    venta.cliente?.calle,
    venta.cliente?.numero,
    venta.cliente?.piso ? `Piso: ${venta.cliente.piso}` : '',
    venta.cliente?.departamento ? `Dpto: ${venta.cliente.departamento}` : '',
    venta.cliente?.codigo_postal,
    mostrarEnMayusculas(venta.cliente?.localidad),
    venta.cliente?.provincia,
  ]
    .filter(isPrintableComercioValue)
    .join(" ");
  const clienteCuit = isPrintableComercioValue(venta.cliente?.cuit) ? venta.cliente?.cuit : "N/A";
  const clienteCondicionIva = isPrintableComercioValue(venta.cliente?.situacion_afip)
    ? venta.cliente?.situacion_afip
    : "Consumidor Final";
  const comercioCondicionIva = isPrintableComercioValue(comercio?.situacion_afip)
    ? comercio?.situacion_afip
    : "Responsable Inscripto";

  const rows = venta.venta_items?.length
    ? venta.venta_items
        .map((item) => {
          const descripcion = getVentaItemDescripcion(item);
          const recargo = Number(item.monto_recargo || 0) > 0
            ? ` (Recargo: $ ${formatMoney(item.monto_recargo)})`
            : "";
          const porcentajeIva = Number(item.porcentaje_iva || 0);
          const precioUnitarioSinIva = porcentajeIva > 0
            ? Number(item.precio_unitario || 0) / (1 + porcentajeIva / 100)
            : Number(item.precio_unitario || 0);

          return `
            <tr>
              <td class="ticket-hide">${escapeHtml(getVentaItemCodigo(item))}</td>
              <td>${escapeHtml(`${descripcion}${recargo}`)}</td>
              <td class="text-right">${escapeHtml(formatMoney(item.cantidad))}</td>
              <td class="text-center ticket-hide">${isOrden && item.codigo_manual === 'MO' ? 'horas' : 'unidades'}</td>
              <td class="text-right">${escapeHtml(formatMoney(discriminaIva ? precioUnitarioSinIva : item.precio_unitario))}</td>
              ${discriminaIva ? `<td class="text-right ticket-hide">${escapeHtml(formatMoney(porcentajeIva))}%</td>` : ""}
              <td class="text-right ticket-hide">${escapeHtml(formatMoney(item.porcentaje_descuento || 0))}</td>
              <td class="text-right ticket-hide">${escapeHtml(formatMoney(item.monto_descuento || 0))}</td>
              <td class="text-right">${escapeHtml(formatMoney(item.total))}</td>
            </tr>
          `;
        })
        .join("")
    : "";

  return `
    ${mostrarMarcaSistema ? '<div class="comprobante-documento">' : ""}
    <div class="factura-container ${hasCae ? "con-cae" : "sin-cae"} ${isOrden ? "orden-taller" : ""}">
      <div class="copy-indicator">ORIGINAL</div>

      <div class="header">
        <div class="header-left">
          ${identidadComercioHtml(comercio)}
          <div class="comercio-datos">
            ${comercioDireccion ? `<div class="info-line">${escapeHtml(comercioDireccion)}</div>` : ""}
            ${telefonoComercioHtml(comercio)}
            <div class="info-line">${escapeHtml(comercioCondicionIva)}</div>
          </div>
        </div>

        <div class="header-center">
          <div class="tipo-letra">${isRemito ? "R" : isOrden ? "OT" : isPresupuesto ? "P" : escapeHtml(getTipoComprobanteLetra(venta.tipo_comprobante))}</div>
          <div class="tipo-codigo">${isPresupuesto || isOrden || isRemito ? "NO FISCAL" : `COD. ${escapeHtml(CODIGOS_COMPROBANTE[venta.tipo_comprobante] || "000")}`}</div>
        </div>

        <div class="header-right">
          <div class="factura-titulo">${isRemito ? "REMITO" : isOrden ? "ORDEN DE TRABAJO" : isPresupuesto ? "PRESUPUESTO" : escapeHtml(getTipoComprobanteNombre(venta.tipo_comprobante))}</div>
          <div class="factura-info">
            <div class="numero-line"><strong><span class="${isPresupuesto || isOrden || isRemito ? "presupuesto-numero" : ""}">${isOrden || isRemito ? escapeHtml(venta.numero_comprobante) : `${escapeHtml(numComprobante.puntoVenta)} - ${escapeHtml(numComprobante.numero)}`}</span></strong></div>
            <div><strong>${isOrden ? 'Fecha de ingreso:' : 'Fecha de Emision:'}</strong> ${escapeHtml(fechaVenta)}</div>
            <div><strong>CUIT:</strong> ${escapeHtml(comercio?.cuit || "N/A")}</div>
            <div><strong>Ingresos Brutos:</strong> ${escapeHtml(comercio?.ingresos_brutos || "N/A")}</div>
            <div><strong>Inicio de Actividades:</strong> ${escapeHtml(formatDate(comercio?.fecha_inicio_actividad))}</div>
          </div>
        </div>
      </div>

      ${!isOrden && !isRemito ? `<div class="periodo-section">
        <div class="periodo-item"><strong>Periodo Facturado Desde:</strong> ${escapeHtml(fechaVenta)} <strong>Hasta:</strong> ${escapeHtml(fechaVenta)}</div>
        <div class="periodo-item"><strong>Fecha de Vto. para el pago:</strong> ${escapeHtml(fechaVenta)}</div>
      </div>` : ''}

      ${(isPresupuesto || isOrden) && venta.taller_vehiculo ? `<div class="cliente-section">
        <div class="cliente-row full"><div><strong>Vehículo:</strong> ${escapeHtml(venta.taller_vehiculo.patente)} — ${escapeHtml(venta.taller_vehiculo.marca)} ${escapeHtml(venta.taller_vehiculo.modelo)}${venta.taller_vehiculo.anio ? ` — Año: ${escapeHtml(String(venta.taller_vehiculo.anio))}` : ''}</div></div>
        <div class="cliente-row full"><div><strong>Kilometraje de ingreso:</strong> ${escapeHtml(Number(venta.taller_vehiculo.kilometraje).toLocaleString('es-AR'))} km</div></div>
      </div>` : ''}
      <div class="cliente-section">
        <div class="cliente-row">
          <div><strong>CUIT:</strong> ${escapeHtml(clienteCuit || "N/A")}</div>
          <div><strong>Apellido y Nombre / Razon Social:</strong> ${escapeHtml(mostrarEnMayusculas(venta.cliente_nombre) || "Consumidor Final")}</div>
        </div>
        <div class="cliente-row full">
          <div><strong>Domicilio:</strong> ${escapeHtml(clienteDireccion || "N/A")}</div>
        </div>
        <div class="cliente-row">
          <div><strong>Condicion frente al IVA:</strong> ${escapeHtml(clienteCondicionIva || "Consumidor Final")}</div>
          ${!isOrden && !isRemito ? `<div><strong>Condicion de venta:</strong> ${escapeHtml(getTipoPagoLabel(venta))}</div>` : ''}
        </div>
      </div>

      ${isOrden && ordenTaller ? `<div class="cliente-section">
        ${[
          ['Estado', ESTADOS_TALLER[ordenTaller.orden.estado]], ['Responsable', ordenTaller.responsable || 'Sin asignar'],
          ['Motivo del ingreso', ordenTaller.orden.motivo], ['Recepción', ordenTaller.orden.recepcion],
          ['Diagnóstico', ordenTaller.orden.diagnostico], ['Trabajo realizado', ordenTaller.orden.trabajo_realizado],
          ['Observaciones', ordenTaller.orden.observaciones], ['Aprobación del cliente', ordenTaller.orden.aprobacion_cliente],
          ['Turno', ordenTaller.orden.turno ? formatDate(ordenTaller.orden.turno) : ''],
          ['Entrega estimada', ordenTaller.orden.entrega_estimada ? formatDate(ordenTaller.orden.entrega_estimada) : ''],
          ['Próximo servicio', [ordenTaller.orden.proximo_service ? formatDate(ordenTaller.orden.proximo_service) : '', ordenTaller.orden.proximo_service_km != null ? `${Number(ordenTaller.orden.proximo_service_km).toLocaleString('es-AR')} km` : ''].filter(Boolean).join(' / ')],
          ['Entrega efectiva', ordenTaller.orden.entregado_at ? formatDate(ordenTaller.orden.entregado_at) : ''],
          ['Motivo de cancelación', ordenTaller.orden.motivo_cancelacion],
        ].filter(([, value]) => value).map(([label, value]) => `<div class="cliente-row full"><div class="orden-texto"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</div></div>`).join('')}
      </div>` : ''}
      <table class="items-table">
        <thead>
          <tr>
            <th class="ticket-hide" style="width: 12%">Codigo</th>
            <th style="width: 27%">Producto / Servicio</th>
            <th style="width: 8%">Cantidad</th>
            <th class="ticket-hide" style="width: 9%">U. Medida</th>
            <th style="width: 12%">${discriminaIva || isRemito ? "Precio Unit. s/IVA" : "Precio Unitario"}</th>
            ${discriminaIva ? `<th class="ticket-hide" style="width: 8%">IVA %</th>` : ""}
            <th class="ticket-hide" style="width: 8%">% Bonif</th>
            <th class="ticket-hide" style="width: 8%">Imp. Bonif.</th>
            <th style="width: 8%">Total</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
          <tr class="empty-rows"><td colspan="${discriminaIva ? "9" : "8"}"></td></tr>
        </tbody>
      </table>

      <div class="totales-section">
        <div class="totales-grid">
          ${
            discriminaIva
              ? `<div class="totales-row">
                   <div class="text-right">Subtotal neto:</div>
                   <div class="text-right">$ ${escapeHtml(formatMoney(venta.subtotal))}</div>
                 </div>`
              : ""
          }
          ${
            Number(venta.monto_descuento || 0) > 0 || Number(venta.porcentaje_descuento || 0) > 0
              ? `
                <div class="totales-row">
                  <div class="text-right">Descuento:</div>
                  <div class="text-right">${escapeHtml(formatMoney(venta.porcentaje_descuento || 0))}% + $ ${escapeHtml(formatMoney(venta.monto_descuento || 0))}</div>
                </div>
              `
              : ""
          }
          ${
            Number(venta.monto_recargo || 0) > 0 || Number(venta.porcentaje_recargo || 0) > 0
              ? `
                <div class="totales-row">
                  <div class="text-right">Recargo:</div>
                  <div class="text-right">${escapeHtml(formatMoney(venta.porcentaje_recargo || 0))}% + $ ${escapeHtml(formatMoney(venta.monto_recargo || 0))}</div>
                </div>
              `
              : ""
          }
          ${
            recargoPagos > 0
              ? `
                <div class="totales-row">
                  <div class="text-right">Recargo medio de pago:</div>
                  <div class="text-right">$ ${escapeHtml(formatMoney(recargoPagos))}</div>
                </div>
              `
              : ""
          }
          <div class="totales-row">
            <div class="text-right">Importe Otros Tributos:</div>
            <div class="text-right">$ 0,00</div>
          </div>
          ${
            discriminaIva
              ? `<div class="totales-row">
                   <div class="text-right">IVA:</div>
                   <div class="text-right">$ ${escapeHtml(formatMoney(venta.total_iva))}</div>
                 </div>`
              : ""
          }
          <div class="totales-row total-final">
            <div class="text-right">${isRemito ? "Total sin IVA:" : "Importe Total:"}</div>
            <div class="text-right">$ ${escapeHtml(formatMoney(totalFinal))}</div>
          </div>
        </div>
        ${(isPresupuesto || isRemito) && venta.observaciones?.trim() ? `<div class="presupuesto-observaciones"><strong>Observaciones:</strong> ${escapeHtml(venta.observaciones)}</div>` : ''}
      </div>

      ${
        hasCae
          ? `
            <div class="footer-section">
              <div>
                <div class="qr-container">
                  ${qrDataUrl ? `<img src="${escapeHtml(qrDataUrl)}" alt="QR ARCA" />` : "<span>QR ARCA</span>"}
                </div>
              </div>
              <div class="footer-center">
                <div class="arca-logo">ARCA</div>
                <div class="arca-caption">Comprobante autorizado. Esta Agencia no se responsabiliza por los datos ingresados en el detalle de la operacion.</div>
              </div>
              <div class="cae-info">
                <div><strong>CAE Nro:</strong> ${escapeHtml(venta.cae)}</div>
                <div><strong>Fecha de Vto. de CAE:</strong> ${escapeHtml(formatDate(venta.cae_vencimiento))}</div>
              </div>
            </div>
          `
          : isRemito ? '<div class="disclaimer-full">DOCUMENTO NO VÁLIDO COMO FACTURA. Importes sin IVA.</div>' : isPresupuesto
          ? `
            <div class="disclaimer-full">
              Presupuesto no fiscal. No genera movimientos de stock hasta su confirmacion como venta.
            </div>
          `
          : ""
      }
      ${isOrden ? '<div class="orden-pie cliente-section"><div class="cliente-row full"><div>Firma / conformidad del cliente: __________________________</div></div><div class="cliente-row full"><div>Orden de trabajo no fiscal. El comprobante de venta se emite por separado.</div></div></div>' : '<div class="page-number">Pag. 1/1</div>'}
    </div>
    ${mostrarMarcaSistema ? `<div class="comprobante-marca">${escapeHtml(LEYENDA_SISTEMA)}</div></div>` : ""}
  `;
};

export const buildFacturaPrintHtml = (options: FacturaPrintOptions, htmlOptions: FacturaHtmlOptions = {}) => `
  <!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>${options.documentType === "remito" ? "Remito" : options.documentType === "orden_taller" ? "Orden de trabajo" : options.documentType === "presupuesto" ? "Presupuesto" : "Comprobante"} ${escapeHtml(options.venta.numero_comprobante)}</title>
      <style>${getFacturaPrintStyles(options.formato)}</style>
      ${options.documentType === "orden_taller" ? `<style>
        .orden-taller.sin-cae { padding-bottom: 0; display: flex; flex-direction: column; }
        .orden-taller > * { flex-shrink: 0; }
        .orden-taller .totales-section { position: static; }
        .orden-taller .empty-rows { display: none; }
        .orden-taller .orden-texto { white-space: pre-wrap; overflow-wrap: anywhere; }
        .orden-taller .cliente-row, .orden-taller .items-table tr { break-inside: avoid; }
        .orden-taller .orden-pie { margin-top: auto; border-top: 1px solid #000; border-bottom: 0; padding-top: 18px; break-inside: avoid; }
        ${options.formato === '58mm' ? '.orden-taller .orden-pie { margin-top: 4mm; border-top-style: dashed; padding-top: 3mm; }' : '.orden-taller.sin-cae { min-height: calc(297mm - 16mm); }'}
      </style>` : ''}
    </head>
    <body>
      ${buildFacturaPrintBody(options)}
      ${
        htmlOptions.autoPrint
          ? `<script>
              window.addEventListener("load", function () {
                window.setTimeout(function () { window.print(); }, 100);
              });
            </script>`
          : ""
      }
    </body>
  </html>
`;

export const buildFacturaHtmlFile = (options: FacturaPrintOptions, htmlOptions: FacturaHtmlOptions = {}) => {
  const html = buildFacturaPrintHtml(options, htmlOptions);
  const filename = `${options.documentType === "presupuesto" ? "presupuesto" : "comprobante"}-${sanitizeFilename(options.venta.numero_comprobante || "venta")}.html`;

  return new File([html], filename, { type: "text/html" });
};
