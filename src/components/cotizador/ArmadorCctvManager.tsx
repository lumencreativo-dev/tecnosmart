// ─────────────────────────────────────────────────────────────────────────────
// src/components/cotizador/ArmadorCctvManager.tsx
// Armador Rápido CCTV manual interno (móvil-primero 360–390px)
// Branding TecnoSmart (#c9242b) + variables --ts-*
// REGLA INVIOLABLE: NO recalcula precios desde costo. Lee solo los precios
// guardados y visibles en inventario (precio_venta, precio_bcv, precio_tecnico).
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Video,
  Camera,
  HardDrive,
  Cable,
  Cpu,
  Wrench,
  Settings,
  Plus,
  Minus,
  Trash2,
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Save,
  X,
  ArrowRight,
  Package,
  ClipboardList,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Layers,
  Server,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useUsuario } from "@/hooks/useUsuario";
import { tienePermiso } from "@/lib/permissions";
import { cargarServicios } from "@/lib/supabase/servicios";
import { formatearRequerimientoParaDetalle } from "@/lib/requerimientos";
import type { Cliente, ModoCotizacion, ServicioManoObra } from "@/lib/types";
import { formatBs, formatUSD, generarNumeroCot, round2, tempId, toLocalDateISO } from "@/lib/utils";
import ClientePicker from "./ClientePicker";
import {
  CONFIG_ARMADOR_DEFAULT,
  ORDEN_CATEGORIAS_CCTV,
  aplicarProductoAPartida,
  calcularTotalesArmador,
  canalesGrabador,
  detectarPresentacionCable,
  esProductoCableCctv,
  esUuidValido,
  generarPartidasCctv,
  mapearRequerimientoAConfigCctv,
  normalizarProductoInventario,
  puertosSwitchPoe,
  type CapacidadDiscoCctv,
  type CategoriaPartidaCctv,
  type ConfigArmadorCctv,
  type PartidaArmadorCctv,
  type ProductoInventarioCctv,
  type ResolucionCctv,
  type TipoCableCctv,
  type TipoCamaraCctv,
} from "@/lib/armadorCctv";

interface OrdenResumen {
  id: string;
  numero: string;
  estado?: string | null;
  tipo_mision?: string | null;
  tipo_servicio?: string | null;
  cliente_id?: string | null;
  cotizacion_id?: string | null;
  descripcion_alcance?: string | null;
  requerimiento?: Record<string, unknown> | null;
}

const CLIENTE_VACIO: Cliente = {
  empresa: "",
  rif_cedula: "",
  contacto: "",
  email: "",
  telefono: "",
  direccion: "",
  tipo: "cliente_normal",
};

function iconoPorCategoria(cat: CategoriaPartidaCctv) {
  switch (cat) {
    case "Grabador":
      return Server;
    case "Cámaras":
      return Camera;
    case "Almacenamiento":
      return HardDrive;
    case "Cableado":
      return Cable;
    case "Accesorios":
      return Cpu;
    case "Mano de obra":
      return Wrench;
    case "Configuración":
      return Settings;
    default:
      return Package;
  }
}

