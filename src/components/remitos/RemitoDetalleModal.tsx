import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FileDown, MessageCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useComercio } from "@/hooks/useComercio";
import { useCliente } from "@/hooks/useClientes";
import { useComercioParametrizacion } from "@/hooks/useComercioParametrizacion";
import { printHtml } from "@/utils/documentoPrint";
import { buildRemitoEsPrintHtml } from "@/utils/remitoEsPrint";
import { buildDocumentoWhatsAppPdfFile } from "@/utils/facturaWhatsAppPdf";
import { compartirPdfWhatsApp } from "@/utils/compartirWhatsApp";
import { mostrarEnMayusculas } from "@/utils/textoPresentacion";
import type { RemitosESDatos } from "@/types/remitos";

const dinero = (n: number) =>
  n.toLocaleString("es-AR", { style: "currency", currency: "ARS" });
export function RemitoDetalleModal(
  { id, datos, puede, onCerrar }: {
    id: string | null;
    datos: RemitosESDatos;
    puede: (a: "editar" | "facturar") => boolean;
    onCerrar: () => void;
  },
) {
  const { comercio, isLoading: comercioLoading } = useComercio();
  const { data: parametros } = useComercioParametrizacion();
  const remito = datos.remitos.find((r) => r.id === id);
  const clienteQuery = useCliente(remito?.cliente_id);
  const cliente =
    datos.clientes.find((c) => c.id === remito?.cliente_id)?.nombre || "";
  const items = useMemo(() => datos.items.filter((i) => i.remito_id === id), [
    datos.items,
    id,
  ]);
  const html = useMemo(
    () =>
      remito && clienteQuery.data
        ? buildRemitoEsPrintHtml(
          remito,
          items,
          cliente,
          comercio,
          clienteQuery.data,
          Object.fromEntries(datos.productos.map((p) => [p.id, p.codigo])),
        )
        : "",
    [remito, items, cliente, comercio, clienteQuery.data, datos.productos],
  );
  const [pdf, setPdf] = useState<{ html: string; file: File } | null>(null);
  const [error, setError] = useState("");
  const [accion, setAccion] = useState<"print" | "pdf" | "whatsapp" | null>(
    null,
  );
  const [reintento, setReintento] = useState(0);
  const [soloChat, setSoloChat] = useState(false);
  const [aviso, setAviso] = useState("");
  const generarPdf = parametros.funciones.exportacion_pdf;
  useEffect(() => {
    let activo = true;
    setError("");
    setAviso("");
    setSoloChat(false);
    if (!html || comercioLoading || !generarPdf) return;
    void buildDocumentoWhatsAppPdfFile(html, `remito-${remito!.numero}.pdf`)
      .then((file) => {
        if (activo) setPdf({ html, file });
      }).catch((e) => {
        if (activo) {
          setError(
            e instanceof Error ? e.message : "No se pudo preparar el PDF.",
          );
        }
      });
    return () => {
      activo = false;
    };
  }, [html, comercioLoading, generarPdf, reintento, remito]);
  const archivo = pdf?.html === html ? pdf.file : null;
  const abrir = async (tipo: "print" | "pdf") => {
    setAccion(tipo);
    setError("");
    setAviso("");
    try {
      if (!remito || !clienteQuery.data) {
        throw new Error("No se pudieron cargar los datos del cliente.");
      }
      await printHtml(
        buildRemitoEsPrintHtml(
          remito,
          items,
          cliente,
          comercio,
          clienteQuery.data,
          Object.fromEntries(datos.productos.map((p) => [p.id, p.codigo])),
          parametros.impresion.formato_comprobante,
        ),
      );
      if (tipo === "pdf") {
        setAviso('Seleccioná "Guardar como PDF" en el diálogo de impresión.');
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo abrir el comprobante.",
      );
    } finally {
      setAccion(null);
    }
  };
  const compartir = async () => {
    if (!archivo || !remito) return;
    setAccion("whatsapp");
    setError("");
    setAviso("");
    const texto = `Remito Nº ${remito.numero}\nCliente: ${cliente}\nFecha: ${
      remito.fecha.split("-").reverse().join("/")
    }\nTotal sin IVA: ${
      dinero(items.reduce((s, i) =>
        s + Math.round(i.cantidad * i.precio_neto * 100) / 100, 0))
    }`;
    try {
      const telefono = clienteQuery.data?.telefono?.trim() || "";
      const digitos = telefono.replace(/\D/g, "");
      const numero = !digitos
        ? ""
        : telefono.startsWith("+") || digitos.startsWith("549")
        ? digitos
        : digitos.startsWith("54")
        ? `549${digitos.slice(2)}`
        : `549${digitos}`;
      const resultado = await compartirPdfWhatsApp(
        { title: `Remito ${remito.numero}`, text: texto, files: [archivo] },
        `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`,
        soloChat,
      );
      if (resultado === "descargado") {
        setAviso("PDF descargado. Adjuntalo en el chat de WhatsApp.");
      }
    } catch (e) {
      setSoloChat(true);
      setError(e instanceof Error ? e.message : "No se pudo compartir.");
      setAviso(
        "Presioná WhatsApp nuevamente para abrir el chat y descargar el PDF.",
      );
    } finally {
      setAccion(null);
    }
  };
  const facturados = items.filter((i) => i.venta_id).length;
  const estado = !facturados
    ? "Pendiente"
    : facturados === items.length
    ? "Facturado"
    : "Parcialmente facturado";
  return (
    <Dialog
      open={Boolean(id)}
      onOpenChange={(open) => {
        if (!open) onCerrar();
      }}
    >
      <DialogContent className="max-h-[90dvh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Detalle de Remito</DialogTitle>
          <DialogDescription className="sr-only">
            Consulta del remito, conceptos y ventas asociadas.
          </DialogDescription>
        </DialogHeader>
        {!remito
          ? (
            <p role="status">
              El remito no está disponible para tu usuario en este comercio.
            </p>
          )
          : (
            <div className="space-y-4">
              <div className="mb-4 space-y-3">
                <div className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-[auto_auto_auto_auto]">
                  <p className="whitespace-nowrap">
                    <strong>Fecha:</strong>{" "}
                    {remito.fecha.split("-").reverse().join("/")}
                  </p>
                  <p className="whitespace-nowrap">
                    <strong>Comprobante:</strong> Remito
                  </p>
                  <p className="whitespace-nowrap">
                    <strong>N° Comprobante:</strong>{" "}
                    {String(remito.numero).padStart(8, "0")}
                  </p>
                  <p className="whitespace-nowrap">
                    <strong>Estado:</strong> {estado}
                  </p>
                </div>
                <p>
                  <strong>Cliente:</strong> {mostrarEnMayusculas(cliente)}
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  {parametros.funciones.impresion_comprobantes && (
                    <Button
                      size="sm"
                      variant="print"
                      disabled={Boolean(accion) || comercioLoading ||
                        !clienteQuery.data}
                      onClick={() => void abrir("print")}
                    >
                      <Printer className="mr-2 h-4 w-4" />
                      {accion === "print" ? "Abriendo..." : "Imprimir"}
                    </Button>
                  )}
                  {generarPdf && (
                    <>
                      <Button
                        size="sm"
                        className="bg-red-600 text-white hover:bg-red-700"
                        disabled={Boolean(accion) || comercioLoading ||
                          !clienteQuery.data}
                        onClick={() => void abrir("pdf")}
                      >
                        <FileDown className="mr-2 h-4 w-4" />PDF
                      </Button>
                      <Button
                        size="sm"
                        className="bg-[#25D366] text-white hover:bg-[#1DA851]"
                        disabled={Boolean(accion) || comercioLoading ||
                          !clienteQuery.data ||
                          (!archivo && !error)}
                        onClick={() => {
                          if (!archivo) {
                            setReintento((n) => n + 1);
                            return;
                          }
                          void compartir();
                        }}
                      >
                        <MessageCircle className="mr-2 h-4 w-4" />
                        {accion === "whatsapp"
                          ? "Enviando..."
                          : !archivo && !error
                          ? "Preparando PDF..."
                          : "WhatsApp"}
                      </Button>
                    </>
                  )}
                </div>
                {clienteQuery.isLoading && (
                  <p role="status" className="text-sm text-muted-foreground">
                    Cargando datos del cliente...
                  </p>
                )}
                {!clienteQuery.isLoading && remito && !clienteQuery.data && (
                  <div role="alert" className="text-sm text-destructive">
                    <p>
                      No se pudieron cargar los datos del cliente para el
                      comprobante. Verificá el permiso de consulta de clientes.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void clienteQuery.refetch()}
                    >
                      Reintentar
                    </Button>
                  </div>
                )}
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                {aviso && (
                  <p role="status" className="text-sm text-muted-foreground">
                    {aviso}
                  </p>
                )}
              </div>
              <div>
                <h4 className="mb-2 font-semibold">Conceptos</h4>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Descripción</TableHead>
                      <TableHead>Cantidad</TableHead>
                      <TableHead>Precio sin IVA</TableHead>
                      <TableHead>Subtotal neto</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Venta asociada</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((i) => (
                      <TableRow key={i.id}>
                        <TableCell>{i.concepto}</TableCell>
                        <TableCell>{i.cantidad}</TableCell>
                        <TableCell>{dinero(i.precio_neto)}</TableCell>
                        <TableCell>
                          {dinero(
                            Math.round(i.cantidad * i.precio_neto * 100) / 100,
                          )}
                        </TableCell>
                        <TableCell>
                          {i.venta_id
                            ? "Pasado a facturación"
                            : "Pendiente de facturar"}
                        </TableCell>
                        <TableCell>
                          {i.venta_id
                            ? (
                              <Link
                                className="underline"
                                to={`/ventas?detalle=${i.venta_id}`}
                              >
                                {i.numero_venta || "Ver venta"}
                              </Link>
                            )
                            : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="border-t pt-4">
                <div className="flex justify-end">
                  <div className="text-right">
                    <p className="text-lg">
                      <strong>Total sin IVA:</strong> {dinero(
                        items.reduce(
                          (s, i) =>
                            s +
                            Math.round(i.cantidad * i.precio_neto * 100) / 100,
                          0,
                        ),
                      )}
                    </p>
                  </div>
                </div>
              </div>
              {remito.observaciones && (
                <div>
                  <p>
                    <strong>Observaciones:</strong> {remito.observaciones}
                  </p>
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                {puede("editar") && (
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/remitos/${id}/editar`}>Editar</Link>
                  </Button>
                )}
                {puede("facturar") && items.some((i) => !i.venta_id) && (
                  <Button asChild variant="outline" size="sm">
                    <Link
                      to={`/ventas/nueva?${new URLSearchParams({ remitos: items.filter(i => !i.venta_id).map(i => `${i.id}:${remito.version}`).join(','), comercio: remito.comercio_id || comercio?.id || '' })}`}
                    >
                      Pasar a facturación
                    </Link>
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={onCerrar}>
                  Cerrar
                </Button>
              </div>
            </div>
          )}
      </DialogContent>
    </Dialog>
  );
}
