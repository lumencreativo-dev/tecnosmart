// ─────────────────────────────────────────────────────────────────────────────
// src/components/cotizador/CuadrillaPicker.tsx
// Asignación de cuadrilla técnica a una orden de trabajo — Sprint 8
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useState, useEffect, useMemo } from "react";
import { HardHat, Users, X, CheckCircle2, Loader2, Search, Star, UserCheck, ArrowLeft, AlertTriangle, Zap } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useUsuario } from "@/hooks/useUsuario";
import { registrarEventoOrden } from "@/lib/misiones";

interface Tecnico {
  id: string;
  nombre: string;
  email: string;
  avatar_url: string | null;
  rol_id: string;
  estado?: string;
  roles?: { nombre: string; color: string };
}

interface OrdenResumen {
  id: string;
  numero: string;
  tipo_servicio: string;
  tecnico_lider_id: string | null;
  ayudantes: string[] | null;
  estado?: string;
}

export interface OrdenAgendaRef {
  id: string;
  numero: string;
  fecha_ejecucion?: string | null;
  fecha_visita?: string | null;
  duracion_estimada_min?: number | null;
  tecnico_lider_id?: string | null;
  ayudantes?: string[] | null;
  estado?: string;
}

const normalizarTexto = (txt: string) =>
  txt.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const ROLES_NO_CAMPO = new Set(["vendedor", "administrador"]);

