// ─────────────────────────────────────────────────────────────────────────────
// src/components/cotizador/OrdenesTrabajoManager.tsx
// Módulo principal de Órdenes de Trabajo — Sprint 8 (BETA)
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  Plus, Search, Filter, Wrench, HardHat, Calendar, Clock,
  CheckCircle2, AlertTriangle, XCircle, PlayCircle, PauseCircle,
  Eye, Edit3, FileText, Package, ChevronDown, ChevronRight,
  MapPin, User, Users, Loader2, RefreshCw, MoreVertical,
  ClipboardList, ArrowRight, Zap, SlidersHorizontal, X,
  LayoutGrid, Trash2, RotateCcw, FileSpreadsheet, Receipt,
  AlertCircle, ShieldAlert, Check, ArrowLeft,
  Phone, MessageSquare, Navigation, ExternalLink, Video
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useUsuario } from "@/hooks/useUsuario";
import { tienePermiso } from "@/lib/permissions";
import InformeTecnicoWizard from "./InformeTecnicoWizard";
import CuadrillaPicker from "./CuadrillaPicker";
import RequisicionMateriales from "./RequisicionMateriales";
import MisionWizardModal from "./MisionWizardModal";
import FlujoCampoPanel from "./FlujoCampoPanel";
import { useActasFirmaEnabled } from "@/lib/features";
import { formatearRequerimientoParaDetalle } from "@/lib/requerimientos";
import {
  TipoMision,
  EstadoMision,
  ResultadoCierre,
  FotoCierre,
  ResultadoVisita,
  CobroEstado,
  TIPOS_MISION_CONFIG,
  RESULTADO_VISITA_LABELS,
  COBRO_ESTADO_LABELS,
  getTipoMisionConfig,
  formatNombreCliente,
  formatDireccionCorta,
  formatEstadoMision,
  esEstadoEnCampo,
  esEstadoTerminado,
  esEstadoIncoherenteConFecha,
  puedeVerMision,
  puedeMarcarEventosCampo,
  registrarEventoOrden,
} from "@/lib/misiones";

// ── Tipos ─────────────────────────────────────────────────────────────────────
interface OrdenEvento {
  id: string;
  orden_id: string;
  tipo_evento: string;
  descripcion: string | null;
  usuario_nombre: string | null;
  created_at: string;
}

interface OrdenTrabajo {
  id: string;
  numero: string;
  cliente_id: string | null;
  cotizacion_id: string | null;
  ticket_id?: string | null;
  tipo_mision?: TipoMision | null;
  resultado_visita?: ResultadoVisita | null;
  fecha_seguimiento?: string | null;
  responsable_seguimiento_id?: string | null;
  cobro_estado?: CobroEstado | null;
  fecha_tentativa_ejecucion?: string | null;
  duracion_estimada_min?: number | null;
  contacto_sitio?: string | null;
  telefono_contacto?: string | null;
  ubicacion_url?: string | null;
  tipo_flujo: "con_inspeccion" | "directo";
  estado: EstadoMision;
  hora_salida?: string | null;
  hora_llegada?: string | null;
  resultado_cierre?: ResultadoCierre | null;
  nota_cierre?: string | null;
  fotos_cierre?: FotoCierre[] | null;
  visita_origen_id?: string | null;
  tipo_servicio: string | null;
  descripcion_alcance: string | null;
  requerimiento?: Record<string, unknown> | null;
  direccion_obra: string | null;
  fecha_visita: string | null;
  fecha_ejecucion: string | null;
  fecha_cierre: string | null;
  tecnico_lider_id: string | null;
  ayudantes: string[] | null;
  prioridad: "baja" | "normal" | "alta" | "urgente";
  notas_internas: string | null;
  creado_por: string | null;
  created_at: string;
  eliminada?: boolean;
  eliminada_at?: string | null;
  // Relaciones en memoria
  cliente?: { nombre: string; email: string; direccion?: string; telefono?: string } | null;
  tecnico_lider?: { nombre: string; avatar_url: string | null } | null;
  ayudantes_nombres?: string[];
  informes_count?: number;
}

interface ItemCotizacion {
  id: string;
  numero_cotizacion: string;
  cliente_id: string | null;
  total: number;
  estado: string;
  notas?: string;
  created_at: string;
  cliente?: { nombre: string; direccion?: string; telefono?: string };
}

interface ItemFactura {
  id: string;
  numero_factura: string;
  cliente_id: string | null;
  cotizacion_id: string | null;
  total: number;
  created_at: string;
  cliente?: { nombre: string; direccion?: string; telefono?: string };
}

type VistaTab = "kanban" | "lista" | "papelera";
type Modal = "nueva" | "editar" | "detalle" | "informe" | "cuadrilla" | "materiales" | null;
type OrigenPrecarga = "cotizacion" | "factura" | "manual";

const ESTADOS_CONFIG = {
  pendiente:     { label: "Pendiente",     color: "text-yellow-600",    bg: "bg-yellow-100 dark:bg-yellow-900/20",   icon: Clock },
  programado:    { label: "Programado",    color: "text-blue-600",      bg: "bg-blue-100 dark:bg-blue-900/20",       icon: Calendar },
  en_camino:     { label: "En camino",     color: "text-sky-500",       bg: "bg-sky-100 dark:bg-sky-900/20",         icon: Navigation },
  en_sitio:      { label: "En sitio",      color: "text-orange-500",    bg: "bg-orange-100 dark:bg-orange-900/20",   icon: MapPin },
  inspeccion:    { label: "En Inspección", color: "text-purple-600",    bg: "bg-purple-100 dark:bg-purple-900/20",   icon: Eye },
  en_ejecucion:  { label: "En Ejecución",  color: "text-orange-600",    bg: "bg-orange-100 dark:bg-orange-900/20",   icon: PlayCircle },
  pausado:       { label: "Pausado",       color: "text-gray-500",      bg: "bg-gray-100 dark:bg-gray-800",          icon: PauseCircle },
  completado:    { label: "Completado",    color: "text-green-600",     bg: "bg-green-100 dark:bg-green-900/20",     icon: CheckCircle2 },
  cancelado:     { label: "Cancelado",     color: "text-red-600",       bg: "bg-red-100 dark:bg-red-900/20",         icon: XCircle },
} as const;

const PRIORIDAD_CONFIG = {
  baja:    { label: "Baja",    color: "text-gray-500", dot: "bg-gray-400" },
  normal:  { label: "Normal",  color: "text-blue-500", dot: "bg-blue-400" },
  alta:    { label: "Alta",    color: "text-orange-500", dot: "bg-orange-400" },
  urgente: { label: "Urgente", color: "text-red-600",  dot: "bg-red-500" },
} as const;

const TIPOS_SERVICIO = ["CCTV", "Redes", "Starlink", "Mantenimiento", "Eléctrico", "Fibra Óptica", "Alarmas", "Control de Acceso", "Otro"];
const ESTADOS_FLUJO = ["pendiente", "programado", "en_camino", "en_sitio", "inspeccion", "en_ejecucion", "pausado", "completado", "cancelado"] as const;

const FORM_VACIO = {
  tipo_mision: "instalacion" as TipoMision,
  resultado_visita: "" as string,
  fecha_seguimiento: "",
  responsable_seguimiento_id: "",
  cobro_estado: "no_aplica" as CobroEstado,
  ubicacion_url: "",
  contacto_sitio: "",
  telefono_contacto: "",
  tipo_flujo: "directo" as "con_inspeccion" | "directo",
  estado: "pendiente" as OrdenTrabajo["estado"],
  tipo_servicio: "",
  descripcion_alcance: "",
  direccion_obra: "",
  fecha_visita: "",
  fecha_ejecucion: "",
  prioridad: "normal" as OrdenTrabajo["prioridad"],
  notas_internas: "",
  cliente_id: "",
  cotizacion_id: "",
};

