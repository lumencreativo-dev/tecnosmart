"use client";

import { useState, useEffect } from "react";
import {
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Save,
  Sparkles,
  Check,
  FileText,
  ShieldCheck,
  FolderPlus,
} from "lucide-react";
import type { OpcionesPDFCotizacion, PlantillaCotizacionPDF, ItemTextoPDF } from "@/lib/types";
import { cargarPlantillasPDF, guardarPlantillasPDF, OPCIONES_PDF_POR_DEFECTO } from "@/lib/pdf-plantillas";
import { tempId } from "@/lib/utils";

interface Props {
  opciones: OpcionesPDFCotizacion;
  onChange: (nuevas: OpcionesPDFCotizacion) => void;
}

export default function OpcionesPDFPanel({ opciones, onChange }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [plantillas, setPlantillas] = useState<PlantillaCotizacionPDF[]>([]);
  const [nuevoTextoNota, setNuevoTextoNota] = useState("");
  const [nuevoTextoCondicion, setNuevoTextoCondicion] = useState("");
  const [creandoPlantilla, setCreandoPlantilla] = useState(false);
  const [nombreNuevaPlantilla, setNombreNuevaPlantilla] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    cargarPlantillasPDF().then((lista) => setPlantillas(lista));
  }, []);

  const plantillaActual = plantillas.find((p) => p.id === opciones.plantillaId) || plantillas[0];

  const mostrarFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2500);
  };

  const seleccionarPlantilla = (id: string) => {
    const encontrada = plantillas.find((p) => p.id === id);
    if (!encontrada) return;
    onChange({
      ...JSON.parse(JSON.stringify(encontrada.opciones)),
      plantillaId: encontrada.id,
    });
    mostrarFeedback(`Estilo "${encontrada.nombre}" aplicado`);
  };

  const guardarEnPlantillaActual = async () => {
    if (!plantillaActual) return;
    const actualizadas = plantillas.map((p) =>
      p.id === plantillaActual.id
        ? { ...p, opciones: { ...JSON.parse(JSON.stringify(opciones)), plantillaId: p.id } }
        : p
    );
    setPlantillas(actualizadas);
    await guardarPlantillasPDF(actualizadas);
    mostrarFeedback(`Cambios guardados en "${plantillaActual.nombre}"`);
  };

  const crearNuevaPlantilla = async () => {
    const nombre = nombreNuevaPlantilla.trim();
    if (!nombre) return;
    const nuevaId = "custom_" + Date.now();
    const nueva: PlantillaCotizacionPDF = {
      id: nuevaId,
      nombre,
      esSistema: false,
      opciones: { ...JSON.parse(JSON.stringify(opciones)), plantillaId: nuevaId },
    };
    const actualizadas = [...plantillas, nueva];
    setPlantillas(actualizadas);
    await guardarPlantillasPDF(actualizadas);
    onChange({ ...opciones, plantillaId: nuevaId });
    setNombreNuevaPlantilla("");
    setCreandoPlantilla(false);
    mostrarFeedback(`Plantilla "${nombre}" creada`);
  };

  const eliminarPlantillaActual = async () => {
    if (!plantillaActual || plantillaActual.esSistema) return;
    const actualizadas = plantillas.filter((p) => p.id !== plantillaActual.id);
    setPlantillas(actualizadas);
    await guardarPlantillasPDF(actualizadas);
    const fallback = actualizadas[0];
    if (fallback) {
      onChange({ ...JSON.parse(JSON.stringify(fallback.opciones)), plantillaId: fallback.id });
    } else {
      onChange(OPCIONES_PDF_POR_DEFECTO);
    }
    mostrarFeedback("Plantilla eliminada");
  };

  // Helpers para listas de notas y condiciones
  const toggleItem = (campo: "notasPredefinidas" | "condiciones", id: string) => {
    onChange({
      ...opciones,
      [campo]: opciones[campo].map((item) =>
        item.id === id ? { ...item, activo: !item.activo } : item
      ),
    });
  };

  const editarItem = (campo: "notasPredefinidas" | "condiciones", id: string, texto: string) => {
    onChange({
      ...opciones,
      [campo]: opciones[campo].map((item) =>
        item.id === id ? { ...item, texto } : item
      ),
    });
  };

  const eliminarItem = (campo: "notasPredefinidas" | "condiciones", id: string) => {
    onChange({
      ...opciones,
      [campo]: opciones[campo].filter((item) => item.id !== id),
    });
  };

  const agregarItem = (campo: "notasPredefinidas" | "condiciones", texto: string) => {
    const clean = texto.trim();
    if (!clean) return;
    const nuevo: ItemTextoPDF = { id: tempId(), texto: clean, activo: true };
    onChange({
      ...opciones,
      [campo]: [...opciones[campo], nuevo],
    });
    if (campo === "notasPredefinidas") setNuevoTextoNota("");
    else setNuevoTextoCondicion("");
  };

  return (
    <div className="bg-[var(--ts-surface)] rounded-xl border border-[var(--ts-border)] overflow-hidden">
      {/* Botón Desplegable Principal */}
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        className="w-full px-5 py-3.5 bg-[var(--ts-surface-raised)] hover:bg-[var(--ts-surface-2)] flex items-center justify-between gap-3 transition-colors text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <SlidersHorizontal className="w-4 h-4 text-[var(--ts-red)] shrink-0" />
          <div className="min-w-0">
            <span className="text-sm font-bold text-[var(--ts-text-primary)] uppercase tracking-wide block">
              Estilos, Visibilidad BCV & Condiciones del PDF
            </span>
            <span className="text-[11px] text-[var(--ts-text-muted)] block truncate">
              Plantilla: <strong className="text-[var(--ts-text-primary)]">{plantillaActual?.nombre || "Estándar"}</strong>
              {" · "}
              {opciones.mostrarRefMonedaTotal || opciones.mostrarTasaHeader
                ? "Refs/Tasa BCV Visibles"
                : "Refs/Tasa BCV Ocultas (Estratégico)"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {feedback && (
            <span className="text-[11px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Check className="w-3 h-3" /> {feedback}
            </span>
          )}
          <span className="text-xs font-bold text-[var(--ts-text-muted)] flex items-center gap-1">
            {abierto ? "Ocultar" : "Configurar"}
            {abierto ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </div>
      </button>

      {/* Cuerpo Desplegable */}
      {abierto && (
        <div className="p-5 space-y-5 border-t border-[var(--ts-border)]">
          {/* 1. Gestor de Plantillas / Estilos por Rubro */}
          <div className="bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold text-[var(--ts-text-primary)] uppercase tracking-wide">
                  Estilo / Plantilla del Documento
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={guardarEnPlantillaActual}
                  className="px-2.5 py-1 rounded-lg bg-[var(--ts-surface)] hover:bg-[var(--ts-border)] border border-[var(--ts-border)] text-[11px] font-bold text-[var(--ts-text-primary)] flex items-center gap-1 transition-colors"
                  title="Guardar estos switches y cláusulas en la plantilla seleccionada"
                >
                  <Save className="w-3 h-3 text-emerald-400" />
                  Guardar Estilo
                </button>
                <button
                  type="button"
                  onClick={() => setCreandoPlantilla(!creandoPlantilla)}
                  className="px-2.5 py-1 rounded-lg bg-[var(--ts-red)]/15 hover:bg-[var(--ts-red)]/25 border border-[var(--ts-red)]/30 text-[11px] font-bold text-[var(--ts-red)] flex items-center gap-1 transition-colors"
                >
                  <FolderPlus className="w-3 h-3" />
                  Nueva Plantilla
                </button>
                {plantillaActual && !plantillaActual.esSistema && (
                  <button
                    type="button"
                    onClick={eliminarPlantillaActual}
                    className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/25 transition-colors"
                    title="Eliminar plantilla personalizada"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {plantillas.map((p) => {
                const activa = p.id === (plantillaActual?.id || "estandar");
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => seleccionarPlantilla(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                      activa
                        ? "bg-[var(--ts-red)] text-white border-[var(--ts-red)] shadow-sm"
                        : "bg-[var(--ts-surface)] text-[var(--ts-text-muted)] border-[var(--ts-border)] hover:text-[var(--ts-text-primary)]"
                    }`}
                  >
                    {p.nombre}
                  </button>
                );
              })}
            </div>

            {creandoPlantilla && (
              <div className="flex gap-2 pt-2 border-t border-[var(--ts-border)]">
                <input
                  type="text"
                  value={nombreNuevaPlantilla}
                  onChange={(e) => setNombreNuevaPlantilla(e.target.value)}
                  placeholder="Nombre del nuevo estilo (ej: Cercos Eléctricos, Corporativo)..."
                  className="flex-1 bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--ts-red)]"
                />
                <button
                  type="button"
                  onClick={crearNuevaPlantilla}
                  disabled={!nombreNuevaPlantilla.trim()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold"
                >
                  Crear
                </button>
              </div>
            )}
          </div>

          {/* 2. Visibilidad Estratégica de Referencias BCV */}
          <div className="space-y-2.5">
            <span className="text-xs font-bold text-[var(--ts-text-primary)] uppercase tracking-wide flex items-center gap-1.5">
              {opciones.mostrarRefMonedaTotal || opciones.mostrarTasaHeader ? (
                <Eye className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-[var(--ts-text-muted)]" />
              )}
              Visibilidad de Tasa BCV y Referencias en el PDF (Apagado por defecto)
            </span>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] cursor-pointer hover:border-[var(--ts-red)]/40 transition-colors">
                <input
                  type="checkbox"
                  checked={opciones.mostrarRefMonedaTotal}
                  onChange={(e) => onChange({ ...opciones, mostrarRefMonedaTotal: e.target.checked })}
                  className="mt-0.5 accent-[var(--ts-red)] w-4 h-4 shrink-0"
                />
                <div>
                  <span className="text-xs font-bold text-[var(--ts-text-primary)] block">
                    Ref. Bs / USD bajo el Total
                  </span>
                  <span className="text-[10px] text-[var(--ts-text-muted)]">
                    Muestra el equivalente estimado debajo del total del presupuesto.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] cursor-pointer hover:border-[var(--ts-red)]/40 transition-colors">
                <input
                  type="checkbox"
                  checked={opciones.mostrarTasaHeader}
                  onChange={(e) => onChange({ ...opciones, mostrarTasaHeader: e.target.checked })}
                  className="mt-0.5 accent-[var(--ts-red)] w-4 h-4 shrink-0"
                />
                <div>
                  <span className="text-xs font-bold text-[var(--ts-text-primary)] block">
                    Tasa BCV en Encabezado
                  </span>
                  <span className="text-[10px] text-[var(--ts-text-muted)]">
                    Imprime &quot;Tasa BCV del día: Bs. XX&quot; arriba a la derecha.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--ts-border)] bg-[var(--ts-surface-2)] cursor-pointer hover:border-[var(--ts-red)]/40 transition-colors">
                <input
                  type="checkbox"
                  checked={opciones.mostrarEtiquetaModoNotas}
                  onChange={(e) => onChange({ ...opciones, mostrarEtiquetaModoNotas: e.target.checked })}
                  className="mt-0.5 accent-[var(--ts-red)] w-4 h-4 shrink-0"
                />
                <div>
                  <span className="text-xs font-bold text-[var(--ts-text-primary)] block">
                    Etiqueta BCV en Notas
                  </span>
                  <span className="text-[10px] text-[var(--ts-text-muted)]">
                    Incluye el texto automático de tasa BCV en Observaciones.
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* 3. Notas / Observaciones Predeterminadas */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--ts-border)]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--ts-text-primary)] uppercase tracking-wide flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[var(--ts-red)]" />
                Notas / Observaciones en PDF
              </span>
              <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={opciones.mostrarNotas}
                  onChange={(e) => onChange({ ...opciones, mostrarNotas: e.target.checked })}
                  className="accent-[var(--ts-red)] w-3.5 h-3.5"
                />
                <span className="text-[var(--ts-text-muted)]">Mostrar bloque</span>
              </label>
            </div>

            {opciones.mostrarNotas && (
              <div className="space-y-2">
                {opciones.notasPredefinidas.map((n) => (
                  <div key={n.id} className="flex items-center gap-2 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-lg px-2.5 py-1.5">
                    <input
                      type="checkbox"
                      checked={n.activo}
                      onChange={() => toggleItem("notasPredefinidas", n.id)}
                      className="accent-[var(--ts-red)] w-4 h-4 shrink-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={n.texto}
                      onChange={(e) => editarItem("notasPredefinidas", n.id, e.target.value)}
                      className={`flex-1 bg-transparent text-xs outline-none ${
                        n.activo ? "text-[var(--ts-text-primary)]" : "text-[var(--ts-text-muted)] line-through opacity-60"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => eliminarItem("notasPredefinidas", n.id)}
                      className="text-[var(--ts-text-muted)] hover:text-red-500 p-1 transition-colors"
                      title="Eliminar nota"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nuevoTextoNota}
                    onChange={(e) => setNuevoTextoNota(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), agregarItem("notasPredefinidas", nuevoTextoNota))}
                    placeholder="Añadir nota predeterminada (ej: Tiempo de entrega 48 horas)..."
                    className="flex-1 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--ts-red)]"
                  />
                  <button
                    type="button"
                    onClick={() => agregarItem("notasPredefinidas", nuevoTextoNota)}
                    disabled={!nuevoTextoNota.trim()}
                    className="px-3 py-1.5 rounded-lg bg-[var(--ts-surface-2)] hover:bg-[var(--ts-border)] border border-[var(--ts-border)] text-xs font-bold flex items-center gap-1 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" /> Añadir
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 4. Condiciones & Garantías */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--ts-border)]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--ts-text-primary)] uppercase tracking-wide flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Condiciones & Garantías
              </span>
              <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={opciones.mostrarCondiciones}
                  onChange={(e) => onChange({ ...opciones, mostrarCondiciones: e.target.checked })}
                  className="accent-[var(--ts-red)] w-3.5 h-3.5"
                />
                <span className="text-[var(--ts-text-muted)]">Mostrar bloque</span>
              </label>
            </div>

            {opciones.mostrarCondiciones && (
              <div className="space-y-2">
                {opciones.condiciones.map((c) => (
                  <div key={c.id} className="flex items-center gap-2 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-lg px-2.5 py-1.5">
                    <input
                      type="checkbox"
                      checked={c.activo}
                      onChange={() => toggleItem("condiciones", c.id)}
                      className="accent-[var(--ts-red)] w-4 h-4 shrink-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={c.texto}
                      onChange={(e) => editarItem("condiciones", c.id, e.target.value)}
                      className={`flex-1 bg-transparent text-xs outline-none ${
                        c.activo ? "text-[var(--ts-text-primary)]" : "text-[var(--ts-text-muted)] line-through opacity-60"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => eliminarItem("condiciones", c.id)}
                      className="text-[var(--ts-text-muted)] hover:text-red-500 p-1 transition-colors"
                      title="Eliminar condición"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nuevoTextoCondicion}
                    onChange={(e) => setNuevoTextoCondicion(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), agregarItem("condiciones", nuevoTextoCondicion))}
                    placeholder="Añadir nueva condición o garantía..."
                    className="flex-1 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--ts-red)]"
                  />
                  <button
                    type="button"
                    onClick={() => agregarItem("condiciones", nuevoTextoCondicion)}
                    disabled={!nuevoTextoCondicion.trim()}
                    className="px-3 py-1.5 rounded-lg bg-[var(--ts-surface-2)] hover:bg-[var(--ts-border)] border border-[var(--ts-border)] text-xs font-bold flex items-center gap-1 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" /> Añadir
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
