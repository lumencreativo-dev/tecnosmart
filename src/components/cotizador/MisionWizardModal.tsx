// ─────────────────────────────────────────────────────────────────────────────
// src/components/cotizador/MisionWizardModal.tsx
// Asistente por 5 fases para crear una Misión — Entrega 2 Ampliada
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useState, useMemo, useEffect } from "react";
import {
  X, ArrowLeft, ArrowRight, CheckCircle2, Loader2,
  MapPin, Calendar, Clock, User, Phone, HardHat, Package,
  AlertTriangle, Navigation, Sparkles
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useUsuario } from "@/hooks/useUsuario";
import CuadrillaPicker, { OrdenAgendaRef } from "./CuadrillaPicker";
import RequisicionMateriales, {
  RequisicionDraft,
  insertarRequisicionesPendientes,
} from "./RequisicionMateriales";
import ClientePicker from "./ClientePicker";
import type { Cliente } from "@/lib/types";
import {
  TipoMision,
  TIPOS_MISION_CONFIG,
  formatNombreCliente,
  registrarEventoOrden,
} from "@/lib/misiones";
import {
  CONFIG_REQUERIMIENTOS,
  resolverCategoriaRequerimiento,
  generarResumenRequerimiento,
  DatosRequerimiento,
} from "@/lib/requerimientos";

interface ClienteOption {
  id: string;
  nombre: string;
  direccion?: string;
  telefono?: string;
  email?: string;
}

const SERVICIOS = [
  "CCTV",
  "Starlink",
  "Redes",
  "Soporte / Falla",
  "Domótica",
  "Respaldo Energético",
  "Fibra Óptica",
  "Alarmas",
  "Control de Acceso",
  "Otro",
];

const DURACIONES = [
  { label: "30 min", value: 30 },
  { label: "1 hora", value: 60 },
  { label: "1.5 h", value: 90 },
  { label: "2 horas", value: 120 },
  { label: "3 horas", value: 180 },
  { label: "4+ horas", value: 240 },
];