export default function OrdenesTrabajoManager() {
  const { usuario, loading: loadingUsuario } = useUsuario();
  const usuarioId = usuario?.id;
  const [isTecHost, setIsTecHost] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined") {
      const host = window.location.hostname.toLowerCase();
      setIsTecHost(host.startsWith("tec.") || host.startsWith("tec.localhost"));
    }
  }, []);

  const permisosUsuario: string[] = usuario?.roles?.permisos || (usuario?.rol_id === "admin" ? ["*"] : []);
  const esAdmin = usuario?.rol_id === "admin" || permisosUsuario.includes("*") || tienePermiso(permisosUsuario, "proyectos.eliminar_ordenes");
  const esTecnicoAliado = usuario?.rol_id === "tecnico_aliado" || isTecHost;
  const esTecnico = usuario?.rol_id === "tecnico" || usuario?.rol_id === "lider_tecnico";
  const esGerente = usuario?.rol_id === "gerente";
  const puedeVerTodas =
    esAdmin ||
    esGerente ||
    usuario?.rol_id === "administrador" ||
    tienePermiso(permisosUsuario, "proyectos.ver_todas");
  const puedeCrear = tienePermiso(permisosUsuario, "proyectos.crear_ordenes") || esTecnicoAliado || esGerente;
  const puedeAsignar = tienePermiso(permisosUsuario, "proyectos.asignar_cuadrillas");
  const puedeMateriales = tienePermiso(permisosUsuario, "proyectos.materiales");
  const actasEnabled = useActasFirmaEnabled();
  const puedeVerPropias = tienePermiso(permisosUsuario, "proyectos.ver_propias") || esTecnicoAliado;
  const puedeInformes = actasEnabled && tienePermiso(permisosUsuario, "proyectos.actas");
  const puedeArmarCctv =
    !esTecnicoAliado &&
    (tienePermiso(permisosUsuario, "ventas.cotizar") ||
      tienePermiso(permisosUsuario, "proyectos.crear_ordenes") ||
      tienePermiso(permisosUsuario, "proyectos.ver_propias"));

  const [ordenes, setOrdenes] = useState<OrdenTrabajo[]>([]);
  const [papelera, setPapelera] = useState<OrdenTrabajo[]>([]);
  const [loading, setLoading] = useState(true);
  const [vista, setVista] = useState<VistaTab>("kanban");
  const [query, setQuery] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<string>("todos");
  const [filtroServicio, setFiltroServicio] = useState<string>("todos");
  const [filtroTipoMision, setFiltroTipoMision] = useState<string>("todos");
  const [filtroTecnico, setFiltroTecnico] = useState<string>("todos");
  const [tecnicosFiltro, setTecnicosFiltro] = useState<{ id: string; nombre: string }[]>([]);
  const [eventosDetalle, setEventosDetalle] = useState<OrdenEvento[]>([]);
  const [materialesDetalle, setMaterialesDetalle] = useState<
    Array<{
      id: string;
      producto_id: string | null;
      nombre_producto: string;
      codigo_sku: string | null;
      cantidad_salida: number;
      cantidad_retorno: number;
      cantidad_usada: number;
      unidad: string;
      estado: string;
    }>
  >([]);
  const [instalacionDerivada, setInstalacionDerivada] = useState<{ id: string; numero: string } | null>(null);
  const [visitaOrigenInfo, setVisitaOrigenInfo] = useState<{ id: string; numero: string } | null>(null);
  const [abrirCierreInicial, setAbrirCierreInicial] = useState(false);
  const [accesoDenegadoId, setAccesoDenegadoId] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [ordenActual, setOrdenActual] = useState<OrdenTrabajo | null>(null);
  const [form, setForm] = useState(FORM_VACIO);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Registro ágil de clientes para técnicos aliados y campo
  const [modoNuevoCliente, setModoNuevoCliente] = useState(false);
  const [nuevoClienteNombre, setNuevoClienteNombre] = useState("");
  const [nuevoClienteTelefono, setNuevoClienteTelefono] = useState("");

  // Precarga y vinculación
  const [origenPrecarga, setOrigenPrecarga] = useState<OrigenPrecarga>("cotizacion");
  const [clientes, setClientes] = useState<{ id: string; nombre: string; direccion?: string; telefono?: string; email?: string }[]>([]);
  const [cotizaciones, setCotizaciones] = useState<ItemCotizacion[]>([]);
  const [facturas, setFacturas] = useState<ItemFactura[]>([]);
  const [cotizacionElegida, setCotizacionElegida] = useState("");
  const [facturaElegida, setFacturaElegida] = useState("");
  const [filtroCotAprobadas, setFiltroCotAprobadas] = useState(true);
  const [cargandoPrecarga, setCargandoPrecarga] = useState(false);
  const [confirmacionMoverPapelera, setConfirmacionMoverPapelera] = useState<OrdenTrabajo | null>(null);
  const [confirmacionEliminarDefinitivo, setConfirmacionEliminarDefinitivo] = useState<OrdenTrabajo | null>(null);

  // ── Carga desacoplada de Órdenes y Papelera ────────────────────────────────
  const cargarOrdenes = useCallback(async (): Promise<OrdenTrabajo[]> => {
    if (loadingUsuario) return [];
    setLoading(true);
    let activasResult: OrdenTrabajo[] = [];
    try {
      // 1. Cargar todas las órdenes
      let q = supabase
        .from("ordenes_trabajo")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300);

      if (!puedeVerTodas && usuarioId) {
        q = q.or(`tecnico_lider_id.eq.${usuarioId},ayudantes.cs.{${usuarioId}}`);
      } else if (!puedeVerTodas && !usuarioId) {
        setOrdenes([]);
        setPapelera([]);
        setLoading(false);
        return [];
      }

      const { data, error: qErr } = await q;
      if (qErr) console.error("Error al cargar ordenes:", qErr);

      if (data) {
        // Cargar perfiles y clientes de forma desacoplada
        const [{ data: listaPerfiles }, { data: listaClientes }] = await Promise.all([
          supabase.from("perfiles").select("id, nombre, avatar_url, rol_id, estado").limit(500),
          supabase.from("clientes").select("id, empresa, contacto, email, telefono, direccion").limit(1000),
        ]);

        const mapaPerf: Record<string, { nombre: string; avatar_url: string | null }> = {};
        const listaTecFiltro: { id: string; nombre: string }[] = [];
        (listaPerfiles || []).forEach((p: any) => {
          mapaPerf[p.id] = { nombre: p.nombre, avatar_url: p.avatar_url || null };
          const nomLow = (p.nombre || "").toLowerCase();
          if (
            p.estado === "activo" &&
            !nomLow.includes("test") &&
            !nomLow.includes("prueba") &&
            p.rol_id !== "vendedor" &&
            p.rol_id !== "administrador"
          ) {
            listaTecFiltro.push({ id: p.id, nombre: p.nombre });
          }
        });
        setTecnicosFiltro(listaTecFiltro.sort((a, b) => a.nombre.localeCompare(b.nombre)));

        const mapaCli: Record<string, { nombre: string; email: string; direccion?: string; telefono?: string }> = {};
        (listaClientes || []).forEach(c => {
          const nom = formatNombreCliente(c.empresa, c.contacto);
          mapaCli[c.id] = { nombre: nom, email: c.email || "", direccion: c.direccion, telefono: c.telefono };
        });

        const ordenesEnriquecidas: OrdenTrabajo[] = (data as any[])
          .filter(ord => puedeVerMision(ord, usuarioId, puedeVerTodas))
          .map(ord => {
            const ayudantesIds: string[] = Array.isArray(ord.ayudantes) ? ord.ayudantes : [];
            const ayudantesNombres = ayudantesIds
              .map(id => mapaPerf[id]?.nombre)
              .filter(Boolean) as string[];
            return {
              ...ord,
              tecnico_lider: ord.tecnico_lider_id && mapaPerf[ord.tecnico_lider_id] ? mapaPerf[ord.tecnico_lider_id] : null,
              ayudantes_nombres: ayudantesNombres,
              cliente: ord.cliente_id && mapaCli[ord.cliente_id] ? mapaCli[ord.cliente_id] : null,
            };
          });

        // Separar activas vs eliminadas (papelera)
        const activas = ordenesEnriquecidas.filter(o => !o.eliminada);
        const enPapelera = ordenesEnriquecidas.filter(o => o.eliminada);

        activasResult = activas;
        setOrdenes(activas);
        setPapelera(enPapelera);
      }
    } catch (err) {
      console.error("Error inesperado cargando ordenes:", err);
    } finally {
      setLoading(false);
    }
    return activasResult;
  }, [loadingUsuario, usuarioId, puedeVerTodas]);

  // ── Cargar Directorio de Clientes, Cotizaciones y Facturas ──────────────────
  const cargarReferencias = async () => {
    // 1. Clientes (columnas reales: empresa, contacto, direccion, telefono, email)
    const { data: cliData, error: errCli } = await supabase
      .from("clientes")
      .select("id, empresa, contacto, direccion, telefono, email")
      .order("created_at", { ascending: false })
      .limit(1000);

    if (errCli) console.error("Error al cargar clientes:", errCli);

    const mapaClientes: Record<string, any> = {};
    if (cliData) {
      const clientesMapeados = cliData.map((c: any) => ({
        id: c.id,
        nombre: formatNombreCliente(c.empresa, c.contacto, "Cliente sin nombre"),
        direccion: c.direccion || "",
        telefono: c.telefono || "",
        email: c.email || "",
      }));
      setClientes(clientesMapeados);
      clientesMapeados.forEach(c => { mapaClientes[c.id] = c; });
    }

    // 2. Cotizaciones: Solo para roles comerciales o administrativos que precargan órdenes
    // Técnicos de cuadrilla y técnicos aliados NO deben consultar ni ver cotizaciones corporativas
    const puedeConsultarCotizaciones = (esAdmin || esGerente || tienePermiso(permisosUsuario, "ventas.cotizar")) && !esTecnico && !esTecnicoAliado;

    let cotDataResult: any[] = [];
    if (puedeConsultarCotizaciones) {
      try {
        let { data: cotData, error: errCot } = await supabase
          .from("cotizaciones")
          .select("id, numero_cotizacion, cliente_id, total, estado, notas, created_at")
          .or("eliminada.is.null,eliminada.eq.false")
          .order("created_at", { ascending: false })
          .limit(200);

        // Fallback si RLS en Supabase restringe la consulta a cotizaciones propias del usuario
        if (errCot && usuario?.id) {
          const { data: ownCotData } = await supabase
            .from("cotizaciones")
            .select("id, numero_cotizacion, cliente_id, total, estado, notas, created_at")
            .eq("usuario_id", usuario.id)
            .order("created_at", { ascending: false })
            .limit(100);

          if (ownCotData) {
            cotData = ownCotData;
            errCot = null;
          }
        }

        if (!errCot && cotData) {
          cotDataResult = cotData;
          const cotsMapeadas: ItemCotizacion[] = cotData.map((c: any) => ({
            ...c,
            total: Number(c.total || 0),
            cliente: c.cliente_id && mapaClientes[c.cliente_id] ? mapaClientes[c.cliente_id] : undefined,
          }));
          setCotizaciones(cotsMapeadas);
        }
      } catch {
        setCotizaciones([]);
      }
    } else {
      setCotizaciones([]);
    }

    // 3. Facturas: Solo Administrador o roles con facultades de facturación
    // Técnicos y Técnicos Aliados no ven montos de facturación
    const puedeConsultarFacturas = (esAdmin || tienePermiso(permisosUsuario, "ventas.ver_global") || tienePermiso(permisosUsuario, "ventas.facturar")) && !esTecnico && !esTecnicoAliado;

    if (puedeConsultarFacturas) {
      try {
        const { data: factData, error: errFact } = await supabase
          .from("facturas")
          .select("id, numero_factura, cotizacion_id, subtotal_usd, total_bs, cliente_nombre, created_at, estado")
          .neq("estado", "anulada")
          .order("created_at", { ascending: false })
          .limit(200);

        if (!errFact && factData) {
          const factsMapeadas: ItemFactura[] = factData.map((f: any) => {
            const cotVinculada = cotDataResult?.find((c: any) => c.id === f.cotizacion_id);
            const cliVinculado = cotVinculada?.cliente_id && mapaClientes[cotVinculada.cliente_id];

            return {
              id: f.id,
              numero_factura: f.numero_factura,
              cliente_id: cotVinculada?.cliente_id || null,
              cotizacion_id: f.cotizacion_id || null,
              total: Number(f.subtotal_usd || 0),
              created_at: f.created_at,
              cliente: {
                nombre: f.cliente_nombre || cliVinculado?.nombre || "Cliente",
                direccion: cliVinculado?.direccion || "",
                telefono: cliVinculado?.telefono || "",
              },
            };
          });
          setFacturas(factsMapeadas);
        }
      } catch {
        setFacturas([]);
      }
    } else {
      setFacturas([]);
    }
  };

  useEffect(() => {
    cargarOrdenes();
    cargarReferencias();
  }, [cargarOrdenes]);

  // ── Detección de Parámetros URL (?cotizacion_id=..., ?factura_id=... o ?nueva=1) ──────
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const cotIdParam = params.get("cotizacion_id");
    const factIdParam = params.get("factura_id");
    const nuevaParam = params.get("nueva");

    if (nuevaParam === "1" && puedeCrear && !modal) {
      setOrdenActual(null);
      setForm(FORM_VACIO);
      setModal("nueva");
    }
  }, [cotizaciones.length, facturas.length, puedeCrear]);

  // Acceso directo por enlace ?id=<uuid> respetando permisos
  useEffect(() => {
    if (typeof window === "undefined" || loading || loadingUsuario) return;
    const idParam = new URLSearchParams(window.location.search).get("id");
    if (!idParam) return;
    const encontrada = ordenes.find((o) => o.id === idParam);
    if (encontrada && puedeVerMision(encontrada, usuarioId, puedeVerTodas)) {
      setAccesoDenegadoId(false);
      abrirDetalle(encontrada);
    } else if (!encontrada) {
      setAccesoDenegadoId(true);
    }
  }, [loading, loadingUsuario, ordenes, usuarioId, puedeVerTodas]);

  // ── Precargar datos desde Cotización ────────────────────────────────────────
  const handleSeleccionarCotizacion = async (cotId: string) => {
    setCotizacionElegida(cotId);
    if (!cotId) return;

    setCargandoPrecarga(true);
    const cot = cotizaciones.find(c => c.id === cotId);
    if (cot) {
      const { data: detalles } = await supabase
        .from("cotizacion_detalles")
        .select("*")
        .eq("cotizacion_id", cotId)
        .order("created_at");

      const descText = (detalles || []).map((d: any) => (d.descripcion || "").toLowerCase()).join(" ");
      let servSugerido = "CCTV";
      if (descText.includes("starlink") || descText.includes("antena")) servSugerido = "Starlink";
      else if (descText.includes("red") || descText.includes("cable") || descText.includes("mikrotik") || descText.includes("switch") || descText.includes("wifi")) servSugerido = "Redes";
      else if (descText.includes("fibra")) servSugerido = "Fibra Óptica";
      else if (descText.includes("mantenimiento")) servSugerido = "Mantenimiento";
      else if (descText.includes("alarma")) servSugerido = "Alarmas";
      else if (descText.includes("electr") || descText.includes("corriente") || descText.includes("ups")) servSugerido = "Eléctrico";

      const lineasAlcance = (detalles || []).map((d: any) => `• ${d.cantidad}x ${d.descripcion}`).join("\n");
      const resumenAlcance = `Servicio según Cotización ${cot.numero_cotizacion}:\n${lineasAlcance}`;

      setForm(prev => ({
        ...prev,
        cliente_id: cot.cliente_id || prev.cliente_id,
        tipo_servicio: servSugerido,
        direccion_obra: cot.cliente?.direccion || prev.direccion_obra,
        descripcion_alcance: resumenAlcance,
        cotizacion_id: cot.id,
      }));
    }
    setCargandoPrecarga(false);
  };

  // ── Precargar datos desde Factura ───────────────────────────────────────────
  const handleSeleccionarFactura = async (factId: string) => {
    setFacturaElegida(factId);
    if (!factId) return;

    setCargandoPrecarga(true);
    const fact = facturas.find(f => f.id === factId);
    if (fact) {
      let cliId = fact.cliente_id || "";
      if (!cliId && fact.cliente?.nombre) {
        const cliMatch = clientes.find(c =>
          c.nombre.toLowerCase().includes(fact.cliente!.nombre.toLowerCase()) ||
          fact.cliente!.nombre.toLowerCase().includes(c.nombre.toLowerCase())
        );
        if (cliMatch) cliId = cliMatch.id;
      }

      let lineas: string[] = [];
      let servSugerido = "CCTV";

      if (fact.cotizacion_id) {
        const { data: cotDetalles } = await supabase
          .from("cotizacion_detalles")
          .select("*")
          .eq("cotizacion_id", fact.cotizacion_id)
          .order("created_at");

        if (cotDetalles && cotDetalles.length > 0) {
          lineas = cotDetalles.map((d: any) => `• ${d.cantidad}x ${d.descripcion}`);
          const descText = cotDetalles.map((d: any) => (d.descripcion || "").toLowerCase()).join(" ");
          if (descText.includes("starlink") || descText.includes("antena")) servSugerido = "Starlink";
          else if (descText.includes("red") || descText.includes("cable") || descText.includes("switch") || descText.includes("wifi")) servSugerido = "Redes";
          else if (descText.includes("fibra")) servSugerido = "Fibra Óptica";
          else if (descText.includes("mantenimiento")) servSugerido = "Mantenimiento";
        }
      }

      if (lineas.length === 0) {
        const { data: factDetalles } = await supabase
          .from("factura_detalles")
          .select("*")
          .eq("factura_id", factId)
          .order("created_at");

        if (factDetalles && factDetalles.length > 0) {
          lineas = factDetalles.map((d: any) => `• ${d.cantidad}x ${d.descripcion}`);
          const descText = factDetalles.map((d: any) => (d.descripcion || "").toLowerCase()).join(" ");
          if (descText.includes("starlink") || descText.includes("antena")) servSugerido = "Starlink";
          else if (descText.includes("red") || descText.includes("cable") || descText.includes("switch") || descText.includes("wifi")) servSugerido = "Redes";
          else if (descText.includes("fibra")) servSugerido = "Fibra Óptica";
          else if (descText.includes("mantenimiento")) servSugerido = "Mantenimiento";
        }
      }

      const resumenAlcance = lineas.length > 0
        ? `Servicio según Factura ${fact.numero_factura}:\n${lineas.join("\n")}`
        : `Servicio según Factura ${fact.numero_factura} para ${fact.cliente?.nombre || "Cliente"}`;

      setForm(prev => ({
        ...prev,
        cliente_id: cliId || prev.cliente_id,
        tipo_servicio: servSugerido,
        direccion_obra: fact.cliente?.direccion || prev.direccion_obra,
        descripcion_alcance: resumenAlcance,
        cotizacion_id: fact.cotizacion_id || prev.cotizacion_id,
      }));
    }
    setCargandoPrecarga(false);
  };

  // ── Guardar Orden ───────────────────────────────────────────────────────────
  const guardarOrden = async () => {
    setSaving(true);
    setError(null);

    const esMock = !usuario?.id || usuario.id === "00000000-0000-0000-0000-000000000000";

    // Si se escribió un cliente nuevo de campo, crearlo en el directorio central
    let finalClienteId = form.cliente_id || null;
    if (modoNuevoCliente && nuevoClienteNombre.trim()) {
      try {
        const { data: newCli } = await supabase
          .from("clientes")
          .insert({
            contacto: nuevoClienteNombre.trim(),
            telefono: nuevoClienteTelefono.trim() || null,
            direccion: form.direccion_obra || null,
          })
          .select("id")
          .single();
        if (newCli) {
          finalClienteId = newCli.id;
        }
      } catch (cliE) {
        console.error("Error creando cliente rápido:", cliE);
      }
    }

    const payload: Record<string, any> = {
      tipo_mision: form.tipo_mision,
      resultado_visita: form.tipo_mision === "visita" && form.resultado_visita ? form.resultado_visita : null,
      fecha_seguimiento: form.fecha_seguimiento || null,
      responsable_seguimiento_id: form.responsable_seguimiento_id || null,
      cobro_estado: form.cobro_estado || "no_aplica",
      ubicacion_url: form.ubicacion_url || null,
      contacto_sitio: form.contacto_sitio || null,
      telefono_contacto: form.telefono_contacto || null,
      tipo_flujo: form.tipo_mision === "visita" ? "con_inspeccion" : form.tipo_flujo,
      estado: form.estado,
      tipo_servicio: form.tipo_servicio,
      descripcion_alcance: form.descripcion_alcance,
      direccion_obra: form.direccion_obra,
      prioridad: form.prioridad,
      notas_internas: form.notas_internas,
      cotizacion_id: form.cotizacion_id || null,
      creado_por: esMock ? null : usuario.id,
      // Quien crea la misión ya no queda como técnico líder por defecto
      tecnico_lider_id: ordenActual?.tecnico_lider_id || null,
      cliente_id: finalClienteId,
      fecha_visita: form.fecha_visita || null,
      fecha_ejecucion: form.fecha_ejecucion || null,
    };

    let nuevaOrdenId = ordenActual?.id;
    let resultado;

    if (ordenActual) {
      resultado = await supabase.from("ordenes_trabajo").update(payload).eq("id", ordenActual.id);
    } else {
      resultado = await supabase.from("ordenes_trabajo").insert(payload).select("id").single();
      if (resultado.data) nuevaOrdenId = resultado.data.id;
    }

    if (resultado.error) {
      setError(resultado.error.message);
    } else {
      // Si proviene de cotización o factura, precargar materiales automáticamente
      if (!ordenActual && form.cotizacion_id && nuevaOrdenId) {
        const { data: detalles } = await supabase
          .from("cotizacion_detalles")
          .select("*")
          .eq("cotizacion_id", form.cotizacion_id);

        if (detalles && detalles.length > 0) {
          const materialesAInsertar = detalles
            .filter((d: any) => d.tipo_item === "producto" || !d.tipo_item)
            .map((d: any) => ({
              orden_id: nuevaOrdenId,
              producto_id: d.item_id || null,
              nombre_producto: d.descripcion,
              unidad: "und",
              cantidad_salida: d.cantidad || 1,
              cantidad_retorno: 0,
              estado: "pendiente",
              notas: `Precargado desde ${form.cotizacion_id ? "cotización" : "factura"}`,
            }));

          if (materialesAInsertar.length > 0) {
            await supabase.from("requisicion_materiales").insert(materialesAInsertar);
          }
        }
      }

      setModal(null);
      setOrdenActual(null);
      setForm(FORM_VACIO);
      setCotizacionElegida("");
      setFacturaElegida("");
      cargarOrdenes();
    }
    setSaving(false);
  };

  // ── Acciones de Papelera ────────────────────────────────────────────────────
  const moverAPapelera = async (ord: OrdenTrabajo) => {
    await supabase.from("ordenes_trabajo").update({
      eliminada: true,
      eliminada_at: new Date().toISOString(),
    }).eq("id", ord.id);

    setConfirmacionMoverPapelera(null);
    setModal(null);
    cargarOrdenes();
  };

  const restaurarDePapelera = async (ord: OrdenTrabajo) => {
    await supabase.from("ordenes_trabajo").update({
      eliminada: false,
      eliminada_at: null,
    }).eq("id", ord.id);

    cargarOrdenes();
  };

  const eliminarDefinitivo = async (ord: OrdenTrabajo) => {
    await supabase.from("ordenes_trabajo").delete().eq("id", ord.id);
    setConfirmacionEliminarDefinitivo(null);
    cargarOrdenes();
  };

  // ── Cambiar Estado Rápido ───────────────────────────────────────────────────
  const cambiarEstado = async (orden: OrdenTrabajo, nuevoEstado: OrdenTrabajo["estado"]) => {
    await supabase.from("ordenes_trabajo").update({
      estado: nuevoEstado,
      fecha_cierre: nuevoEstado === "completado" ? new Date().toISOString() : null,
    }).eq("id", orden.id);

    await registrarEventoOrden(supabase, {
      orden_id: orden.id,
      tipo_evento: nuevoEstado === "completado" ? "completada" : nuevoEstado === "en_ejecucion" ? "salimos" : "actualizada",
      descripcion: `Estado cambiado a ${ESTADOS_CONFIG[nuevoEstado]?.label || nuevoEstado}`,
      metadata: { estado_anterior: orden.estado, estado_nuevo: nuevoEstado },
      usuario_id: usuario?.id,
      usuario_nombre: usuario?.nombre,
    });
    cargarOrdenes();
  };

  const abrirNueva = () => {
    setOrdenActual(null);
    setForm(FORM_VACIO);
    setCotizacionElegida("");
    setFacturaElegida("");
    setOrigenPrecarga(esTecnicoAliado ? "manual" : "cotizacion");
    setModoNuevoCliente(esTecnicoAliado);
    setNuevoClienteNombre("");
    setNuevoClienteTelefono("");
    setModal("nueva");
  };

  const cargarDatosDetalle = async (orden: OrdenTrabajo) => {
    const [evRes, matRes, derivRes, origRes] = await Promise.all([
      supabase
        .from("orden_eventos")
        .select("id, orden_id, tipo_evento, descripcion, usuario_nombre, created_at")
        .eq("orden_id", orden.id)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("requisicion_materiales")
        .select("id, producto_id, nombre_producto, codigo_sku, cantidad_salida, cantidad_retorno, cantidad_usada, unidad, estado")
        .eq("orden_id", orden.id)
        .order("created_at", { ascending: true }),
      orden.tipo_mision === "visita"
        ? supabase
            .from("ordenes_trabajo")
            .select("id, numero")
            .eq("visita_origen_id", orden.id)
            .or("eliminada.is.null,eliminada.eq.false")
            .limit(1)
        : Promise.resolve({ data: [] as any[] }),
      orden.visita_origen_id
        ? supabase
            .from("ordenes_trabajo")
            .select("id, numero")
            .eq("id", orden.visita_origen_id)
            .maybeSingle()
        : Promise.resolve({ data: null as any }),
    ]);

    setEventosDetalle((evRes.data || []) as OrdenEvento[]);
    setMaterialesDetalle((matRes.data || []) as any[]);
    const derivList = (derivRes as any)?.data;
    setInstalacionDerivada(Array.isArray(derivList) && derivList.length > 0 ? derivList[0] : null);
    setVisitaOrigenInfo((origRes as any)?.data || null);
  };

  const abrirDetalle = async (orden: OrdenTrabajo, opts?: { abrirCierre?: boolean }) => {
    if (!puedeVerMision(orden, usuarioId, puedeVerTodas)) {
      setAccesoDenegadoId(true);
      return;
    }
    setOrdenActual(orden);
    setEventosDetalle([]);
    setMaterialesDetalle([]);
    setInstalacionDerivada(null);
    setVisitaOrigenInfo(null);
    setAbrirCierreInicial(Boolean(opts?.abrirCierre));
    setModal("detalle");
    await cargarDatosDetalle(orden);
  };

  const recargarDetalleActual = async () => {
    const activas = await cargarOrdenes();
    if (!ordenActual) return;
    const actualizada = activas.find((o) => o.id === ordenActual.id);
    if (actualizada) {
      setOrdenActual(actualizada);
      await cargarDatosDetalle(actualizada);
    } else {
      await cargarDatosDetalle(ordenActual);
    }
  };

  const abrirOrdenPorId = async (targetId: string) => {
    const activas = await cargarOrdenes();
    const destino = activas.find((o) => o.id === targetId) || ordenes.find((o) => o.id === targetId);
    if (destino) {
      await abrirDetalle(destino);
    }
  };

  const abrirEditar = (orden: OrdenTrabajo) => {
    setOrdenActual(orden);
    setForm({
      tipo_mision: (orden.tipo_mision || "instalacion") as TipoMision,
      resultado_visita: orden.resultado_visita || "",
      fecha_seguimiento: orden.fecha_seguimiento ? orden.fecha_seguimiento.slice(0, 10) : "",
      responsable_seguimiento_id: orden.responsable_seguimiento_id || "",
      cobro_estado: (orden.cobro_estado || "no_aplica") as CobroEstado,
      ubicacion_url: orden.ubicacion_url || "",
      contacto_sitio: orden.contacto_sitio || "",
      telefono_contacto: orden.telefono_contacto || "",
      tipo_flujo: orden.tipo_flujo,
      estado: orden.estado,
      tipo_servicio: orden.tipo_servicio || "",
      descripcion_alcance: orden.descripcion_alcance || "",
      direccion_obra: orden.direccion_obra || "",
      fecha_visita: orden.fecha_visita ? orden.fecha_visita.slice(0, 16) : "",
      fecha_ejecucion: orden.fecha_ejecucion ? orden.fecha_ejecucion.slice(0, 16) : "",
      prioridad: orden.prioridad,
      notas_internas: orden.notas_internas || "",
      cliente_id: orden.cliente_id || "",
      cotizacion_id: (orden as any).cotizacion_id || "",
    });
    setModal("editar");
  };

  // ── Filtros ────────────────────────────────────────────────────────────────
  const ordenesFiltradas = useMemo(() => {
    return ordenes.filter(o => {
      const matchQuery = !query || [o.numero, o.tipo_servicio, o.cliente?.nombre, o.direccion_obra, o.descripcion_alcance]
        .some(v => v?.toLowerCase().includes(query.toLowerCase()));
      const matchEstado = filtroEstado === "todos" || o.estado === filtroEstado;
      const matchServicio = filtroServicio === "todos" || o.tipo_servicio === filtroServicio;
      const matchTipo = filtroTipoMision === "todos" || (o.tipo_mision || "instalacion") === filtroTipoMision;
      const matchTecnico =
        filtroTecnico === "todos" ||
        o.tecnico_lider_id === filtroTecnico ||
        (Array.isArray(o.ayudantes) && o.ayudantes.includes(filtroTecnico));
      return matchQuery && matchEstado && matchServicio && matchTipo && matchTecnico;
    });
  }, [ordenes, query, filtroEstado, filtroServicio, filtroTipoMision, filtroTecnico]);

  const papeleraFiltrada = useMemo(() => {
    return papelera.filter(o => {
      if (!query) return true;
      return [o.numero, o.tipo_servicio, o.cliente?.nombre, o.direccion_obra]
        .some(v => v?.toLowerCase().includes(query.toLowerCase()));
    });
  }, [papelera, query]);

  // Cotizaciones para el desplegable (destacando aprobadas)
  const cotizacionesParaSelect = useMemo(() => {
    if (!filtroCotAprobadas) return cotizaciones;
    return cotizaciones.filter(c => {
      const est = (c.estado || "").toLowerCase().trim();
      return est === "aprobada" || est === "aprobadas";
    });
  }, [cotizaciones, filtroCotAprobadas]);

  // Kanban agrupado
  const kanbanColumnas = useMemo(() => {
    const cols: Record<string, OrdenTrabajo[]> = {
      pendiente: [], programado: [], en_ejecucion: [], completado: [],
    };
    ordenesFiltradas.forEach(o => {
      const key = o.estado === "en_camino"    ? "en_ejecucion"
                : o.estado === "en_sitio"     ? "en_ejecucion"
                : o.estado === "inspeccion"   ? "en_ejecucion"
                : o.estado === "pausado"      ? "en_ejecucion"
                : o.estado === "cancelado"    ? "completado"
                : o.estado;
      if (cols[key]) cols[key].push(o);
    });
    return cols;
  }, [ordenesFiltradas]);

  // ── Helpers de fecha y atraso ───────────────────────────────────────────────
  const esOrdenAtrasada = (o: OrdenTrabajo) => {
    if (esEstadoTerminado(o.estado)) return false;
    const raw = o.fecha_ejecucion || o.fecha_visita;
    if (!raw) return false;
    const f = new Date(raw);
    if (isNaN(f.getTime())) return false;
    const hoyInicio = new Date();
    hoyInicio.setHours(0, 0, 0, 0);
    return f < hoyInicio;
  };

  const formatFechaHoraCorta = (raw?: string | null) => {
    if (!raw) return "Sin fecha programada";
    const d = new Date(raw);
    if (isNaN(d.getTime())) return "Sin fecha programada";
    const fechaTxt = d.toLocaleDateString("es-VE", { day: "2-digit", month: "short" });
    const tieneHora = raw.includes("T") || d.getHours() !== 0 || d.getMinutes() !== 0;
    if (!tieneHora) return fechaTxt;
    const horaTxt = d.toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit", hour12: true });
    return `${fechaTxt} · ${horaTxt}`;
  };

  // ── Render: Tarjeta Kanban (Optimizada para Móvil y Campo) ─────────────────
  const KanbanCard = ({ orden }: { orden: OrdenTrabajo }) => {
    const estadoCfg = ESTADOS_CONFIG[orden.estado] || ESTADOS_CONFIG.pendiente;
    const prioridadCfg = PRIORIDAD_CONFIG[orden.prioridad] || PRIORIDAD_CONFIG.normal;
    const tipoCfg = getTipoMisionConfig(orden.tipo_mision);
    const EstadoIcon = estadoCfg.icon;
    const atrasada = esOrdenAtrasada(orden);
    const incoherente = esEstadoIncoherenteConFecha(orden.estado, orden.fecha_ejecucion, orden.fecha_visita);
    const fechaRef = orden.fecha_ejecucion || orden.fecha_visita;
    const dirCorta = formatDireccionCorta(orden.direccion_obra);

    const clienteTel = orden.telefono_contacto || orden.cliente?.telefono || "";
    const cleanPhone = clienteTel.replace(/\D/g, "");
    const waMsg = `Hola ${orden.cliente?.nombre || ""}, le saluda el equipo técnico de TecnoSmart VZL. Estamos coordinando la misión ${orden.numero} (${orden.tipo_servicio || tipoCfg.label}).`;
    const waUrl = cleanPhone ? `https://wa.me/${cleanPhone.startsWith("58") ? cleanPhone : "58" + cleanPhone.replace(/^0+/, "")}?text=${encodeURIComponent(waMsg)}` : null;
    const mapUrl = orden.ubicacion_url
      ? orden.ubicacion_url
      : orden.direccion_obra
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(orden.direccion_obra)}`
      : null;

    return (
      <div
        className={`bg-[#131318] rounded-2xl p-4 border cursor-pointer hover:border-[var(--ts-red)] transition-all group relative shadow-md ${
          atrasada ? "border-red-500/60 ring-1 ring-red-500/20" : "border-[#22222c]"
        }`}
        onClick={() => abrirDetalle(orden)}
      >
        <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-mono font-bold text-[#a5a5b2]">{orden.numero}</span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${tipoCfg.badgeClass}`}>
              {tipoCfg.emoji} {tipoCfg.label}
            </span>
            {atrasada && (
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/40">
                Atrasada
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1c1c24] border border-[#2a2a36] ${prioridadCfg.color}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${prioridadCfg.dot}`} />
              {prioridadCfg.label}
            </span>
            <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${estadoCfg.bg} ${estadoCfg.color}`}>
              <EstadoIcon className="inline w-3 h-3 mr-1" />
              {formatEstadoMision(orden.estado, orden.resultado_cierre)}
            </span>
          </div>
        </div>

        {incoherente && (
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg mb-2">
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span>Fecha futura: revisar estado «{formatEstadoMision(orden.estado, orden.resultado_cierre)}»</span>
          </div>
        )}

        {/* Fecha y Hora */}
        <div className={`flex items-center gap-1.5 text-[11px] font-semibold mb-2 ${atrasada ? "text-red-400" : "text-amber-400"}`}>
          <Calendar className="w-3.5 h-3.5 shrink-0" />
          <span>{formatFechaHoraCorta(fechaRef)}</span>
        </div>

        {orden.tipo_servicio && (
          <div className="text-xs font-black text-[var(--ts-red)] uppercase tracking-wider mb-1">{orden.tipo_servicio}</div>
        )}

        <p className="text-sm font-bold text-white line-clamp-1 mb-1">
          {orden.cliente?.nombre || "Cliente por definir"}
        </p>

        <p className="text-xs text-[#a5a5b2] line-clamp-2 mb-2">{orden.descripcion_alcance || "Sin descripción"}</p>

        {orden.tipo_mision === "visita" && orden.resultado_visita && (
          <div className="text-[11px] font-semibold text-purple-300 bg-purple-500/10 border border-purple-500/30 px-2.5 py-1 rounded-lg mb-2">
            Resultado: {RESULTADO_VISITA_LABELS[orden.resultado_visita] || orden.resultado_visita}
          </div>
        )}

        {/* Líder y Ayudantes */}
        <div className="flex items-center gap-1.5 text-[11px] text-[#c4c4cf] mb-2.5 bg-[#181820] px-2.5 py-1.5 rounded-xl border border-[#262632]">
          <HardHat className="w-3.5 h-3.5 shrink-0 text-amber-400" />
          <span className="truncate">
            {orden.tecnico_lider?.nombre ? (
              <>
                <strong>{orden.tecnico_lider.nombre}</strong>
                {orden.ayudantes_nombres && orden.ayudantes_nombres.length > 0
                  ? ` + ${orden.ayudantes_nombres.join(", ")}`
                  : ""}
              </>
            ) : (
              <span className="text-amber-400 font-semibold">Sin asignar</span>
            )}
          </span>
        </div>

        {dirCorta.texto && (
          <div className="flex items-center gap-1.5 text-xs text-[#a5a5b2] mb-3 bg-[#0e0e12] p-2 rounded-xl border border-[#22222c]">
            <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--ts-red)]" />
            <span className="truncate">{dirCorta.texto}</span>
          </div>
        )}

        {/* Barra de Contacto y Navegación Rápida de Campo (sin acciones muertas) */}
        {(clienteTel || waUrl || mapUrl || puedeCrear) && (
          <div className="flex items-center gap-1.5 pt-2 mb-3 border-t border-[#22222c]" onClick={(e) => e.stopPropagation()}>
            {clienteTel && (
              <a
                href={`tel:${clienteTel}`}
                className="flex-1 h-11 rounded-xl bg-[#16161f] hover:bg-[#22222c] border border-[#22222c] flex items-center justify-center gap-1 text-xs font-bold text-emerald-400 active:scale-95 transition-all"
                title="Llamar al cliente"
              >
                <Phone className="w-4 h-4" />
                <span>Llamar</span>
              </a>
            )}

            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 h-11 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-600/30 flex items-center justify-center gap-1 text-xs font-bold text-emerald-400 active:scale-95 transition-all"
                title="Abrir WhatsApp"
              >
                <MessageSquare className="w-4 h-4" />
                <span>WhatsApp</span>
              </a>
            )}

            {mapUrl ? (
              <a
                href={mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 h-11 rounded-xl bg-blue-600/15 hover:bg-blue-600/25 border border-blue-600/30 flex items-center justify-center gap-1 text-xs font-bold text-blue-400 active:scale-95 transition-all"
                title="Abrir GPS"
              >
                <Navigation className="w-4 h-4" />
                <span>Mapa</span>
              </a>
            ) : puedeCrear ? (
              <button
                type="button"
                onClick={() => abrirEditar(orden)}
                className="flex-1 h-11 rounded-xl bg-[#16161f] hover:bg-[#22222c] border border-dashed border-[#343446] flex items-center justify-center gap-1 text-[11px] font-bold text-[#a5a5b2] hover:text-white active:scale-95 transition-all"
                title="Agregar ubicación"
              >
                <MapPin className="w-3.5 h-3.5 text-[var(--ts-red)]" />
                <span>+ Ubicación</span>
              </button>
            ) : null}
          </div>
        )}

        {/* Acciones de Flujo de Trabajo en Campo */}
        <div className="flex items-center gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
          {(orden.estado === "pendiente" || orden.estado === "programado" || orden.estado === "pausado") && (
            <button
              type="button"
              onClick={() => abrirDetalle(orden)}
              className="flex-1 h-11 bg-[var(--ts-red)] hover:bg-red-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-all"
            >
              <PlayCircle className="w-4 h-4" />
              <span>Abrir misión</span>
            </button>
          )}

          {orden.estado === "en_camino" && (
            <button
              type="button"
              onClick={() => abrirDetalle(orden)}
              className="flex-1 h-11 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-all"
            >
              <Navigation className="w-4 h-4" />
              <span>En camino · Abrir</span>
            </button>
          )}

          {(orden.estado === "en_sitio" || orden.estado === "en_ejecucion" || orden.estado === "inspeccion") && (
            <>
              {puedeMateriales && (
                <button
                  type="button"
                  onClick={() => {
                    setOrdenActual(orden);
                    setModal("materiales");
                  }}
                  className="h-11 px-3 bg-[#16161f] hover:bg-[#22222c] border border-[#22222c] text-[#a5a5b2] hover:text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1 active:scale-95 transition-all"
                  title="Materiales de la orden"
                >
                  <Package className="w-4 h-4 text-[var(--ts-red)]" />
                  <span>Insumos</span>
                </button>
              )}

              {puedeMarcarEventosCampo(orden, usuarioId, puedeVerTodas) ? (
                <button
                  type="button"
                  onClick={() => abrirDetalle(orden, { abrirCierre: true })}
                  className="flex-1 h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-all"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Terminar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => abrirDetalle(orden)}
                  className="flex-1 h-11 bg-[#16161f] hover:bg-[#22222c] border border-[#22222c] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                >
                  <Eye className="w-4 h-4" />
                  <span>Ver detalle</span>
                </button>
              )}
            </>
          )}

          {orden.estado === "completado" && (
            <div className="w-full h-9 bg-emerald-950/30 border border-emerald-800/40 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {orden.resultado_cierre === "completado_con_observaciones"
                  ? "Completada con obs."
                  : "Misión Completada"}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  // ── Render: Vista Kanban ────────────────────────────────────────────────────
  const VistaKanban = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      {(["pendiente", "programado", "en_ejecucion", "completado"] as const).map(col => {
        const cfg = ESTADOS_CONFIG[col];
        const colLabel = col === "en_ejecucion" ? "En Campo" : cfg.label;
        const items = kanbanColumnas[col] || [];
        return (
          <div key={col} className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <cfg.icon className={`w-4 h-4 ${cfg.color}`} />
                <span className="text-xs font-bold ts-text">{colLabel}</span>
                <span className="text-xs ts-text-muted bg-[var(--ts-surface-2)] px-1.5 py-0.5 rounded-full">
                  {items.length}
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-2 min-h-[200px]">
              {items.map(o => <KanbanCard key={o.id} orden={o} />)}
              {items.length === 0 && (
                <div className="flex flex-col items-center justify-center h-24 border-2 border-dashed ts-border rounded-xl text-xs ts-text-muted">
                  Sin órdenes
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  // ── Render: Vista Lista ─────────────────────────────────────────────────────
  const VistaLista = () => (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left ts-text-muted border-b ts-border">
            <th className="py-2.5 px-3 font-semibold">N° Orden</th>
            <th className="py-2.5 px-3 font-semibold">Servicio</th>
            <th className="py-2.5 px-3 font-semibold">Cliente</th>
            <th className="py-2.5 px-3 font-semibold">Técnico Líder</th>
            <th className="py-2.5 px-3 font-semibold">Flujo</th>
            <th className="py-2.5 px-3 font-semibold">Estado</th>
            <th className="py-2.5 px-3 font-semibold">Prioridad</th>
            <th className="py-2.5 px-3 font-semibold">Fecha Ejec.</th>
            <th className="py-2.5 px-3 font-semibold text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {ordenesFiltradas.map(o => {
            const estadoCfg = ESTADOS_CONFIG[o.estado] || ESTADOS_CONFIG.pendiente;
            const prioridadCfg = PRIORIDAD_CONFIG[o.prioridad] || PRIORIDAD_CONFIG.normal;
            const atrasada = esOrdenAtrasada(o);
            return (
              <tr key={o.id} className={`border-b ts-border hover:bg-[var(--ts-surface-2)] transition-colors ${atrasada ? "bg-red-500/5" : ""}`}>
                <td className="py-2.5 px-3 font-mono font-bold ts-text">
                  <div className="flex items-center gap-1.5">
                    <span>{o.numero}</span>
                    {atrasada && (
                      <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30">
                        Atrasada
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-[var(--ts-red)] font-medium">{o.tipo_servicio || "—"}</td>
                <td className="py-2.5 px-3 ts-text font-medium">{o.cliente?.nombre || "—"}</td>
                <td className="py-2.5 px-3 ts-text-muted">
                  {o.tecnico_lider?.nombre ? (
                    <span>
                      {o.tecnico_lider.nombre}
                      {o.ayudantes_nombres && o.ayudantes_nombres.length > 0 ? ` + ${o.ayudantes_nombres.join(", ")}` : ""}
                    </span>
                  ) : (
                    <span className="italic text-amber-400">Sin asignar</span>
                  )}
                </td>
                <td className="py-2.5 px-3">
                  {(() => {
                    const tc = getTipoMisionConfig(o.tipo_mision);
                    return (
                      <span className={`px-2 py-0.5 rounded-full text-xs border ${tc.badgeClass}`}>
                        {tc.emoji} {tc.label}
                      </span>
                    );
                  })()}
                </td>
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${estadoCfg.bg} ${estadoCfg.color}`}>
                    {formatEstadoMision(o.estado, o.resultado_cierre)}
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-1">
                    <span className={`w-2 h-2 rounded-full ${prioridadCfg.dot}`} />
                    <span className={prioridadCfg.color}>{prioridadCfg.label}</span>
                  </div>
                </td>
                <td className={`py-2.5 px-3 ${atrasada ? "text-red-400 font-bold" : "ts-text-muted"}`}>
                  {formatFechaHoraCorta(o.fecha_ejecucion || o.fecha_visita)}
                </td>
                <td className="py-2.5 px-3 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => abrirDetalle(o)}
                      className="p-1.5 rounded hover:bg-[var(--ts-surface-2)] ts-text-muted hover:ts-text"
                      title="Ver detalle"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    {puedeCrear && (
                      <button
                        onClick={() => abrirEditar(o)}
                        className="p-1.5 rounded hover:bg-[var(--ts-surface-2)] ts-text-muted hover:ts-text"
                        title="Editar"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {puedeInformes && (
                      <button
                        onClick={() => { setOrdenActual(o); setModal("informe"); }}
                        className="p-1.5 rounded hover:bg-[var(--ts-surface-2)] text-purple-500"
                        title="Informe técnico"
                      >
                        <FileText className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {esAdmin && (
                      <button
                        onClick={() => setConfirmacionMoverPapelera(o)}
                        className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/20 text-gray-400 hover:text-red-600"
                        title="Mover a papelera"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {ordenesFiltradas.length === 0 && !loading && (
        <div className="flex flex-col items-center justify-center py-16 ts-text-muted">
          <ClipboardList className="w-12 h-12 mb-3 opacity-30" />
          <p className="text-sm font-medium">Sin órdenes de trabajo activas</p>
          <p className="text-xs mt-1">Crea la primera orden para comenzar</p>
        </div>
      )}
    </div>
  );

  // ── Render: Vista Papelera de 30 Días ───────────────────────────────────────
  const VistaPapelera = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between p-4 rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-lg">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black ts-text">Papelera de Reciclaje de Órdenes de Trabajo</h3>
            <p className="text-xs ts-text-muted">
              Las órdenes eliminadas se conservan aquí por 30 días de seguridad antes de su purga automática definitiva.
            </p>
          </div>
        </div>
        <span className="text-xs font-bold text-red-600">
          {papelera.length} orden{papelera.length !== 1 ? "es" : ""} eliminada{papelera.length !== 1 ? "s" : ""}
        </span>
      </div>

      <div className="ts-surface rounded-2xl border ts-border overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left ts-text-muted border-b ts-border">
              <th className="py-2.5 px-3 font-semibold">N° Orden</th>
              <th className="py-2.5 px-3 font-semibold">Servicio</th>
              <th className="py-2.5 px-3 font-semibold">Cliente</th>
              <th className="py-2.5 px-3 font-semibold">Eliminada el</th>
              <th className="py-2.5 px-3 font-semibold">Purga Automática</th>
              <th className="py-2.5 px-3 font-semibold text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {papeleraFiltrada.map(o => {
              const fechaEliminada = o.eliminada_at ? new Date(o.eliminada_at) : new Date(o.created_at);
              const diasPasados = Math.floor((Date.now() - fechaEliminada.getTime()) / (1000 * 60 * 60 * 24));
              const diasRestantes = Math.max(0, 30 - diasPasados);

              return (
                <tr key={o.id} className="border-b ts-border hover:bg-[var(--ts-surface-2)]">
                  <td className="py-2.5 px-3 font-mono font-bold ts-text">{o.numero}</td>
                  <td className="py-2.5 px-3 text-[var(--ts-red)] font-medium">{o.tipo_servicio || "—"}</td>
                  <td className="py-2.5 px-3 ts-text">{o.cliente?.nombre || "—"}</td>
                  <td className="py-2.5 px-3 ts-text-muted">
                    {fechaEliminada.toLocaleDateString("es-VE")} ({diasPasados}d atrás)
                  </td>
                  <td className="py-2.5 px-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      diasRestantes <= 5
                        ? "bg-red-100 text-red-600 dark:bg-red-900/30"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-900/30"
                    }`}>
                      {diasRestantes > 0 ? `Quedan ${diasRestantes} días` : "Purga inminente"}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => restaurarDePapelera(o)}
                        className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-green-50 hover:bg-green-100 dark:bg-green-950/30 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800/40 font-bold transition-colors"
                        title="Restaurar al tablero"
                      >
                        <RotateCcw className="w-3 h-3" /> Restaurar
                      </button>
                      <button
                        onClick={() => setConfirmacionEliminarDefinitivo(o)}
                        className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/40 font-bold transition-colors"
                        title="Eliminar de forma permanente"
                      >
                        <Trash2 className="w-3 h-3" /> Purgar Definitivo
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {papeleraFiltrada.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 ts-text-muted">
            <Trash2 className="w-10 h-10 mb-2 opacity-30" />
            <p className="text-sm font-medium">La papelera está vacía</p>
            <p className="text-xs mt-0.5">No hay órdenes de trabajo eliminadas recientemente</p>
          </div>
        )}
      </div>
    </div>
  );

  // ── Render: Modal Detalle (Móvil primero) ───────────────────────────────────
  const renderModalDetalle = () => {
    if (!ordenActual) return null;
    const estadoCfg = ESTADOS_CONFIG[ordenActual.estado] || ESTADOS_CONFIG.pendiente;
    const tipoCfg = getTipoMisionConfig(ordenActual.tipo_mision);
    const incoherente = esEstadoIncoherenteConFecha(
      ordenActual.estado,
      ordenActual.fecha_ejecucion,
      ordenActual.fecha_visita
    );
    const puedeMarcarEventos = puedeMarcarEventosCampo(ordenActual, usuarioId, puedeVerTodas);

    return (
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setAbrirCierreInicial(false);
            setModal(null);
          }
        }}
      >
        <div className="ts-surface w-full h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:max-w-2xl sm:rounded-2xl flex flex-col shadow-2xl border-0 sm:border ts-border overflow-hidden">
          <div className="flex items-start justify-between p-4 sm:p-6 border-b ts-border shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="font-mono text-sm ts-text-muted">{ordenActual.numero}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-bold border ${tipoCfg.badgeClass}`}>
                  {tipoCfg.emoji} {tipoCfg.label}
                </span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${estadoCfg.bg} ${estadoCfg.color}`}>
                  {formatEstadoMision(ordenActual.estado, ordenActual.resultado_cierre)}
                </span>
                {visitaOrigenInfo && (
                  <button
                    type="button"
                    onClick={() => void abrirOrdenPorId(visitaOrigenInfo.id)}
                    className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-400 border border-purple-500/30 hover:underline"
                  >
                    Originada de visita {visitaOrigenInfo.numero}
                  </button>
                )}
              </div>
              <h2 className="text-lg font-black ts-text break-words">{ordenActual.tipo_servicio || "Misión"}</h2>
              {ordenActual.cliente?.nombre && (
                <p className="text-sm ts-text-muted break-words">{ordenActual.cliente.nombre}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setAbrirCierreInicial(false);
                setModal(null);
              }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--ts-surface-2)] ts-text-muted shrink-0"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {/* Flujo de campo: Salimos → Llegamos → Terminamos */}
            <FlujoCampoPanel
              orden={ordenActual}
              usuario={usuario}
              puedeMarcarEventos={puedeMarcarEventos}
              puedeVerTodas={puedeVerTodas}
              instalacionDerivada={instalacionDerivada}
              abrirCierreInicial={abrirCierreInicial}
              onUpdated={recargarDetalleActual}
              onAbrirOrden={abrirOrdenPorId}
            />

            {incoherente && (
              <div className="flex items-center gap-2 text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 p-3 rounded-xl">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Esta misión tiene fecha programada futura pero figura «{formatEstadoMision(ordenActual.estado, ordenActual.resultado_cierre)}». Revisa el estado o la fecha.</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-sm">
              <InfoField label="Tipo de Misión" value={`${tipoCfg.emoji} ${tipoCfg.label}`} />
              <InfoField label="Prioridad" value={PRIORIDAD_CONFIG[ordenActual.prioridad].label} />
              <InfoField label="Tipo de Servicio" value={ordenActual.tipo_servicio || "—"} />
              <InfoField
                label="Cuadrilla"
                value={
                  ordenActual.tecnico_lider?.nombre
                    ? `${ordenActual.tecnico_lider.nombre}${
                        ordenActual.ayudantes_nombres && ordenActual.ayudantes_nombres.length > 0
                          ? ` + ${ordenActual.ayudantes_nombres.join(", ")}`
                          : ""
                      }`
                    : "Sin asignar"
                }
              />
              {ordenActual.fecha_visita && <InfoField label="Fecha Visita" value={formatFechaHoraCorta(ordenActual.fecha_visita)} />}
              {ordenActual.fecha_ejecucion && <InfoField label="Fecha Ejecución" value={formatFechaHoraCorta(ordenActual.fecha_ejecucion)} />}
              {ordenActual.tipo_mision === "visita" && ordenActual.resultado_visita && (
                <InfoField
                  label="Resultado de Visita"
                  value={RESULTADO_VISITA_LABELS[ordenActual.resultado_visita] || ordenActual.resultado_visita}
                />
              )}
              {ordenActual.fecha_seguimiento && (
                <InfoField label="Fecha Seguimiento" value={ordenActual.fecha_seguimiento} />
              )}
              {ordenActual.cobro_estado && ordenActual.cobro_estado !== "no_aplica" && (
                <InfoField
                  label="Estado de Cobro"
                  value={COBRO_ESTADO_LABELS[ordenActual.cobro_estado] || ordenActual.cobro_estado}
                />
              )}
              {(ordenActual.contacto_sitio || ordenActual.telefono_contacto) && (
                <InfoField
                  label="Contacto en sitio"
                  value={[ordenActual.contacto_sitio, ordenActual.telefono_contacto].filter(Boolean).join(" · ")}
                />
              )}
            </div>

            {ordenActual.descripcion_alcance && (
              <div>
                <p className="text-xs font-bold ts-text-muted uppercase mb-1">Alcance del Trabajo</p>
                <p className="text-sm ts-text bg-[var(--ts-surface-2)] p-3 rounded-lg whitespace-pre-line">{ordenActual.descripcion_alcance}</p>
              </div>
            )}

            {(() => {
              const reqFilas = formatearRequerimientoParaDetalle(ordenActual.requerimiento);
              if (reqFilas.length === 0) return null;
              return (
                <div>
                  <p className="text-xs font-bold ts-text-muted uppercase mb-2">Requerimiento</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[var(--ts-surface-2)] p-3 rounded-xl border ts-border">
                    {reqFilas.map((item) => (
                      <div key={item.etiqueta} className="text-xs">
                        <span className="ts-text-muted block text-[11px]">{item.etiqueta}</span>
                        <span className="font-bold ts-text">{item.valor}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {(ordenActual.direccion_obra || ordenActual.ubicacion_url) && (
              <div className="space-y-1.5 bg-[var(--ts-surface-2)] p-3 rounded-lg">
                {ordenActual.direccion_obra && (
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-[var(--ts-red)] mt-0.5 shrink-0" />
                    <p className="text-sm ts-text break-all">{ordenActual.direccion_obra}</p>
                  </div>
                )}
                {ordenActual.ubicacion_url && (
                  <a
                    href={ordenActual.ubicacion_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:underline"
                  >
                    <Navigation className="w-3.5 h-3.5" /> Abrir pin en Google Maps
                  </a>
                )}
              </div>
            )}

            {ordenActual.notas_internas && (
              <div>
                <p className="text-xs font-bold ts-text-muted uppercase mb-1">Notas Internas</p>
                <p className="text-sm ts-text-muted italic bg-[var(--ts-surface-2)] p-3 rounded-lg">{ordenActual.notas_internas}</p>
              </div>
            )}

            {/* Materiales / Requisición */}
            <div>
              <p className="text-xs font-bold ts-text-muted uppercase mb-2">
                Materiales / Requisición ({materialesDetalle.length} {materialesDetalle.length === 1 ? "ítem" : "ítems"})
              </p>
              {materialesDetalle.length === 0 ? (
                <p className="text-xs ts-text-muted bg-[var(--ts-surface-2)] p-3 rounded-lg border ts-border">
                  Sin materiales cargados para esta misión.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {materialesDetalle.map((m) => (
                    <div key={m.id} className="text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 p-2.5 rounded-lg bg-[var(--ts-surface-2)] border ts-border">
                      <div className="min-w-0">
                        <span className="font-bold ts-text break-words">{m.nombre_producto}</span>
                        {m.codigo_sku && (
                          <span className="ml-1.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--ts-surface)] ts-text-muted">
                            {m.codigo_sku}
                          </span>
                        )}
                        {(m.estado === "consumido" || m.estado === "retornado") && (
                          <p className="text-[11px] ts-text-muted mt-0.5">
                            Usado: <strong className="text-orange-500">{m.cantidad_usada}</strong> · Retorno: <strong className="text-emerald-500">{m.cantidad_retorno}</strong>
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold ts-text">{m.cantidad_salida} {m.unidad}</span>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
                          {m.estado}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Historial de eventos */}
            {eventosDetalle.length > 0 && (
              <div>
                <p className="text-xs font-bold ts-text-muted uppercase mb-2">Historial de Eventos</p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {eventosDetalle.map((ev) => (
                    <div key={ev.id} className="text-xs flex items-start justify-between gap-2 p-2 rounded-lg bg-[var(--ts-surface-2)] border ts-border">
                      <div className="min-w-0">
                        <span className="font-bold ts-text">{ev.descripcion || ev.tipo_evento}</span>
                        {ev.usuario_nombre && (
                          <span className="ts-text-muted"> · {ev.usuario_nombre}</span>
                        )}
                      </div>
                      <span className="text-[10px] ts-text-muted shrink-0">
                        {new Date(ev.created_at).toLocaleString("es-VE", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5 border-t ts-border bg-[var(--ts-surface)] shrink-0">
            <div className="flex flex-wrap gap-2">
              {puedeCrear && (
                <button
                  type="button"
                  onClick={() => { setModal(null); setTimeout(() => abrirEditar(ordenActual), 100); }}
                  className="min-h-[44px] flex items-center gap-1.5 text-xs px-3.5 py-2 rounded-xl border ts-border hover:bg-[var(--ts-surface-2)] ts-text font-bold transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Editar
                </button>
              )}
              {puedeAsignar && (
                <button
                  type="button"
                  onClick={() => setModal("cuadrilla")}
                  className="min-h-[44px] flex items-center gap-1.5 text-xs px-3.5 py-2 rounded-xl border ts-border hover:bg-[var(--ts-surface-2)] ts-text font-bold transition-colors"
                >
                  <HardHat className="w-3.5 h-3.5" /> Cuadrilla
                </button>
              )}
              {puedeMateriales && (
                <button
                  type="button"
                  onClick={() => setModal("materiales")}
                  className="min-h-[44px] flex items-center gap-1.5 text-xs px-3.5 py-2 rounded-xl border ts-border hover:bg-[var(--ts-surface-2)] ts-text font-bold transition-colors"
                >
                  <Package className="w-3.5 h-3.5" /> Materiales
                </button>
              )}
              {puedeArmarCctv && (() => {
                const servLow = (ordenActual.tipo_servicio || "").toLowerCase();
                const reqCat = (ordenActual.requerimiento as Record<string, unknown> | null)?.categoria;
                const esCctvOVisita =
                  ordenActual.tipo_mision === "visita" ||
                  reqCat === "cctv" ||
                  servLow.includes("cctv") ||
                  servLow.includes("cámara") ||
                  servLow.includes("camara");
                return (
                  <Link
                    href={`/nueva/armador-cctv?orden_id=${ordenActual.id}`}
                    className={`min-h-[44px] flex items-center gap-1.5 text-xs px-3.5 py-2 rounded-xl font-bold transition-colors ${
                      esCctvOVisita
                        ? "bg-[#c9242b] text-white hover:bg-[#a91c22]"
                        : "border ts-border hover:bg-[var(--ts-surface-2)] ts-text"
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" /> Armar Kit CCTV
                  </Link>
                );
              })()}
              {puedeInformes && (
                <button
                  type="button"
                  onClick={() => setModal("informe")}
                  className="min-h-[44px] flex items-center gap-1.5 text-xs px-3.5 py-2 rounded-xl bg-purple-600 text-white hover:bg-purple-700 font-bold transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" /> Informe
                </button>
              )}
            </div>

            {esAdmin && (
              <button
                type="button"
                onClick={() => setConfirmacionMoverPapelera(ordenActual)}
                className="min-h-[44px] flex items-center gap-1.5 text-xs px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/30 dark:hover:bg-red-900/40 border border-red-200 dark:border-red-900/40 font-bold transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" /> Mover a Papelera
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ── Render: Modal Formulario de Creación / Edición ──────────────────────────
  const renderModalFormulario = () => (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setModal(null);
      }}
    >
      <div className="ts-surface rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl border ts-border">
        <div className="flex items-center justify-between p-6 border-b ts-border">
          <div className="flex items-center gap-2.5">
            {ordenActual && (
              <button
                type="button"
                onClick={() => setModal("detalle")}
                className="p-1.5 -ml-1 rounded-xl hover:bg-[var(--ts-surface-2)] ts-text-muted hover:ts-text transition-colors"
                title="Volver a la orden"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h2 className="text-base font-black ts-text">
                {ordenActual ? `Editar ${ordenActual.numero}` : "Nueva Orden de Trabajo"}
              </h2>
              <p className="text-xs ts-text-muted mt-0.5">
                {ordenActual ? "Modifica los parámetros de la orden" : "Crea una orden desde una Cotización/Factura o desde cero"}
              </p>
            </div>
          </div>
          <button onClick={() => setModal(null)} className="p-2 rounded-lg hover:bg-[var(--ts-surface-2)] ts-text-muted" title="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 dark:bg-red-900/20 p-3 rounded-lg border border-red-200">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          {/* ── PANEL DE PRECARGA INTELIGENTE (Solo en Nueva Orden) ── */}
          {!ordenActual && (
            <div className="p-4 rounded-xl bg-[var(--ts-surface-2)] border ts-border space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black ts-text flex items-center gap-1.5 uppercase tracking-wide">
                  <Zap className="w-3.5 h-3.5 text-[var(--ts-red)]" /> Origen de la Orden (Precarga)
                </span>
                {cargandoPrecarga && (
                  <span className="text-[10px] text-[var(--ts-red)] animate-pulse flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Precargando datos...
                  </span>
                )}
              </div>

              {/* Selector de modo de precarga */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setOrigenPrecarga("cotizacion")}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold border transition-all ${
                    origenPrecarga === "cotizacion"
                      ? "border-[var(--ts-red)] bg-red-50 dark:bg-red-950/20 text-[var(--ts-red)] shadow-xs"
                      : "ts-border ts-text-muted hover:ts-text"
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Cotización
                </button>

                <button
                  type="button"
                  onClick={() => setOrigenPrecarga("factura")}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold border transition-all ${
                    origenPrecarga === "factura"
                      ? "border-[var(--ts-red)] bg-red-50 dark:bg-red-950/20 text-[var(--ts-red)] shadow-xs"
                      : "ts-border ts-text-muted hover:ts-text"
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" /> Factura
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOrigenPrecarga("manual");
                    setCotizacionElegida("");
                    setFacturaElegida("");
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold border transition-all ${
                    origenPrecarga === "manual"
                      ? "border-[var(--ts-red)] bg-red-50 dark:bg-red-950/20 text-[var(--ts-red)] shadow-xs"
                      : "ts-border ts-text-muted hover:ts-text"
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" /> Desde Cero
                </button>
              </div>

              {/* Selector de Cotización */}
              {origenPrecarga === "cotizacion" && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-[11px] ts-text-muted">
                    <span>Selecciona una cotización:</span>
                    <button
                      type="button"
                      onClick={() => setFiltroCotAprobadas(!filtroCotAprobadas)}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
                        filtroCotAprobadas
                          ? "bg-green-100 text-green-700 dark:bg-green-950/40 border-green-300"
                          : "ts-border ts-text-muted"
                      }`}
                    >
                      {filtroCotAprobadas ? "✓ Solo Aprobadas" : "Mostrar Todas"}
                    </button>
                  </div>

                  <select
                    value={cotizacionElegida}
                    onChange={e => handleSeleccionarCotizacion(e.target.value)}
                    className="w-full text-xs rounded-xl border ts-border bg-[var(--ts-surface)] ts-text px-3 py-2.5 font-medium focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
                  >
                    <option value="">-- Elige una cotización para precargar --</option>
                    {cotizacionesParaSelect.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.numero_cotizacion} · {c.cliente?.nombre || "Cliente"} (${Number(c.total || 0).toFixed(2)}) [{c.estado}]
                      </option>
                    ))}
                  </select>

                  {cotizacionElegida && (
                    <div className="p-2.5 rounded-lg bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800/40 text-[11px] text-green-700 dark:text-green-400 flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Datos del cliente, dirección y alcance precargados. Al guardar, los materiales se registrarán en almacén.</span>
                    </div>
                  )}
                </div>
              )}

              {/* Selector de Factura */}
              {origenPrecarga === "factura" && (
                <div className="space-y-2 pt-1">
                  <span className="text-[11px] ts-text-muted block">Selecciona una factura emitida:</span>
                  <select
                    value={facturaElegida}
                    onChange={e => handleSeleccionarFactura(e.target.value)}
                    className="w-full text-xs rounded-xl border ts-border bg-[var(--ts-surface)] ts-text px-3 py-2.5 font-medium focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
                  >
                    <option value="">-- Elige una factura para precargar --</option>
                    {facturas.map(f => (
                      <option key={f.id} value={f.id}>
                        {f.numero_factura} · {f.cliente?.nombre || "Cliente"} (${Number(f.total || 0).toFixed(2)})
                      </option>
                    ))}
                  </select>

                  {facturaElegida && (
                    <div className="p-2.5 rounded-lg bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800/40 text-[11px] text-green-700 dark:text-green-400 flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Datos de la factura y cliente precargados correctamente.</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tipo de Misión (en edición) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(Object.keys(TIPOS_MISION_CONFIG) as TipoMision[]).map((k) => {
              const cfg = TIPOS_MISION_CONFIG[k];
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, tipo_mision: k }))}
                  className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                    form.tipo_mision === k
                      ? "border-[var(--ts-red)] bg-red-500/10 text-[var(--ts-red)]"
                      : "ts-border ts-text-muted"
                  }`}
                >
                  {cfg.emoji} {cfg.label}
                </button>
              );
            })}
          </div>

          {form.tipo_mision === "visita" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Resultado de Visita</label>
                <select
                  value={form.resultado_visita}
                  onChange={(e) => setForm((f) => ({ ...f, resultado_visita: e.target.value }))}
                  className="w-full text-base sm:text-xs min-h-[44px] sm:min-h-0 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none"
                >
                  <option value="">Sin resultado aún</option>
                  {(Object.keys(RESULTADO_VISITA_LABELS) as ResultadoVisita[]).map((r) => (
                    <option key={r} value={r}>{RESULTADO_VISITA_LABELS[r]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Fecha Seguimiento</label>
                <input
                  type="date"
                  value={form.fecha_seguimiento}
                  onChange={(e) => setForm((f) => ({ ...f, fecha_seguimiento: e.target.value }))}
                  className="w-full text-base sm:text-xs min-h-[44px] sm:min-h-0 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Tipo de Flujo */}
          <div>
            <label className="text-xs font-bold ts-text-muted uppercase mb-2 block">Tipo de Flujo de Trabajo</label>
            <div className="grid grid-cols-2 gap-2">
              {(["con_inspeccion", "directo"] as const).map(tipo => (
                <button
                  key={tipo}
                  type="button"
                  onClick={() => setForm(f => ({ ...f, tipo_flujo: tipo }))}
                  className={`p-3 rounded-xl border-2 text-left transition-all ${
                    form.tipo_flujo === tipo
                      ? "border-[var(--ts-red)] bg-red-50 dark:bg-red-900/10"
                      : "ts-border hover:border-[var(--ts-red)]/50"
                  }`}
                >
                  <div className="text-xs font-bold ts-text mb-0.5">
                    {tipo === "con_inspeccion" ? "🔍 Con Inspección Previa" : "⚡ Ejecución Directa"}
                  </div>
                  <div className="text-[11px] ts-text-muted leading-relaxed">
                    {tipo === "con_inspeccion"
                      ? "Requiere visita previa de diagnóstico y propuesta antes de ejecutar"
                      : "Alcance definido desde presupuesto/factura para ir a obra directamente"}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Tipo de Servicio + Prioridad */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Tipo de Servicio *</label>
              <select
                value={form.tipo_servicio}
                onChange={e => setForm(f => ({ ...f, tipo_servicio: e.target.value }))}
                className="w-full text-xs rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
              >
                <option value="">Seleccionar servicio...</option>
                {TIPOS_SERVICIO.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Prioridad</label>
              <select
                value={form.prioridad}
                onChange={e => setForm(f => ({ ...f, prioridad: e.target.value as OrdenTrabajo["prioridad"] }))}
                className="w-full text-xs rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
              >
                <option value="baja">Baja</option>
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>
          </div>

          {/* Cliente & Contacto */}
          <div className="p-3.5 rounded-xl bg-[var(--ts-surface-2)] border ts-border space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold ts-text-muted uppercase">Cliente / Propietario de la Obra</label>
              <div className="flex items-center gap-1 bg-[var(--ts-surface)] p-0.5 rounded-lg border ts-border text-[10px]">
                <button
                  type="button"
                  onClick={() => setModoNuevoCliente(false)}
                  className={`px-2 py-0.5 rounded font-bold transition-all ${
                    !modoNuevoCliente ? "bg-[var(--ts-red)] text-white shadow-xs" : "ts-text-muted hover:ts-text"
                  }`}
                >
                  Directorio
                </button>
                <button
                  type="button"
                  onClick={() => setModoNuevoCliente(true)}
                  className={`px-2 py-0.5 rounded font-bold transition-all ${
                    modoNuevoCliente ? "bg-[var(--ts-red)] text-white shadow-xs" : "ts-text-muted hover:ts-text"
                  }`}
                >
                  + Nuevo Cliente
                </button>
              </div>
            </div>

            {modoNuevoCliente ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold ts-text-muted uppercase mb-1 block">Nombre / Empresa *</label>
                  <input
                    type="text"
                    value={nuevoClienteNombre}
                    onChange={e => setNuevoClienteNombre(e.target.value)}
                    placeholder="Ej. Res. Las Trinitarias / Carlos Mendoza"
                    className="w-full text-xs rounded-lg border ts-border bg-[var(--ts-surface)] ts-text px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold ts-text-muted uppercase mb-1 block">Teléfono / WhatsApp</label>
                  <input
                    type="tel"
                    value={nuevoClienteTelefono}
                    onChange={e => setNuevoClienteTelefono(e.target.value)}
                    placeholder="Ej. 0412-1234567"
                    className="w-full text-xs rounded-lg border ts-border bg-[var(--ts-surface)] ts-text px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
                  />
                </div>
              </div>
            ) : (
              <select
                value={form.cliente_id}
                onChange={e => {
                  const cId = e.target.value;
                  const cli = clientes.find(c => c.id === cId);
                  setForm(f => ({
                    ...f,
                    cliente_id: cId,
                    direccion_obra: cli?.direccion || f.direccion_obra,
                  }));
                }}
                className="w-full text-xs rounded-lg border ts-border bg-[var(--ts-surface)] ts-text px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
              >
                <option value="">Selecciona del directorio...</option>
                {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            )}
          </div>

          {/* Descripción / Alcance */}
          <div>
            <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Alcance del Trabajo</label>
            <textarea
              value={form.descripcion_alcance}
              onChange={e => setForm(f => ({ ...f, descripcion_alcance: e.target.value }))}
              placeholder="Describe los trabajos a realizar, equipos a montar o tareas..."
              rows={3}
              className="w-full text-xs rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
            />
          </div>

          {/* Dirección */}
          <div>
            <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Dirección de la Obra</label>
            <input
              type="text"
              value={form.direccion_obra}
              onChange={e => setForm(f => ({ ...f, direccion_obra: e.target.value }))}
              placeholder="Av. Principal, Edif. X, Sector Y, Ciudad"
              className="w-full text-base sm:text-xs rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
            />
          </div>

          {/* Fechas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {form.tipo_flujo === "con_inspeccion" && (
              <div>
                <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Fecha Visita Técnica</label>
                <input
                  type="datetime-local"
                  value={form.fecha_visita}
                  onChange={e => setForm(f => ({ ...f, fecha_visita: e.target.value }))}
                  className="w-full text-base sm:text-xs rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Fecha Ejecución</label>
              <input
                type="datetime-local"
                value={form.fecha_ejecucion}
                onChange={e => setForm(f => ({ ...f, fecha_ejecucion: e.target.value }))}
                className="w-full text-base sm:text-xs rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
              />
            </div>
          </div>

          {/* Estado (solo en edición) */}
          {ordenActual && (
            <div>
              <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Estado</label>
              <select
                value={form.estado}
                onChange={e => setForm(f => ({ ...f, estado: e.target.value as OrdenTrabajo["estado"] }))}
                className="w-full text-base sm:text-xs rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
              >
                {ESTADOS_FLUJO.map(e => (
                  <option key={e} value={e}>{ESTADOS_CONFIG[e].label}</option>
                ))}
              </select>
            </div>
          )}

          {/* Notas internas */}
          <div>
            <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Notas Internas</label>
            <textarea
              value={form.notas_internas}
              onChange={e => setForm(f => ({ ...f, notas_internas: e.target.value }))}
              placeholder="Notas para el equipo técnico..."
              rows={2}
              className="w-full text-base sm:text-xs rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2.5 resize-none focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 p-6 border-t ts-border">
          <button
            type="button"
            onClick={() => ordenActual ? setModal("detalle") : setModal(null)}
            className="min-h-[44px] text-xs px-4 py-2 rounded-lg border ts-border ts-text-muted hover:bg-[var(--ts-surface-2)] transition-colors"
          >
            {ordenActual ? "Volver" : "Cancelar"}
          </button>
          <button
            type="button"
            onClick={guardarOrden}
            disabled={saving || !form.tipo_servicio}
            className="min-h-[44px] flex items-center gap-2 text-xs px-4 py-2 rounded-lg bg-[var(--ts-red)] text-white hover:bg-red-700 transition-colors disabled:opacity-50 font-bold"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            {ordenActual ? "Guardar Cambios" : "Crear Orden"}
          </button>
        </div>
      </div>
    </div>
  );

  // ── Render Principal ────────────────────────────────────────────────────────
  return (
    <div className="p-4 md:p-6 space-y-4">
      {/* Banner de la Comunidad para Técnicos Aliados */}
      {esTecnicoAliado && (
        <div className="p-4 bg-gradient-to-r from-[#1c1c24] via-[var(--ts-surface)] to-[var(--ts-surface)] border border-[#282836] rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-md animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--ts-red)]/15 border border-[var(--ts-red)]/30 flex items-center justify-center text-[var(--ts-red)] shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-white">Canal Aliados TecnoSmart</span>
                <span className="text-[9px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30">
                  Comunidad Activa
                </span>
              </div>
              <p className="text-xs text-[var(--ts-text-muted)] mt-0.5">
                Registra aquí tus instalaciones independientes para llevar el control de tus clientes, solicitar tus equipos con el 15% de descuento mayorista y emitir reportes de entrega profesionales.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-white bg-black/40 border border-[#333344] px-3.5 py-2 rounded-xl shrink-0">
            <Calendar className="w-4 h-4 text-amber-400" />
            <span>Próx. Taller: Fibra & Starlink (Sábado)</span>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black ts-text flex items-center gap-2">
            <Wrench className="w-5 h-5 text-[var(--ts-red)]" /> {esTecnicoAliado ? "Mis Obras & Clientes" : "Misiones"}
          </h1>
          <p className="text-xs ts-text-muted mt-0.5">
            {esTecnicoAliado
              ? `${ordenes.length} obra${ordenes.length !== 1 ? "s" : ""} registrada${ordenes.length !== 1 ? "s" : ""} en tu cuaderno digital de campo`
              : `${ordenes.length} misión${ordenes.length !== 1 ? "es" : ""} activa${ordenes.length !== 1 ? "s" : ""}${esAdmin && papelera.length > 0 ? ` · ${papelera.length} en papelera` : ""}`}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={cargarOrdenes}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-lg border ts-border ts-text-muted hover:bg-[var(--ts-surface-2)] transition-colors"
            title="Recargar"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          {/* Selector de Vistas: Kanban, Lista, Papelera */}
          <div className="flex rounded-lg border ts-border overflow-hidden p-0.5 bg-[var(--ts-surface-2)]">
            <button
              onClick={() => setVista("kanban")}
              className={`min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-all ${
                vista === "kanban" ? "bg-[var(--ts-surface)] ts-text shadow-xs" : "ts-text-muted hover:ts-text"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kanban</span>
            </button>

            <button
              onClick={() => setVista("lista")}
              className={`min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-all ${
                vista === "lista" ? "bg-[var(--ts-surface)] ts-text shadow-xs" : "ts-text-muted hover:ts-text"
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lista</span>
            </button>

            {esAdmin && (
              <button
                onClick={() => setVista("papelera")}
                className={`min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-all ${
                  vista === "papelera"
                    ? "bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400 shadow-xs"
                    : "text-gray-400 hover:text-red-500"
                }`}
                title="Papelera de reciclaje de 30 días"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Papelera</span>
                {papelera.length > 0 && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-red-100 dark:bg-red-900/40 text-red-600 font-black">
                    {papelera.length}
                  </span>
                )}
              </button>
            )}
          </div>

          {puedeCrear && (
            <button
              onClick={abrirNueva}
              className="min-h-[44px] flex items-center gap-2 text-xs px-4 py-2 rounded-lg bg-[var(--ts-red)] text-white hover:bg-red-700 transition-colors font-bold shadow-xs"
            >
              <Plus className="w-4 h-4" /> {esTecnicoAliado ? "+ Anotar Obra / Cliente" : "Nueva Misión"}
            </button>
          )}
        </div>
      </div>

      {/* Aviso de acceso restringido por enlace directo */}
      {accesoDenegadoId && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>No tienes permiso para ver esa misión porque no estás asignado como líder ni ayudante.</span>
          </div>
          <button type="button" onClick={() => setAccesoDenegadoId(false)} className="p-1 hover:opacity-75">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Barra de Filtros y Búsqueda */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px] sm:flex-none">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ts-text-muted" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={vista === "papelera" ? "Buscar en papelera..." : "Buscar misión, cliente, servicio..."}
            className="text-base sm:text-xs min-h-[44px] sm:min-h-0 pl-9 pr-3 py-2 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)] w-full sm:w-64"
          />
        </div>

        {vista !== "papelera" && (
          <>
            <select
              value={filtroTipoMision}
              onChange={e => setFiltroTipoMision(e.target.value)}
              className="text-base sm:text-xs min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text focus:outline-none"
            >
              <option value="todos">Todos los tipos</option>
              {(Object.keys(TIPOS_MISION_CONFIG) as TipoMision[]).map(t => (
                <option key={t} value={t}>{TIPOS_MISION_CONFIG[t].emoji} {TIPOS_MISION_CONFIG[t].label}</option>
              ))}
            </select>
            <select
              value={filtroEstado}
              onChange={e => setFiltroEstado(e.target.value)}
              className="text-base sm:text-xs min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text focus:outline-none"
            >
              <option value="todos">Todos los estados</option>
              {ESTADOS_FLUJO.map(e => (
                <option key={e} value={e}>{ESTADOS_CONFIG[e].label}</option>
              ))}
            </select>
            <select
              value={filtroServicio}
              onChange={e => setFiltroServicio(e.target.value)}
              className="text-base sm:text-xs min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text focus:outline-none"
            >
              <option value="todos">Todos los servicios</option>
              {TIPOS_SERVICIO.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            {puedeVerTodas && tecnicosFiltro.length > 0 && (
              <select
                value={filtroTecnico}
                onChange={e => setFiltroTecnico(e.target.value)}
                className="text-base sm:text-xs min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text focus:outline-none"
              >
                <option value="todos">Todos los técnicos</option>
                {tecnicosFiltro.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
              </select>
            )}
          </>
        )}
      </div>

      {/* Métricas rápidas (coherentes con columnas y atrasos) */}
      {vista !== "papelera" && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Pendientes", count: ordenes.filter(o => o.estado === "pendiente").length, color: "text-yellow-500" },
            { label: "Programadas", count: ordenes.filter(o => o.estado === "programado").length, color: "text-blue-500" },
            { label: "En Campo", count: ordenes.filter(o => esEstadoEnCampo(o.estado)).length, color: "text-orange-500" },
            { label: "Atrasadas", count: ordenes.filter(o => esOrdenAtrasada(o)).length, color: "text-red-500" },
          ].map(stat => (
            <div key={stat.label} className="ts-surface rounded-xl p-3 border ts-border">
              <div className={`text-2xl font-black ${stat.color}`}>{stat.count}</div>
              <div className="text-xs ts-text-muted">{stat.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Contenido Principal según vista */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-8 h-8 animate-spin ts-text-muted" />
        </div>
      ) : vista === "kanban" ? (
        <VistaKanban />
      ) : vista === "lista" ? (
        <div className="ts-surface rounded-2xl border ts-border overflow-hidden">
          <VistaLista />
        </div>
      ) : (
        <VistaPapelera />
      )}

      {/* ── Modales de Wizard, Cuadrilla, Materiales y Formulario ── */}
      {modal === "nueva" && (
        <MisionWizardModal
          clientes={clientes}
          ordenesExistentes={ordenes}
          initialData={
            form.tipo_servicio || form.cliente_id || form.cotizacion_id
              ? {
                  tipo_mision: form.tipo_mision,
                  tipo_servicio: form.tipo_servicio,
                  cliente_id: form.cliente_id,
                  descripcion_alcance: form.descripcion_alcance,
                  direccion_obra: form.direccion_obra,
                  cotizacion_id: form.cotizacion_id,
                }
              : undefined
          }
          onClose={() => setModal(null)}
          onCreated={() => {
            setModal(null);
            setForm(FORM_VACIO);
            cargarOrdenes();
            cargarReferencias();
          }}
        />
      )}
      {modal === "editar" && renderModalFormulario()}
      {modal === "detalle" && ordenActual && renderModalDetalle()}
      {actasEnabled && modal === "informe" && ordenActual && (
        <InformeTecnicoWizard
          orden={ordenActual as any}
          onClose={() => { setModal(null); void cargarOrdenes(); }}
          onBack={() => setModal("detalle")}
        />
      )}
      {modal === "cuadrilla" && ordenActual && (
        <CuadrillaPicker
          orden={ordenActual as any}
          onClose={() => { setModal("detalle"); void recargarDetalleActual(); }}
          onBack={() => setModal("detalle")}
        />
      )}
      {modal === "materiales" && ordenActual && (
        <RequisicionMateriales
          orden={ordenActual as any}
          onClose={() => { setModal("detalle"); void recargarDetalleActual(); }}
          onBack={() => { setModal("detalle"); void recargarDetalleActual(); }}
        />
      )}

      {/* ── Modal Confirmación: Mover a Papelera ── */}
      {confirmacionMoverPapelera && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmacionMoverPapelera(null);
          }}
        >
          <div className="ts-surface rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl border ts-border space-y-3">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/40 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black ts-text">¿Mover orden a la papelera?</h3>
            <p className="text-xs ts-text-muted">
              La orden <strong>{confirmacionMoverPapelera.numero}</strong> dejará de mostrarse en el tablero.
              Permanecerá en la papelera durante 30 días de seguridad antes de su eliminación permanente.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setConfirmacionMoverPapelera(null)}
                className="flex-1 py-2 rounded-xl border ts-border text-xs ts-text-muted hover:bg-[var(--ts-surface-2)] transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => moverAPapelera(confirmacionMoverPapelera)}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors shadow-xs"
              >
                Sí, mover a papelera
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Confirmación: Purga Definitiva ── */}
      {confirmacionEliminarDefinitivo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmacionEliminarDefinitivo(null);
          }}
        >
          <div className="ts-surface rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl border ts-border space-y-3">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/40 text-red-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black ts-text">¿Eliminar definitivamente?</h3>
            <p className="text-xs text-red-600 dark:text-red-400 font-medium">
              Esta acción es irreversible. Se borrarán permanentemente la orden <strong>{confirmacionEliminarDefinitivo.numero}</strong> y sus registros asociados.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setConfirmacionEliminarDefinitivo(null)}
                className="flex-1 py-2 rounded-xl border ts-border text-xs ts-text-muted hover:bg-[var(--ts-surface-2)] transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => eliminarDefinitivo(confirmacionEliminarDefinitivo)}
                className="flex-1 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-black transition-colors shadow-xs"
              >
                Eliminar Permanentemente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Helper: campo de info ──────────────────────────────────────────────────────
function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-bold ts-text-muted uppercase mb-0.5">{label}</p>
      <p className="text-sm ts-text">{value}</p>
    </div>
  );
}
