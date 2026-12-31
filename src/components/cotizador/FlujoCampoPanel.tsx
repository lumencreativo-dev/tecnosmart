// ─────────────────────────────────────────────────────────────────────────────
// src/components/cotizador/FlujoCampoPanel.tsx
// Flujo de campo móvil-primero: Salimos → Llegamos → Terminamos (cierre corto)
// + Conversión de Visita completada a Instalación — Paso 3
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  Navigation, MapPin, CheckCircle2, Camera, Image as ImageIcon,
  Loader2, AlertTriangle, X, Trash2, Wrench, ShieldAlert, Package,
  Minus, Plus, ExternalLink, Clock
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { retornarRequisicion } from "./RequisicionMateriales";
import {
  EstadoMision,
  FotoCierre,
  ResultadoCierre,
  RESULTADO_CIERRE_LABELS,
  TipoMision,
  registrarEventoOrden,
} from "@/lib/misiones";

export interface OrdenCampoRef {
  id: string;
  numero: string;
  cliente_id: string | null;
  cotizacion_id: string | null;
  tipo_mision?: TipoMision | null;
  tipo_servicio: string | null;
  estado: EstadoMision;
  descripcion_alcance: string | null;
  requerimiento?: Record<string, unknown> | null;
  direccion_obra: string | null;
  ubicacion_url?: string | null;
  contacto_sitio?: string | null;
  telefono_contacto?: string | null;
  prioridad: "baja" | "normal" | "alta" | "urgente";
  tecnico_lider_id: string | null;
  ayudantes: string[] | null;
  hora_salida?: string | null;
  hora_llegada?: string | null;
  fecha_cierre?: string | null;
  resultado_cierre?: ResultadoCierre | null;
  nota_cierre?: string | null;
  fotos_cierre?: FotoCierre[] | null;
  visita_origen_id?: string | null;
}

interface MaterialDespachado {
  id: string;
  producto_id: string | null;
  nombre_producto: string;
  codigo_sku: string | null;
  cantidad_salida: number;
  cantidad_retorno: number;
  unidad: string;
  estado: string;
}

function formatHoraCorta(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleTimeString("es-VE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function comprimirImagen(file: File, maxDim = 1600, calidad = 0.8): Promise<Blob> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", calidad);
      };
      img.onerror = () => resolve(file);
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

