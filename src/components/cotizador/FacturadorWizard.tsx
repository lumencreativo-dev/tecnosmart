"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import {
  Search, FileText, CheckCircle2, AlertCircle, AlertTriangle,
  RefreshCw, ShoppingCart, Plus, Minus, Trash2,
  ArrowRight, Package, Building2, Info, GripVertical,
  ArrowUp, ArrowDown, Landmark, Coins, DollarSign,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { formatUSD, tempId, round2 } from "@/lib/utils";
import { buscarProductos, cargarServicios } from "@/lib/supabase/servicios";
import { calcularPrecios, DEFAULT_CONFIG_PRECIOS } from "@/lib/precios";
import type { Producto, Cliente, ServicioManoObra, ModoCotizacion } from "@/lib/types";
import ClientePicker from "@/components/cotizador/ClientePicker";

type CotizacionDB = any;
type Modo = "desde_cotizacion" | "venta_directa";

// ── Helpers ────────────────────────────────────────
const formatBs = (num: number) =>
  "Bs. " + num.toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface LineaVenta {
  id: string;
  producto_id: string;
  codigo_sku: string;
  descripcion: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  tipo_item?: string;
  precio_divisas?: number;
  precio_bcv?: number;
  stock_disponible?: number;
}

// ── Buscador inline de productos ──────────────────
function BuscadorInline({
  onAdd,
  tipoUtilidad = "BCV",
  moneda = "VES",
  tasaBcv = 0,
}: {
  onAdd: (p: Producto) => void;
  tipoUtilidad?: "BCV" | "DIVISAS";
  moneda?: "USD" | "VES";
  tasaBcv?: number;
}) {
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState(false);

  const buscar = async (val: string) => {
    setQ(val);
    if (val.length < 2) { setResultados([]); setShow(false); return; }
    setLoading(true);
    const data = await buscarProductos(val);
    setResultados(data);
    setShow(true);
    setLoading(false);
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-2 border border-[var(--ts-border)] rounded-lg px-3 py-2.5 focus-within:border-[var(--ts-red)] bg-[var(--ts-surface)]">
        <Search className="w-4 h-4 text-[var(--ts-text-muted)] shrink-0" />
        <input
          type="text"
          value={q}
          onChange={e => buscar(e.target.value)}
          placeholder="Buscar por nombre o SKU..."
          className="flex-1 text-sm outline-none bg-transparent"
        />
        {loading && <div className="w-4 h-4 border-2 border-[var(--ts-red)] border-t-transparent rounded-full animate-spin shrink-0" />}
      </div>
      {show && resultados.length > 0 && (
        <ul className="absolute z-20 w-full mt-1 bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg shadow-lg max-h-60 overflow-y-auto">
          {resultados.map(p => {
            const calculado = calcularPrecios(
              p.precio_costo || 0,
              DEFAULT_CONFIG_PRECIOS.markupDivisas,
              DEFAULT_CONFIG_PRECIOS.descuentoTecnico,
              DEFAULT_CONFIG_PRECIOS.markupBcv
            );
            const pDivisas = p.precio_venta && p.precio_venta > 0 ? p.precio_venta : calculado.precioVenta;
            const pBcv = p.precio_bcv && p.precio_bcv > 0
              ? p.precio_bcv
              : (p.precio_costo > 0 ? calculado.precioBcv : Math.round(pDivisas * 1.10 * 100) / 100);
            const precioBase = tipoUtilidad === "BCV" ? pBcv : pDivisas;
            const stockActual = p.stock ?? 0;

            return (
              <li key={p.id}>
                <button
                  onClick={() => { onAdd(p); setQ(""); setResultados([]); setShow(false); }}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-[var(--ts-surface-2)] text-left transition-colors"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--ts-text-primary)]">{p.nombre}</p>
                    <div className="flex items-center gap-2 flex-wrap mt-0.5">
                      <span className="text-xs text-[var(--ts-text-muted)]">SKU: {p.codigo_sku}</span>
                      {stockActual <= 0 ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-500/15 text-red-400 border border-red-500/30">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          Sin stock ({stockActual})
                        </span>
                      ) : stockActual <= 3 ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                          Stock bajo: {stockActual}
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          Stock: {stockActual}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end">
                    {moneda === "VES" ? (
                      <>
                        <span className="text-sm font-bold text-cyan-400">
                          {formatBs(precioBase * (tasaBcv || 1))}
                        </span>
                        <span className="text-[10px] text-[var(--ts-text-muted)] font-semibold">
                          ≈ ${precioBase.toFixed(2)} {tipoUtilidad === "BCV" ? "BCV" : "Divisas"}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-sm font-bold text-emerald-400">{formatUSD(precioBase)}</span>
                        <span className="text-[10px] text-[var(--ts-text-muted)] font-semibold">
                          {tipoUtilidad === "BCV" ? "P. BCV ($)" : "P. Divisas ($)"}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {show && resultados.length === 0 && !loading && (
        <div className="absolute z-20 w-full mt-1 bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-4 py-3 text-sm text-[var(--ts-text-muted)] shadow">
          Sin resultados.
        </div>
      )}
    </div>
  );
}

// ── Componente principal ──────────────────────────
export default function FacturadorWizard() {
  const searchParams = useSearchParams();
  const initialModo = (searchParams.get("modo") as Modo) || "desde_cotizacion";

  const [modo, setModo] = useState<Modo>(initialModo);

  // ── Estado: Desde Cotización ──
  const [query, setQuery]           = useState("");
  const [buscando, setBuscando]     = useState(false);
  const [cotizacion, setCotizacion] = useState<CotizacionDB | null>(null);

  // ── Estado: Venta Directa ──
  const [lineasDirectas, setLineasDirectas]     = useState<LineaVenta[]>([]);
  const [clienteDirecto, setClienteDirecto]     = useState<Cliente | null>(null);

  // ── Estado: Concepto Libre & Catálogo de Servicios ──
  const [conceptoDesc, setConceptoDesc] = useState("");
  const [conceptoCant, setConceptoCant] = useState(1);
  const [conceptoPrecio, setConceptoPrecio] = useState(0);
  const [serviciosDisponibles, setServiciosDisponibles] = useState<ServicioManoObra[]>([]);

  useEffect(() => {
    cargarServicios(true).then((data) => {
      if (data && data.length > 0) setServiciosDisponibles(data);
    });
  }, []);

  // ── Estado compartido ──
  const [error, setError]                 = useState<string | null>(null);
  const [generando, setGenerando]         = useState(false);
  const [facturaGenerada, setFacturaGenerada] = useState<string | null>(null);
  const [tipoUtilidad, setTipoUtilidad]   = useState<"BCV" | "DIVISAS">("BCV");
  const [moneda, setMoneda]               = useState<"USD" | "VES">("VES");
  const [mostrarNotaBcv, setMostrarNotaBcv] = useState<boolean>(true);
  const [tasaBcv, setTasaBcv]             = useState<number>(0);
  const [cargandoTasa, setCargandoTasa]   = useState(false);
  const [metodoPago, setMetodoPago]       = useState<"bs_transferencia" | "usd_efectivo" | "zelle" | "binance">("bs_transferencia");

  // ── Recálculo dinámico de utilidad en venta directa ──
  const handleCambioTipoUtilidad = (nuevoTipo: "BCV" | "DIVISAS") => {
    setTipoUtilidad(nuevoTipo);
    setLineasDirectas(prev => prev.map(l => {
      if (l.tipo_item === "servicio" || !l.producto_id) return l;
      const nuevoPrecio = nuevoTipo === "BCV" ? (l.precio_bcv ?? l.precio_unitario) : (l.precio_divisas ?? l.precio_unitario);
      return {
        ...l,
        precio_unitario: nuevoPrecio,
        subtotal: l.cantidad * nuevoPrecio,
      };
    }));
  };

  const handleMetodoPagoChange = (nuevoMetodo: "bs_transferencia" | "usd_efectivo" | "zelle" | "binance") => {
    setMetodoPago(nuevoMetodo);
    if (nuevoMetodo === "bs_transferencia") {
      handleCambioTipoUtilidad("BCV");
    } else {
      handleCambioTipoUtilidad("DIVISAS");
    }
  };

  // ── BCV ──
  const fetchBCVRate = async () => {
    setCargandoTasa(true);
    try {
      const res  = await fetch("https://ve.dolarapi.com/v1/dolares/oficial");
      const data = await res.json();
      if (data?.promedio) setTasaBcv(data.promedio);
    } catch { /* el usuario puede ingresar manualmente */ }
    finally { setCargandoTasa(false); }
  };

  useEffect(() => {
    fetchBCVRate();
  }, []);

  // Pre-carga si viene de URL (?cotizacion_id=... o ?cot=...)
  useEffect(() => {
    const cotParam = searchParams.get("cotizacion_id") || searchParams.get("cot");
    if (cotParam) {
      setQuery(cotParam);
      buscarCotizacion(undefined, cotParam);
    }
  }, [searchParams]);

  useEffect(() => {
    if (initialModo === "venta_directa" && searchParams.get("cliente_id")) {
      const cId = searchParams.get("cliente_id");
      const cNombre = searchParams.get("cliente_nombre");
      const cRif = searchParams.get("cliente_rif");
      const cTelf = searchParams.get("cliente_telefono");
      const sNombre = searchParams.get("servicio");
      const sMonto = searchParams.get("monto");
      const sLineas = searchParams.get("lineas");

      if (cId) {
        setClienteDirecto({
          id: cId,
          empresa: cNombre || "",
          contacto: cNombre || "",
          rif_cedula: cRif || "",
          telefono: cTelf || "",
          tipo: "cliente_normal"
        });
      }

      if (sLineas && lineasDirectas.length === 0) {
        try {
          const parsed = JSON.parse(sLineas);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setLineasDirectas(
              parsed.map((l: any, idx: number) => {
                const cant = Number(l.cantidad || 1);
                const pu = Number(l.precio_unitario || 0);
                return {
                  id: `setup-${Date.now()}-${idx}`,
                  producto_id: "",
                  codigo_sku: "SVC",
                  descripcion: String(l.descripcion || l.concepto || "Servicio Starlink"),
                  cantidad: cant,
                  precio_unitario: pu,
                  subtotal: Math.round(cant * pu * 100) / 100,
                };
              })
            );
            return;
          }
        } catch {}
      }

      if (sNombre && sMonto && lineasDirectas.length === 0) {
        setLineasDirectas([{
          id: "svc-" + Date.now(),
          producto_id: "",
          codigo_sku: "SVC",
          descripcion: sNombre,
          cantidad: 1,
          precio_unitario: Number(sMonto),
          subtotal: Number(sMonto)
        }]);
      }
    }
  }, [searchParams]);

  // ── Buscar cotización ──
  const buscarCotizacion = async (e?: React.FormEvent, cotQueryOverride?: string) => {
    if (e) e.preventDefault();
    const q = (cotQueryOverride || query).trim();
    if (!q) return;
    setBuscando(true);
    setError(null);
    setFacturaGenerada(null);
    setCotizacion(null);

    const { data, error: err } = await supabase
      .from("cotizaciones")
      .select("*, clientes (*), cotizacion_detalles (*)")
      .ilike("numero_cotizacion", `%${q}%`)
      .single();

    setBuscando(false);
    if (err || !data) { setError("No se encontró ninguna cotización con ese número."); return; }
    setCotizacion(data);

    // Detectar si la cotización vino con utilidad BCV o Divisas
    const notasStr = data.notas || "";
    const esCotizacionBCV = notasStr.includes("Dólares Ref. BCV") || notasStr.includes("Bolívares") || notasStr.includes("[MODO_COTIZACION:USD_BCV]") || notasStr.includes("[MODO_COTIZACION:VES]");
    setTipoUtilidad(esCotizacionBCV ? "BCV" : "DIVISAS");

    // Predeterminar facturación en Bolívares conforme a ley venezolana
    setMoneda("VES");
    setMostrarNotaBcv(true);

    if (data.tasa_bcv && Number(data.tasa_bcv) > 0) {
      setTasaBcv(Number(data.tasa_bcv));
    }
    fetchBCVRate();

    if (data.clientes?.es_contribuyente_especial) {
      setAplicaRetencionIva(true);
      if (typeof data.clientes.retencion_iva_pct === "number") setRetencionIvaPct(data.clientes.retencion_iva_pct);
      if (typeof data.clientes.retencion_islr_pct === "number") {
        setRetencionIslrPct(data.clientes.retencion_islr_pct);
        setAplicaRetencionIslr(true);
      }
    } else if (data.aplica_retenciones) {
      if (typeof data.retencion_iva_pct === "number" && data.retencion_iva_pct > 0) {
        setAplicaRetencionIva(true);
        setRetencionIvaPct(data.retencion_iva_pct);
      }
      if (typeof data.retencion_islr_pct === "number" && data.retencion_islr_pct > 0) {
        setAplicaRetencionIslr(true);
        setRetencionIslrPct(data.retencion_islr_pct);
      }
    }

    // Detectar si la cotización original se emitió exenta / sin IVA
    const subCot = Number(data.subtotal || 0);
    const descCot = Number(data.descuento || 0);
    const baseCot = Math.max(0, subCot - descCot);
    if (baseCot > 0 && Number(data.total || 0) > 0) {
      const sinIva = Math.abs(Number(data.total) - baseCot) < 0.02;
      setAplicaIva(!sinIva);
      if (!sinIva) {
        const pctDetectado = Math.round(((Number(data.total) - baseCot) / baseCot) * 100);
        if (pctDetectado > 0 && pctDetectado <= 30) {
          setIvaPct(pctDetectado);
        }
      }
    }
  };

  // ── Venta directa: agregar producto ──
  const agregarProductoDirecto = (p: Producto) => {
    const pBcv = p.precio_bcv && p.precio_bcv > 0
      ? p.precio_bcv
      : (p.precio_costo > 0 ? Math.round((p.precio_costo / (1 - 0.38)) * 100) / 100 : Math.round(p.precio_venta * 1.15 * 100) / 100);
    const pDivisas = p.precio_venta;
    const precioUnitario = tipoUtilidad === "BCV" ? pBcv : pDivisas;

    const existe = lineasDirectas.findIndex(l => l.producto_id === p.id);
    if (existe >= 0) {
      // Incrementar cantidad si ya existe
      setLineasDirectas(prev => prev.map((l, i) =>
        i === existe ? { ...l, cantidad: l.cantidad + 1, subtotal: (l.cantidad + 1) * l.precio_unitario } : l
      ));
    } else {
      setLineasDirectas(prev => [...prev, {
        id:             tempId(),
        producto_id:    p.id,
        codigo_sku:     p.codigo_sku,
        descripcion:    `${p.codigo_sku} – ${p.nombre}`,
        cantidad:       1,
        precio_unitario: precioUnitario,
        subtotal:       precioUnitario,
        tipo_item:      "producto",
        precio_divisas: pDivisas,
        precio_bcv:     pBcv,
      }]);
    }
  };

  const agregarConceptoLibre = () => {
    if (!conceptoDesc.trim() || conceptoPrecio <= 0) return;
    setLineasDirectas(prev => [...prev, {
      id:             tempId(),
      producto_id:    "",
      codigo_sku:     "LIBRE",
      descripcion:    conceptoDesc.trim(),
      cantidad:       conceptoCant,
      precio_unitario: conceptoPrecio,
      subtotal:       conceptoCant * conceptoPrecio,
      tipo_item:      "servicio", // Para que no descuente stock
    }]);
    setConceptoDesc("");
    setConceptoCant(1);
    setConceptoPrecio(0);
  };

  const cambiarCantidad = (id: string, delta: number) => {
    setLineasDirectas(prev => prev
      .map(l => l.id === id
        ? { ...l, cantidad: Math.max(1, l.cantidad + delta), subtotal: Math.max(1, l.cantidad + delta) * l.precio_unitario }
        : l
      )
    );
  };

  const quitarLinea = (id: string) => setLineasDirectas(prev => prev.filter(l => l.id !== id));

  // ── Drag & Drop y Reordenamiento de Carrito ──
  const [draggedFactIdx, setDraggedFactIdx] = useState<number | null>(null);
  const [dragOverFactIdx, setDragOverFactIdx] = useState<number | null>(null);

  const reorderLineaDirecta = (fromIndex: number, toIndex: number) => {
    setLineasDirectas(prev => {
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  };

  const moverLineaDirecta = (index: number, direccion: -1 | 1) => {
    const target = index + direccion;
    if (target >= 0 && target < lineasDirectas.length) {
      reorderLineaDirecta(index, target);
    }
  };

  const startDragFact = (index: number, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    setDraggedFactIdx(index);
    setDragOverFactIdx(index);

    let currentOver = index;

    const onPointerMove = (evt: PointerEvent) => {
      evt.preventDefault();
      const el = document.elementFromPoint(evt.clientX, evt.clientY);
      const row = el?.closest("[data-fact-index]");
      if (row) {
        const idxAttr = row.getAttribute("data-fact-index");
        if (idxAttr !== null) {
          const tIdx = parseInt(idxAttr, 10);
          if (!isNaN(tIdx) && tIdx !== currentOver) {
            currentOver = tIdx;
            setDragOverFactIdx(tIdx);
          }
        }
      }
    };

    const onPointerUp = (evt: PointerEvent) => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      document.body.style.removeProperty("cursor");
      document.body.style.removeProperty("user-select");

      const el = document.elementFromPoint(evt.clientX, evt.clientY);
      const row = el?.closest("[data-fact-index]");
      let finalTarget = currentOver;
      if (row) {
        const idxAttr = row.getAttribute("data-fact-index");
        if (idxAttr !== null) {
          const tIdx = parseInt(idxAttr, 10);
          if (!isNaN(tIdx)) finalTarget = tIdx;
        }
      }

      if (finalTarget !== null && finalTarget !== index && finalTarget >= 0 && finalTarget < lineasDirectas.length) {
        reorderLineaDirecta(index, finalTarget);
      }

      setDraggedFactIdx(null);
      setDragOverFactIdx(null);
    };

    document.body.style.cursor = "grabbing";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
  };

  const totalDirecto = lineasDirectas.reduce((s, l) => s + l.subtotal, 0);

  const [aplicaIva, setAplicaIva]       = useState(true);
  const [ivaPct, setIvaPct]             = useState(16);
  const [aplicaIgtf, setAplicaIgtf]     = useState(false);
  const [igtfPct, setIgtfPct]           = useState(3);

  // ── Retenciones Fiscales (Contribuyente Especial) ──
  const [aplicaRetencionIva, setAplicaRetencionIva]   = useState(false);
  const [retencionIvaPct, setRetencionIvaPct]         = useState(75);
  const [aplicaRetencionIslr, setAplicaRetencionIslr] = useState(false);
  const [retencionIslrPct, setRetencionIslrPct]       = useState(2);

  // Sincronizar IGTF sugerido al cambiar método de pago (siempre editable por el usuario)
  useEffect(() => {
    const esDivisa = metodoPago === "usd_efectivo" || metodoPago === "zelle" || metodoPago === "binance";
    setAplicaIgtf(esDivisa);
  }, [metodoPago]);

  // ── Cálculos fiscales comunes (Bimoneda USD / VES) ──
  const baseCotizacionUsd = (() => {
    if (!cotizacion) return 0;
    const sub = Number(cotizacion.subtotal || 0);
    const desc = Number(cotizacion.descuento || 0);
    if (sub > 0) return Math.max(0, sub - desc);
    const sumaDetalles = (cotizacion.cotizacion_detalles || []).reduce(
      (s: number, d: any) => s + Number(d.cantidad || 1) * Number(d.precio_unitario || 0),
      0
    );
    if (sumaDetalles > 0) return Math.max(0, sumaDetalles - desc);
    return Number(cotizacion.total || 0);
  })();

  const subtotalUsd  = round2(modo === "desde_cotizacion" ? baseCotizacionUsd : totalDirecto);
  const factorTasa   = tasaBcv > 0 ? tasaBcv : 1;
  const subtotalBs   = round2(subtotalUsd * factorTasa);

  // Impuestos en USD (Ley IGTF: 3% sobre el total pagado en divisas, es decir Base Imponible + IVA)
  const ivaUsd       = aplicaIva ? round2(subtotalUsd * (ivaPct / 100)) : 0;
  const baseIgtfUsd  = round2(subtotalUsd + ivaUsd);
  const igtfUsd      = aplicaIgtf ? round2(baseIgtfUsd * (igtfPct / 100)) : 0;
  const totalUsd     = round2(subtotalUsd + ivaUsd + igtfUsd);

  // Impuestos en Bs
  const ivaBs        = aplicaIva ? round2(subtotalBs * (ivaPct / 100)) : 0;
  const baseIgtfBs   = round2(subtotalBs + ivaBs);
  const igtfBs       = aplicaIgtf ? round2(baseIgtfBs * (igtfPct / 100)) : 0;
  const totalBs      = round2(subtotalBs + ivaBs + igtfBs);

  // Base de servicios para Retención ISLR (Decreto 1.808 Art. 9: aplica sobre servicios/mano de obra)
  const lineasActivas = modo === "desde_cotizacion" ? (cotizacion?.cotizacion_detalles || []) : lineasDirectas;
  const sumaLineasBruto = round2(
    lineasActivas.reduce((s: number, l: any) => s + Number(l.cantidad || 1) * Number(l.precio_unitario || 0), 0)
  );
  const sumaServiciosBruto = round2(
    lineasActivas
      .filter((l: any) => l.tipo_item === "servicio")
      .reduce((s: number, l: any) => s + Number(l.cantidad || 1) * Number(l.precio_unitario || 0), 0)
  );
  const factorDescFac = sumaLineasBruto > 0 ? subtotalUsd / sumaLineasBruto : 1;
  const baseIslrUsd = sumaServiciosBruto > 0 ? round2(sumaServiciosBruto * factorDescFac) : subtotalUsd;
  const baseIslrBs  = round2(baseIslrUsd * factorTasa);

  // ── Retenciones USD ──
  const retencionIvaUsd  = (aplicaIva && aplicaRetencionIva) ? round2(ivaUsd * (retencionIvaPct / 100)) : 0;
  const retencionIslrUsd = aplicaRetencionIslr ? round2(baseIslrUsd * (retencionIslrPct / 100)) : 0;
  const totalNetoUsd     = round2(Math.max(0, totalUsd - retencionIvaUsd - retencionIslrUsd));

  // ── Retenciones Bs ──
  const retencionIvaBs  = (aplicaIva && aplicaRetencionIva) ? round2(ivaBs * (retencionIvaPct / 100)) : 0;
  const retencionIslrBs = aplicaRetencionIslr ? round2(baseIslrBs * (retencionIslrPct / 100)) : 0;
  const totalNetoBs     = round2(Math.max(0, totalBs - retencionIvaBs - retencionIslrBs));

  // ── Descontar stock de un array de líneas ──
  const descontarStock = async (lineas: { producto_id?: string; item_id?: string; descripcion?: string; cantidad: number; tipo_item?: string }[]) => {
    for (const linea of lineas) {
      // Sólo descontamos productos (no servicios)
      if (linea.tipo_item && linea.tipo_item !== "producto") continue;

      const pid = linea.producto_id || linea.item_id;
      if (!pid) continue;

      // Leer stock actual y decrementar
      const { data: prod } = await supabase
        .from("productos")
        .select("stock")
        .eq("id", pid)
        .single();

      if (!prod) continue;

      const nuevoStock = Math.max(0, (prod.stock ?? 0) - linea.cantidad);
      await supabase
        .from("productos")
        .update({ stock: nuevoStock })
        .eq("id", pid);
    }
  };

  // ── Generar factura desde cotización ──
  const generarDesdeCotizacion = async () => {
    if (!cotizacion) return;
    if (moneda === "VES" && tasaBcv <= 0) {
      alert("Por favor ingresa la tasa de cambio para emitir la factura en Bolívares.");
      return;
    }
    setGenerando(true);
    setError(null);

    try {
      const { data: numFactura, error: rpcErr } = await supabase.rpc("next_factura_number");
      if (rpcErr) throw new Error("Error al generar número de factura: " + rpcErr.message);

      const infoRetenciones = [
        aplicaRetencionIva && (moneda === "USD" ? retencionIvaUsd > 0 : retencionIvaBs > 0)
          ? `Ret. IVA ${retencionIvaPct}% (-${moneda === "USD" ? formatUSD(retencionIvaUsd) : "Bs. " + retencionIvaBs.toFixed(2)})`
          : null,
        aplicaRetencionIslr && (moneda === "USD" ? retencionIslrUsd > 0 : retencionIslrBs > 0)
          ? `Ret. ISLR ${retencionIslrPct}% (-${moneda === "USD" ? formatUSD(retencionIslrUsd) : "Bs. " + retencionIslrBs.toFixed(2)})`
          : null,
        (aplicaRetencionIva || aplicaRetencionIslr)
          ? `Neto: ${moneda === "USD" ? formatUSD(totalNetoUsd) : "Bs. " + totalNetoBs.toFixed(2)}`
          : null
      ].filter(Boolean).join(" | ");

      const modoFactura: ModoCotizacion = moneda === "VES" 
        ? "VES" 
        : (tipoUtilidad === "BCV" ? "USD_BCV" : "USD_DIVISAS");

      const tagsMoneda = [
        `[MODO_FACTURA:${modoFactura}]`,
        `[UTILIDAD:${tipoUtilidad}]`,
        `[MONEDA:${moneda}]`,
        `[TASA_BCV:${tasaBcv}]`,
        !mostrarNotaBcv ? `[SIN_NOTA_BCV]` : null,
      ].filter(Boolean).join(" ");

      const notasFinales = [
        tagsMoneda,
        infoRetenciones,
        cotizacion.notas || ""
      ].filter(Boolean).join(" | ").trim();

      const facturaPayload: any = {
        cotizacion_id: cotizacion.id,
        numero_factura: numFactura,
        tasa_bcv:       tasaBcv || 0,
        metodo_pago:    metodoPago,
        aplica_igtf:    aplicaIgtf,
        aplica_iva:     aplicaIva,
        subtotal_usd:   subtotalUsd,
        subtotal_bs:    subtotalBs,
        iva_bs:         ivaBs,
        igtf_bs:        igtfBs,
        total_bs:       totalBs,
        aplica_retencion_iva: aplicaRetencionIva,
        retencion_iva_pct: retencionIvaPct,
        retencion_iva_bs: retencionIvaBs,
        aplica_retencion_islr: aplicaRetencionIslr,
        retencion_islr_pct: retencionIslrPct,
        retencion_islr_bs: retencionIslrBs,
        total_neto_bs: totalNetoBs,
        notas: notasFinales,
      };

      let factData = null;
      const { data: resData, error: insErr } = await supabase.from("facturas").insert([facturaPayload]).select().single();

      if (insErr) {
        if (insErr.code === "23505") throw new Error("Esta cotización ya fue facturada.");
        // Fallback por si la base de datos no tiene las columnas de retención aún
        const fallbackPayload = {
          cotizacion_id: cotizacion.id,
          numero_factura: numFactura,
          tasa_bcv:       tasaBcv || 0,
          metodo_pago:    metodoPago,
          aplica_igtf:    aplicaIgtf,
          aplica_iva:     aplicaIva,
          subtotal_usd:   subtotalUsd,
          subtotal_bs:    subtotalBs,
          iva_bs:         ivaBs,
          igtf_bs:        igtfBs,
          total_bs:       totalBs,
          notas: notasFinales,
        };
        const { data: fallbackData, error: fbErr } = await supabase.from("facturas").insert([fallbackPayload]).select().single();
        if (fbErr) throw new Error("Error al guardar factura: " + fbErr.message);
        factData = fallbackData;
      } else {
        factData = resData;
      }

      // ✅ Guardar los detalles en factura_detalles
      const detallesCot = cotizacion.cotizacion_detalles ?? [];
      if (factData && detallesCot.length > 0) {
        const detallesToInsert = detallesCot.map((d: any, idx: number) => ({
          factura_id:      factData.id,
          descripcion:     d.descripcion,
          cantidad:        d.cantidad,
          precio_unitario: d.precio_unitario,
          subtotal:        d.subtotal,
          tipo_item:       d.tipo_item || "producto",
          producto_id:     d.producto_id || d.item_id || null,
          orden:           idx
        }));
        await supabase.from("factura_detalles").insert(detallesToInsert);
      }

      // Marcar cotización como facturada
      await supabase.from("cotizaciones").update({ estado: "facturada" }).eq("id", cotizacion.id);

      // ✅ Descontar stock por cada línea de la cotización
      await descontarStock(cotizacion.cotizacion_detalles ?? []);

      setFacturaGenerada(numFactura);

      // Generar PDF
      const { exportarFacturaFiscalPDF } = await import("@/components/pdf/FacturaFiscalPDF");
      await exportarFacturaFiscalPDF({
        numeroFactura:  numFactura,
        numeroControl:  `00-${numFactura.split("-")[2]}`,
        fecha:          new Date(),
        cliente:        cotizacion.clientes,
        lineas:         cotizacion.cotizacion_detalles,
        moneda,
        modoFactura,
        mostrarNotaBcv,
        tasaBcv:        tasaBcv || 1,
        subtotalBs,
        ivaBs,
        ivaPct,
        igtfBs,
        igtfPct,
        totalBs,
        subtotalUsd,
        ivaUsd,
        igtfUsd,
        totalUsd,
        aplicaIgtf,
        aplicaRetencionIva,
        retencionIvaPct,
        retencionIvaBs,
        retencionIvaUsd,
        aplicaRetencionIslr,
        retencionIslrPct,
        retencionIslrBs,
        retencionIslrUsd,
        totalNetoBs,
        totalNetoUsd,
      });

    } catch (err: any) {
      setError(err.message || "Error desconocido al facturar.");
    } finally {
      setGenerando(false);
    }
  };

  // ── Generar factura directa ──
  const generarFacturaDirecta = async () => {
    if (lineasDirectas.length === 0) return;
    if (moneda === "VES" && tasaBcv <= 0) {
      alert("Por favor ingresa la tasa de cambio para emitir la factura en Bolívares.");
      return;
    }
    setGenerando(true);
    setError(null);

    try {
      const { data: numFactura, error: rpcErr } = await supabase.rpc("next_factura_number");
      if (rpcErr) throw new Error("Error al generar número de factura: " + rpcErr.message);

      const nombreCliente = clienteDirecto?.empresa || clienteDirecto?.contacto || "Cliente General";
      const rifCliente    = clienteDirecto?.rif_cedula || "";

      const infoRetenciones = [
        aplicaRetencionIva && (moneda === "USD" ? retencionIvaUsd > 0 : retencionIvaBs > 0)
          ? `Ret. IVA ${retencionIvaPct}% (-${moneda === "USD" ? formatUSD(retencionIvaUsd) : "Bs. " + retencionIvaBs.toFixed(2)})`
          : null,
        aplicaRetencionIslr && (moneda === "USD" ? retencionIslrUsd > 0 : retencionIslrBs > 0)
          ? `Ret. ISLR ${retencionIslrPct}% (-${moneda === "USD" ? formatUSD(retencionIslrUsd) : "Bs. " + retencionIslrBs.toFixed(2)})`
          : null,
        (aplicaRetencionIva || aplicaRetencionIslr)
          ? `Neto: ${moneda === "USD" ? formatUSD(totalNetoUsd) : "Bs. " + totalNetoBs.toFixed(2)}`
          : null
      ].filter(Boolean).join(" | ");

      const modoFactura: ModoCotizacion = moneda === "VES" 
        ? "VES" 
        : (tipoUtilidad === "BCV" ? "USD_BCV" : "USD_DIVISAS");

      const tagsMoneda = [
        `[MODO_FACTURA:${modoFactura}]`,
        `[UTILIDAD:${tipoUtilidad}]`,
        `[MONEDA:${moneda}]`,
        `[TASA_BCV:${tasaBcv}]`,
        !mostrarNotaBcv ? `[SIN_NOTA_BCV]` : null,
      ].filter(Boolean).join(" ");

      const notasFinales = [
        tagsMoneda,
        infoRetenciones ? `Venta directa [${infoRetenciones}]` : "Venta directa sin cotización previa"
      ].filter(Boolean).join(" | ").trim();

      const directPayload: any = {
        cotizacion_id:  null,
        numero_factura: numFactura,
        tasa_bcv:       tasaBcv || 0,
        metodo_pago:    metodoPago,
        aplica_igtf:    aplicaIgtf,
        aplica_iva:     aplicaIva,
        subtotal_usd:   subtotalUsd,
        subtotal_bs:    subtotalBs,
        iva_bs:         ivaBs,
        igtf_bs:        igtfBs,
        total_bs:       totalBs,
        cliente_nombre: nombreCliente,
        cliente_rif:    rifCliente,
        aplica_retencion_iva: aplicaRetencionIva,
        retencion_iva_pct: retencionIvaPct,
        retencion_iva_bs: retencionIvaBs,
        aplica_retencion_islr: aplicaRetencionIslr,
        retencion_islr_pct: retencionIslrPct,
        retencion_islr_bs: retencionIslrBs,
        total_neto_bs: totalNetoBs,
        notas: notasFinales,
      };

      let factData = null;
      const { data: resData, error: insErr } = await supabase.from("facturas").insert([directPayload]).select().single();

      if (insErr) {
        // Fallback por si la base de datos no tiene las columnas de retención aún
        const fbPayload = {
          cotizacion_id:  null,
          numero_factura: numFactura,
          tasa_bcv:       tasaBcv || 0,
          metodo_pago:    metodoPago,
          aplica_igtf:    aplicaIgtf,
          aplica_iva:     aplicaIva,
          subtotal_usd:   subtotalUsd,
          subtotal_bs:    subtotalBs,
          iva_bs:         ivaBs,
          igtf_bs:        igtfBs,
          total_bs:       totalBs,
          cliente_nombre: nombreCliente,
          cliente_rif:    rifCliente,
          notas: notasFinales,
        };
        const { data: fbData, error: fbErr } = await supabase.from("facturas").insert([fbPayload]).select().single();
        if (fbErr) throw new Error("Error al guardar factura: " + fbErr.message);
        factData = fbData;
      } else {
        factData = resData;
      }

      // ✅ Guardar los detalles en factura_detalles para las estadísticas
      if (factData && lineasDirectas.length > 0) {
        const detallesToInsert = lineasDirectas.map((l, idx) => ({
          factura_id:      factData.id,
          descripcion:     l.descripcion,
          cantidad:        l.cantidad,
          precio_unitario: l.precio_unitario,
          subtotal:        l.subtotal,
          tipo_item:       l.tipo_item || "producto",
          producto_id:     l.producto_id || null,
          orden:           idx
        }));
        await supabase.from("factura_detalles").insert(detallesToInsert);
      }

      // ✅ Descontar stock
      await descontarStock(lineasDirectas);

      setFacturaGenerada(numFactura);

      // Generar PDF con todos los datos del cliente
      const clientePDF = {
        empresa:    nombreCliente,
        rif_cedula: rifCliente || "V-00000000",
        contacto:   clienteDirecto?.contacto || nombreCliente,
        email:      clienteDirecto?.email    || "",
        telefono:   clienteDirecto?.telefono || "",
        direccion:  clienteDirecto?.direccion || "",
      };

      const { exportarFacturaFiscalPDF } = await import("@/components/pdf/FacturaFiscalPDF");
      await exportarFacturaFiscalPDF({
        numeroFactura:  numFactura,
        numeroControl:  `00-${numFactura.split("-")[2]}`,
        fecha:          new Date(),
        cliente:        clientePDF,
        lineas:         lineasDirectas.map(l => ({
          descripcion:     l.descripcion,
          cantidad:        l.cantidad,
          precio_unitario: l.precio_unitario,
          subtotal:        l.subtotal,
          tipo_item:       "producto",
        })),
        moneda,
        modoFactura,
        mostrarNotaBcv,
        tasaBcv:        tasaBcv || 1,
        subtotalBs,
        ivaBs,
        ivaPct,
        igtfBs,
        igtfPct,
        totalBs,
        subtotalUsd,
        ivaUsd,
        igtfUsd,
        totalUsd,
        aplicaIgtf,
        aplicaRetencionIva,
        retencionIvaPct,
        retencionIvaBs,
        retencionIvaUsd,
        aplicaRetencionIslr,
        retencionIslrPct,
        retencionIslrBs,
        retencionIslrUsd,
        totalNetoBs,
        totalNetoUsd,
      });

    } catch (err: any) {
      setError(err.message || "Error desconocido al facturar.");
    } finally {
      setGenerando(false);
    }
  };

  // ── Reset ──
  const reset = () => {
    setFacturaGenerada(null);
    setCotizacion(null);
    setQuery("");
    setLineasDirectas([]);
    setClienteDirecto(null);
    setError(null);
    setTasaBcv(0);
    setAplicaIva(true);
    setIvaPct(16);
    setAplicaIgtf(false);
    setIgtfPct(3);
    setAplicaRetencionIva(false);
    setRetencionIvaPct(75);
    setAplicaRetencionIslr(false);
    setRetencionIslrPct(2);
  };

  // ── Formulario fiscal (compartido entre ambos modos) ──
  const FormularioFiscal = ({ onGenerar, disabled }: { onGenerar: () => void; disabled: boolean }) => (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--ts-border)] pb-3">
        <h4 className="text-sm font-bold text-[var(--ts-text-primary)] uppercase tracking-wide">
          Configuración Fiscal y Moneda de Emisión
        </h4>
        <span className="text-xs font-medium text-[var(--ts-text-muted)]">
          Providencia SENIAT SNAT/2011/00071
        </span>
      </div>

      {/* ── 1. Selector de Estructura de Utilidad (según método de pago) ── */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold text-[var(--ts-text-primary)] uppercase tracking-wide">
            1. Estructura de Utilidad (Según Forma de Pago del Cliente)
          </label>
          <span className="text-[10px] text-[var(--ts-text-muted)] font-semibold">
            {modo === "desde_cotizacion" ? "Sincronizada con la cotización" : "Afecta los precios de venta"}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleCambioTipoUtilidad("BCV")}
            className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
              tipoUtilidad === "BCV"
                ? "border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500"
                : "border-[var(--ts-border)] bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-2)]"
            }`}
          >
            <div className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
              tipoUtilidad === "BCV" ? "border-cyan-500" : "border-[var(--ts-border)]"
            }`}>
              {tipoUtilidad === "BCV" && <div className="w-2 h-2 rounded-full bg-cyan-500" />}
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-bold text-[var(--ts-text-primary)]">Utilidad BCV (~38%)</span>
                <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  Pago en Bolívares
                </span>
              </div>
              <p className="text-xs text-[var(--ts-text-muted)] mt-1">
                Utilidad calculada con fórmula BCV para transferencias o Pago Móvil. Protege el margen contra devaluación.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleCambioTipoUtilidad("DIVISAS")}
            className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
              tipoUtilidad === "DIVISAS"
                ? "border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500"
                : "border-[var(--ts-border)] bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-2)]"
            }`}
          >
            <div className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
              tipoUtilidad === "DIVISAS" ? "border-emerald-500" : "border-[var(--ts-border)]"
            }`}>
              {tipoUtilidad === "DIVISAS" && <div className="w-2 h-2 rounded-full bg-emerald-500" />}
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-bold text-[var(--ts-text-primary)]">Utilidad Divisas (~28%)</span>
                <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Descuento en Divisas
                </span>
              </div>
              <p className="text-xs text-[var(--ts-text-muted)] mt-1">
                Aplica la utilidad especial con descuento para clientes que pagan en Dólares Efectivo, Zelle o Binance.
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* ── 2. Selector de Moneda de Emisión Fiscal (SENIAT) ── */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-[var(--ts-text-primary)] uppercase tracking-wide">
          2. Moneda de Emisión Fiscal de la Factura (SENIAT)
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => { setMoneda("VES"); setMostrarNotaBcv(true); }}
            className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
              moneda === "VES"
                ? "border-[var(--ts-red)] bg-[var(--ts-red)]/10 ring-1 ring-[var(--ts-red)]"
                : "border-[var(--ts-border)] bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-2)]"
            }`}
          >
            <div className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
              moneda === "VES" ? "border-[var(--ts-red)]" : "border-[var(--ts-border)]"
            }`}>
              {moneda === "VES" && <div className="w-2 h-2 rounded-full bg-[var(--ts-red)]" />}
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-bold text-[var(--ts-text-primary)]">Bolívares (Bs. / VES)</span>
                <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20">
                  Requerido por Ley
                </span>
              </div>
              <p className="text-xs text-[var(--ts-text-muted)] mt-1">
                Todo el documento se expresa 100% en Bolívares (Bs.) al cambio oficial BCV. Aplica tanto si el cliente pagó en Bs. como si pagó en divisas pero se factura legalmente en Bs.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMoneda("USD")}
            className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
              moneda === "USD"
                ? "border-[var(--ts-red)] bg-[var(--ts-red)]/10 ring-1 ring-[var(--ts-red)]"
                : "border-[var(--ts-border)] bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-2)]"
            }`}
          >
            <div className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
              moneda === "USD" ? "border-[var(--ts-red)]" : "border-[var(--ts-border)]"
            }`}>
              {moneda === "USD" && <div className="w-2 h-2 rounded-full bg-[var(--ts-red)]" />}
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-bold text-[var(--ts-text-primary)]">Dólares ($ / USD)</span>
                <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  Operación en Divisas
                </span>
              </div>
              <p className="text-xs text-[var(--ts-text-muted)] mt-1">
                Expresada formalmente en USD ($). Permite desglosar IGTF (3%) y nota de cambio referencial.
              </p>
            </div>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Tasa BCV */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-[var(--ts-text-muted)]">
              {moneda === "USD" ? "Tasa de Cambio Referencial (Opcional)" : "Tasa de Cambio Oficial BCV (Requerida)"}
            </label>
            {moneda === "USD" ? (
              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">Opcional en USD</span>
            ) : (
              <span className="text-[10px] text-emerald-400 font-medium">Oficial del día</span>
            )}
          </div>
          <div className="relative">
            <input
              type="number" step="0.01"
              placeholder={moneda === "USD" ? "Opcional (no afecta montos USD)" : "Ingrese tasa de cambio..."}
              value={tasaBcv || ""}
              onChange={e => setTasaBcv(parseFloat(e.target.value) || 0)}
              className="w-full pl-3 pr-10 py-2 border border-[var(--ts-border)] rounded-lg text-sm focus:outline-none focus:border-[var(--ts-red)] bg-[var(--ts-surface)]"
            />
            <button
              type="button" onClick={fetchBCVRate} disabled={cargandoTasa}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--ts-red)] hover:text-red-700 disabled:opacity-50"
              title="Obtener tasa oficial BCV"
            >
              <RefreshCw className={`w-4 h-4 ${cargandoTasa ? "animate-spin" : ""}`} />
            </button>
          </div>
          <p className="text-[10px] text-[var(--ts-text-muted)] mt-1">
            {moneda === "USD"
              ? "En facturas en USD los cálculos se efectúan directamente en dólares."
              : "Se obtiene automáticamente de DolarAPI o puede ingresarse manualmente."}
          </p>
        </div>

        {/* Método de pago */}
        <div>
          <label className="block text-xs font-semibold text-[var(--ts-text-muted)] mb-1">Método de Pago</label>
          <select
            value={metodoPago}
            onChange={e => handleMetodoPagoChange(e.target.value as any)}
            className="w-full px-3 py-2 border border-[var(--ts-border)] rounded-lg text-sm focus:outline-none focus:border-[var(--ts-red)] bg-[var(--ts-surface)]"
          >
            <option value="bs_transferencia">Transferencia / Pago Móvil (Bolívares)</option>
            <option value="usd_efectivo">Efectivo (Divisas)</option>
            <option value="zelle">Zelle / Transferencia Internacional</option>
            <option value="binance">Binance (USDT)</option>
          </select>
          <p className="text-[10px] text-[var(--ts-text-muted)] mt-1">
            {aplicaIgtf ? `Aplica recargo del ${igtfPct}% por IGTF.` : "No aplica IGTF."}
          </p>
        </div>

        {/* Aviso de leyenda BCV / Opciones según moneda */}
        <div className="md:col-span-2">
          {moneda === "USD" ? (
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <strong>Aviso Legal BCV Excluido:</strong> Al facturar en Dólares ($), el PDF no incluirá la leyenda de cobro obligatorio a tasa oficial BCV. Esto evita inconsistencias con clientes que paguen en efectivo o a tasas pactadas previamente.
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 p-3 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-lg">
              <input
                id="check-nota-bcv"
                type="checkbox"
                checked={mostrarNotaBcv}
                onChange={e => setMostrarNotaBcv(e.target.checked)}
                className="mt-0.5 rounded border-[var(--ts-border)] text-[var(--ts-red)] focus:ring-[var(--ts-red)] w-4 h-4 cursor-pointer"
              />
              <label htmlFor="check-nota-bcv" className="cursor-pointer">
                <span className="text-xs font-bold text-[var(--ts-text-primary)] block">
                  Imprimir leyenda legal de Tasa Oficial BCV en el PDF
                </span>
                <span className="text-[11px] text-[var(--ts-text-muted)]">
                  {mostrarNotaBcv
                    ? "Se imprimirá la cláusula: «Tasa oficial de cambio BCV del día: XX Bs/USD...»"
                    : "No se imprimirá la leyenda de cobro obligatorio a tasa BCV (útil si utilizas una tasa acordada diferente)."}
                </span>
              </label>
            </div>
          )}
        </div>

        {/* ── Impuestos y Retenciones Fiscales ── */}
        <div className="md:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--ts-border)] pb-2 gap-2">
            <div>
              <span className="text-xs font-bold text-[var(--ts-text-primary)] uppercase tracking-wide">
                Impuestos y Retenciones Fiscales
              </span>
              <p className="text-[10px] text-[var(--ts-text-muted)]">
                Personaliza alícuotas libremente o apaga los que no apliquen
              </p>
            </div>
            {/* Presets rápidos */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setAplicaIva(true);
                  setIvaPct(16);
                  setAplicaIgtf(true);
                  setIgtfPct(3);
                  setAplicaRetencionIva(true);
                  setRetencionIvaPct(75);
                  setAplicaRetencionIslr(true);
                  setRetencionIslrPct(2);
                }}
                className="text-[11px] px-2.5 py-1 rounded bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-2)] border border-[var(--ts-border)] font-semibold text-[var(--ts-text-primary)] transition-colors shadow-sm"
                title="Activar IVA (16%), IGTF (3%), Ret. IVA (75%) y Ret. ISLR (2%)"
              >
                + Incluir Todo
              </button>
              <button
                type="button"
                onClick={() => {
                  setAplicaIva(true);
                  setIvaPct(16);
                  setAplicaIgtf(false);
                  setAplicaRetencionIva(false);
                  setAplicaRetencionIslr(false);
                }}
                className="text-[11px] px-2.5 py-1 rounded bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)] transition-colors"
              >
                Solo IVA (16%)
              </button>
              <button
                type="button"
                onClick={() => {
                  setAplicaIva(false);
                  setAplicaIgtf(false);
                  setAplicaRetencionIva(false);
                  setAplicaRetencionIslr(false);
                }}
                className="text-[11px] px-2.5 py-1 rounded bg-[var(--ts-surface)] hover:bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-[var(--ts-text-muted)] hover:text-red-500 transition-colors"
              >
                Apagar Todos
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. IVA */}
            <div className={`p-4 rounded-xl border transition-all ${
              aplicaIva
                ? "bg-[var(--ts-surface-2)] border-[var(--ts-border)]"
                : "bg-[var(--ts-surface)] border-[var(--ts-border)] opacity-60"
            }`}>
              <div className="flex items-center justify-between mb-2">
                <label className="flex items-center gap-2.5 cursor-pointer group">
                  <div className="relative">
                    <input 
                      type="checkbox" 
                      className="sr-only" 
                      checked={aplicaIva}
                      onChange={(e) => setAplicaIva(e.target.checked)}
                    />
                    <div className={`block w-9 h-5 rounded-full transition-colors ${
                      aplicaIva ? "bg-[var(--ts-red)]" : "bg-[var(--ts-border)]"
                    }`}></div>
                    <div className={`absolute left-0.5 top-0.5 bg-[var(--ts-surface)] w-4 h-4 rounded-full transition-transform ${
                      aplicaIva ? "translate-x-4" : ""
                    }`}></div>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[var(--ts-text-primary)] group-hover:text-[var(--ts-red)]">
                      IVA ({ivaPct}%)
                    </span>
                    <p className="text-[10px] text-[var(--ts-text-muted)]">Impuesto al Valor Agregado</p>
                  </div>
                </label>
                <span className="text-xs font-bold text-[var(--ts-text-primary)]">
                  {aplicaIva ? (moneda === "USD" ? formatUSD(ivaUsd) : formatBs(ivaBs)) : (moneda === "USD" ? "$0.00" : "Bs. 0,00")}
                </span>
              </div>

              {aplicaIva && (
                <div className="flex items-center justify-between pt-2 border-t border-[var(--ts-border)]">
                  <span className="text-[11px] text-[var(--ts-text-muted)]">Alícuota IVA:</span>
                  <div className="flex items-center gap-1.5">
                    {[16, 8].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setIvaPct(pct)}
                        className={`text-[11px] px-2.5 py-0.5 rounded font-bold transition-colors ${
                          ivaPct === pct
                            ? "bg-[var(--ts-red)] text-white"
                            : "bg-[var(--ts-surface)] border border-[var(--ts-border)] text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={ivaPct}
                        onChange={(e) => setIvaPct(parseFloat(e.target.value) || 0)}
                        className="w-14 text-center border border-[var(--ts-border)] rounded px-1 py-0.5 text-xs bg-[var(--ts-surface)] focus:outline-none focus:border-[var(--ts-red)]"
                      />
                      <span className="text-[11px] text-[var(--ts-text-muted)]">%</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 2. IGTF */}
            <div className={`p-4 rounded-xl border transition-all ${
              aplicaIgtf
                ? "bg-[var(--ts-surface-2)] border-[var(--ts-border)]"
                : "bg-[var(--ts-surface)] border-[var(--ts-border)] opacity-60"
            }`}>
              <div className="flex items-center justify-between mb-2">
                <label className="flex items-center gap-2.5 cursor-pointer group">
                  <div className="relative">
                    <input 
                      type="checkbox" 
                      className="sr-only" 
                      checked={aplicaIgtf}
                      onChange={(e) => setAplicaIgtf(e.target.checked)}
                    />
                    <div className={`block w-9 h-5 rounded-full transition-colors ${
                      aplicaIgtf ? "bg-[var(--ts-red)]" : "bg-[var(--ts-border)]"
                    }`}></div>
                    <div className={`absolute left-0.5 top-0.5 bg-[var(--ts-surface)] w-4 h-4 rounded-full transition-transform ${
                      aplicaIgtf ? "translate-x-4" : ""
                    }`}></div>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[var(--ts-text-primary)] group-hover:text-[var(--ts-red)]">
                      IGTF ({igtfPct}%)
                    </span>
                    <p className="text-[10px] text-[var(--ts-text-muted)]">Grandes Transacciones Financieras</p>
                  </div>
                </label>
                <span className="text-xs font-bold text-[var(--ts-text-primary)]">
                  {aplicaIgtf ? (moneda === "USD" ? formatUSD(igtfUsd) : formatBs(igtfBs)) : (moneda === "USD" ? "$0.00" : "Bs. 0,00")}
                </span>
              </div>

              {aplicaIgtf && (
                <div className="flex items-center justify-between pt-2 border-t border-[var(--ts-border)]">
                  <span className="text-[11px] text-[var(--ts-text-muted)]">Alícuota IGTF:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIgtfPct(3)}
                      className={`text-[11px] px-2.5 py-0.5 rounded font-bold transition-colors ${
                        igtfPct === 3
                          ? "bg-[var(--ts-red)] text-white"
                          : "bg-[var(--ts-surface)] border border-[var(--ts-border)] text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
                      }`}
                    >
                      3%
                    </button>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={igtfPct}
                        onChange={(e) => setIgtfPct(parseFloat(e.target.value) || 0)}
                        className="w-14 text-center border border-[var(--ts-border)] rounded px-1 py-0.5 text-xs bg-[var(--ts-surface)] focus:outline-none focus:border-[var(--ts-red)]"
                      />
                      <span className="text-[11px] text-[var(--ts-text-muted)]">%</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Retención IVA */}
            <div className={`p-4 rounded-xl border transition-all ${
              aplicaRetencionIva && aplicaIva
                ? "bg-[var(--ts-surface-2)] border-[var(--ts-red)]/40 shadow-sm"
                : "bg-[var(--ts-surface)] border-[var(--ts-border)] opacity-60"
            }`}>
              <div className="flex items-center justify-between mb-2">
                <label className="flex items-center gap-2.5 cursor-pointer group">
                  <div className="relative">
                    <input 
                      type="checkbox" 
                      className="sr-only" 
                      disabled={!aplicaIva}
                      checked={aplicaRetencionIva && aplicaIva}
                      onChange={(e) => setAplicaRetencionIva(e.target.checked)}
                    />
                    <div className={`block w-9 h-5 rounded-full transition-colors ${
                      aplicaRetencionIva && aplicaIva ? "bg-[var(--ts-red)]" : "bg-[var(--ts-border)]"
                    }`}></div>
                    <div className={`absolute left-0.5 top-0.5 bg-[var(--ts-surface)] w-4 h-4 rounded-full transition-transform ${
                      aplicaRetencionIva && aplicaIva ? "translate-x-4" : ""
                    }`}></div>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[var(--ts-text-primary)] group-hover:text-[var(--ts-red)]">
                      Retención IVA ({retencionIvaPct}%)
                    </span>
                    <p className="text-[10px] text-[var(--ts-text-muted)]">Contribuyentes Especiales (s/ IVA)</p>
                  </div>
                </label>
                {aplicaRetencionIva && aplicaIva && (
                  <span className="text-xs font-bold text-[var(--ts-red)]">
                    -{moneda === "USD" ? formatUSD(retencionIvaUsd) : formatBs(retencionIvaBs)}
                  </span>
                )}
              </div>

              {aplicaRetencionIva && aplicaIva && (
                <div className="flex items-center justify-between pt-2 border-t border-[var(--ts-border)]">
                  <span className="text-[11px] text-[var(--ts-text-muted)]">Alícuota Retención:</span>
                  <div className="flex items-center gap-1.5">
                    {[75, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setRetencionIvaPct(pct)}
                        className={`text-[11px] px-2.5 py-0.5 rounded font-bold transition-colors ${
                          retencionIvaPct === pct
                            ? "bg-[var(--ts-red)] text-white"
                            : "bg-[var(--ts-surface)] border border-[var(--ts-border)] text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={retencionIvaPct}
                        onChange={(e) => setRetencionIvaPct(parseFloat(e.target.value) || 0)}
                        className="w-14 text-center border border-[var(--ts-border)] rounded px-1 py-0.5 text-xs bg-[var(--ts-surface)] focus:outline-none focus:border-[var(--ts-red)]"
                      />
                      <span className="text-[11px] text-[var(--ts-text-muted)]">%</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Retención ISLR */}
            <div className={`p-4 rounded-xl border transition-all ${
              aplicaRetencionIslr
                ? "bg-[var(--ts-surface-2)] border-[var(--ts-red)]/40 shadow-sm"
                : "bg-[var(--ts-surface)] border-[var(--ts-border)] opacity-60"
            }`}>
              <div className="flex items-center justify-between mb-2">
                <label className="flex items-center gap-2.5 cursor-pointer group">
                  <div className="relative">
                    <input 
                      type="checkbox" 
                      className="sr-only" 
                      checked={aplicaRetencionIslr}
                      onChange={(e) => setAplicaRetencionIslr(e.target.checked)}
                    />
                    <div className={`block w-9 h-5 rounded-full transition-colors ${
                      aplicaRetencionIslr ? "bg-[var(--ts-red)]" : "bg-[var(--ts-border)]"
                    }`}></div>
                    <div className={`absolute left-0.5 top-0.5 bg-[var(--ts-surface)] w-4 h-4 rounded-full transition-transform ${
                      aplicaRetencionIslr ? "translate-x-4" : ""
                    }`}></div>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-[var(--ts-text-primary)] group-hover:text-[var(--ts-red)]">
                      Retención ISLR ({retencionIslrPct}%)
                    </span>
                    <p className="text-[10px] text-[var(--ts-text-muted)]">Contribuyentes Especiales (s/ Base)</p>
                  </div>
                </label>
                {aplicaRetencionIslr && (
                  <span className="text-xs font-bold text-[var(--ts-red)]">
                    -{moneda === "USD" ? formatUSD(retencionIslrUsd) : formatBs(retencionIslrBs)}
                  </span>
                )}
              </div>

              {aplicaRetencionIslr && (
                <div className="flex items-center justify-between pt-2 border-t border-[var(--ts-border)]">
                  <span className="text-[11px] text-[var(--ts-text-muted)]">Alícuota Retención:</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 5].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setRetencionIslrPct(pct)}
                        className={`text-[11px] px-2.5 py-0.5 rounded font-bold transition-colors ${
                          retencionIslrPct === pct
                            ? "bg-[var(--ts-red)] text-white"
                            : "bg-[var(--ts-surface)] border border-[var(--ts-border)] text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={retencionIslrPct}
                        onChange={(e) => setRetencionIslrPct(parseFloat(e.target.value) || 0)}
                        className="w-14 text-center border border-[var(--ts-border)] rounded px-1 py-0.5 text-xs bg-[var(--ts-surface)] focus:outline-none focus:border-[var(--ts-red)]"
                      />
                      <span className="text-[11px] text-[var(--ts-text-muted)]">%</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Resumen fiscal */}
      <div className="bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-lg p-5">
        <div className="flex items-center justify-between border-b border-[var(--ts-border)] pb-2 mb-3">
          <h5 className="text-xs font-bold text-[var(--ts-text-primary)] uppercase tracking-wide">
            Resumen a Facturar en {moneda === "USD" ? "Dólares ($)" : "Bolívares (Bs.)"}
          </h5>
          <span className="text-[11px] px-2 py-0.5 rounded font-bold bg-[var(--ts-surface)] border border-[var(--ts-border)] text-[var(--ts-text-primary)]">
            {moneda === "USD" ? "Factura en Divisas (USD)" : `Tasa: ${tasaBcv > 0 ? formatBs(tasaBcv) : "Sin definir"}`}
          </span>
        </div>

        <div className="space-y-2 text-sm">
          {moneda === "USD" ? (
            <>
              <div className="flex justify-between">
                <span className="text-[var(--ts-text-muted)]">Base Imponible (USD)</span>
                <span className="font-medium">{formatUSD(subtotalUsd)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ts-text-muted)]">IVA ({aplicaIva ? `${ivaPct}%` : "0%"})</span>
                <span className="font-medium">{formatUSD(ivaUsd)}</span>
              </div>
              {aplicaIgtf && (
                <div className="flex justify-between">
                  <span className="text-[var(--ts-text-muted)]">IGTF ({igtfPct}%)</span>
                  <span className="font-medium text-[var(--ts-red)]">{formatUSD(igtfUsd)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[var(--ts-border)] pt-2 mt-2">
                <span className="font-bold text-[var(--ts-text-primary)] text-sm">TOTAL FACTURA FISCAL</span>
                <span className="font-bold text-[var(--ts-text-primary)] text-sm">{formatUSD(totalUsd)}</span>
              </div>

              {/* Deducciones por Retenciones en USD */}
              {Boolean((aplicaRetencionIva && retencionIvaUsd > 0) || (aplicaRetencionIslr && retencionIslrUsd > 0)) && (
                <div className="border-t border-dashed border-[var(--ts-border)] pt-2 space-y-1.5">
                  {Boolean(aplicaRetencionIva && retencionIvaUsd > 0) && (
                    <div className="flex justify-between text-xs text-[var(--ts-red)]">
                      <span>(-) Retención IVA ({retencionIvaPct}%)</span>
                      <span className="font-bold">-{formatUSD(retencionIvaUsd)}</span>
                    </div>
                  )}
                  {Boolean(aplicaRetencionIslr && retencionIslrUsd > 0) && (
                    <div className="flex justify-between text-xs text-[var(--ts-red)]">
                      <span>(-) Retención ISLR ({retencionIslrPct}%)</span>
                      <span className="font-bold">-{formatUSD(retencionIslrUsd)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-2.5 rounded-lg mt-2">
                    <div>
                      <span className="block font-extrabold text-emerald-800 dark:text-emerald-300 text-sm">TOTAL NETO A COBRAR</span>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400">Monto en dólares a cobrar al cliente</span>
                    </div>
                    <span className="font-extrabold text-emerald-700 dark:text-emerald-300 text-lg">{formatUSD(totalNetoUsd)}</span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex justify-between">
                <span className="text-[var(--ts-text-muted)]">Base Imponible (USD)</span>
                <span className="font-medium">{formatUSD(subtotalUsd)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ts-text-muted)]">Base Imponible (Bs)</span>
                <span className="font-medium">{formatBs(subtotalBs)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ts-text-muted)]">IVA ({aplicaIva ? `${ivaPct}%` : "0%"})</span>
                <span className="font-medium">{formatBs(ivaBs)}</span>
              </div>
              {aplicaIgtf && (
                <div className="flex justify-between">
                  <span className="text-[var(--ts-text-muted)]">IGTF ({igtfPct}%)</span>
                  <span className="font-medium text-[var(--ts-red)]">{formatBs(igtfBs)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[var(--ts-border)] pt-2 mt-2">
                <span className="font-bold text-[var(--ts-text-primary)] text-sm">TOTAL FACTURA FISCAL</span>
                <span className="font-bold text-[var(--ts-text-primary)] text-sm">{formatBs(totalBs)}</span>
              </div>

              {/* Deducciones por Retenciones en Bs */}
              {Boolean((aplicaRetencionIva && retencionIvaBs > 0) || (aplicaRetencionIslr && retencionIslrBs > 0)) && (
                <div className="border-t border-dashed border-[var(--ts-border)] pt-2 space-y-1.5">
                  {Boolean(aplicaRetencionIva && retencionIvaBs > 0) && (
                    <div className="flex justify-between text-xs text-[var(--ts-red)]">
                      <span>(-) Retención IVA ({retencionIvaPct}%)</span>
                      <span className="font-bold">-{formatBs(retencionIvaBs)}</span>
                    </div>
                  )}
                  {Boolean(aplicaRetencionIslr && retencionIslrBs > 0) && (
                    <div className="flex justify-between text-xs text-[var(--ts-red)]">
                      <span>(-) Retención ISLR ({retencionIslrPct}%)</span>
                      <span className="font-bold">-{formatBs(retencionIslrBs)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-2.5 rounded-lg mt-2">
                    <div>
                      <span className="block font-extrabold text-emerald-800 dark:text-emerald-300 text-sm">TOTAL NETO A COBRAR</span>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400">Monto a pagar por el cliente</span>
                    </div>
                    <span className="font-extrabold text-emerald-700 dark:text-emerald-300 text-lg">{formatBs(totalNetoBs)}</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-sm text-[var(--ts-red)] bg-[var(--ts-red)]/10 p-3 rounded-lg">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      <button
        onClick={onGenerar}
        disabled={disabled || generando || (moneda === "VES" && tasaBcv <= 0)}
        className="w-full flex items-center justify-center gap-2 bg-[var(--ts-red)] hover:bg-red-700 disabled:opacity-50 text-white font-bold text-base py-4 rounded-xl transition-colors shadow-lg shadow-red-900/30"
      >
        {generando
          ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          : <FileText className="w-5 h-5" />
        }
        Emitir Factura Fiscal {moneda === "USD" ? "en Dólares ($)" : "en Bolívares (Bs)"}
      </button>
    </div>
  );

  // ── Pantalla de éxito ──
  if (facturaGenerada) {
    return (
      <div className="bg-[var(--ts-surface)] p-8 rounded-xl border border-green-200 shadow-sm text-center">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-8 h-8 text-green-600" />
        </div>
        <h3 className="text-2xl font-bold text-[var(--ts-text-primary)] mb-2">¡Factura Emitida!</h3>
        <p className="text-[var(--ts-text-muted)] mb-2">
          La factura <strong className="text-[var(--ts-text-primary)]">{facturaGenerada}</strong> se guardó y el PDF se descargó.
        </p>
        <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-4 py-2 inline-block mb-6">
          ✓ Stock actualizado automáticamente para los productos facturados.
        </p>
        <br />
        <button onClick={reset} className="text-[var(--ts-red)] hover:underline font-medium text-sm">
          Emitir otra factura
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">

      {/* ── Selector de Modo ── */}
      <div className="flex gap-2 bg-[var(--ts-surface-2)] p-1 rounded-xl">
        <button
          onClick={() => { setModo("desde_cotizacion"); setError(null); }}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all ${
            modo === "desde_cotizacion"
              ? "bg-[var(--ts-surface)] text-[var(--ts-text-primary)] shadow-sm"
              : "text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
          }`}
        >
          <FileText className="w-4 h-4" />
          Desde Cotización
        </button>
        <button
          onClick={() => { setModo("venta_directa"); setError(null); }}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all ${
            modo === "venta_directa"
              ? "bg-[var(--ts-surface)] text-[var(--ts-text-primary)] shadow-sm"
              : "text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          Venta Directa
        </button>
      </div>

      {/* ════════════════════════════════════════
          MODO 1: Desde Cotización
      ════════════════════════════════════════ */}
      {modo === "desde_cotizacion" && (
        <div className="space-y-5">
          {/* Buscador */}
          <div className="bg-[var(--ts-surface)] p-6 rounded-xl border border-[var(--ts-border)] shadow-sm">
            <h2 className="text-sm font-bold text-[var(--ts-text-primary)] uppercase tracking-wide mb-4">
              Buscar Cotización
            </h2>
            <form onSubmit={buscarCotizacion} className="flex gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ts-text-muted)]" />
                <input
                  type="text"
                  placeholder="Ej: COT-2026-001"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-3 border border-[var(--ts-border)] rounded-lg text-sm focus:outline-none focus:border-[var(--ts-red)]"
                />
              </div>
              <button
                type="submit" disabled={buscando || !query}
                className="bg-[var(--ts-text-primary)] hover:bg-black text-[var(--ts-text-primary)] px-6 py-3 rounded-lg text-sm font-semibold disabled:opacity-50 transition-colors"
              >
                {buscando ? "Buscando..." : "Buscar"}
              </button>
            </form>
            {error && (
              <div className="mt-4 flex items-center gap-2 text-sm text-[var(--ts-red)] bg-[var(--ts-red)]/10 p-3 rounded-lg">
                <AlertCircle className="w-4 h-4" /> {error}
              </div>
            )}
          </div>

          {/* Cotización encontrada */}
          {cotizacion && (
            <div className="bg-[var(--ts-surface)] rounded-xl border border-[var(--ts-border)] shadow-sm overflow-hidden">
              <div className="p-6 border-b border-[var(--ts-border)] bg-[var(--ts-surface-2)] flex justify-between items-start">
                <div>
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full ${
                      cotizacion.estado === "facturada"
                        ? "bg-green-100 text-green-700"
                        : "bg-[var(--ts-red)]/10 text-[var(--ts-red)]"
                    }`}>
                      {cotizacion.estado === "facturada" ? "YA FACTURADA" : "LISTA PARA FACTURAR"}
                    </span>
                    {tipoUtilidad === "BCV" ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                        🏛️ Utilidad BCV (~38%)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        💵 Utilidad Divisas (Descuento)
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl font-bold text-[var(--ts-text-primary)]">{cotizacion.numero_cotizacion}</h3>
                  <p className="text-[var(--ts-text-muted)] mt-1 text-sm">
                    Cliente: <strong className="text-[var(--ts-text-primary)]">
                      {cotizacion.clientes?.empresa || cotizacion.clientes?.contacto}
                    </strong>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[var(--ts-text-muted)] uppercase font-semibold">Total Base (USD)</p>
                  <p className="text-2xl font-extrabold text-[var(--ts-text-primary)] mt-1">{formatUSD(subtotalUsd)}</p>
                  {tasaBcv > 0 && (
                    <p className="text-xs font-mono font-bold text-cyan-400 mt-0.5">
                      ≈ {formatBs(subtotalUsd * tasaBcv)}
                    </p>
                  )}
                </div>
              </div>

              {cotizacion.estado === "facturada" ? (
                <div className="p-6 text-center">
                  <AlertCircle className="w-10 h-10 text-[var(--ts-red)] mx-auto mb-3" />
                  <p className="font-medium text-[var(--ts-text-primary)]">Esta cotización ya fue convertida en factura previamente.</p>
                </div>
              ) : (
                <FormularioFiscal onGenerar={generarDesdeCotizacion} disabled={!cotizacion} />
              )}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════
          MODO 2: Venta Directa
      ════════════════════════════════════════ */}
      {modo === "venta_directa" && (
        <div className="space-y-5">
          {/* ── Selector de cliente ── */}
          <div className="bg-[var(--ts-surface)] rounded-xl border border-[var(--ts-border)] shadow-sm overflow-hidden">
            <div className="bg-[var(--ts-text-primary)] px-5 py-3 flex items-center justify-between">
              <span className="text-[var(--ts-text-primary)] text-sm font-bold uppercase tracking-wide">
                Cliente
              </span>
              <span className="text-[var(--ts-text-muted)] text-xs">
                Busca por RIF/Cédula para identificar con precisión
              </span>
            </div>
            <div className="p-4">
              <ClientePicker
                onSelect={(c) => {
                  setClienteDirecto(c);
                  if (c?.es_contribuyente_especial) {
                    setAplicaRetencionIva(true);
                    if (typeof c.retencion_iva_pct === "number") setRetencionIvaPct(c.retencion_iva_pct);
                    if (typeof c.retencion_islr_pct === "number") {
                      setRetencionIslrPct(c.retencion_islr_pct);
                      setAplicaRetencionIslr(true);
                    }
                  }
                }}
                clienteSeleccionado={clienteDirecto}
              />
            </div>
          </div>

          {/* ── Buscador de productos ── */}
          <div className="bg-[var(--ts-surface)] p-5 rounded-xl border border-[var(--ts-border)] shadow-sm grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <h2 className="text-sm font-bold text-[var(--ts-text-primary)] uppercase tracking-wide">
                  Agregar Productos del Stock
                </h2>
                <div className="flex items-center gap-1 bg-[var(--ts-surface-2)] p-0.5 rounded-lg border border-[var(--ts-border)]">
                  <button
                    type="button"
                    onClick={() => handleCambioTipoUtilidad("BCV")}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold transition-all ${
                      tipoUtilidad === "BCV"
                        ? "bg-cyan-500 text-black shadow-sm"
                        : "text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
                    }`}
                    title="Utilidad para pago en Bolívares (~38%)"
                  >
                    🏛️ P. BCV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCambioTipoUtilidad("DIVISAS")}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold transition-all ${
                      tipoUtilidad === "DIVISAS"
                        ? "bg-emerald-500 text-black shadow-sm"
                        : "text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
                    }`}
                    title="Descuento especial por pago en Divisas (~28%)"
                  >
                    💵 Divisas
                  </button>
                </div>
              </div>
              <BuscadorInline
                onAdd={agregarProductoDirecto}
                tipoUtilidad={tipoUtilidad}
                moneda={moneda}
                tasaBcv={tasaBcv}
              />
            </div>

            <div className="pl-0 md:pl-6 md:border-l border-[var(--ts-border)]">
              <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <h2 className="text-sm font-bold text-[var(--ts-text-primary)] uppercase tracking-wide">
                  Servicios o Concepto Libre
                </h2>
                {serviciosDisponibles.length > 0 && (
                  <select
                    className="bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-lg px-2.5 py-1 text-xs text-[var(--ts-text-primary)] focus:outline-none focus:border-[var(--ts-red)] max-w-full sm:max-w-[260px]"
                    defaultValue=""
                    onChange={(e) => {
                      const sel = serviciosDisponibles.find(s => s.id === e.target.value);
                      if (sel) {
                        setConceptoDesc(`${sel.concepto} (${sel.unidad})`);
                        setConceptoPrecio(sel.precio_base);
                      }
                      e.target.value = "";
                    }}
                  >
                    <option value="" disabled>⚡ Catálogo de Servicios...</option>
                    {serviciosDisponibles.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.categoria ? `[${s.categoria}] ` : ""}{s.concepto} - ${s.precio_base}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Descripción del concepto..."
                  value={conceptoDesc}
                  onChange={(e) => setConceptoDesc(e.target.value)}
                  className="w-full text-sm px-3 py-2 border border-[var(--ts-border)] rounded-lg focus:outline-none focus:border-[var(--ts-red)] bg-transparent"
                />
                <div className="flex gap-2">
                  <div className="w-20">
                    <input
                      type="number"
                      min="1"
                      placeholder="Cant."
                      value={conceptoCant || ""}
                      onChange={(e) => setConceptoCant(Number(e.target.value))}
                      className="w-full text-sm px-3 py-2 border border-[var(--ts-border)] rounded-lg focus:outline-none focus:border-[var(--ts-red)] bg-transparent"
                    />
                  </div>
                  <div className="flex-1 relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[var(--ts-text-muted)]">$</span>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Precio Unitario"
                      value={conceptoPrecio || ""}
                      onChange={(e) => setConceptoPrecio(Number(e.target.value))}
                      className="w-full pl-6 pr-3 py-2 text-sm border border-[var(--ts-border)] rounded-lg focus:outline-none focus:border-[var(--ts-red)] bg-transparent"
                    />
                  </div>
                  <button
                    onClick={agregarConceptoLibre}
                    disabled={!conceptoDesc.trim() || conceptoPrecio <= 0}
                    className="bg-[#111] hover:bg-black text-[var(--ts-text-primary)] px-4 py-2 rounded-lg font-bold text-sm disabled:opacity-50 transition-colors"
                  >
                    Añadir
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Lista de items */}
          {lineasDirectas.length > 0 && (
            <div className="bg-[var(--ts-surface)] rounded-xl border border-[var(--ts-border)] shadow-sm overflow-hidden">
              <div className="px-5 py-3 bg-[var(--ts-surface-2)] border-b border-[var(--ts-border)] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-[var(--ts-red)]" />
                  <span className="text-sm font-bold text-[var(--ts-text-primary)]">
                    Carrito de Venta ({lineasDirectas.length} producto{lineasDirectas.length !== 1 ? "s" : ""})
                  </span>
                </div>
                <span className="text-[11px] text-[var(--ts-text-muted)] flex items-center gap-1 font-medium">
                  <GripVertical className="w-3.5 h-3.5 text-[var(--ts-red)]" />
                  Arrastra cualquier producto para organizar el orden de facturación
                </span>
              </div>
              <div className="divide-y divide-[var(--ts-border-2)] select-none">
                {lineasDirectas.map((linea, idx) => {
                  const isDragging = draggedFactIdx === idx;
                  const isOver = dragOverFactIdx === idx && draggedFactIdx !== null && draggedFactIdx !== idx;
                  const isOverAbove = isOver && draggedFactIdx !== null && idx < draggedFactIdx;
                  const isOverBelow = isOver && draggedFactIdx !== null && idx > draggedFactIdx;

                  return (
                    <div
                      key={linea.id}
                      data-fact-index={idx}
                      className={`flex items-center gap-3 px-5 py-3 transition-all group ${
                        isDragging
                          ? "opacity-30 bg-red-950/20 border-2 border-dashed border-[var(--ts-red)]"
                          : isOverAbove
                          ? "bg-red-500/15 border-t-4 border-t-[var(--ts-red)] shadow-inner"
                          : isOverBelow
                          ? "bg-red-500/15 border-b-4 border-b-[var(--ts-red)] shadow-inner"
                          : "hover:bg-[var(--ts-surface-2)]"
                      }`}
                    >
                      {/* Control de Orden: Asa + Posición + Flechas */}
                      <div className="flex items-center gap-1 shrink-0">
                        <div
                          onPointerDown={(e) => startDragFact(idx, e)}
                          className="cursor-grab active:cursor-grabbing p-1.5 rounded-lg bg-[var(--ts-surface-2)] hover:bg-red-500/10 border border-[var(--ts-border)] hover:border-[var(--ts-red)]/40 text-[var(--ts-text-muted)] hover:text-white transition-all touch-none select-none"
                          title="Haz clic sostenido y arrastra para reordenar"
                        >
                          <GripVertical className="w-4 h-4 pointer-events-none" />
                        </div>
                        <span className="font-mono text-xs font-bold text-[var(--ts-text-muted)] w-4 text-center">
                          {idx + 1}
                        </span>
                        <div className="flex flex-col opacity-30 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => moverLineaDirecta(idx, -1)}
                            disabled={idx === 0}
                            className="hover:text-[var(--ts-red)] disabled:opacity-20 transition-colors p-0.5"
                            title="Subir posición"
                          >
                            <ArrowUp className="w-2.5 h-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moverLineaDirecta(idx, 1)}
                            disabled={idx === lineasDirectas.length - 1}
                            className="hover:text-[var(--ts-red)] disabled:opacity-20 transition-colors p-0.5"
                            title="Bajar posición"
                          >
                            <ArrowDown className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      </div>

                      <Package className="w-4 h-4 text-[var(--ts-text-muted)] shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[var(--ts-text-primary)] truncate">{linea.descripcion}</p>
                        <p className="text-xs text-[var(--ts-text-muted)]">
                          {moneda === "VES" && tasaBcv > 0 ? (
                            <span>{formatBs(linea.precio_unitario * tasaBcv)} c/u <span className="opacity-70 font-mono">(${linea.precio_unitario.toFixed(2)})</span></span>
                          ) : (
                            <span>{formatUSD(linea.precio_unitario)} c/u</span>
                          )}
                        </p>
                      </div>
                      {/* Controles de cantidad */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => cambiarCantidad(linea.id, -1)}
                          className="w-7 h-7 rounded-full border border-[var(--ts-border)] flex items-center justify-center hover:border-[var(--ts-red)] hover:text-[var(--ts-red)] transition-colors"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-8 text-center text-sm font-bold">{linea.cantidad}</span>
                        <button
                          type="button"
                          onClick={() => cambiarCantidad(linea.id, 1)}
                          className="w-7 h-7 rounded-full border border-[var(--ts-border)] flex items-center justify-center hover:border-[var(--ts-red)] hover:text-[var(--ts-red)] transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-[var(--ts-red)] w-28 text-right">
                        {moneda === "VES" && tasaBcv > 0 ? formatBs(linea.subtotal * tasaBcv) : formatUSD(linea.subtotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => quitarLinea(linea.id)}
                        className="text-[#d9d9d9] hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="px-5 py-3 bg-[var(--ts-surface-2)] border-t border-[var(--ts-border)] flex justify-between items-center">
                <div>
                  <span className="text-sm font-semibold text-[var(--ts-text-muted)]">Subtotal a Facturar</span>
                  {moneda === "VES" && tasaBcv > 0 && (
                    <span className="block text-[11px] text-[var(--ts-text-muted)]">Base: {formatUSD(totalDirecto)} USD</span>
                  )}
                </div>
                <span className="text-lg font-extrabold text-[var(--ts-text-primary)]">
                  {moneda === "VES" && tasaBcv > 0 ? formatBs(totalDirecto * tasaBcv) : formatUSD(totalDirecto)}
                </span>
              </div>
            </div>
          )}

          {/* Formulario Fiscal solo si hay productos */}
          {lineasDirectas.length > 0 && (
            <div className="bg-[var(--ts-surface)] rounded-xl border border-[var(--ts-border)] shadow-sm overflow-hidden">
              <FormularioFiscal
                onGenerar={generarFacturaDirecta}
                disabled={lineasDirectas.length === 0}
              />
            </div>
          )}

          {lineasDirectas.length === 0 && (
            <div className="bg-[var(--ts-surface)] rounded-xl border border-dashed border-[var(--ts-border)] p-10 text-center">
              <ShoppingCart className="w-10 h-10 text-[#d9d9d9] mx-auto mb-3" />
              <p className="text-sm font-medium text-[var(--ts-text-muted)]">Agrega productos para comenzar la venta directa</p>
              <p className="text-xs text-[var(--ts-text-muted)] mt-1">Busca por nombre, SKU o código de modelo</p>
            </div>
          )}
        </div>
      )}

    </div>
  );
}