export default function CuadrillaPicker({
  orden,
  onClose,
  onBack,
  embedded = false,
  fechaObjetivo,
  ordenesExistentes,
  onDraftChange,
  onSkip,
}: {
  orden: OrdenResumen;
  onClose: () => void;
  onBack?: () => void;
  embedded?: boolean;
  fechaObjetivo?: string | null;
  ordenesExistentes?: OrdenAgendaRef[];
  onDraftChange?: (
    liderId: string,
    ayudantesIds: string[],
    info: { liderNombre?: string; ayudantesNombres: string[] }
  ) => void;
  onSkip?: () => void;
}) {
  const { usuario } = useUsuario();
  const [tecnicos, setTecnicos] = useState<Tecnico[]>([]);
  const [ordenesDia, setOrdenesDia] = useState<OrdenAgendaRef[]>(ordenesExistentes || []);
  const [lider, setLider] = useState<string>(orden.tecnico_lider_id || "");
  const [ayudantes, setAyudantes] = useState<string[]>(orden.ayudantes || []);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    supabase
      .from("perfiles")
      .select("id, nombre, email, avatar_url, rol_id, estado, roles(nombre, color)")
      .eq("estado", "activo")
      .order("nombre")
      .then(({ data }) => {
        if (data) {
          const elegibles = (data as unknown as Tecnico[]).filter((t) => {
            const nom = normalizarTexto(t.nombre || "");
            if (!nom || nom.includes("test") || nom.includes("prueba")) return false;
            if (ROLES_NO_CAMPO.has(t.rol_id)) return false;
            return true;
          });
          setTecnicos(elegibles);
        }
      });
  }, []);

  useEffect(() => {
    if (ordenesExistentes) {
      setOrdenesDia(ordenesExistentes);
      return;
    }
    supabase
      .from("ordenes_trabajo")
      .select("id, numero, fecha_ejecucion, fecha_visita, duracion_estimada_min, tecnico_lider_id, ayudantes, estado")
      .or("eliminada.is.null,eliminada.eq.false")
      .not("estado", "in", '("completado","cancelado")')
      .limit(200)
      .then(({ data }) => {
        if (data) setOrdenesDia(data as OrdenAgendaRef[]);
      });
  }, [ordenesExistentes]);

  useEffect(() => {
    if (!onDraftChange) return;
    const liderObj = tecnicos.find((t) => t.id === lider);
    const ayuObjs = ayudantes
      .map((id) => tecnicos.find((t) => t.id === id)?.nombre)
      .filter(Boolean) as string[];
    onDraftChange(lider, ayudantes, {
      liderNombre: liderObj?.nombre,
      ayudantesNombres: ayuObjs,
    });
  }, [lider, ayudantes, tecnicos, onDraftChange]);

  const diaObjetivo = (fechaObjetivo || "").slice(0, 10);
  const horaObjetivo = fechaObjetivo && fechaObjetivo.includes("T") ? fechaObjetivo.slice(11, 16) : "";

  const cargaPorTecnico = useMemo(() => {
    const mapa: Record<string, { misionesDia: number; choque: string | null }> = {};
    if (!diaObjetivo) return mapa;

    ordenesDia.forEach((o) => {
      if (o.id === orden.id) return;
      if (o.estado === "completado" || o.estado === "cancelado") return;
      const fRaw = o.fecha_ejecucion || o.fecha_visita || "";
      if (fRaw.slice(0, 10) !== diaObjetivo) return;

      const horaOrden = fRaw.includes("T") ? fRaw.slice(11, 16) : "";
      const hayChoqueHora =
        Boolean(horaObjetivo && horaOrden) &&
        Math.abs(
          Number(horaObjetivo.split(":")[0]) * 60 +
            Number(horaObjetivo.split(":")[1] || 0) -
            (Number(horaOrden.split(":")[0]) * 60 + Number(horaOrden.split(":")[1] || 0))
        ) < (o.duracion_estimada_min || 90);

      const participantes = [
        o.tecnico_lider_id,
        ...(Array.isArray(o.ayudantes) ? o.ayudantes : []),
      ].filter(Boolean) as string[];

      participantes.forEach((pid) => {
        if (!mapa[pid]) mapa[pid] = { misionesDia: 0, choque: null };
        mapa[pid].misionesDia += 1;
        if (hayChoqueHora && !mapa[pid].choque) {
          mapa[pid].choque = `Choque ${horaOrden} (${o.numero})`;
        }
      });
    });

    return mapa;
  }, [ordenesDia, diaObjetivo, horaObjetivo, orden.id]);

  const aplicarPareja = (nombreLider: string, nombreAyudante: string) => {
    const l = tecnicos.find((t) => normalizarTexto(t.nombre).includes(normalizarTexto(nombreLider)));
    const a = tecnicos.find((t) => normalizarTexto(t.nombre).includes(normalizarTexto(nombreAyudante)));
    if (l) {
      setLider(l.id);
      setAyudantes(a && a.id !== l.id ? [a.id] : []);
    }
  };

  const parejaGregorioRaymond = useMemo(() => {
    const l = tecnicos.find((t) => normalizarTexto(t.nombre).includes("gregorio"));
    const a = tecnicos.find((t) => normalizarTexto(t.nombre).includes("raymond"));
    return { disponible: Boolean(l), l, a };
  }, [tecnicos]);

  const parejaOscarIbrahim = useMemo(() => {
    const l = tecnicos.find((t) => normalizarTexto(t.nombre).includes("oscar"));
    const a = tecnicos.find((t) => normalizarTexto(t.nombre).includes("ibrahim"));
    return { disponible: Boolean(l), l, a };
  }, [tecnicos]);

  const tecnicosFiltrados = tecnicos.filter(t =>
    !query || normalizarTexto(t.nombre).includes(normalizarTexto(query)) || normalizarTexto(t.email).includes(normalizarTexto(query))
  );

  const toggleAyudante = (id: string) => {
    if (id === lider) return; // El líder no puede ser ayudante
    setAyudantes(prev =>
      prev.includes(id) ? prev.filter(a => a !== id) : [...prev, id]
    );
  };

  const guardar = async () => {
    setSaving(true);
    const nuevoEstado =
      orden.estado && orden.estado !== "pendiente"
        ? orden.estado
        : lider
        ? "programado"
        : "pendiente";

    await supabase
      .from("ordenes_trabajo")
      .update({
        tecnico_lider_id: lider || null,
        ayudantes: ayudantes.length > 0 ? ayudantes : null,
        estado: nuevoEstado,
      })
      .eq("id", orden.id);

    const liderNombre = tecnicos.find((t) => t.id === lider)?.nombre;
    const ayuNombres = ayudantes
      .map((id) => tecnicos.find((t) => t.id === id)?.nombre)
      .filter(Boolean)
      .join(", ");

    await registrarEventoOrden(supabase, {
      orden_id: orden.id,
      tipo_evento: "asignada",
      descripcion: liderNombre
        ? `Cuadrilla asignada: ${liderNombre}${ayuNombres ? ` + ${ayuNombres}` : ""}`
        : "Cuadrilla removida (sin asignar)",
      metadata: { tecnico_lider_id: lider || null, ayudantes },
      usuario_id: usuario?.id,
      usuario_nombre: usuario?.nombre,
    });

    setSaving(false);
    setSaved(true);
    setTimeout(() => { setSaved(false); onClose(); }, 900);
  };

  const TecnicoRow = ({ t }: { t: Tecnico }) => {
    const esLider = lider === t.id;
    const esAyudante = ayudantes.includes(t.id);
    const infoCarga = cargaPorTecnico[t.id];

    return (
      <div className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all ${
        esLider ? "border-[var(--ts-red)] bg-red-50 dark:bg-red-900/10"
        : esAyudante ? "border-blue-400 bg-blue-50 dark:bg-blue-900/10"
        : "ts-border hover:bg-[var(--ts-surface-2)]"
      }`}>
        {/* Avatar */}
        <div className="w-9 h-9 rounded-full overflow-hidden bg-[var(--ts-surface-2)] border ts-border shrink-0 flex items-center justify-center text-sm font-bold ts-text-muted">
          {t.avatar_url ? (
            <img src={t.avatar_url} alt={t.nombre} className="w-full h-full object-cover" />
          ) : (
            t.nombre.substring(0, 2).toUpperCase()
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="text-xs font-bold ts-text truncate">{t.nombre}</p>
            {esLider && <Star className="w-3 h-3 text-[var(--ts-red)] shrink-0" aria-label="Técnico Líder" />}
            {infoCarga && infoCarga.misionesDia > 0 && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30">
                {infoCarga.misionesDia} hoy
              </span>
            )}
          </div>
          <p className="text-[11px] ts-text-muted truncate">{t.roles?.nombre || t.rol_id}</p>
          {infoCarga?.choque && (
            <p className="text-[10px] font-bold text-red-400 flex items-center gap-1 mt-0.5">
              <AlertTriangle className="w-3 h-3 shrink-0" /> {infoCarga.choque}
            </p>
          )}
        </div>

        {/* Botones acción */}
        <div className="flex gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (esLider) { setLider(""); }
              else {
                setLider(t.id);
                setAyudantes(prev => prev.filter(a => a !== t.id));
              }
            }}
            title="Asignar como Técnico Líder"
            className={`min-h-[40px] sm:min-h-0 flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg transition-colors font-bold ${
              esLider
                ? "bg-[var(--ts-red)] text-white"
                : "border ts-border ts-text-muted hover:border-[var(--ts-red)] hover:text-[var(--ts-red)]"
            }`}
          >
            <Star className="w-3 h-3" />
            Líder
          </button>

          <button
            type="button"
            onClick={() => toggleAyudante(t.id)}
            disabled={esLider}
            title="Agregar como Ayudante"
            className={`min-h-[40px] sm:min-h-0 flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-30 font-bold ${
              esAyudante
                ? "bg-blue-600 text-white"
                : "border ts-border ts-text-muted hover:border-blue-500 hover:text-blue-500"
            }`}
          >
            <Users className="w-3 h-3" />
            Ayudante
          </button>
        </div>
      </div>
    );
  };

  const contenido = (
    <>
      {/* Atajos de parejas habituales */}
      <div className="px-4 pt-3 pb-2 border-b ts-border space-y-2">
        <p className="text-[11px] font-bold ts-text-muted uppercase flex items-center gap-1">
          <Zap className="w-3.5 h-3.5 text-amber-400" /> Parejas habituales
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!parejaGregorioRaymond.disponible}
            onClick={() => aplicarPareja("gregorio", "raymond")}
            className={`min-h-[44px] flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold transition-all disabled:opacity-40 ${
              lider && parejaGregorioRaymond.l?.id === lider
                ? "border-[var(--ts-red)] bg-red-500/10 text-[var(--ts-red)]"
                : "ts-border bg-[var(--ts-surface-2)] ts-text hover:border-[var(--ts-red)]"
            }`}
          >
            <span>Gregorio + Raymond</span>
            <HardHat className="w-3.5 h-3.5 shrink-0" />
          </button>
          <button
            type="button"
            disabled={!parejaOscarIbrahim.disponible}
            onClick={() => aplicarPareja("oscar", "ibrahim")}
            className={`min-h-[44px] flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold transition-all disabled:opacity-40 ${
              lider && parejaOscarIbrahim.l?.id === lider
                ? "border-[var(--ts-red)] bg-red-500/10 text-[var(--ts-red)]"
                : "ts-border bg-[var(--ts-surface-2)] ts-text hover:border-[var(--ts-red)]"
            }`}
          >
            <span>Óscar + Ibrahim</span>
            <HardHat className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>

      {/* Resumen actual */}
      {(lider || ayudantes.length > 0) && (
        <div className="px-4 py-2.5 border-b ts-border bg-[var(--ts-surface-2)]">
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[11px] font-bold ts-text-muted uppercase">Cuadrilla Seleccionada</p>
            <button
              type="button"
              onClick={() => { setLider(""); setAyudantes([]); }}
              className="text-[11px] text-red-400 hover:underline font-semibold"
            >
              Limpiar
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {lider && (
              <div className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-[var(--ts-red)]/10 text-[var(--ts-red)] border border-[var(--ts-red)]/30 font-bold">
                <Star className="w-3 h-3" />
                {tecnicos.find(t => t.id === lider)?.nombre || "Líder"}
              </div>
            )}
            {ayudantes.map(id => (
              <div key={id} className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-blue-100 dark:bg-blue-900/20 text-blue-600 border border-blue-200 dark:border-blue-900/30 font-bold">
                <Users className="w-3 h-3" />
                {tecnicos.find(t => t.id === id)?.nombre || "Ayudante"}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Búsqueda */}
      <div className="p-3 sm:p-4 border-b ts-border">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ts-text-muted" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar técnico activo por nombre..."
            className="w-full text-base sm:text-xs min-h-[44px] sm:min-h-0 pl-9 pr-3 py-2 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
          />
        </div>
      </div>

      {/* Lista de técnicos */}
      <div className={`flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 ${embedded ? "max-h-[340px]" : ""}`}>
        <p className="text-xs ts-text-muted mb-1">
          Solo usuarios activos de campo. Selecciona 1 Líder y ayudantes opcionales.
        </p>
        {tecnicosFiltrados.map(t => <TecnicoRow key={t.id} t={t} />)}
        {tecnicosFiltrados.length === 0 && (
          <p className="text-xs ts-text-muted text-center py-8">Sin resultados</p>
        )}
      </div>
    </>
  );

  if (embedded) {
    return (
      <div className="rounded-xl border ts-border ts-surface overflow-hidden flex flex-col">
        {contenido}
        {onSkip && (
          <div className="p-3 border-t ts-border bg-[var(--ts-surface-2)] flex justify-end">
            <button
              type="button"
              onClick={() => {
                setLider("");
                setAyudantes([]);
                onSkip();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border ts-border text-xs font-bold ts-text-muted hover:ts-text hover:bg-[var(--ts-surface)] transition-colors"
            >
              Omitir por ahora (dejar sin asignar)
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ts-surface rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl border ts-border">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b ts-border">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-1.5 -ml-1 rounded-xl hover:bg-[var(--ts-surface-2)] ts-text-muted hover:ts-text transition-colors"
                title="Volver a la misión"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h2 className="text-base font-black ts-text flex items-center gap-2">
                <HardHat className="w-4 h-4 text-[var(--ts-red)]" /> Asignar Cuadrilla
              </h2>
              <p className="text-xs ts-text-muted">{orden.numero} — {orden.tipo_servicio}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-[var(--ts-surface-2)] ts-text-muted" title="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        {contenido}

        {/* Footer */}
        <div className="flex justify-between items-center p-5 border-t ts-border">
          <p className="text-xs ts-text-muted">
            {ayudantes.length + (lider ? 1 : 0)} persona{ayudantes.length + (lider ? 1 : 0) !== 1 ? "s" : ""} en cuadrilla
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onBack || onClose}
              className="min-h-[44px] text-xs px-3.5 py-2 rounded-xl border ts-border ts-text-muted hover:bg-[var(--ts-surface-2)] transition-colors"
            >
              {onBack ? "Volver" : "Cancelar"}
            </button>
            <button
              onClick={guardar}
              disabled={saving || !lider}
              className="min-h-[44px] flex items-center gap-2 text-xs px-4 py-2 rounded-lg bg-[var(--ts-red)] text-white hover:bg-red-700 disabled:opacity-40 transition-colors font-bold"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
               : saved  ? <CheckCircle2 className="w-3.5 h-3.5" />
               : <UserCheck className="w-3.5 h-3.5" />}
              {saved ? "¡Guardado!" : "Confirmar Cuadrilla"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