export default function FlujoCampoPanel({
  orden,
  usuario,
  puedeMarcarEventos,
  puedeVerTodas,
  instalacionDerivada,
  abrirCierreInicial = false,
  onUpdated,
  onAbrirOrden,
}: {
  orden: OrdenCampoRef;
  usuario: { id?: string; nombre?: string } | null;
  puedeMarcarEventos: boolean;
  puedeVerTodas: boolean;
  instalacionDerivada: { id: string; numero: string } | null;
  abrirCierreInicial?: boolean;
  onUpdated: () => Promise<void>;
  onAbrirOrden?: (ordenId: string) => void;
}) {
  const [accionando, setAccionando] = useState<"salimos" | "llegamos" | "cierre" | "convertir" | null>(null);
  const [errorPanel, setErrorPanel] = useState<string | null>(null);
  const [msgExito, setMsgExito] = useState<string | null>(null);
  const [instalacionCreada, setInstalacionCreada] = useState<{ id: string; numero: string } | null>(null);

  // Estado del sheet de Cierre corto
  const [cierreOpen, setCierreOpen] = useState(false);
  const [cargandoMateriales, setCargandoMateriales] = useState(false);
  const [materialesDespachados, setMaterialesDespachados] = useState<MaterialDespachado[]>([]);
  const [consumidoPorItem, setConsumidoPorItem] = useState<Record<string, number>>({});
  const [resultadoCierre, setResultadoCierre] = useState<ResultadoCierre>("completado");
  const [notaCierre, setNotaCierre] = useState("");
  const [fotos, setFotos] = useState<FotoCierre[]>([]);
  const [subiendoFotos, setSubiendoFotos] = useState(false);
  const [errorCierre, setErrorCierre] = useState<string | null>(null);
  const [fotoAmpliada, setFotoAmpliada] = useState<string | null>(null);

  const camaraInputRef = useRef<HTMLInputElement>(null);
  const galeriaInputRef = useRef<HTMLInputElement>(null);
  const aperturaInicialEjecutada = useRef(false);

  const puedeSalimos = ["pendiente", "programado", "pausado"].includes(orden.estado);
  const puedeLlegamos = orden.estado === "en_camino";
  const puedeTerminamos = ["en_sitio", "en_ejecucion", "inspeccion"].includes(orden.estado);
  const estaTerminada = orden.estado === "completado";
  const estaCancelada = orden.estado === "cancelado";

  const instalacionRef = instalacionCreada || instalacionDerivada;

  const abrirCierreCorto = useCallback(async () => {
    setErrorPanel(null);
    setErrorCierre(null);
    setResultadoCierre("completado");
    setNotaCierre(orden.nota_cierre || "");
    setFotos(Array.isArray(orden.fotos_cierre) ? orden.fotos_cierre : []);
    setCierreOpen(true);
    setCargandoMateriales(true);

    const { data, error } = await supabase
      .from("requisicion_materiales")
      .select("id, producto_id, nombre_producto, codigo_sku, cantidad_salida, cantidad_retorno, unidad, estado")
      .eq("orden_id", orden.id)
      .order("created_at", { ascending: true });

    if (error) {
      setErrorCierre(`No se pudieron cargar los materiales despachados: ${error.message}`);
      setMaterialesDespachados([]);
    } else {
      const desp = ((data || []) as MaterialDespachado[]).filter((m) => m.estado === "despachado");
      setMaterialesDespachados(desp);
      const init: Record<string, number> = {};
      desp.forEach((m) => {
        init[m.id] = Math.max(0, Math.floor(Number(m.cantidad_salida || 0)));
      });
      setConsumidoPorItem(init);
    }
    setCargandoMateriales(false);
  }, [orden.id, orden.nota_cierre, orden.fotos_cierre]);

  // Abrir cierre corto directamente si se entró desde el botón "Terminar" de la tarjeta
  useEffect(() => {
    if (abrirCierreInicial && !aperturaInicialEjecutada.current && puedeTerminamos && puedeMarcarEventos) {
      aperturaInicialEjecutada.current = true;
      void abrirCierreCorto();
    }
  }, [abrirCierreInicial, puedeTerminamos, puedeMarcarEventos, abrirCierreCorto]);

  const marcarSalimos = async () => {
    if (!puedeMarcarEventos || !puedeSalimos) return;
    setAccionando("salimos");
    setErrorPanel(null);
    setMsgExito(null);

    const nowISO = new Date().toISOString();
    const { error } = await supabase
      .from("ordenes_trabajo")
      .update({ estado: "en_camino", hora_salida: nowISO })
      .eq("id", orden.id);

    if (error) {
      setErrorPanel(`No se pudo marcar «Salimos»: ${error.message}`);
      setAccionando(null);
      return;
    }

    await registrarEventoOrden(supabase, {
      orden_id: orden.id,
      tipo_evento: "salimos",
      descripcion: "Salimos hacia el sitio",
      metadata: { hora_salida: nowISO },
      usuario_id: usuario?.id,
      usuario_nombre: usuario?.nombre,
    });

    await onUpdated();
    setAccionando(null);
  };

  const marcarLlegamos = async () => {
    if (!puedeMarcarEventos || !puedeLlegamos) return;
    setAccionando("llegamos");
    setErrorPanel(null);
    setMsgExito(null);

    const nowISO = new Date().toISOString();
    const { error } = await supabase
      .from("ordenes_trabajo")
      .update({ estado: "en_sitio", hora_llegada: nowISO })
      .eq("id", orden.id);

    if (error) {
      setErrorPanel(`No se pudo marcar «Llegamos»: ${error.message}`);
      setAccionando(null);
      return;
    }

    await registrarEventoOrden(supabase, {
      orden_id: orden.id,
      tipo_evento: "llegamos",
      descripcion: "Llegamos al sitio",
      metadata: { hora_llegada: nowISO },
      usuario_id: usuario?.id,
      usuario_nombre: usuario?.nombre,
    });

    await onUpdated();
    setAccionando(null);
  };

  const manejarSeleccionFotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setSubiendoFotos(true);
    setErrorCierre(null);

    const nuevas: FotoCierre[] = [];
    const errores: string[] = [];

    for (const file of Array.from(files)) {
      try {
        const blobComprimido = await comprimirImagen(file);
        const rand = Math.random().toString(36).slice(2, 7);
        const path = `cierre/${orden.id}/${Date.now()}-${rand}.jpg`;

        let res = await supabase.storage.from("actas-obras").upload(path, blobComprimido, {
          contentType: "image/jpeg",
          upsert: true,
        });
        let bucketUsado = "actas-obras";

        if (res.error) {
          res = await supabase.storage.from("campo").upload(path, blobComprimido, {
            contentType: "image/jpeg",
            upsert: true,
          });
          bucketUsado = "campo";
        }

        if (res.error) {
          errores.push(res.error.message || "Error subiendo imagen");
        } else {
          const { data: urlData } = supabase.storage.from(bucketUsado).getPublicUrl(path);
          nuevas.push({
            url: urlData.publicUrl,
            tomada_en: new Date().toISOString(),
            subida_por: usuario?.nombre || "Técnico",
          });
        }
      } catch (err: any) {
        errores.push(err?.message || "No se pudo procesar la foto");
      }
    }

    if (nuevas.length > 0) {
      setFotos((prev) => [...prev, ...nuevas]);
    }
    if (errores.length > 0) {
      setErrorCierre(`No se pudo subir la foto: ${errores[0]}`);
    }
    setSubiendoFotos(false);
  };

  const ajustarConsumido = (item: MaterialDespachado, nuevoConsumido: number) => {
    const max = Math.max(0, Math.floor(Number(item.cantidad_salida || 0)));
    const clamped = Math.max(0, Math.min(max, Math.floor(nuevoConsumido)));
    setConsumidoPorItem((prev) => ({ ...prev, [item.id]: clamped }));
  };

  const confirmarCierre = async () => {
    const exigeFoto =
      resultadoCierre === "completado" || resultadoCierre === "completado_con_observaciones";

    if (exigeFoto && fotos.length === 0) {
      setErrorCierre("Agrega al menos 1 foto del trabajo para completar la misión.");
      return;
    }

    setAccionando("cierre");
    setErrorCierre(null);

    // 1. Liquidar materiales despachados (despachar ya restó cantidad_salida;
    //    retornarRequisicion repone exactamente "regresa" de forma idempotente)
    const resumenMateriales: Array<{
      id: string;
      nombre: string;
      salida: number;
      consumido: number;
      regresa: number;
    }> = [];

    for (const item of materialesDespachados) {
      const salida = Math.max(0, Math.floor(Number(item.cantidad_salida || 0)));
      const consumido = Math.max(0, Math.min(salida, consumidoPorItem[item.id] ?? salida));
      const regresa = salida - consumido;

      const ok = await retornarRequisicion(supabase, item, regresa);
      if (!ok) {
        // Verificar si sigue despachado o ya fue liquidado por otro usuario
        const { data: checkRow } = await supabase
          .from("requisicion_materiales")
          .select("estado")
          .eq("id", item.id)
          .maybeSingle();

        if (checkRow?.estado === "despachado") {
          setErrorCierre(`No se pudo liquidar el material «${item.nombre_producto}». Intenta de nuevo.`);
          setAccionando(null);
          return;
        }
      }

      resumenMateriales.push({
        id: item.id,
        nombre: item.nombre_producto,
        salida,
        consumido,
        regresa,
      });
    }

    // 2. Actualizar estado de la misión
    const esCompletado = resultadoCierre !== "no_completado";
    const nowISO = new Date().toISOString();
    const { error: errUpd } = await supabase
      .from("ordenes_trabajo")
      .update({
        estado: esCompletado ? "completado" : "pausado",
        resultado_cierre: resultadoCierre,
        nota_cierre: notaCierre.trim() || null,
        fotos_cierre: fotos,
        fecha_cierre: esCompletado ? nowISO : null,
      })
      .eq("id", orden.id);

    if (errUpd) {
      setErrorCierre(`No se pudo guardar el cierre: ${errUpd.message}`);
      setAccionando(null);
      return;
    }

    // 3. Registrar evento en orden_eventos
    const partesDesc = [
      `Cierre: ${RESULTADO_CIERRE_LABELS[resultadoCierre]}`,
      fotos.length > 0 ? `${fotos.length} foto${fotos.length !== 1 ? "s" : ""}` : null,
      resumenMateriales.length > 0
        ? `Materiales: ${resumenMateriales
            .map((m) => `${m.nombre} (usó ${m.consumido}, regresó ${m.regresa})`)
            .join("; ")}`
        : null,
      notaCierre.trim() ? `Nota: ${notaCierre.trim()}` : null,
    ].filter(Boolean);

    await registrarEventoOrden(supabase, {
      orden_id: orden.id,
      tipo_evento: esCompletado ? "completada" : "resultado",
      descripcion: partesDesc.join(" · "),
      metadata: {
        resultado_cierre: resultadoCierre,
        fotos_count: fotos.length,
        materiales_liquidados: resumenMateriales,
      },
      usuario_id: usuario?.id,
      usuario_nombre: usuario?.nombre,
    });

    setCierreOpen(false);
    setAccionando(null);
    await onUpdated();
  };

  const convertirEnInstalacion = async () => {
    if (instalacionRef) return;
    setAccionando("convertir");
    setErrorPanel(null);
    setMsgExito(null);

    const esMock = !usuario?.id || usuario.id === "00000000-0000-0000-0000-000000000000";

    const payload: Record<string, unknown> = {
      tipo_mision: "instalacion",
      tipo_flujo: "directo",
      estado: "pendiente",
      cliente_id: orden.cliente_id,
      tipo_servicio: orden.tipo_servicio,
      requerimiento: orden.requerimiento || {},
      descripcion_alcance: orden.descripcion_alcance,
      direccion_obra: orden.direccion_obra,
      ubicacion_url: orden.ubicacion_url || null,
      contacto_sitio: orden.contacto_sitio || null,
      telefono_contacto: orden.telefono_contacto || null,
      prioridad: orden.prioridad || "normal",
      cotizacion_id: orden.cotizacion_id || null,
      visita_origen_id: orden.id,
      tecnico_lider_id: null,
      ayudantes: null,
      creado_por: esMock ? null : usuario.id,
    };

    const { data: nuevaOrden, error } = await supabase
      .from("ordenes_trabajo")
      .insert(payload)
      .select("id, numero")
      .single();

    if (error || !nuevaOrden) {
      setErrorPanel(`No se pudo convertir en instalación: ${error?.message || "Error inesperado"}`);
      setAccionando(null);
      return;
    }

    await Promise.all([
      registrarEventoOrden(supabase, {
        orden_id: orden.id,
        tipo_evento: "convertida",
        descripcion: `Convertida en instalación ${nuevaOrden.numero}`,
        metadata: { instalacion_id: nuevaOrden.id, instalacion_numero: nuevaOrden.numero },
        usuario_id: usuario?.id,
        usuario_nombre: usuario?.nombre,
      }),
      registrarEventoOrden(supabase, {
        orden_id: nuevaOrden.id,
        tipo_evento: "creada",
        descripcion: `Instalación creada desde visita ${orden.numero}`,
        metadata: { visita_origen_id: orden.id, visita_numero: orden.numero },
        usuario_id: usuario?.id,
        usuario_nombre: usuario?.nombre,
      }),
    ]);

    setInstalacionCreada({ id: nuevaOrden.id, numero: nuevaOrden.numero });
    setMsgExito(`Instalación ${nuevaOrden.numero} creada y enlazada a esta visita.`);
    setAccionando(null);
    await onUpdated();
  };

  const paso1Hecho = Boolean(orden.hora_salida) || ["en_camino", "en_sitio", "en_ejecucion", "completado"].includes(orden.estado);
  const paso2Hecho = Boolean(orden.hora_llegada) || ["en_sitio", "en_ejecucion", "completado"].includes(orden.estado);
  const paso3Hecho = estaTerminada;

  const fotosGuardadas = Array.isArray(orden.fotos_cierre) ? orden.fotos_cierre : [];

  return (
    <div className="space-y-3">
      {/* Tarjeta principal de Flujo de Campo */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--ts-surface-2)] border ts-border space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-black ts-text uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[var(--ts-red)]" />
            Seguimiento en campo
          </p>
          {orden.resultado_cierre && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
              {RESULTADO_CIERRE_LABELS[orden.resultado_cierre] || orden.resultado_cierre}
            </span>
          )}
        </div>

        {/* Línea de progreso 3 pasos */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { n: 1, label: "Salimos", hecho: paso1Hecho, hora: formatHoraCorta(orden.hora_salida) },
            { n: 2, label: "Llegamos", hecho: paso2Hecho, hora: formatHoraCorta(orden.hora_llegada) },
            { n: 3, label: "Terminamos", hecho: paso3Hecho, hora: formatHoraCorta(orden.fecha_cierre) },
          ].map((p) => (
            <div
              key={p.n}
              className={`rounded-xl p-2 border text-center transition-all ${
                p.hecho
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : "ts-border bg-[var(--ts-surface)]"
              }`}
            >
              <div className={`text-[11px] font-black ${p.hecho ? "text-emerald-500" : "ts-text-muted"}`}>
                {p.hecho ? "✓ " : `${p.n}. `}{p.label}
              </div>
              <div className="text-[10px] ts-text-muted mt-0.5 min-h-[14px]">
                {p.hora || "—"}
              </div>
            </div>
          ))}
        </div>

        {errorPanel && (
          <div className="flex items-start gap-2 text-xs font-semibold text-red-500 bg-red-500/10 border border-red-500/30 p-3 rounded-xl">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorPanel}</span>
          </div>
        )}

        {msgExito && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-bold text-emerald-500 bg-emerald-500/10 border border-emerald-500/30 p-3 rounded-xl">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {msgExito}
            </span>
            {instalacionRef && puedeVerTodas && onAbrirOrden && (
              <button
                type="button"
                onClick={() => onAbrirOrden(instalacionRef.id)}
                className="min-h-[36px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1 shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Abrir {instalacionRef.numero}
              </button>
            )}
          </div>
        )}

        {/* Botones de acción en orden (o aviso si el usuario no está asignado) */}
        {!estaTerminada && !estaCancelada && (
          puedeMarcarEventos ? (
            <div className="space-y-2">
              {puedeSalimos && (
                <button
                  type="button"
                  onClick={marcarSalimos}
                  disabled={accionando !== null}
                  className="w-full min-h-[52px] rounded-xl bg-[var(--ts-red)] hover:bg-red-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition-all disabled:opacity-50"
                >
                  {accionando === "salimos" ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Navigation className="w-5 h-5" />
                  )}
                  <span>Salimos</span>
                </button>
              )}

              {puedeLlegamos && (
                <button
                  type="button"
                  onClick={marcarLlegamos}
                  disabled={accionando !== null}
                  className="w-full min-h-[52px] rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-black text-sm flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition-all disabled:opacity-50"
                >
                  {accionando === "llegamos" ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <MapPin className="w-5 h-5" />
                  )}
                  <span>Llegamos</span>
                </button>
              )}

              {puedeTerminamos && (
                <button
                  type="button"
                  onClick={abrirCierreCorto}
                  disabled={accionando !== null}
                  className="w-full min-h-[52px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition-all disabled:opacity-50"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Terminamos</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-2 text-xs ts-text-muted bg-[var(--ts-surface)] border ts-border p-3 rounded-xl">
              <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>Solo el líder, ayudantes asignados o coordinación pueden marcar eventos en esta misión.</span>
            </div>
          )
        )}

        {/* Resumen de cierre cuando ya se cerró o quedó con nota/fotos */}
        {(estaTerminada || orden.resultado_cierre === "no_completado" || fotosGuardadas.length > 0) && (
          <div className="pt-2 border-t ts-border space-y-2.5">
            {orden.nota_cierre && (
              <div className="text-xs bg-[var(--ts-surface)] p-2.5 rounded-xl border ts-border">
                <span className="text-[11px] font-bold ts-text-muted uppercase block mb-0.5">Nota de cierre</span>
                <p className="ts-text whitespace-pre-line">{orden.nota_cierre}</p>
              </div>
            )}

            {fotosGuardadas.length > 0 && (
              <div>
                <span className="text-[11px] font-bold ts-text-muted uppercase block mb-1.5">
                  Fotos del trabajo ({fotosGuardadas.length})
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {fotosGuardadas.map((f, idx) => (
                    <button
                      key={`${f.url}-${idx}`}
                      type="button"
                      onClick={() => setFotoAmpliada(f.url)}
                      className="aspect-square rounded-xl overflow-hidden border ts-border bg-black/20 hover:border-[var(--ts-red)] transition-colors"
                    >
                      <img src={f.url} alt={`Evidencia ${idx + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Visita completada → Convertir en instalación */}
            {estaTerminada &&
              orden.tipo_mision === "visita" &&
              orden.resultado_cierre !== "no_completado" && (
                instalacionRef ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-blue-500/10 border border-blue-500/30">
                    <span className="text-xs font-bold text-blue-400">
                      Instalación creada: {instalacionRef.numero}
                    </span>
                    {puedeVerTodas && onAbrirOrden && (
                      <button
                        type="button"
                        onClick={() => onAbrirOrden(instalacionRef.id)}
                        className="min-h-[40px] px-3 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Abrir instalación
                      </button>
                    )}
                  </div>
                ) : puedeMarcarEventos ? (
                  <button
                    type="button"
                    onClick={convertirEnInstalacion}
                    disabled={accionando !== null}
                    className="w-full min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md active:scale-[0.99] transition-all disabled:opacity-50"
                  >
                    {accionando === "convertir" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Wrench className="w-4 h-4" />
                    )}
                    <span>Convertir en instalación</span>
                  </button>
                ) : null
              )}
          </div>
        )}
      </div>

      {/* Modal / Hoja de Cierre Corto (pantalla completa en móvil) */}
      {cierreOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && accionando !== "cierre") setCierreOpen(false);
          }}
        >
          <div className="ts-surface w-full h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:max-w-lg sm:rounded-2xl flex flex-col shadow-2xl border-0 sm:border ts-border overflow-hidden">
            {/* Header */}
            <div className="p-4 border-b ts-border flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-black ts-text flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  Cierre corto
                </h3>
                <p className="text-xs ts-text-muted">{orden.numero} · {orden.tipo_servicio || "Misión"}</p>
              </div>
              <button
                type="button"
                onClick={() => setCierreOpen(false)}
                disabled={accionando === "cierre"}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--ts-surface-2)] ts-text-muted"
                title="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body scrollable */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {errorCierre && (
                <div className="flex items-start gap-2 text-xs font-semibold text-red-500 bg-red-500/10 border border-red-500/30 p-3 rounded-xl">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorCierre}</span>
                </div>
              )}

              {/* 1. Resultado */}
              <div className="space-y-2">
                <label className="text-xs font-black ts-text-muted uppercase block">1. Resultado</label>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      { id: "completado", label: "Completado", activeClass: "border-emerald-500 bg-emerald-500/15 text-emerald-500" },
                      { id: "completado_con_observaciones", label: "Completado con observaciones", activeClass: "border-amber-500 bg-amber-500/15 text-amber-500" },
                      { id: "no_completado", label: "No se pudo completar", activeClass: "border-red-500 bg-red-500/15 text-red-500" },
                    ] as const
                  ).map((op) => {
                    const activo = resultadoCierre === op.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setResultadoCierre(op.id)}
                        className={`min-h-[48px] px-4 rounded-xl border-2 text-left text-sm font-bold flex items-center justify-between transition-all ${
                          activo
                            ? op.activeClass
                            : "ts-border bg-[var(--ts-surface-2)] ts-text"
                        }`}
                      >
                        <span>{op.label}</span>
                        {activo && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Nota breve opcional */}
              <div className="space-y-1.5">
                <label className="text-xs font-black ts-text-muted uppercase block">
                  2. Nota breve (opcional)
                </label>
                <textarea
                  rows={2}
                  value={notaCierre}
                  onChange={(e) => setNotaCierre(e.target.value)}
                  placeholder="Algo importante para el equipo o el cliente..."
                  className="w-full text-base sm:text-xs rounded-xl border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
                />
              </div>

              {/* 3. Fotos del trabajo */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black ts-text-muted uppercase">3. Fotos del trabajo</label>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      resultadoCierre === "no_completado"
                        ? "bg-[var(--ts-surface-2)] ts-text-muted"
                        : "bg-red-500/15 text-red-400 border border-red-500/30"
                    }`}
                  >
                    {resultadoCierre === "no_completado" ? "Opcional" : "Mínimo 1 foto"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={subiendoFotos}
                    onClick={() => camaraInputRef.current?.click()}
                    className="min-h-[48px] px-3 rounded-xl bg-[var(--ts-red)] hover:bg-red-700 text-white text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {subiendoFotos ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                    <span>Tomar foto</span>
                  </button>

                  <button
                    type="button"
                    disabled={subiendoFotos}
                    onClick={() => galeriaInputRef.current?.click()}
                    className="min-h-[48px] px-3 rounded-xl border ts-border bg-[var(--ts-surface-2)] hover:bg-[var(--ts-surface)] ts-text text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Galería</span>
                  </button>
                </div>

                <input
                  ref={camaraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    void manejarSeleccionFotos(e.target.files);
                    e.target.value = "";
                  }}
                />
                <input
                  ref={galeriaInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void manejarSeleccionFotos(e.target.files);
                    e.target.value = "";
                  }}
                />

                {fotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {fotos.map((f, idx) => (
                      <div key={`${f.url}-${idx}`} className="relative aspect-square rounded-xl overflow-hidden border ts-border">
                        <img src={f.url} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setFotos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 min-h-[36px] min-w-[36px] rounded-lg bg-black/70 text-white flex items-center justify-center"
                          title="Eliminar foto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Liquidación de materiales (SOLO si hubo despachados) */}
              {cargandoMateriales ? (
                <div className="flex items-center gap-2 text-xs ts-text-muted p-3 rounded-xl bg-[var(--ts-surface-2)]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verificando materiales despachados...</span>
                </div>
              ) : materialesDespachados.length > 0 ? (
                <div className="space-y-2.5">
                  <label className="text-xs font-black ts-text-muted uppercase flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-[var(--ts-red)]" />
                    4. Liquidación de materiales despachados
                  </label>

                  <div className="space-y-2.5">
                    {materialesDespachados.map((item) => {
                      const salida = Math.max(0, Math.floor(Number(item.cantidad_salida || 0)));
                      const consumido = Math.max(0, Math.min(salida, consumidoPorItem[item.id] ?? salida));
                      const regresa = salida - consumido;

                      return (
                        <div key={item.id} className="p-3 rounded-xl bg-[var(--ts-surface-2)] border ts-border space-y-2.5">
                          <div>
                            <p className="text-xs font-black ts-text break-words">{item.nombre_producto}</p>
                            <p className="text-[11px] ts-text-muted">
                              {item.codigo_sku ? `${item.codigo_sku} · ` : ""}
                              Despachado: <strong className="ts-text">{salida} {item.unidad}</strong>
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {/* Instalado / Consumido */}
                            <div className="p-2 rounded-xl bg-[var(--ts-surface)] border ts-border">
                              <span className="text-[10px] font-bold ts-text-muted uppercase block mb-1">
                                Instalado / Consumido
                              </span>
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => ajustarConsumido(item, consumido - 1)}
                                  disabled={consumido <= 0}
                                  className="min-h-[44px] min-w-[44px] rounded-xl border ts-border flex items-center justify-center ts-text disabled:opacity-30"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <span className="text-base font-black ts-text">{consumido}</span>
                                <button
                                  type="button"
                                  onClick={() => ajustarConsumido(item, consumido + 1)}
                                  disabled={consumido >= salida}
                                  className="min-h-[44px] min-w-[44px] rounded-xl border ts-border flex items-center justify-center ts-text disabled:opacity-30"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {/* Regresa a almacén */}
                            <div className="p-2 rounded-xl bg-[var(--ts-surface)] border ts-border">
                              <span className="text-[10px] font-bold ts-text-muted uppercase block mb-1">
                                Regresa a almacén
                              </span>
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => ajustarConsumido(item, consumido + 1)}
                                  disabled={regresa <= 0}
                                  className="min-h-[44px] min-w-[44px] rounded-xl border ts-border flex items-center justify-center ts-text disabled:opacity-30"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <span className="text-base font-black text-emerald-500">{regresa}</span>
                                <button
                                  type="button"
                                  onClick={() => ajustarConsumido(item, consumido - 1)}
                                  disabled={regresa >= salida}
                                  className="min-h-[44px] min-w-[44px] rounded-xl border ts-border flex items-center justify-center ts-text disabled:opacity-30"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>

                          <p className="text-[11px] ts-text-muted">
                            {regresa === 0
                              ? `Descontado al despachar (-${salida}). No repone stock.`
                              : `Consumido: ${consumido} · Repone al stock: +${regresa}.`}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Footer fijo con safe-area */}
            <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t ts-border bg-[var(--ts-surface)] flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setCierreOpen(false)}
                disabled={accionando === "cierre"}
                className="min-h-[48px] px-4 rounded-xl border ts-border ts-text-muted font-bold text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarCierre}
                disabled={accionando === "cierre" || subiendoFotos || cargandoMateriales}
                className="min-h-[48px] flex-1 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
              >
                {accionando === "cierre" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>Confirmar cierre</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Visor de foto ampliada */}
      {fotoAmpliada && (
        <div
          className="fixed inset-0 z-[80] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setFotoAmpliada(null)}
        >
          <button
            type="button"
            onClick={() => setFotoAmpliada(null)}
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/15 text-white flex items-center justify-center"
            title="Cerrar imagen"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={fotoAmpliada}
            alt="Foto de trabajo ampliada"
            className="max-w-full max-h-[90vh] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