export default function MisionWizardModal({
  clientes,
  ordenesExistentes,
  initialData,
  onClose,
  onCreated,
}: {
  clientes: ClienteOption[];
  ordenesExistentes: OrdenAgendaRef[];
  initialData?: {
    tipo_mision?: TipoMision;
    tipo_servicio?: string;
    cliente_id?: string;
    descripcion_alcance?: string;
    direccion_obra?: string;
    cotizacion_id?: string;
    ticket_id?: string;
    notas_internas?: string;
    materialesDraft?: RequisicionDraft[];
  };
  onClose: () => void;
  onCreated: () => void;
}) {
  const { usuario } = useUsuario();
  const [fase, setFase] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fase 1 — ¿Qué misión es?
  const [tipoMision, setTipoMision] = useState<TipoMision>(initialData?.tipo_mision || "instalacion");
  const [tipoServicio, setTipoServicio] = useState<string>(initialData?.tipo_servicio || "");
  const [clienteId, setClienteId] = useState<string>(initialData?.cliente_id || "");
  const [clientePickerObj, setClientePickerObj] = useState<Cliente | null>(null);
  const [descripcion, setDescripcion] = useState(initialData?.descripcion_alcance || "");
  const [alcanceEditadoManual, setAlcanceEditadoManual] = useState(Boolean(initialData?.descripcion_alcance));
  const [respuestasReq, setRespuestasReq] = useState<Record<string, string | string[]>>({});
  const [urgenciaReq, setUrgenciaReq] = useState<"Normal" | "Urgente">("Normal");
  const [zonaReq, setZonaReq] = useState("");

  // Fase 2 — ¿Cuándo y dónde?
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [duracionMin, setDuracionMin] = useState<number>(90);
  const [direccion, setDireccion] = useState(initialData?.direccion_obra || "");
  const [ubicacionUrl, setUbicacionUrl] = useState("");
  const [contactoSitio, setContactoSitio] = useState("");
  const [telefonoContacto, setTelefonoContacto] = useState("");
  const [prioridad, setPrioridad] = useState<"normal" | "alta" | "urgente">("normal");
  const [fechaTentativaEjecucion, setFechaTentativaEjecucion] = useState("");

  // Fase 3 — ¿Quién va?
  const [liderId, setLiderId] = useState("");
  const [ayudantesIds, setAyudantesIds] = useState<string[]>([]);
  const [cuadrillaInfo, setCuadrillaInfo] = useState<{
    liderNombre?: string;
    ayudantesNombres: string[];
  }>({ ayudantesNombres: [] });

  // Fase 4 — ¿Qué material lleva?
  const [materialesDraft, setMaterialesDraft] = useState<RequisicionDraft[]>(
    initialData?.materialesDraft || []
  );

  // Sincronizar cliente si viene cliente_id precargado desde cotización/factura
  useEffect(() => {
    if (clienteId && !clientePickerObj) {
      const cli = clientes.find((c) => c.id === clienteId);
      if (cli) {
        setClientePickerObj({
          id: cli.id,
          empresa: cli.nombre,
          contacto: cli.nombre,
          direccion: cli.direccion,
          telefono: cli.telefono,
          email: cli.email,
        });
        if (!direccion && cli.direccion) setDireccion(cli.direccion);
        if (!telefonoContacto && cli.telefono) setTelefonoContacto(cli.telefono);
      }
    }
  }, [clienteId, clientes, clientePickerObj, direccion, telefonoContacto]);

  const clienteSeleccionado = useMemo(
    () => clientes.find((c) => c.id === clienteId),
    [clientes, clienteId]
  );

  const nombreClienteResumen = clientePickerObj
    ? formatNombreCliente(clientePickerObj.empresa, clientePickerObj.contacto)
    : clienteSeleccionado?.nombre || "Sin cliente";

  // Hora neutra de oficina (09:00 a. m. UTC-4) si no se elige hora, evitando desfase de zona horaria (05:00)
  const fechaCompletaISO = useMemo(() => {
    if (!fecha) return "";
    const horaEfectiva = hora ? hora : "09:00";
    return `${fecha}T${horaEfectiva}:00-04:00`;
  }, [fecha, hora]);

  const categoriaReq = useMemo(
    () => resolverCategoriaRequerimiento(tipoServicio, tipoMision),
    [tipoServicio, tipoMision]
  );

  const configCuestionario = useMemo(
    () => CONFIG_REQUERIMIENTOS[categoriaReq],
    [categoriaReq]
  );

  const hayAlgunaRespuestaReq = useMemo(() => {
    const tieneEspec = Object.values(respuestasReq).some((v) =>
      Array.isArray(v) ? v.length > 0 : typeof v === "string" && v.trim().length > 0
    );
    return tieneEspec || Boolean(zonaReq.trim()) || urgenciaReq === "Urgente";
  }, [respuestasReq, zonaReq, urgenciaReq]);

  // Autollenar Alcance con resumen legible cuando no ha sido editado manualmente
  useEffect(() => {
    if (alcanceEditadoManual) return;
    if (!tipoServicio && !hayAlgunaRespuestaReq) return;
    const resumen = generarResumenRequerimiento({
      categoria: categoriaReq,
      servicio: tipoServicio,
      respuestas: respuestasReq,
      urgencia: hayAlgunaRespuestaReq ? urgenciaReq : undefined,
      zona: zonaReq,
    });
    if (resumen) {
      setDescripcion(resumen);
    }
  }, [alcanceEditadoManual, categoriaReq, tipoServicio, respuestasReq, urgenciaReq, zonaReq, hayAlgunaRespuestaReq]);

  const setRespuestaUnica = (preguntaId: string, opcion: string) => {
    setRespuestasReq((prev) => ({
      ...prev,
      [preguntaId]: prev[preguntaId] === opcion ? "" : opcion,
    }));
  };

  const toggleRespuestaMultiple = (preguntaId: string, opcion: string) => {
    setRespuestasReq((prev) => {
      const actual = Array.isArray(prev[preguntaId]) ? (prev[preguntaId] as string[]) : [];
      const existe = actual.includes(opcion);
      return {
        ...prev,
        [preguntaId]: existe ? actual.filter((o) => o !== opcion) : [...actual, opcion],
      };
    });
  };

  const validarFase = (f: number): string | null => {
    if (f === 1) {
      if (!tipoServicio) return "Selecciona el tipo de servicio.";
      if (!clienteId) return "Busca y selecciona un cliente, o crea uno nuevo.";
      if (!descripcion.trim()) return "Describe en una frase qué se va a hacer o responde el cuestionario.";
    }
    if (f === 2) {
      if (!direccion.trim() && !ubicacionUrl.trim()) {
        return "Indica la dirección/referencia o pega el pin de ubicación.";
      }
    }
    return null;
  };

  const irSiguiente = () => {
    const err = validarFase(fase);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    if (fase < 5) setFase((fase + 1) as 1 | 2 | 3 | 4 | 5);
  };

  const irAtras = () => {
    setError(null);
    if (fase > 1) setFase((fase - 1) as 1 | 2 | 3 | 4 | 5);
  };

  const usarUbicacionActual = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const url = `https://www.google.com/maps?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
        setUbicacionUrl(url);
      },
      () => {
        setError("No se pudo obtener el GPS del dispositivo. Puedes pegar el enlace de Maps manualmente.");
      }
    );
  };

  const crearMision = async () => {
    setSaving(true);
    setError(null);

    const esMock = !usuario?.id || usuario.id === "00000000-0000-0000-0000-000000000000";

    const tieneFecha = Boolean(fecha);
    const tieneCuadrilla = Boolean(liderId);
    const estadoInicial = tieneFecha && tieneCuadrilla ? "programado" : "pendiente";

    const requerimientoPayload: DatosRequerimiento | Record<string, never> = hayAlgunaRespuestaReq
      ? {
          categoria: categoriaReq,
          servicio: tipoServicio,
          respuestas: respuestasReq,
          urgencia: urgenciaReq,
          zona: zonaReq.trim() || undefined,
        }
      : {};

    const payload: Record<string, unknown> = {
      tipo_mision: tipoMision,
      tipo_flujo: tipoMision === "visita" ? "con_inspeccion" : "directo",
      estado: estadoInicial,
      tipo_servicio: tipoServicio,
      descripcion_alcance: descripcion.trim(),
      requerimiento: requerimientoPayload,
      direccion_obra: direccion.trim() || ubicacionUrl.trim() || null,
      ubicacion_url: ubicacionUrl.trim() || null,
      duracion_estimada_min: duracionMin,
      contacto_sitio: contactoSitio.trim() || null,
      telefono_contacto: telefonoContacto.trim() || clientePickerObj?.telefono || null,
      prioridad,
      notas_internas: initialData?.notas_internas || null,
      cotizacion_id: initialData?.cotizacion_id || null,
      ticket_id: initialData?.ticket_id || null,
      creado_por: esMock ? null : usuario.id,
      // Quien crea la misión ya NO queda como técnico líder por defecto
      tecnico_lider_id: liderId || null,
      ayudantes: ayudantesIds.length > 0 ? ayudantesIds : null,
      cliente_id: clienteId || null,
      fecha_visita: tipoMision === "visita" && fechaCompletaISO ? fechaCompletaISO : null,
      fecha_ejecucion: tipoMision !== "visita" && fechaCompletaISO ? fechaCompletaISO : null,
      fecha_tentativa_ejecucion:
        tipoMision === "visita" && fechaTentativaEjecucion ? fechaTentativaEjecucion : null,
      cobro_estado: tipoMision === "entrega" ? "falta_cobrar" : "no_aplica",
    };

    const { data: nuevaOrden, error: errIns } = await supabase
      .from("ordenes_trabajo")
      .insert(payload)
      .select("id, numero")
      .single();

    if (errIns || !nuevaOrden) {
      setError(errIns?.message || "No se pudo crear la misión.");
      setSaving(false);
      return;
    }

    // 2. Materiales pendientes (estado: pendiente, sin descontar stock hasta el despacho en tienda)
    if (materialesDraft.length > 0) {
      const { error: errMat } = await insertarRequisicionesPendientes(
        supabase,
        nuevaOrden.id,
        materialesDraft.map((m) => ({
          ...m,
          notas: m.notas || "Cargado en asistente de creación",
        })),
        usuario?.id
      );

      if (errMat) {
        // Revertir la orden para no darla por creada en silencio sin sus materiales
        await supabase.from("ordenes_trabajo").delete().eq("id", nuevaOrden.id);
        setError(`No se pudieron guardar los materiales de la misión: ${errMat.message}`);
        setSaving(false);
        return;
      }
    }

    // 3. Registrar creación y asignación en orden_eventos
    const tipoCfg = TIPOS_MISION_CONFIG[tipoMision];
    await registrarEventoOrden(supabase, {
      orden_id: nuevaOrden.id,
      tipo_evento: "creada",
      descripcion: `Misión ${tipoCfg.label} creada (${tipoServicio}) para ${nombreClienteResumen}`,
      metadata: { tipo_mision: tipoMision, estado: estadoInicial },
      usuario_id: usuario?.id,
      usuario_nombre: usuario?.nombre,
    });

    if (liderId) {
      await registrarEventoOrden(supabase, {
        orden_id: nuevaOrden.id,
        tipo_evento: "asignada",
        descripcion: `Cuadrilla asignada: ${cuadrillaInfo.liderNombre || "Líder"}${
          cuadrillaInfo.ayudantesNombres.length > 0
            ? ` + ${cuadrillaInfo.ayudantesNombres.join(", ")}`
            : ""
        }`,
        metadata: { tecnico_lider_id: liderId, ayudantes: ayudantesIds },
        usuario_id: usuario?.id,
        usuario_nombre: usuario?.nombre,
      });
    }

    setSaving(false);
    onCreated();
  };

  const FASES_TITULOS = [
    { n: 1, label: "¿Qué misión?" },
    { n: 2, label: "¿Cuándo y dónde?" },
    { n: 3, label: "¿Quién va?" },
    { n: 4, label: "Materiales" },
    { n: 5, label: "Revisar" },
  ];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ts-surface w-full h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:max-w-2xl sm:rounded-2xl flex flex-col shadow-2xl border-0 sm:border ts-border overflow-hidden">
        {/* Header + Barra de progreso */}
        <div className="p-4 sm:p-5 border-b ts-border bg-[var(--ts-surface)] shrink-0">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base sm:text-lg font-black ts-text flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--ts-red)]" />
                Nueva Misión · Fase {fase} de 5
              </h2>
              <p className="text-xs ts-text-muted">
                {FASES_TITULOS[fase - 1].label}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[var(--ts-surface-2)] ts-text-muted"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Pasos */}
          <div className="grid grid-cols-5 gap-1.5">
            {FASES_TITULOS.map((f) => {
              const activa = f.n === fase;
              const hecha = f.n < fase;
              return (
                <button
                  key={f.n}
                  type="button"
                  onClick={() => {
                    if (f.n < fase) {
                      setError(null);
                      setFase(f.n as 1 | 2 | 3 | 4 | 5);
                    }
                  }}
                  className="text-left group"
                >
                  <div
                    className={`h-1.5 rounded-full transition-all ${
                      activa
                        ? "bg-[var(--ts-red)]"
                        : hecha
                        ? "bg-emerald-500"
                        : "bg-[var(--ts-surface-2)]"
                    }`}
                  />
                  <span
                    className={`block text-[10px] font-bold mt-1 truncate ${
                      activa
                        ? "text-[var(--ts-red)]"
                        : hecha
                        ? "text-emerald-500"
                        : "ts-text-muted"
                    }`}
                  >
                    {f.n}. {f.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Contenido scrollable */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {error && (
            <div className="flex items-center gap-2 text-xs font-semibold text-red-500 bg-red-500/10 p-3 rounded-xl border border-red-500/30">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* ── FASE 1: ¿Qué misión es? ── */}
          {fase === 1 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold ts-text-muted uppercase mb-2 block">
                  1. Tipo de misión
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(Object.keys(TIPOS_MISION_CONFIG) as TipoMision[]).map((k) => {
                    const cfg = TIPOS_MISION_CONFIG[k];
                    const selected = tipoMision === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setTipoMision(k)}
                        className={`min-h-[68px] p-3 rounded-2xl border-2 text-left transition-all flex items-start gap-2.5 ${
                          selected
                            ? "border-[var(--ts-red)] bg-red-500/10 shadow-xs"
                            : "ts-border bg-[var(--ts-surface-2)] hover:border-[var(--ts-red)]/50"
                        }`}
                      >
                        <span className="text-2xl leading-none">{cfg.emoji}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-black ts-text">{cfg.label}</div>
                          <div className="text-[11px] ts-text-muted leading-tight mt-0.5">{cfg.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold ts-text-muted uppercase mb-1.5 block">
                  2. Servicio *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SERVICIOS.map((srv) => (
                    <button
                      key={srv}
                      type="button"
                      onClick={() => {
                        setTipoServicio(srv);
                        setRespuestasReq({});
                      }}
                      className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                        tipoServicio === srv
                          ? "bg-[var(--ts-red)] text-white border-[var(--ts-red)]"
                          : "ts-border bg-[var(--ts-surface-2)] ts-text hover:border-[var(--ts-red)]/60"
                      }`}
                    >
                      {srv}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cuestionario dinámico opcional según servicio elegido */}
              {(tipoServicio || tipoMision === "soporte") && (
                <div className="p-3.5 rounded-2xl bg-[var(--ts-surface-2)] border ts-border space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black ts-text uppercase tracking-wide">
                      {configCuestionario.titulo}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--ts-surface)] border ts-border ts-text-muted">
                      Opcional
                    </span>
                  </div>

                  {configCuestionario.preguntas.map((preg) => (
                    <div key={preg.id} className="space-y-1.5">
                      <label className="text-xs font-bold ts-text block">{preg.etiqueta}</label>

                      {preg.tipo === "text" ? (
                        <textarea
                          rows={2}
                          value={(respuestasReq[preg.id] as string) || ""}
                          onChange={(e) =>
                            setRespuestasReq((prev) => ({ ...prev, [preg.id]: e.target.value }))
                          }
                          placeholder={preg.placeholder || "Escribe aquí..."}
                          className="w-full text-base sm:text-xs rounded-xl border ts-border bg-[var(--ts-surface)] ts-text px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
                        />
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {(preg.opciones || []).map((op) => {
                            const activa =
                              preg.tipo === "multi"
                                ? Array.isArray(respuestasReq[preg.id]) &&
                                  (respuestasReq[preg.id] as string[]).includes(op)
                                : respuestasReq[preg.id] === op;
                            return (
                              <button
                                key={op}
                                type="button"
                                onClick={() =>
                                  preg.tipo === "multi"
                                    ? toggleRespuestaMultiple(preg.id, op)
                                    : setRespuestaUnica(preg.id, op)
                                }
                                className={`min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-xl text-xs font-bold border text-left whitespace-normal transition-all ${
                                  activa
                                    ? "bg-[var(--ts-red)] text-white border-[var(--ts-red)] shadow-xs"
                                    : "ts-border bg-[var(--ts-surface)] ts-text-muted hover:border-[var(--ts-red)]/60 hover:ts-text"
                                }`}
                              >
                                {op}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Preguntas comunes al final: Urgencia y Zona */}
                  <div className="pt-2 border-t ts-border grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold ts-text block">Urgencia</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(["Normal", "Urgente"] as const).map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => {
                              setUrgenciaReq(u);
                              setPrioridad(u === "Urgente" ? "urgente" : "normal");
                            }}
                            className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-xl text-xs font-bold border transition-all ${
                              urgenciaReq === u
                                ? u === "Urgente"
                                  ? "bg-red-600 text-white border-red-600"
                                  : "bg-[var(--ts-red)] text-white border-[var(--ts-red)]"
                                : "ts-border bg-[var(--ts-surface)] ts-text-muted"
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold ts-text block">Zona del sitio</label>
                      <input
                        type="text"
                        value={zonaReq}
                        onChange={(e) => setZonaReq(e.target.value)}
                        placeholder="Ej. Centro, Cabudare..."
                        className="w-full text-base sm:text-xs min-h-[44px] sm:min-h-[38px] rounded-xl border ts-border bg-[var(--ts-surface)] ts-text px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Cliente: reutiliza ClientePicker del cotizador (sin correo de bienvenida) */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold ts-text-muted uppercase block">3. Cliente *</label>
                <ClientePicker
                  clienteSeleccionado={clientePickerObj}
                  enviarBienvenida={false}
                  onSelect={(cli) => {
                    if (!cli?.id) {
                      setClientePickerObj(null);
                      setClienteId("");
                      return;
                    }
                    setClientePickerObj(cli);
                    setClienteId(cli.id);
                    if (!direccion && cli.direccion) setDireccion(cli.direccion);
                    if (!telefonoContacto && cli.telefono) setTelefonoContacto(cli.telefono);
                    if (!contactoSitio && cli.contacto) setContactoSitio(cli.contacto);
                  }}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold ts-text-muted uppercase">
                    4. ¿Qué se va a hacer? (Alcance) *
                  </label>
                  {alcanceEditadoManual && (
                    <button
                      type="button"
                      onClick={() => setAlcanceEditadoManual(false)}
                      className="text-[11px] font-bold text-[var(--ts-red)] hover:underline"
                    >
                      Regenerar desde respuestas
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={descripcion}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDescripcion(val);
                    setAlcanceEditadoManual(val.trim().length > 0);
                  }}
                  placeholder="Ej. Instalar 4 cámaras Hikvision y configurar app móvil"
                  className="w-full text-base sm:text-xs min-h-[44px] rounded-xl border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
                />
              </div>
            </div>
          )}

          {/* ── FASE 2: ¿Cuándo y dónde? ── */}
          {fase === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Fecha</label>
                  <input
                    type="date"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    className="w-full text-base sm:text-xs min-h-[44px] rounded-xl border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Hora (opcional)</label>
                  <input
                    type="time"
                    value={hora}
                    onChange={(e) => setHora(e.target.value)}
                    className="w-full text-base sm:text-xs min-h-[44px] rounded-xl border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Duración est.</label>
                  <select
                    value={duracionMin}
                    onChange={(e) => setDuracionMin(Number(e.target.value))}
                    className="w-full text-base sm:text-xs min-h-[44px] rounded-xl border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none"
                  >
                    {DURACIONES.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">
                  Dirección y punto de referencia *
                </label>
                <input
                  type="text"
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                  placeholder="Sector, calle, edificio o punto de referencia..."
                  className="w-full text-base sm:text-xs min-h-[44px] rounded-xl border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold ts-text-muted uppercase">Pin de ubicación (opcional)</label>
                  <button
                    type="button"
                    onClick={usarUbicacionActual}
                    className="text-xs font-bold text-blue-400 hover:underline flex items-center gap-1"
                  >
                    <Navigation className="w-3.5 h-3.5" /> Usar mi GPS
                  </button>
                </div>
                <input
                  type="url"
                  value={ubicacionUrl}
                  onChange={(e) => setUbicacionUrl(e.target.value)}
                  placeholder="https://maps.google.com/?q=..."
                  className="w-full text-base sm:text-xs min-h-[44px] rounded-xl border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Contacto en sitio</label>
                  <input
                    type="text"
                    value={contactoSitio}
                    onChange={(e) => setContactoSitio(e.target.value)}
                    placeholder="Quién recibe al equipo"
                    className="w-full text-base sm:text-xs min-h-[44px] rounded-xl border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">Teléfono en sitio</label>
                  <input
                    type="tel"
                    value={telefonoContacto}
                    onChange={(e) => setTelefonoContacto(e.target.value)}
                    placeholder="0412-0000000"
                    className="w-full text-base sm:text-xs min-h-[44px] rounded-xl border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold ts-text-muted uppercase mb-1.5 block">Prioridad</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "normal", label: "Normal" },
                    { id: "alta", label: "Alta" },
                    { id: "urgente", label: "Urgente" },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPrioridad(p.id as "normal" | "alta" | "urgente")}
                      className={`min-h-[44px] rounded-xl border text-xs font-bold transition-all ${
                        prioridad === p.id
                          ? "border-[var(--ts-red)] bg-red-500/10 text-[var(--ts-red)]"
                          : "ts-border bg-[var(--ts-surface-2)] ts-text-muted"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {tipoMision === "visita" && (
                <div>
                  <label className="text-xs font-bold ts-text-muted uppercase mb-1 block">
                    Fecha tentativa de ejecución (opcional)
                  </label>
                  <input
                    type="date"
                    value={fechaTentativaEjecucion}
                    onChange={(e) => setFechaTentativaEjecucion(e.target.value)}
                    className="w-full text-base sm:text-xs min-h-[44px] rounded-xl border ts-border bg-[var(--ts-surface-2)] ts-text px-3 py-2 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {/* ── FASE 3: ¿Quién va? ── */}
          {fase === 3 && (
            <CuadrillaPicker
              embedded
              orden={{
                id: "nueva-mision",
                numero: "Nueva",
                tipo_servicio: tipoServicio || "Servicio",
                tecnico_lider_id: liderId || null,
                ayudantes: ayudantesIds,
              }}
              fechaObjetivo={fechaCompletaISO}
              ordenesExistentes={ordenesExistentes}
              onDraftChange={(lId, aIds, info) => {
                setLiderId(lId);
                setAyudantesIds(aIds);
                setCuadrillaInfo(info);
              }}
              onSkip={() => {
                setLiderId("");
                setAyudantesIds([]);
                setCuadrillaInfo({ ayudantesNombres: [] });
                setFase(4);
              }}
              onClose={() => {}}
            />
          )}

          {/* ── FASE 4: ¿Qué material lleva? ── */}
          {fase === 4 && (
            <RequisicionMateriales
              embedded
              orden={{
                id: "nueva-mision",
                numero: "Nueva",
                tipo_servicio: tipoServicio || "Servicio",
              }}
              draftItems={materialesDraft}
              onDraftChange={setMaterialesDraft}
              onSkip={() => {
                setMaterialesDraft([]);
                setFase(5);
              }}
              onClose={() => {}}
            />
          )}

          {/* ── FASE 5: Revisar y crear ── */}
          {fase === 5 && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-[var(--ts-surface-2)] border ts-border space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black ts-text">
                    {TIPOS_MISION_CONFIG[tipoMision].emoji} {TIPOS_MISION_CONFIG[tipoMision].label} · {tipoServicio}
                  </span>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[var(--ts-surface)] border ts-border ts-text">
                    Prioridad: {prioridad.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="flex items-start gap-2">
                    <User className="w-4 h-4 text-[var(--ts-red)] shrink-0 mt-0.5" />
                    <div>
                      <p className="ts-text-muted text-[11px]">Cliente</p>
                      <p className="font-bold ts-text">{nombreClienteResumen}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Calendar className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="ts-text-muted text-[11px]">Cuándo</p>
                      <p className="font-bold ts-text">
                        {fecha
                          ? `${fecha} · ${hora ? hora : "09:00 a. m. (hora de oficina)"} (${duracionMin} min)`
                          : "Sin fecha definida (quedará Pendiente)"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 sm:col-span-2">
                    <MapPin className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="ts-text-muted text-[11px]">Dónde</p>
                      <p className="font-bold ts-text">{direccion || ubicacionUrl || "Por definir"}</p>
                    </div>
                  </div>
                  {(contactoSitio || telefonoContacto) && (
                    <div className="flex items-start gap-2 sm:col-span-2">
                      <Phone className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <p className="font-bold ts-text">
                        {[contactoSitio, telefonoContacto].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t ts-border text-xs">
                  <p className="ts-text-muted text-[11px]">Alcance</p>
                  <p className="font-medium ts-text">{descripcion}</p>
                </div>

                <div className="pt-2 border-t ts-border grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="flex items-start gap-2">
                    <HardHat className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="ts-text-muted text-[11px]">Cuadrilla</p>
                      <p className="font-bold ts-text">
                        {liderId
                          ? `${cuadrillaInfo.liderNombre || "Líder"}${
                              cuadrillaInfo.ayudantesNombres.length > 0
                                ? ` + ${cuadrillaInfo.ayudantesNombres.join(", ")}`
                                : ""
                            }`
                          : "Sin asignar (aparecerá en Hoy para asignar)"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Package className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="ts-text-muted text-[11px]">Materiales</p>
                      <p className="font-bold ts-text">
                        {materialesDraft.length > 0
                          ? `${materialesDraft.length} ítem(s) en pendiente`
                          : "Sin material cargado"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs ts-text-muted bg-[var(--ts-surface-2)] p-3 rounded-xl border ts-border">
                <Clock className="w-4 h-4 text-[var(--ts-red)] shrink-0" />
                <span>
                  Estado inicial:{" "}
                  <strong className="ts-text">
                    {fecha && liderId ? "Programado" : "Pendiente"}
                  </strong>{" "}
                  {!fecha && !liderId
                    ? "(falta fecha y cuadrilla)"
                    : !fecha
                    ? "(falta fecha)"
                    : !liderId
                    ? "(falta cuadrilla)"
                    : ""}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer grande táctil (por encima de safe-area en móvil) */}
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5 border-t ts-border bg-[var(--ts-surface)] flex items-center justify-between gap-3 shrink-0">
          {fase > 1 ? (
            <button
              type="button"
              onClick={irAtras}
              className="min-h-[48px] px-5 rounded-xl border ts-border ts-text font-bold text-xs flex items-center gap-2 hover:bg-[var(--ts-surface-2)] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Atrás
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-5 rounded-xl border ts-border ts-text-muted font-bold text-xs hover:bg-[var(--ts-surface-2)] transition-colors"
            >
              Cancelar
            </button>
          )}

          {fase < 5 ? (
            <button
              type="button"
              onClick={irSiguiente}
              className="min-h-[48px] flex-1 sm:flex-none px-6 rounded-xl bg-[var(--ts-red)] hover:bg-red-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md transition-colors"
            >
              <span>Siguiente</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={crearMision}
              disabled={saving}
              className="min-h-[48px] flex-1 sm:flex-none px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>Crear misión</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
