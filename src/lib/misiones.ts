// ─────────────────────────────────────────────────────────────────────────────
// src/lib/misiones.ts — Tipos, etiquetas y reglas compartidas de Misiones
// ─────────────────────────────────────────────────────────────────────────────
import type { SupabaseClient } from "@supabase/supabase-js";

export type TipoMision = "visita" | "instalacion" | "soporte" | "entrega";
export type EstadoMision =
  | "pendiente"
  | "programado"
  | "en_camino"
  | "en_sitio"
  | "inspeccion"
  | "en_ejecucion"
  | "pausado"
  | "completado"
  | "cancelado";
export type ResultadoCierre =
  | "completado"
  | "completado_con_observaciones"
  | "no_completado";
export interface FotoCierre {
  url: string;
  tomada_en: string;
  subida_por?: string;
}
export type ResultadoVisita =
  | "cotizacion_enviada"
  | "aprobada"
  | "en_espera_presupuesto"
  | "no_interesado"
  | "reprogramada";
export type CobroEstado = "no_aplica" | "cobrado" | "falta_cobrar";

export const ESTADO_MISION_LABELS: Record<EstadoMision, string> = {
  pendiente: "Pendiente",
  programado: "Programado",
  en_camino: "En camino",
  en_sitio: "En sitio",
  inspeccion: "En Inspección",
  en_ejecucion: "En Ejecución",
  pausado: "Pausado",
  completado: "Completado",
  cancelado: "Cancelado",
};

export const RESULTADO_CIERRE_LABELS: Record<ResultadoCierre, string> = {
  completado: "Completado",
  completado_con_observaciones: "Completado con observaciones",
  no_completado: "No se pudo completar",
};

export function formatEstadoMision(
  estado?: string | null,
  resultadoCierre?: string | null
): string {
  if (estado === "pausado" && resultadoCierre === "no_completado") {
    return "No completada";
  }
  if (!estado) return "Pendiente";
  return ESTADO_MISION_LABELS[estado as EstadoMision] || estado;
}

export function esEstadoEnCampo(estado?: string | null): boolean {
  return ["en_camino", "en_sitio", "en_ejecucion", "inspeccion"].includes(estado || "");
}

export function esEstadoTerminado(estado?: string | null): boolean {
  return estado === "completado" || estado === "cancelado";
}

export const TIPOS_MISION_CONFIG: Record<
  TipoMision,
  { label: string; emoji: string; badgeClass: string; desc: string }
> = {
  visita: {
    label: "Visita",
    emoji: "👀",
    badgeClass: "bg-purple-500/15 text-purple-400 border-purple-500/30",
    desc: "Inspección, levantamiento o presupuesto",
  },
  instalacion: {
    label: "Instalación",
    emoji: "🔧",
    badgeClass: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    desc: "Montaje de equipos, cableado o Starlink",
  },
  soporte: {
    label: "Soporte",
    emoji: "🛠️",
    badgeClass: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    desc: "Falla, garantía, mantenimiento o ticket",
  },
  entrega: {
    label: "Entrega/cobro",
    emoji: "📦",
    badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    desc: "Despacho de equipo o gestión de cobro",
  },
};

export const RESULTADO_VISITA_LABELS: Record<ResultadoVisita, string> = {
  cotizacion_enviada: "Cotización enviada",
  aprobada: "Aprobada",
  en_espera_presupuesto: "En espera de presupuesto",
  no_interesado: "No interesado",
  reprogramada: "Reprogramada",
};

export const COBRO_ESTADO_LABELS: Record<CobroEstado, string> = {
  no_aplica: "No aplica",
  cobrado: "Cobrado",
  falta_cobrar: "Falta cobrar",
};

export function getTipoMisionConfig(tipo?: string | null) {
  const key = (tipo || "instalacion") as TipoMision;
  return TIPOS_MISION_CONFIG[key] || TIPOS_MISION_CONFIG.instalacion;
}