function normTexto(texto?: string | null): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function ArmadorCctvManager() {
  const searchParams = useSearchParams();
  const ordenIdParam = searchParams.get("orden_id");

  const { usuario, loading: loadingUsuario } = useUsuario();
  const [isTecHost, setIsTecHost] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const host = window.location.hostname.toLowerCase();
      setIsTecHost(host.startsWith("tec.") || host.startsWith("tec.localhost"));
    }
  }, []);

  const permisosUsuario: string[] =
    usuario?.roles?.permisos || (usuario?.rol_id === "admin" ? ["*"] : []);
  const esTecnicoAliado = usuario?.rol_id === "tecnico_aliado";
  const puedeVerPrecioTecnico =
    !isTecHost &&
    (tienePermiso(permisosUsuario, "inventario.costos") ||
      tienePermiso(permisosUsuario, "inventario.gestionar"));

  // ── Estado: Inventario real, servicios y tasa BCV ───────────────────────────
  const [productos, setProductos] = useState<ProductoInventarioCctv[]>([]);
  const [servicios, setServicios] = useState<ServicioManoObra[]>([]);
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true);
  const [errorCatalogo, setErrorCatalogo] = useState<string | null>(null);

  const [tasaBcv, setTasaBcv] = useState<number>(0);
  const [cargandoTasa, setCargandoTasa] = useState(false);

  // ── Estado: Misiones / Visitas para precarga ────────────────────────────────
  const [ordenesDisponibles, setOrdenesDisponibles] = useState<OrdenResumen[]>([]);
  const [mostrarSelectorOrden, setMostrarSelectorOrden] = useState(false);
  const [busquedaOrden, setBusquedaOrden] = useState("");
  const [ordenOrigen, setOrdenOrigen] = useState<OrdenResumen | null>(null);
  const [resumenPrecarga, setResumenPrecarga] = useState<string[]>([]);
  const [errorOrden, setErrorOrden] = useState<string | null>(null);
  const [cargandoOrden, setCargandoOrden] = useState(false);
  const ordenParamProcesadaRef = useRef<string | null>(null);

  // ── Estado: Cliente & Configuración del kit ─────────────────────────────────
  const [cliente, setCliente] = useState<Cliente>(CLIENTE_VACIO);
  const [config, setConfig] = useState<ConfigArmadorCctv>(CONFIG_ARMADOR_DEFAULT);
  const [partidas, setPartidas] = useState<PartidaArmadorCctv[]>([]);
  const [kitCalculadoUnaVez, setKitCalculadoUnaVez] = useState(false);

  // ── Estado: Modal buscador de inventario real ───────────────────────────────
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);
  const [partidaReemplazoId, setPartidaReemplazoId] = useState<string | null>(null);
  const [busquedaInv, setBusquedaInv] = useState("");
  const [filtroStock, setFiltroStock] = useState<"todos" | "con_stock" | "sin_stock">("todos");
  const [sugerenciasBuscador, setSugerenciasBuscador] = useState<string[]>([]);

  // ── Estado: Modal selector de servicios / mano de obra ──────────────────────
  const [modalServiciosAbierto, setModalServiciosAbierto] = useState(false);
  const [busquedaServicio, setBusquedaServicio] = useState("");

  // ── Estado: Guardado como cotización CRM ────────────────────────────────────
  const [modoGuardado, setModoGuardado] = useState<ModoCotizacion>("USD_DIVISAS");
  const [notaAdicional, setNotaAdicional] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const [resultadoGuardado, setResultadoGuardado] = useState<{
    id: string;
    numero: string;
    vinculadaAOrden: boolean;
  } | null>(null);

  // ── Cargas de red ───────────────────────────────────────────────────────────
  const cargarTasaBcv = useCallback(async () => {
    setCargandoTasa(true);
    try {
      const res = await fetch("/api/tasas", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const prom = Number(data?.bcv?.promedio || 0);
        if (prom > 0) {
          setTasaBcv(round2(prom));
          setCargandoTasa(false);
          return;
        }
      }
    } catch {
      // Fallback directo abajo
    }
    try {
      const res = await fetch("https://ve.dolarapi.com/v1/dolares/oficial", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const prom = Number(data?.promedio || 0);
        if (prom > 0) setTasaBcv(round2(prom));
      }
    } catch {
      // Puede ingresarse manualmente
    } finally {
      setCargandoTasa(false);
    }
  }, []);

  const cargarCatalogo = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargandoCatalogo(true);
    setErrorCatalogo(null);
    try {
      const [prodsRes, srvsData] = await Promise.all([
        supabase
          .from("productos")
          .select("*")
          .eq("activo", true)
          .order("nombre", { ascending: true })
          .limit(2000),
        cargarServicios(true),
      ]);

      if (prodsRes.error) {
        throw new Error(prodsRes.error.message);
      }

      const listaProds = (prodsRes.data || []).map((row: Record<string, any>) =>
        normalizarProductoInventario(row)
      );
      setProductos(listaProds);
      setServicios(srvsData || []);

      // Actualizar stock y precios en vivo si ya hay partidas de inventario cargadas
      if (silencioso && listaProds.length > 0) {
        const mapa = new Map(listaProds.map((p) => [p.id, p]));
        setPartidas((prev) =>
          prev.map((item) => {
            if (item.tipo_item !== "producto" || !item.item_id) return item;
            const fresco = mapa.get(item.item_id);
            if (!fresco) return item;
            return {
              ...item,
              stock: fresco.stock,
              sin_stock: fresco.stock <= 0,
              foto_url: fresco.foto_url ?? item.foto_url,
              precio_divisas: fresco.precio_venta,
              precio_bcv: fresco.precio_bcv,
              precio_tecnico: fresco.precio_tecnico,
            };
          })
        );
      }
    } catch (err: any) {
      setErrorCatalogo(err?.message || "No se pudo cargar el inventario.");
    } finally {
      setCargandoCatalogo(false);
    }
  }, []);

  const cargarOrdenesRecientes = useCallback(async () => {
    try {
      const campos =
        "id, numero, estado, tipo_mision, tipo_servicio, cliente_id, cotizacion_id, descripcion_alcance, requerimiento";

      const [{ data }, resParam] = await Promise.all([
        supabase
          .from("ordenes_trabajo")
          .select(campos)
          .or("eliminada.is.null,eliminada.eq.false")
          .order("created_at", { ascending: false })
          .limit(80),
        ordenIdParam
          ? supabase
              .from("ordenes_trabajo")
              .select(campos)
              .eq("id", ordenIdParam)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      const lista: OrdenResumen[] = Array.isArray(data) ? (data as OrdenResumen[]) : [];
      const ordParam = resParam?.data as OrdenResumen | null;
      if (ordParam && !lista.some((o) => o.id === ordParam.id)) {
        lista.unshift(ordParam);
      } else if (ordParam) {
        const idx = lista.findIndex((o) => o.id === ordParam.id);
        if (idx > 0) {
          lista.splice(idx, 1);
          lista.unshift(ordParam);
        }
      }
      setOrdenesDisponibles(lista);
    } catch {
      // No crítico
    }
  }, [ordenIdParam]);

  useEffect(() => {
    cargarCatalogo();
    cargarTasaBcv();
    cargarOrdenesRecientes();
  }, [cargarCatalogo, cargarTasaBcv, cargarOrdenesRecientes]);

  // ── Aplicar cálculo automático (conserva líneas manuales) ───────────────────
  const recalcularKit = useCallback(
    (cfg: ConfigArmadorCctv, prods: ProductoInventarioCctv[], srvs: ServicioManoObra[]) => {
      const nuevasAuto = generarPartidasCctv(cfg, prods, srvs);
      setPartidas((prev) => {
        const manuales = prev.filter((p) => !p.auto);
        return [...nuevasAuto, ...manuales];
      });
      setKitCalculadoUnaVez(true);
      setResultadoGuardado(null);
      setErrorGuardado(null);
    },
    []
  );

  // Al terminar de cargar inventario por primera vez (si no viene orden_id), calcular kit inicial
  useEffect(() => {
    if (cargandoCatalogo || kitCalculadoUnaVez || ordenIdParam) return;
    recalcularKit(config, productos, servicios);
  }, [cargandoCatalogo, kitCalculadoUnaVez, ordenIdParam, config, productos, servicios, recalcularKit]);

  // ── Cargar misión/visita por ID y precargar cliente + requerimiento ─────────
  const aplicarOrdenOrigen = useCallback(
    async (orden: OrdenResumen) => {
      setCargandoOrden(true);
      setErrorOrden(null);
      try {
        setOrdenOrigen(orden);
        setOrdenesDisponibles((prev) => {
          const sinActual = prev.filter((o) => o.id !== orden.id);
          return [orden, ...sinActual];
        });

        // Cargar cliente si existe
        if (orden.cliente_id) {
          const { data: cli, error: cliErr } = await supabase
            .from("clientes")
            .select("*")
            .eq("id", orden.cliente_id)
            .maybeSingle();
          if (cli) {
            setCliente(cli as Cliente);
          } else if (cliErr) {
            setErrorOrden(`No se pudo cargar el cliente de ${orden.numero}: ${cliErr.message}`);
          } else {
            setErrorOrden(`El cliente vinculado a ${orden.numero} no fue encontrado en el directorio.`);
          }
        } else {
          setErrorOrden(`La misión ${orden.numero} no tiene cliente asignado. Selecciónalo manualmente.`);
        }

        // Mapear respuestas del cuestionario a la config CCTV
        const { configParcial, resumenAplicado } = mapearRequerimientoAConfigCctv(
          orden.requerimiento
        );
        const nuevaConfig: ConfigArmadorCctv = {
          ...CONFIG_ARMADOR_DEFAULT,
          ...configParcial,
        };
        setConfig(nuevaConfig);
        setResumenPrecarga(resumenAplicado);
        setMostrarSelectorOrden(false);

        // Regenerar partidas con la nueva configuración
        recalcularKit(nuevaConfig, productos, servicios);
      } finally {
        setCargandoOrden(false);
      }
    },
    [productos, servicios, recalcularKit]
  );

  useEffect(() => {
    if (!ordenIdParam || loadingUsuario || cargandoCatalogo) return;
    if (ordenParamProcesadaRef.current === ordenIdParam) return;
    ordenParamProcesadaRef.current = ordenIdParam;

    (async () => {
      setCargandoOrden(true);
      setErrorOrden(null);
      try {
        const { data: ord, error: ordErr } = await supabase
          .from("ordenes_trabajo")
          .select(
            "id, numero, estado, tipo_mision, tipo_servicio, cliente_id, cotizacion_id, descripcion_alcance, requerimiento"
          )
          .eq("id", ordenIdParam)
          .maybeSingle();

        if (ordErr) {
          setErrorOrden(`No se pudo cargar la misión solicitada: ${ordErr.message}`);
          recalcularKit(CONFIG_ARMADOR_DEFAULT, productos, servicios);
        } else if (ord) {
          await aplicarOrdenOrigen(ord as OrdenResumen);
        } else {
          setErrorOrden("La misión/visita indicada en el enlace no existe o no tienes acceso para verla.");
          recalcularKit(CONFIG_ARMADOR_DEFAULT, productos, servicios);
        }
      } catch (err: any) {
        setErrorOrden(err?.message || "Error inesperado cargando la misión/visita.");
        recalcularKit(CONFIG_ARMADOR_DEFAULT, productos, servicios);
      } finally {
        setCargandoOrden(false);
      }
    })();
  }, [ordenIdParam, loadingUsuario, cargandoCatalogo, aplicarOrdenOrigen, productos, servicios, recalcularKit]);

  // ── Totales y agrupaciones ──────────────────────────────────────────────────
  const totales = useMemo(() => calcularTotalesArmador(partidas, tasaBcv), [partidas, tasaBcv]);

  const partidasAgrupadas = useMemo(() => {
    const map = new Map<CategoriaPartidaCctv, PartidaArmadorCctv[]>();
    for (const cat of ORDEN_CATEGORIAS_CCTV) {
      map.set(cat, []);
    }
    for (const p of partidas) {
      const lista = map.get(p.categoria) || [];
      lista.push(p);
      map.set(p.categoria, lista);
    }
    return ORDEN_CATEGORIAS_CCTV.map((cat) => ({
      categoria: cat,
      items: map.get(cat) || [],
    })).filter((g) => g.items.length > 0);
  }, [partidas]);

  const reqChipsOrden = useMemo(
    () => (ordenOrigen ? formatearRequerimientoParaDetalle(ordenOrigen.requerimiento) : []),
    [ordenOrigen]
  );

  // ── Mutaciones de partidas ──────────────────────────────────────────────────
  const cambiarCantidadPartida = (id: string, nuevaCant: number) => {
    const qty = Math.max(1, Math.round(nuevaCant || 1));
    setPartidas((prev) => prev.map((p) => (p.id === id ? { ...p, cantidad: qty } : p)));
    setResultadoGuardado(null);
  };

  const cambiarPrecioServicio = (id: string, nuevoPrecio: number) => {
    const val = Math.max(0, round2(Number.isFinite(nuevoPrecio) ? nuevoPrecio : 0));
    setPartidas((prev) =>
      prev.map((p) =>
        p.id === id && p.tipo_item === "servicio"
          ? { ...p, precio_divisas: val, precio_bcv: val }
          : p
      )
    );
    setResultadoGuardado(null);
  };

  const quitarPartida = (id: string) => {
    setPartidas((prev) => prev.filter((p) => p.id !== id));
    setResultadoGuardado(null);
  };

  const abrirBuscadorParaReemplazo = (partida: PartidaArmadorCctv) => {
    setPartidaReemplazoId(partida.id);
    setBusquedaInv(partida.sugerencia_busqueda || "");
    setFiltroStock("todos");
    const chips: string[] = [];
    if (partida.sugerencia_busqueda) chips.push(partida.sugerencia_busqueda);
    if (partida.categoria === "Cámaras") chips.push("Hikvision", "Dahua", "Domo", "Bala");
    if (partida.categoria === "Grabador") chips.push("DVR", "NVR");
    if (partida.categoria === "Almacenamiento") chips.push("Purple", "SkyHawk", "TB");
    if (partida.categoria === "Cableado") chips.push("Cat6", "Cat5e", "RG59");
    if (partida.categoria === "Accesorios") chips.push("Balun", "Switch PoE", "Fuente", "Caja");
    setSugerenciasBuscador(Array.from(new Set(chips)).slice(0, 5));
    setBuscadorAbierto(true);
  };

  const abrirBuscadorParaAgregar = () => {
    setPartidaReemplazoId(null);
    setBusquedaInv("");
    setFiltroStock("todos");
    setSugerenciasBuscador(["DVR", "NVR", "Cámara", "Disco", "Cat6", "Switch PoE"]);
    setBuscadorAbierto(true);
  };

  const seleccionarProductoDeModal = (prod: ProductoInventarioCctv) => {
    if (partidaReemplazoId) {
      setPartidas((prev) =>
        prev.map((p) =>
          p.id === partidaReemplazoId ? aplicarProductoAPartida(p, prod, config) : p
        )
      );
    } else {
      const nueva: PartidaArmadorCctv = aplicarProductoAPartida(
        {
          id: tempId(),
          auto: false,
          categoria: "Adicionales",
          tipo_item: "producto",
          descripcion: prod.nombre,
          cantidad: 1,
          precio_divisas: 0,
          precio_bcv: 0,
          precio_tecnico: 0,
        },
        prod
      );
      setPartidas((prev) => [...prev, nueva]);
    }
    setBuscadorAbierto(false);
    setPartidaReemplazoId(null);
    setResultadoGuardado(null);
  };

  const agregarServicioLibre = (s: ServicioManoObra) => {
    const base = round2(Number(s.precio_base || 0));
    const tec =
      s.precio_tecnico != null && Number(s.precio_tecnico) > 0
        ? round2(Number(s.precio_tecnico))
        : base;
    const cat: CategoriaPartidaCctv =
      normTexto(s.categoria).includes("config") ? "Configuración" : "Mano de obra";

    setPartidas((prev) => [
      ...prev,
      {
        id: tempId(),
        auto: false,
        categoria: cat,
        tipo_item: "servicio",
        item_id: esUuidValido(s.id) ? s.id : undefined,
        sku: s.codigo,
        descripcion: `${s.concepto} (${s.unidad})`,
        cantidad: 1,
        precio_divisas: base,
        precio_bcv: base,
        precio_tecnico: tec,
      },
    ]);
    setModalServiciosAbierto(false);
    setBusquedaServicio("");
    setResultadoGuardado(null);
  };

  // ── Filtros del modal de inventario ─────────────────────────────────────────
  const productosFiltrados = useMemo(() => {
    const q = normTexto(busquedaInv.trim());
    return productos
      .filter((p) => {
        if (filtroStock === "con_stock" && p.stock <= 0) return false;
        if (filtroStock === "sin_stock" && p.stock > 0) return false;
        if (!q) return true;
        const haystack = normTexto(`${p.nombre} ${p.codigo_sku} ${p.marca ?? ""} ${p.categoria ?? ""}`);
        return q.split(/\s+/).every((tok) => haystack.includes(tok));
      })
      .slice(0, 60);
  }, [productos, busquedaInv, filtroStock]);

  const ordenesFiltradas = useMemo(() => {
    const q = normTexto(busquedaOrden.trim());
    if (!q) return ordenesDisponibles;
    return ordenesDisponibles.filter((o) => {
      const haystack = normTexto(`${o.numero} ${o.tipo_servicio ?? ""} ${o.descripcion_alcance ?? ""}`);
      return haystack.includes(q);
    });
  }, [ordenesDisponibles, busquedaOrden]);

  const serviciosFiltrados = useMemo(() => {
    const q = normTexto(busquedaServicio.trim());
    return servicios.filter((s) => {
      if (s.activo === false) return false;
      if (!q) return true;
      const haystack = normTexto(`${s.codigo} ${s.concepto} ${s.categoria ?? ""}`);
      return haystack.includes(q);
    });
  }, [servicios, busquedaServicio]);

  // ── Guardado como Cotización en el CRM (sin enviar nada al cliente) ─────────
  const handleGuardarCotizacionCRM = async () => {
    setErrorGuardado(null);
    if (!cliente?.id) {
      setErrorGuardado("Selecciona o crea un cliente antes de guardar la cotización en el CRM.");
      return;
    }
    if (partidas.length === 0) {
      setErrorGuardado("Agrega al menos una partida para guardar la cotización.");
      return;
    }
    if (modoGuardado === "VES" && tasaBcv <= 0) {
      setErrorGuardado("Ingresa una tasa BCV válida para guardar la cotización en Bs.");
      return;
    }

    setGuardando(true);
    try {
      const { data: numData } = await supabase.rpc("next_cotizacion_number");
      const numeroCot = numData || generarNumeroCot();

      const esModoBcv = modoGuardado === "USD_BCV" || modoGuardado === "VES";

      // Subtotal y total coherentes con el modo de guardado seleccionado
      const subtotalGuardar = esModoBcv
        ? totales.totalBcvUsd
        : totales.subtotalDivisasExacto;
      const totalGuardar = esModoBcv
        ? totales.totalBcvUsd
        : totales.totalDivisasRedondeado;

      // Etiqueta de modo alineada con la detección de CotizadorWizard.tsx (líneas 322-328):
      // NO escribir "Bolívares", "VES" ni "Dólares Ref. BCV" cuando se guarda en USD_DIVISAS.
      const lineaModo =
        modoGuardado === "VES"
          ? "Modo: Bolívares (VES)"
          : modoGuardado === "USD_BCV"
          ? "Modo: Dólares Ref. BCV"
          : "Modo: Divisas ($)";

      const notasPartes = [
        `Generado desde Armador Rápido CCTV (${config.tech === "analog" ? "Análogo" : "IP"}, ${config.cantidadCamaras} cám. ${config.tipoCamara} ${config.resolucion}).`,
        lineaModo,
        `Total Divisas (redondeado arriba): ${formatUSD(totales.totalDivisasRedondeado)}.`,
        tasaBcv > 0
          ? `Ref. columna BCV: ${formatUSD(totales.totalBcvUsd)} × ${tasaBcv.toFixed(2)} = ${formatBs(totales.totalBcvBs)}.`
          : `Ref. columna BCV: ${formatUSD(totales.totalBcvUsd)}.`,
        ordenOrigen ? `Origen misión: ${ordenOrigen.numero}.` : "",
        totales.cantidadSinStock > 0
          ? `Atención interna: ${totales.cantidadSinStock} producto(s) sin stock — pedir al proveedor.`
          : "",
        notaAdicional.trim(),
      ].filter(Boolean);

      const { data: cotData, error: cotErr } = await supabase
        .from("cotizaciones")
        .insert([
          {
            numero_cotizacion: numeroCot,
            cliente_id: cliente.id,
            fecha: toLocalDateISO(),
            subtotal: subtotalGuardar,
            descuento: 0,
            total: totalGuardar,
            anticipo_monto: round2(totalGuardar * 0.7),
            saldo_monto: round2(totalGuardar * 0.3),
            notas: notasPartes.join("\n"),
            estado: "borrador",
            tasa_bcv: tasaBcv > 0 ? tasaBcv : null,
            aplica_retenciones: false,
            retencion_iva_pct: 0,
            retencion_islr_pct: 0,
          },
        ])
        .select("id")
        .single();

      if (cotErr || !cotData?.id) {
        throw new Error(cotErr?.message || "No se pudo crear la cotización en CRM.");
      }

      const detallesPayload = partidas.map((p, idx) => {
        const precioUnit = esModoBcv ? p.precio_bcv : p.precio_divisas;
        const marcaSinStock =
          p.tipo_item === "producto" && p.sin_stock ? " [Sin stock — pedir al proveedor]" : "";
        return {
          cotizacion_id: cotData.id,
          tipo_item: p.tipo_item,
          item_id: esUuidValido(p.item_id) ? p.item_id : null,
          descripcion: `${p.descripcion}${marcaSinStock}`,
          cantidad: p.cantidad,
          precio_unitario: round2(precioUnit),
          orden: idx + 1,
        };
      });

      const { error: detErr } = await supabase.from("cotizacion_detalles").insert(detallesPayload);
      if (detErr) {
        throw new Error("Cotización creada, pero falló guardar partidas: " + detErr.message);
      }

      // Si viene de una misión sin cotización vinculada aún, enlazarla (sin sobrescribir si ya tenía otra)
      let vinculadaAOrden = false;
      if (ordenOrigen?.id && !ordenOrigen.cotizacion_id) {
        const { error: ordErr } = await supabase
          .from("ordenes_trabajo")
          .update({ cotizacion_id: cotData.id })
          .eq("id", ordenOrigen.id)
          .is("cotizacion_id", null);
        if (!ordErr) {
          vinculadaAOrden = true;
          setOrdenOrigen((prev) => (prev ? { ...prev, cotizacion_id: cotData.id } : prev));
        }
      }

      setResultadoGuardado({
        id: cotData.id,
        numero: numeroCot,
        vinculadaAOrden,
      });
    } catch (err: any) {
      setErrorGuardado(err?.message || "Error inesperado guardando la cotización.");
    } finally {
      setGuardando(false);
    }
  };

  // ── Guard de acceso interno (bloquea Técnico Aliado B2B) ────────────────────
  if (!loadingUsuario && esTecnicoAliado) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-red-500/10 text-[var(--ts-red)] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-black text-[var(--ts-text-primary)]">Módulo Interno</h2>
          <p className="text-xs text-[var(--ts-text-muted)]">
            El Armador Rápido CCTV es una herramienta interna exclusiva del equipo TecnoSmart.
          </p>
          <Link
            href="/ordenes"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[var(--ts-red)] text-white text-xs font-bold"
          >
            Volver a mis obras
          </Link>
        </div>
      </div>
    );
  }

  const canales = canalesGrabador(config.cantidadCamaras);
  const puertos = puertosSwitchPoe(config.cantidadCamaras);
  const metrosCableTotal = Math.round(
    Math.max(1, config.cantidadCamaras || 1) * Math.max(0, config.metrosPorCamara || 0)
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-3 pb-28 space-y-4">
      {/* ── Cabecera ─────────────────────────────────────────────────────────── */}
      <div className="bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#c9242b]/15 border border-[#c9242b]/30 flex items-center justify-center text-[#c9242b] shrink-0">
            <Video className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-black text-[var(--ts-text-primary)] leading-tight">
                Armador Rápido CCTV
              </h1>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#c9242b]/15 text-[#c9242b] border border-[#c9242b]/30">
                Interno
              </span>
            </div>
            <p className="text-xs text-[var(--ts-text-muted)] mt-0.5">
              Precios leídos directo del inventario (sin recalcular desde costo) · Nada se envía al cliente.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMostrarSelectorOrden((v) => !v)}
            className="flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] hover:border-[#c9242b]/50 text-xs font-bold text-[var(--ts-text-primary)] transition-colors"
          >
            <ClipboardList className="w-4 h-4 text-[#c9242b]" />
            <span>Desde misión/visita</span>
            {mostrarSelectorOrden ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              cargarCatalogo(true);
              cargarTasaBcv();
            }}
            disabled={cargandoCatalogo}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] hover:border-[#c9242b]/50 text-xs font-bold text-[var(--ts-text-primary)] transition-colors"
            title="Refrescar stock, precios guardados y tasa BCV"
          >
            <RefreshCw className={`w-4 h-4 ${cargandoCatalogo || cargandoTasa ? "animate-spin text-[#c9242b]" : ""}`} />
            <span className="hidden sm:inline">Refrescar</span>
          </button>
        </div>
      </div>

      {/* ── Selector desplegable de misión/visita ────────────────────────────── */}
      {mostrarSelectorOrden && (
        <div className="bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-black uppercase tracking-wider text-[var(--ts-text-muted)]">
              Elegir misión o visita existente ({ordenesFiltradas.length})
            </h2>
            <button
              type="button"
              onClick={() => setMostrarSelectorOrden(false)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--ts-text-muted)] hover:bg-[var(--ts-surface-2)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[var(--ts-text-muted)] absolute left-3" />
            <input
              type="text"
              value={busquedaOrden}
              onChange={(e) => setBusquedaOrden(e.target.value)}
              placeholder="Filtrar por número (ej. OT-2026-...), servicio o alcance..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-base sm:text-xs text-[var(--ts-text-primary)] focus:outline-none focus:border-[#c9242b]"
            />
          </div>
          {ordenesFiltradas.length === 0 ? (
            <p className="text-xs text-[var(--ts-text-muted)]">No se encontraron misiones con ese filtro.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto">
              {ordenesFiltradas.map((o) => {
                const esActual = ordenOrigen?.id === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => aplicarOrdenOrigen(o)}
                    className={`text-left p-3 min-h-[44px] rounded-xl border transition-colors space-y-1 ${
                      esActual
                        ? "border-[#c9242b] bg-[#c9242b]/10"
                        : "border-[var(--ts-border)] bg-[var(--ts-surface-2)] hover:border-[#c9242b]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-black text-[#c9242b]">
                        {o.numero}
                      </span>
                      <div className="flex items-center gap-1">
                        {esActual && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-[#c9242b] text-white">
                            Actual
                          </span>
                        )}
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--ts-surface)] text-[var(--ts-text-muted)]">
                          {o.tipo_mision || "misión"}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs font-semibold text-[var(--ts-text-primary)] line-clamp-1">
                      {o.tipo_servicio || "Servicio técnico"}
                    </p>
                    {o.descripcion_alcance && (
                      <p className="text-[11px] text-[var(--ts-text-muted)] line-clamp-2">
                        {o.descripcion_alcance}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {errorOrden && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-xl p-3 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorOrden}</span>
        </div>
      )}

      {/* ── Banner de misión/visita precargada ───────────────────────────────── */}
      {ordenOrigen && (
        <div className="bg-[var(--ts-surface)] border border-[#c9242b]/40 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#c9242b] text-white">
                  Precargado desde {ordenOrigen.numero}
                </span>
                {ordenOrigen.tipo_servicio && (
                  <span className="text-xs font-bold text-[var(--ts-text-primary)]">
                    {ordenOrigen.tipo_servicio}
                  </span>
                )}
              </div>
              {resumenPrecarga.length > 0 && (
                <p className="text-xs text-[var(--ts-text-muted)] mt-1">
                  Punto de partida editable: <strong className="text-[var(--ts-text-primary)]">{resumenPrecarga.join(" · ")}</strong>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setOrdenOrigen(null);
                setResumenPrecarga([]);
              }}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[var(--ts-border)] text-[var(--ts-text-muted)] hover:text-[#c9242b] shrink-0"
              title="Desvincular misión"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {reqChipsOrden.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {reqChipsOrden.map((c) => (
                <span
                  key={c.etiqueta}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-[var(--ts-text-primary)]"
                >
                  <span className="text-[var(--ts-text-muted)]">{c.etiqueta}: </span>
                  <strong className="font-bold">{c.valor}</strong>
                </span>
              ))}
            </div>
          )}

          {ordenOrigen.descripcion_alcance && (
            <p className="text-[11px] text-[var(--ts-text-muted)] italic">
              Alcance: {ordenOrigen.descripcion_alcance}
            </p>
          )}
        </div>
      )}

      {errorCatalogo && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl p-3 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Error cargando inventario: {errorCatalogo}</span>
        </div>
      )}

      {/* ── Grid Principal: Configurador + Partidas | Resumen Financiero ─────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Columna Izquierda (Configuración + Cliente + Partidas) */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {/* Bloque 1: Cliente */}
          <section className="bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-2xl p-4 space-y-3 shadow-sm">
            <h2 className="text-xs font-black uppercase tracking-wider text-[var(--ts-text-muted)]">
              1. Cliente
            </h2>
            <ClientePicker
              clienteSeleccionado={cliente}
              onSelect={(c) => {
                setCliente(c);
                setResultadoGuardado(null);
              }}
              enviarBienvenida={false}
            />
          </section>

          {/* Bloque 2: Configurador CCTV */}
          <section className="bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-2xl p-4 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-xs font-black uppercase tracking-wider text-[var(--ts-text-muted)]">
                2. Parámetros del Kit CCTV
              </h2>
              <span className="text-[11px] font-bold text-[var(--ts-text-muted)]">
                {config.tech === "analog"
                  ? `DVR ${canales}ch`
                  : `NVR ${canales}ch + PoE ${puertos}p`}
              </span>
            </div>

            {/* Pestañas Análogo / IP */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    tech: "analog",
                  }))
                }
                className={`min-h-[48px] px-3 py-2 rounded-xl border text-xs font-black transition-all flex flex-col items-center justify-center ${
                  config.tech === "analog"
                    ? "bg-[#c9242b] text-white border-[#c9242b] shadow-md shadow-[#c9242b]/25"
                    : "bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] border-[var(--ts-border)] hover:border-[#c9242b]/50"
                }`}
              >
                <span>Análogo</span>
                <span className={`text-[10px] font-medium ${config.tech === "analog" ? "text-white/85" : "text-[var(--ts-text-muted)]"}`}>
                  DVR · Balun · Coax/UTP
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    tech: "ip",
                    tipoCable: prev.tipoCable === "coax" ? "utp6" : prev.tipoCable,
                  }))
                }
                className={`min-h-[48px] px-3 py-2 rounded-xl border text-xs font-black transition-all flex flex-col items-center justify-center ${
                  config.tech === "ip"
                    ? "bg-[#c9242b] text-white border-[#c9242b] shadow-md shadow-[#c9242b]/25"
                    : "bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] border-[var(--ts-border)] hover:border-[#c9242b]/50"
                }`}
              >
                <span>IP</span>
                <span className={`text-[10px] font-medium ${config.tech === "ip" ? "text-white/85" : "text-[var(--ts-text-muted)]"}`}>
                  NVR · RJ45 · Switch PoE
                </span>
              </button>
            </div>

            {/* Cantidad de cámaras */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[var(--ts-text-primary)]">
                Cantidad de cámaras
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {[2, 4, 8, 12, 16].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, cantidadCamaras: n }))}
                    className={`min-h-[44px] min-w-[44px] px-3 rounded-xl border text-xs font-black transition-colors ${
                      config.cantidadCamaras === n
                        ? "bg-[#c9242b] text-white border-[#c9242b]"
                        : "bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] border-[var(--ts-border)]"
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <div className="flex items-center gap-1 ml-auto">
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        cantidadCamaras: Math.max(1, prev.cantidadCamaras - 1),
                      }))
                    }
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)]"
                    aria-label="Restar cámara"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={64}
                    value={config.cantidadCamaras === 0 ? "" : config.cantidadCamaras}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setConfig((prev) => ({
                        ...prev,
                        cantidadCamaras: Number.isNaN(val) ? 0 : Math.min(64, Math.max(1, val)),
                      }));
                    }}
                    onBlur={() => {
                      if (!config.cantidadCamaras || config.cantidadCamaras < 1) {
                        setConfig((prev) => ({ ...prev, cantidadCamaras: 1 }));
                      }
                    }}
                    className="w-16 min-h-[44px] text-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-base sm:text-xs font-black text-[var(--ts-text-primary)] focus:outline-none focus:border-[#c9242b]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        cantidadCamaras: Math.min(64, prev.cantidadCamaras + 1),
                      }))
                    }
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)]"
                    aria-label="Sumar cámara"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Tipo & Resolución */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--ts-text-primary)]">
                  Tipo de cámara
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["Domo", "Bala", "PTZ"] as TipoCamaraCctv[]).map((tipo) => (
                    <button
                      key={tipo}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, tipoCamara: tipo }))}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                        config.tipoCamara === tipo
                          ? "bg-[#c9242b] text-white border-[#c9242b]"
                          : "bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] border-[var(--ts-border)]"
                      }`}
                    >
                      {tipo}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--ts-text-primary)]">
                  Resolución
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["2MP", "4MP", "5MP", "4K"] as ResolucionCctv[]).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, resolucion: res }))}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                        config.resolucion === res
                          ? "bg-[#c9242b] text-white border-[#c9242b]"
                          : "bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] border-[var(--ts-border)]"
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Cableado */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--ts-text-primary)]">
                  Metros por cámara{" "}
                  <span className="text-[var(--ts-text-muted)] font-semibold">
                    (Total: {metrosCableTotal} m)
                  </span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={config.metrosPorCamara === 0 ? "" : config.metrosPorCamara}
                  placeholder="0"
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setConfig((prev) => ({
                      ...prev,
                      metrosPorCamara: Number.isNaN(val) ? 0 : Math.min(300, Math.max(0, val)),
                    }));
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-base sm:text-xs font-bold text-[var(--ts-text-primary)] focus:outline-none focus:border-[#c9242b]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--ts-text-primary)]">
                  Tipo de cable
                </label>
                <div className={`grid gap-1.5 ${config.tech === "analog" ? "grid-cols-3" : "grid-cols-2"}`}>
                  {(config.tech === "analog"
                    ? ([
                        { id: "coax", label: "RG59 Coax" },
                        { id: "utp5e", label: "UTP 5e" },
                        { id: "utp6", label: "UTP Cat6" },
                      ] as { id: TipoCableCctv; label: string }[])
                    : ([
                        { id: "utp5e", label: "UTP 5e" },
                        { id: "utp6", label: "UTP Cat6" },
                      ] as { id: TipoCableCctv; label: string }[])
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, tipoCable: c.id }))}
                      className={`min-h-[44px] px-2 rounded-xl border text-xs font-bold transition-colors ${
                        config.tipoCable === c.id
                          ? "bg-[#c9242b] text-white border-[#c9242b]"
                          : "bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] border-[var(--ts-border)]"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Fuente de poder (solo análogo) */}
            {config.tech === "analog" && (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--ts-text-primary)]">
                  Fuente de alimentación
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, tipoFuente: "central" }))}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold transition-colors ${
                      config.tipoFuente === "central"
                        ? "bg-[#c9242b] text-white border-[#c9242b]"
                        : "bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] border-[var(--ts-border)]"
                    }`}
                  >
                    Fuente centralizada
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, tipoFuente: "individual" }))}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold transition-colors ${
                      config.tipoFuente === "individual"
                        ? "bg-[#c9242b] text-white border-[#c9242b]"
                        : "bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] border-[var(--ts-border)]"
                    }`}
                  >
                    Fuentes individuales 12V
                  </button>
                </div>
              </div>
            )}

            {/* Disco duro + Canalización */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--ts-text-primary)]">
                  Disco duro
                </label>
                <div className="grid grid-cols-4 gap-1">
                  {(["1TB", "2TB", "4TB", "6TB"] as CapacidadDiscoCctv[]).map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, capacidadDisco: cap }))}
                      className={`min-h-[44px] rounded-xl border text-[11px] font-bold transition-colors ${
                        config.capacidadDisco === cap
                          ? "bg-[#c9242b] text-white border-[#c9242b]"
                          : "bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] border-[var(--ts-border)]"
                      }`}
                    >
                      {cap}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--ts-text-primary)]">
                  Cantidad discos
                </label>
                <input
                  type="number"
                  min={0}
                  max={8}
                  value={config.cantidadDiscos === 0 ? "" : config.cantidadDiscos}
                  placeholder="0"
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setConfig((prev) => ({
                      ...prev,
                      cantidadDiscos: Number.isNaN(val) ? 0 : Math.min(8, Math.max(0, val)),
                    }));
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-base sm:text-xs font-bold text-[var(--ts-text-primary)] focus:outline-none focus:border-[#c9242b]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--ts-text-primary)]">
                  Canalización (m)
                </label>
                <input
                  type="number"
                  min={0}
                  max={2000}
                  value={config.metrosCanalizacion === 0 ? "" : config.metrosCanalizacion}
                  placeholder="0"
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setConfig((prev) => ({
                      ...prev,
                      metrosCanalizacion: Number.isNaN(val) ? 0 : Math.min(2000, Math.max(0, val)),
                    }));
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-base sm:text-xs font-bold text-[var(--ts-text-primary)] focus:outline-none focus:border-[#c9242b]"
                />
              </div>
            </div>

            {/* Toggles Rack / Mano de obra */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, incluirRack: !prev.incluirRack }))}
                className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-colors ${
                  config.incluirRack
                    ? "bg-[#c9242b]/15 border-[#c9242b] text-[var(--ts-text-primary)]"
                    : "bg-[var(--ts-surface-2)] border-[var(--ts-border)] text-[var(--ts-text-muted)]"
                }`}
              >
                <span>Incluir Rack / Gabinete</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    config.incluirRack
                      ? "bg-[#c9242b] text-white"
                      : "bg-[var(--ts-surface)] text-[var(--ts-text-muted)]"
                  }`}
                >
                  {config.incluirRack ? "Sí" : "No"}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setConfig((prev) => ({ ...prev, incluirManoObra: !prev.incluirManoObra }))
                }
                className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-colors ${
                  config.incluirManoObra
                    ? "bg-[#c9242b]/15 border-[#c9242b] text-[var(--ts-text-primary)]"
                    : "bg-[var(--ts-surface-2)] border-[var(--ts-border)] text-[var(--ts-text-muted)]"
                }`}
              >
                <span>Mano de obra y configuración</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    config.incluirManoObra
                      ? "bg-[#c9242b] text-white"
                      : "bg-[var(--ts-surface)] text-[var(--ts-text-muted)]"
                  }`}
                >
                  {config.incluirManoObra ? "Sí" : "No"}
                </span>
              </button>
            </div>

            <button
              type="button"
              disabled={cargandoCatalogo || cargandoOrden}
              onClick={() => recalcularKit(config, productos, servicios)}
              className="w-full min-h-[48px] rounded-xl bg-[#c9242b] hover:bg-[#a91c22] active:scale-[0.99] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#c9242b]/25 transition-all disabled:opacity-60"
            >
              <Layers className="w-4 h-4" />
              <span>Calcular partidas del kit</span>
            </button>
            <p className="text-[11px] text-[var(--ts-text-muted)] text-center">
              Al recalcular se actualizan solo las líneas <strong className="text-[var(--ts-text-primary)]">Auto</strong>. Las líneas manuales se conservan.
            </p>
          </section>

          {/* Bloque 3: Partidas del Armado */}
          <section className="bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-2xl p-4 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-xs font-black uppercase tracking-wider text-[var(--ts-text-muted)]">
                3. Partidas del Kit ({partidas.length})
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={abrirBuscadorParaAgregar}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] hover:border-[#c9242b] text-xs font-bold text-[var(--ts-text-primary)]"
                >
                  <Plus className="w-4 h-4 text-[#c9242b]" />
                  <span>Producto</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalServiciosAbierto(true)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] hover:border-[#c9242b] text-xs font-bold text-[var(--ts-text-primary)]"
                >
                  <Wrench className="w-4 h-4 text-[#c9242b]" />
                  <span>Mano de obra</span>
                </button>
              </div>
            </div>

            {cargandoCatalogo || cargandoOrden ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-[var(--ts-text-muted)]">
                <RefreshCw className="w-6 h-6 animate-spin text-[#c9242b]" />
                <p className="text-xs font-semibold">Cargando inventario y precios guardados...</p>
              </div>
            ) : partidasAgrupadas.length === 0 ? (
              <div className="py-10 text-center space-y-2 border border-dashed border-[var(--ts-border)] rounded-xl">
                <Package className="w-8 h-8 mx-auto text-[var(--ts-text-muted)] opacity-50" />
                <p className="text-xs text-[var(--ts-text-muted)]">
                  Sin partidas aún. Toca <strong>Calcular partidas del kit</strong> o agrega líneas manualmente.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {partidasAgrupadas.map(({ categoria, items }) => {
                  const IconCat = iconoPorCategoria(categoria);
                  return (
                    <div key={categoria} className="space-y-2">
                      <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-[var(--ts-text-muted)]">
                        <IconCat className="w-3.5 h-3.5 text-[#c9242b]" />
                        <span>{categoria}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--ts-surface-2)]">
                          {items.length}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {items.map((item) => {
                          const subDiv = round2(item.cantidad * item.precio_divisas);
                          const subBcv = round2(item.cantidad * item.precio_bcv);
                          const subBcvBs = tasaBcv > 0 ? round2(subBcv * tasaBcv) : 0;
                          const subTec = round2(item.cantidad * item.precio_tecnico);

                            const precioCeroProd =
                              !item.sin_producto_vinculado &&
                              item.tipo_item === "producto" &&
                              item.precio_divisas <= 0;
                            const precioCeroServ =
                              item.tipo_item === "servicio" && item.precio_divisas <= 0;
                            const labelUnidad = item.unidad ? ` / ${item.unidad}` : " c/u";

                            return (
                            <div
                              key={item.id}
                              className={`p-3 rounded-xl border space-y-3 transition-colors ${
                                item.sin_producto_vinculado || precioCeroProd || precioCeroServ
                                  ? "bg-amber-500/5 border-amber-500/45"
                                  : item.sin_stock
                                  ? "bg-red-500/5 border-red-500/35"
                                  : "bg-[var(--ts-surface-2)] border-[var(--ts-border)]"
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                {/* Miniatura */}
                                <div className="w-12 h-12 rounded-xl bg-[var(--ts-surface)] border border-[var(--ts-border)] flex items-center justify-center overflow-hidden shrink-0">
                                  {item.foto_url ? (
                                    <img
                                      src={item.foto_url}
                                      alt={item.descripcion}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <IconCat className="w-5 h-5 text-[var(--ts-text-muted)]" />
                                  )}
                                </div>

                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="text-xs sm:text-sm font-bold text-[var(--ts-text-primary)] leading-snug break-words">
                                      {item.descripcion}
                                    </p>
                                    <span
                                      className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                        item.auto
                                          ? "bg-[#c9242b]/15 text-[#c9242b]"
                                          : "bg-blue-500/15 text-blue-400"
                                      }`}
                                    >
                                      {item.auto ? "Auto" : "Manual"}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                    {item.sku && (
                                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--ts-surface)] text-[var(--ts-text-muted)] border border-[var(--ts-border)]">
                                        {item.sku}
                                      </span>
                                    )}
                                    {item.marca && (
                                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--ts-surface)] text-[var(--ts-text-muted)]">
                                        {item.marca}
                                      </span>
                                    )}
                                    {item.unidad && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
                                        Unidad: {item.unidad}
                                      </span>
                                    )}
                                    {item.nota_auto && (
                                      <span className="text-[10px] text-[var(--ts-text-muted)]">
                                        {item.nota_auto}
                                      </span>
                                    )}
                                  </div>

                                  {/* Stock / Avisos */}
                                  {item.tipo_item === "producto" ? (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      {item.sin_producto_vinculado ? (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                          <AlertTriangle className="w-3 h-3" />
                                          Sin equipo vinculado ($0) — elige del inventario
                                        </span>
                                      ) : item.sin_stock ? (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/30">
                                          <AlertTriangle className="w-3 h-3" />
                                          Sin stock — pedir al proveedor
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                          Stock: {item.stock ?? 0}
                                        </span>
                                      )}

                                      {precioCeroProd && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/40">
                                          <AlertTriangle className="w-3 h-3" />
                                          Precio en 0 en inventario — revisar
                                        </span>
                                      )}

                                      {!item.sin_producto_vinculado &&
                                        item.precio_bcv <= 0 &&
                                        item.precio_divisas > 0 && (
                                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/25">
                                            <AlertTriangle className="w-3 h-3" />
                                            Precio BCV en 0 en inventario — revisar
                                          </span>
                                        )}
                                    </div>
                                  ) : precioCeroServ ? (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/40">
                                        <AlertTriangle className="w-3 h-3" />
                                        Precio en 0 — revisar
                                      </span>
                                    </div>
                                  ) : null}
                                </div>
                              </div>

                              {/* Precios de la línea */}
                              <div className={`grid gap-2 text-xs bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl p-2.5 ${puedeVerPrecioTecnico ? "grid-cols-3" : "grid-cols-2"}`}>
                                <div>
                                  <span className="block text-[10px] font-bold text-[var(--ts-text-muted)] uppercase">
                                    Divisas
                                  </span>
                                  <span className="font-mono font-black text-emerald-400 text-xs sm:text-sm">
                                    {formatUSD(subDiv)}
                                  </span>
                                  <span className="block text-[10px] text-[var(--ts-text-muted)] font-mono">
                                    {formatUSD(item.precio_divisas)}{labelUnidad}
                                  </span>
                                </div>
                                <div>
                                  <span className="block text-[10px] font-bold text-[var(--ts-text-muted)] uppercase">
                                    BCV
                                  </span>
                                  <span className="font-mono font-black text-cyan-400 text-xs sm:text-sm">
                                    {formatUSD(subBcv)}
                                  </span>
                                  <span className="block text-[10px] text-[var(--ts-text-muted)] font-mono">
                                    {tasaBcv > 0 ? formatBs(subBcvBs) : `${formatUSD(item.precio_bcv)}${labelUnidad}`}
                                  </span>
                                </div>
                                {puedeVerPrecioTecnico && (
                                  <div>
                                    <span className="block text-[10px] font-bold text-[var(--ts-text-muted)] uppercase">
                                      Técnico
                                    </span>
                                    <span className="font-mono font-black text-[var(--ts-text-primary)] text-xs sm:text-sm">
                                      {formatUSD(subTec)}
                                    </span>
                                    <span className="block text-[10px] text-[var(--ts-text-muted)] font-mono">
                                      {formatUSD(item.precio_tecnico)}{labelUnidad}
                                    </span>
                                  </div>
                                )}
                              </div>

                              {/* Controles táctiles */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => cambiarCantidadPartida(item.id, item.cantidad - 1)}
                                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-primary)]"
                                    aria-label="Disminuir cantidad"
                                  >
                                    <Minus className="w-4 h-4" />
                                  </button>
                                  <input
                                    type="number"
                                    min={1}
                                    value={item.cantidad === 0 ? "" : item.cantidad}
                                    onChange={(e) => {
                                      const val = parseInt(e.target.value, 10);
                                      if (!Number.isNaN(val)) {
                                        cambiarCantidadPartida(item.id, val);
                                      }
                                    }}
                                    className="w-16 min-h-[44px] text-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-base sm:text-xs font-black text-[var(--ts-text-primary)] focus:outline-none focus:border-[#c9242b]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => cambiarCantidadPartida(item.id, item.cantidad + 1)}
                                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-primary)]"
                                    aria-label="Aumentar cantidad"
                                  >
                                    <Plus className="w-4 h-4" />
                                  </button>
                                </div>

                                <div className="flex items-center gap-2 ml-auto">
                                  {item.tipo_item === "servicio" ? (
                                    <div className="flex items-center gap-1 bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl px-2 min-h-[44px]">
                                      <span className="text-[11px] font-bold text-[var(--ts-text-muted)]">$</span>
                                      <input
                                        type="number"
                                        min={0}
                                        step={0.5}
                                        value={item.precio_divisas === 0 ? "" : item.precio_divisas}
                                        placeholder="0.00"
                                        onChange={(e) =>
                                          cambiarPrecioServicio(item.id, parseFloat(e.target.value) || 0)
                                        }
                                        className="w-20 bg-transparent text-base sm:text-xs font-mono font-bold text-[var(--ts-text-primary)] focus:outline-none text-right"
                                        title="Precio unitario de mano de obra / configuración"
                                      />
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => abrirBuscadorParaReemplazo(item)}
                                      className={`min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                                        item.sin_producto_vinculado
                                          ? "bg-amber-500 text-black border-amber-500 hover:bg-amber-400"
                                          : "bg-[var(--ts-surface)] border-[var(--ts-border)] text-[var(--ts-text-primary)] hover:border-[#c9242b]"
                                      }`}
                                    >
                                      <Search className="w-3.5 h-3.5" />
                                      <span>
                                        {item.sin_producto_vinculado
                                          ? "Elegir del inventario"
                                          : "Cambiar"}
                                      </span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => quitarPartida(item.id)}
                                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20"
                                    title="Quitar partida"
                                    aria-label="Quitar partida"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Columna Derecha (Resumen Financiero + Guardado CRM) */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20 min-w-0">
          <section className="bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-2xl p-4 space-y-4 shadow-sm">
            <h2 className="text-xs font-black uppercase tracking-wider text-[var(--ts-text-muted)]">
              Resumen de Totales
            </h2>

            {/* Total Divisas (Redondeado hacia arriba) */}
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase text-emerald-400">
                  Total Divisas ($)
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                  Redondeo ↑ entero
                </span>
              </div>
              <p className="text-3xl font-black font-mono text-emerald-400 tracking-tight">
                {formatUSD(totales.totalDivisasRedondeado)}
              </p>
              {totales.ajusteRedondeoDivisas > 0 ? (
                <p className="text-[11px] text-[var(--ts-text-muted)] font-mono">
                  Exacto: {formatUSD(totales.subtotalDivisasExacto)} (+{formatUSD(totales.ajusteRedondeoDivisas)} redondeo)
                </p>
              ) : (
                <p className="text-[11px] text-[var(--ts-text-muted)]">
                  Efectivo / Zelle · Sin centavos
                </p>
              )}
            </div>

            {/* Total BCV (Bs.) */}
            <div className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/30 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase text-cyan-400">
                  Total BCV (Bs.)
                </span>
                <span className="text-[11px] font-mono font-bold text-cyan-300">
                  Ref. {formatUSD(totales.totalBcvUsd)}
                </span>
              </div>
              <p className="text-2xl font-black font-mono text-cyan-300 tracking-tight break-all">
                {tasaBcv > 0 ? formatBs(totales.totalBcvBs) : "—"}
              </p>
              <div className="flex items-center gap-2 pt-1">
                <label className="text-[11px] font-bold text-[var(--ts-text-muted)] shrink-0">
                  Tasa BCV:
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={tasaBcv === 0 ? "" : tasaBcv}
                  placeholder="0.00"
                  onChange={(e) => setTasaBcv(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface)] text-base sm:text-xs font-mono font-bold text-[var(--ts-text-primary)] focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  onClick={cargarTasaBcv}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-muted)] hover:text-cyan-400"
                  title="Actualizar tasa BCV"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cargandoTasa ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            {/* Total Técnico (solo si tiene permiso) */}
            {puedeVerPrecioTecnico && (
              <div className="p-3.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] flex items-center justify-between gap-2">
                <div>
                  <span className="block text-[10px] font-black uppercase text-[var(--ts-text-muted)]">
                    Total Técnico (interno)
                  </span>
                  <span className="text-[10px] text-[var(--ts-text-muted)]">
                    Columna precio_tecnico guardada
                  </span>
                </div>
                <span className="text-lg font-black font-mono text-[var(--ts-text-primary)]">
                  {formatUSD(totales.totalTecnico)}
                </span>
              </div>
            )}

            {/* Avisos no bloqueantes */}
            {(totales.cantidadSinStock > 0 ||
              totales.cantidadSinProducto > 0 ||
              totales.cantidadPrecioCero > 0 ||
              totales.cantidadSinPrecioBcv > 0) && (
              <div className="space-y-1.5 text-[11px]">
                {totales.cantidadPrecioCero > 0 && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {totales.cantidadPrecioCero} partida(s) con precio en 0 en inventario — revisar.
                    </span>
                  </div>
                )}
                {totales.cantidadSinStock > 0 && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {totales.cantidadSinStock} producto(s) sin stock — pedir al proveedor. Puedes guardar igual.
                    </span>
                  </div>
                )}
                {totales.cantidadSinProducto > 0 && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {totales.cantidadSinProducto} partida(s) sin equipo vinculado del inventario.
                    </span>
                  </div>
                )}
                {totales.cantidadSinPrecioBcv > 0 && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {totales.cantidadSinPrecioBcv} producto(s) no tienen columna BCV guardada ($0.00).
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Modo para guardar en CRM */}
            <div className="space-y-2 pt-2 border-t border-[var(--ts-border)]">
              <label className="block text-[11px] font-black uppercase tracking-wider text-[var(--ts-text-muted)]">
                Guardar borrador en modo
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: "USD_DIVISAS" as ModoCotizacion, label: "Divisas $" },
                  { id: "VES" as ModoCotizacion, label: "Bs. BCV" },
                  { id: "USD_BCV" as ModoCotizacion, label: "$ Ref. BCV" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setModoGuardado(m.id)}
                    className={`min-h-[44px] px-2 rounded-xl border text-xs font-bold transition-colors ${
                      modoGuardado === m.id
                        ? "bg-[#c9242b] text-white border-[#c9242b]"
                        : "bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] border-[var(--ts-border)]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={notaAdicional}
                onChange={(e) => setNotaAdicional(e.target.value)}
                placeholder="Nota interna opcional para el asesor..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-base sm:text-xs text-[var(--ts-text-primary)] focus:outline-none focus:border-[#c9242b] resize-none"
              />
            </div>

            {errorGuardado && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold">
                {errorGuardado}
              </div>
            )}

            {resultadoGuardado ? (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                <div className="flex items-start gap-2 text-emerald-400">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-black">
                      Borrador guardado: {resultadoGuardado.numero}
                    </p>
                    <p className="text-[11px] text-[var(--ts-text-muted)] mt-0.5">
                      No se envió nada al cliente. El asesor puede revisarla y continuarla en el CRM.
                      {resultadoGuardado.vinculadaAOrden &&
                        ` Vinculada a ${ordenOrigen?.numero}.`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <Link
                    href={`/nueva?edit=${resultadoGuardado.id}`}
                    className="min-h-[44px] w-full rounded-xl bg-[#c9242b] text-white text-xs font-black flex items-center justify-center gap-2"
                  >
                    <span>Continuar en Cotizador</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/crm"
                      className="min-h-[44px] rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-primary)] text-xs font-bold flex items-center justify-center"
                    >
                      Ver en CRM
                    </Link>
                    {ordenOrigen ? (
                      <Link
                        href="/ordenes"
                        className="min-h-[44px] rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-primary)] text-xs font-bold flex items-center justify-center"
                      >
                        Ir a Misiones
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setResultadoGuardado(null)}
                        className="min-h-[44px] rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface)] text-[var(--ts-text-primary)] text-xs font-bold"
                      >
                        Seguir editando
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={guardando || partidas.length === 0}
                onClick={handleGuardarCotizacionCRM}
                className="w-full min-h-[48px] rounded-xl bg-[#c9242b] hover:bg-[#a91c22] active:scale-[0.99] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#c9242b]/25 transition-all disabled:opacity-50"
              >
                {guardando ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Guardando en CRM...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Guardar como cotización en CRM</span>
                  </>
                )}
              </button>
            )}
          </section>
        </div>
      </div>

      {/* ── Modal Buscador de Inventario Real ────────────────────────────────── */}
      {buscadorAbierto && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBuscadorAbierto(false);
          }}
        >
          <div className="w-full sm:max-w-2xl bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[var(--ts-border)] flex items-center justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-sm font-black text-[var(--ts-text-primary)]">
                  {partidaReemplazoId ? "Elegir equipo del inventario" : "Agregar producto del inventario"}
                </h3>
                <p className="text-[11px] text-[var(--ts-text-muted)]">
                  Productos sin stock también se pueden incluir (marcados para pedir al proveedor).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBuscadorAbierto(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-[var(--ts-border)] space-y-2.5 shrink-0">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-[var(--ts-text-muted)] absolute left-3" />
                <input
                  type="text"
                  autoFocus
                  value={busquedaInv}
                  onChange={(e) => setBusquedaInv(e.target.value)}
                  placeholder="Buscar por nombre, SKU o marca..."
                  className="w-full min-h-[44px] pl-9 pr-9 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-base sm:text-sm text-[var(--ts-text-primary)] focus:outline-none focus:border-[#c9242b]"
                />
                {busquedaInv && (
                  <button
                    type="button"
                    onClick={() => setBusquedaInv("")}
                    className="absolute right-2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[var(--ts-text-muted)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "todos" as const, label: "Todos" },
                  { id: "con_stock" as const, label: "Con stock" },
                  { id: "sin_stock" as const, label: "Sin stock" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroStock(f.id)}
                    className={`min-h-[36px] px-3 rounded-lg text-[11px] font-bold border ${
                      filtroStock === f.id
                        ? "bg-[#c9242b] text-white border-[#c9242b]"
                        : "bg-[var(--ts-surface-2)] text-[var(--ts-text-muted)] border-[var(--ts-border)]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                {sugerenciasBuscador.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setBusquedaInv(chip)}
                    className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-semibold bg-[var(--ts-surface)] border border-[var(--ts-border)] text-[var(--ts-text-primary)] hover:border-[#c9242b]"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-2">
              {productosFiltrados.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--ts-text-muted)]">
                  No se encontraron productos con ese filtro.
                </div>
              ) : (
                productosFiltrados.map((p) => {
                  const sinStock = p.stock <= 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => seleccionarProductoDeModal(p)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors flex items-start gap-3 ${
                        sinStock
                          ? "bg-red-500/5 border-red-500/25 hover:border-red-500"
                          : "bg-[var(--ts-surface-2)] border-[var(--ts-border)] hover:border-[#c9242b]"
                      }`}
                    >
                      <div className="w-12 h-12 rounded-xl bg-[var(--ts-surface)] border border-[var(--ts-border)] flex items-center justify-center overflow-hidden shrink-0">
                        {p.foto_url ? (
                          <img
                            src={p.foto_url}
                            alt={p.nombre}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-5 h-5 text-[var(--ts-text-muted)]" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-xs sm:text-sm font-bold text-[var(--ts-text-primary)] leading-snug">
                          {p.nombre}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="font-mono font-bold text-[#c9242b]">{p.codigo_sku}</span>
                          {p.marca && (
                            <span className="text-[var(--ts-text-muted)]">· {p.marca}</span>
                          )}
                          {esProductoCableCctv(p) && (
                            <span className="font-bold px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/25">
                              {detectarPresentacionCable(p).etiquetaUnidad}
                            </span>
                          )}
                          {p.precio_venta <= 0 && (
                            <span className="inline-flex items-center gap-1 font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/35">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Precio en 0 — revisar
                            </span>
                          )}
                          {sinStock ? (
                            <span className="inline-flex items-center gap-1 font-black px-1.5 py-0.5 rounded bg-red-500/15 text-red-400 border border-red-500/30">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Sin stock — pedir al proveedor
                            </span>
                          ) : (
                            <span className="font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                              Stock: {p.stock}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono pt-0.5">
                          <span className="text-emerald-400 font-bold">
                            Div: {formatUSD(p.precio_venta)}
                          </span>
                          <span className="text-cyan-400 font-bold">
                            BCV: {formatUSD(p.precio_bcv)}
                          </span>
                          {puedeVerPrecioTecnico && (
                            <span className="text-[var(--ts-text-muted)] font-semibold">
                              Téc: {formatUSD(p.precio_tecnico)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Selector de Servicios / Mano de Obra ───────────────────────── */}
      {modalServiciosAbierto && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalServiciosAbierto(false);
          }}
        >
          <div className="w-full sm:max-w-lg bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-t-2xl sm:rounded-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[var(--ts-border)] flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-sm font-black text-[var(--ts-text-primary)]">
                Agregar mano de obra / configuración
              </h3>
              <button
                type="button"
                onClick={() => setModalServiciosAbierto(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 border-b border-[var(--ts-border)] shrink-0">
              <input
                type="text"
                value={busquedaServicio}
                onChange={(e) => setBusquedaServicio(e.target.value)}
                placeholder="Buscar servicio o código..."
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] text-base sm:text-sm text-[var(--ts-text-primary)] focus:outline-none focus:border-[#c9242b]"
              />
            </div>
            <div className="flex-1 overflow-y-auto p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-2">
              {serviciosFiltrados.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => agregarServicioLibre(s)}
                  className="w-full text-left p-3 min-h-[44px] rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] hover:border-[#c9242b] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[var(--ts-text-primary)] leading-snug">
                      {s.concepto}
                    </p>
                    <p className="text-[10px] text-[var(--ts-text-muted)] mt-0.5">
                      {s.codigo} · {s.categoria || "Servicio"} · por {s.unidad}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono">
                    <span className="block text-xs font-black text-emerald-400">
                      {formatUSD(s.precio_base)}
                    </span>
                    {puedeVerPrecioTecnico && s.precio_tecnico != null && (
                      <span className="block text-[10px] text-[var(--ts-text-muted)]">
                        Téc: {formatUSD(s.precio_tecnico)}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