/** Evita duplicados tipo "Omarlys Dulcei (Omarlys Dulcei)". */
export function formatNombreCliente(
  empresa?: string | null,
  contacto?: string | null,
  fallback = "Cliente"
): string {
  const emp = (empresa || "").trim();
  const con = (contacto || "").trim();
  if (emp && con) {
    if (emp.toLowerCase() === con.toLowerCase()) return emp;
    return `${emp} (${con})`;
  }
  return emp || con || fallback;
}

/** Detecta si una dirección es solo coordenadas crudas o enlace de mapa sin texto. */
export function esCoordenadaCruda(dir?: string | null): boolean {
  if (!dir) return false;
  const trimmed = dir.trim();
  if (/^-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}$/.test(trimmed)) return true;
  if (/^https?:\/\/(maps\.google|www\.google\.com\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function formatDireccionCorta(
  dir?: string | null,
  zonaFallback?: string | null
): { texto: string; esCoordenada: boolean } {
  if (!dir || !dir.trim()) {
    return { texto: zonaFallback || "", esCoordenada: false };
  }
  if (esCoordenadaCruda(dir)) {
    return { texto: zonaFallback ? `${zonaFallback} · Ver en mapa` : "Ver en mapa", esCoordenada: true };
  }
  return { texto: dir.trim(), esCoordenada: false };
}

/** Detecta incoherencia si una misión está en campo pero su fecha programada es futura. */
export function esFechaFutura(raw?: string | null): boolean {
  if (!raw) return false;
  const f = new Date(raw);
  if (isNaN(f.getTime())) return false;
  const finHoy = new Date();
  finHoy.setHours(23, 59, 59, 999);
  return f > finHoy;
}

export function esEstadoIncoherenteConFecha(
  estado?: string | null,
  fechaEjecucion?: string | null,
  fechaVisita?: string | null
): boolean {
  if (estado !== "en_ejecucion" && estado !== "en_camino" && estado !== "en_sitio") return false;
  return esFechaFutura(fechaEjecucion || fechaVisita);
}

/** Regla de eventos de campo: solo líder, ayudantes asignados o coordinación pueden marcar Salimos/Llegamos/Terminamos. */
export function puedeMarcarEventosCampo(
  orden: { tecnico_lider_id?: string | null; ayudantes?: string[] | null },
  usuarioId?: string | null,
  esCoordinacion?: boolean
): boolean {
  if (esCoordinacion) return true;
  if (!usuarioId) return false;
  if (orden.tecnico_lider_id === usuarioId) return true;
  if (Array.isArray(orden.ayudantes) && orden.ayudantes.includes(usuarioId)) return true;
  return false;
}

/** Regla única de visibilidad: campo solo ve donde es líder o ayudante; coordinación/gerencia/tienda ven todas. */
export function puedeVerMision(
  orden: { tecnico_lider_id?: string | null; ayudantes?: string[] | null },
  usuarioId?: string | null,
  puedeVerTodas?: boolean
): boolean {
  if (puedeVerTodas) return true;
  if (!usuarioId) return false;
  if (orden.tecnico_lider_id === usuarioId) return true;
  if (Array.isArray(orden.ayudantes) && orden.ayudantes.includes(usuarioId)) return true;
  return false;
}

export async function registrarEventoOrden(
  supabase: SupabaseClient,
  params: {
    orden_id: string;
    tipo_evento: string;
    descripcion: string;
    metadata?: Record<string, unknown>;
    usuario_id?: string | null;
    usuario_nombre?: string | null;
  }
): Promise<void> {
  try {
    const esMock =
      !params.usuario_id || params.usuario_id === "00000000-0000-0000-0000-000000000000";
    await supabase.from("orden_eventos").insert({
      orden_id: params.orden_id,
      tipo_evento: params.tipo_evento,
      descripcion: params.descripcion,
      metadata: params.metadata || {},
      usuario_id: esMock ? null : params.usuario_id,
      usuario_nombre: params.usuario_nombre || "Sistema",
    });
  } catch {
    // Silencioso si la tabla aún no fue creada en Supabase
  }
}
