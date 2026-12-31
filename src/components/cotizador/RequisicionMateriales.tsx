// ─────────────────────────────────────────────────────────────────────────────
// src/components/cotizador/RequisicionMateriales.tsx
// Control de salida y retorno de materiales para órdenes de trabajo — Sprint 8
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Package, Plus, Trash2, X, CheckCircle2, Loader2, Search,
  ArrowRight, ArrowLeft, BarChart3, AlertTriangle, Boxes
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useUsuario } from "@/hooks/useUsuario";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface RequisicionDraft {
  id: string;
  producto_id: string | null;
  nombre_producto: string;
  codigo_sku: string | null;
  unidad: string;
  cantidad_salida: number;
  notas: string | null;
}

export async function insertarRequisicionesPendientes(
  client: SupabaseClient,
  ordenId: string,
  items: Array<{
    producto_id: string | null;
    nombre_producto: string;
    codigo_sku?: string | null;
    unidad?: string | null;
    cantidad_salida: number;
    notas?: string | null;
  }>,
  usuarioId?: string | null
): Promise<{ data: Requisicion[] | null; error: { message: string } | null }> {
  if (!items || items.length === 0) return { data: [], error: null };

  const esMock = !usuarioId || usuarioId === "00000000-0000-0000-0000-000000000000";
  const filasConUsuario = items.map((m) => ({
    orden_id: ordenId,
    producto_id: m.producto_id || null,
    nombre_producto: m.nombre_producto,
    codigo_sku: m.codigo_sku || null,
    unidad: m.unidad || "und",
    cantidad_salida: m.cantidad_salida,
    cantidad_retorno: 0,
    notas: m.notas || null,
    estado: "pendiente",
    creado_por: esMock ? null : usuarioId,
  }));

  const { data, error } = await client
    .from("requisicion_materiales")
    .insert(filasConUsuario)
    .select();

  // Fallback si la tabla no tuviera columna creado_por en algún entorno
  if (error && /creado_por/i.test(error.message || "")) {
    const filasSinUsuario = filasConUsuario.map(({ creado_por: _omit, ...rest }) => rest);
    const retry = await client
      .from("requisicion_materiales")
      .insert(filasSinUsuario)
      .select();
    return {
      data: (retry.data as Requisicion[] | null) ?? null,
      error: retry.error ? { message: retry.error.message } : null,
    };
  }

  return {
    data: (data as Requisicion[] | null) ?? null,
    error: error ? { message: error.message } : null,
  };
}

export async function despacharRequisicion(
  client: SupabaseClient,
  item: { id: string; producto_id: string | null; cantidad_salida: number; estado: string },
  usuarioId?: string | null
): Promise<boolean> {
  if (item.estado !== "pendiente") return false;
  const esMock = !usuarioId || usuarioId === "00000000-0000-0000-0000-000000000000";

  const { data: updated, error } = await client
    .from("requisicion_materiales")
    .update({
      estado: "despachado",
      aprobado_por: esMock ? null : usuarioId,
      fecha_despacho: new Date().toISOString(),
    })
    .eq("id", item.id)
    .eq("estado", "pendiente")
    .select("id")
    .maybeSingle();

  if (error || !updated) return false;

  if (item.producto_id && item.cantidad_salida > 0) {
    const { data: prod } = await client
      .from("productos")
      .select("stock")
      .eq("id", item.producto_id)
      .single();

    if (prod) {
      await client
        .from("productos")
        .update({ stock: Math.max(0, Number(prod.stock || 0) - item.cantidad_salida) })
        .eq("id", item.producto_id);
    }
  }
  return true;
}

export async function retornarRequisicion(
  client: SupabaseClient,
  item: { id: string; producto_id: string | null; cantidad_salida: number; estado: string },
  cantRetornoRaw: number
): Promise<boolean> {
  if (item.estado !== "despachado") return false;
  const cantRetorno = Math.max(0, Math.min(item.cantidad_salida, Math.floor(cantRetornoRaw || 0)));
  const nuevoEstado = cantRetorno >= item.cantidad_salida ? "retornado" : "consumido";

  const { data: updated, error } = await client
    .from("requisicion_materiales")
    .update({
      cantidad_retorno: cantRetorno,
      estado: nuevoEstado,
      fecha_retorno: new Date().toISOString(),
    })
    .eq("id", item.id)
    .eq("estado", "despachado")
    .select("id")
    .maybeSingle();

  if (error || !updated) return false;

  if (item.producto_id && cantRetorno > 0) {
    const { data: prod } = await client
      .from("productos")
      .select("stock")
      .eq("id", item.producto_id)
      .single();

    if (prod) {
      await client
        .from("productos")
        .update({ stock: Number(prod.stock || 0) + cantRetorno })
        .eq("id", item.producto_id);
    }
  }
  return true;
}

interface Requisicion {
  id: string;
  producto_id: string | null;
  nombre_producto: string;
  codigo_sku: string | null;
  unidad: string;
  cantidad_salida: number;
  cantidad_retorno: number;
  cantidad_usada: number;
  estado: "pendiente" | "despachado" | "retornado" | "consumido";
  notas: string | null;
  aprobado_por: string | null;
  fecha_despacho: string | null;
}

interface Producto {
  id: string;
  nombre: string;
  codigo_sku: string;
  stock: number;
  unidad?: string;
}

interface OrdenResumen {
  id: string;
  numero: string;
  tipo_servicio: string;
}

const ESTADO_COLORES = {
  pendiente:  { label: "Pendiente",  color: "text-yellow-600", bg: "bg-yellow-100 dark:bg-yellow-900/20" },
  despachado: { label: "Despachado", color: "text-blue-600",   bg: "bg-blue-100 dark:bg-blue-900/20" },
  retornado:  { label: "Retornado",  color: "text-green-600",  bg: "bg-green-100 dark:bg-green-900/20" },
  consumido:  { label: "Consumido",  color: "text-gray-600",   bg: "bg-gray-100 dark:bg-gray-800" },
};

export default function RequisicionMateriales({
  orden,
  onClose,
  onBack,
  embedded = false,
  draftItems,
  onDraftChange,
  onSkip,
}: {
  orden: OrdenResumen;
  onClose: () => void;
  onBack?: () => void;
  embedded?: boolean;
  draftItems?: RequisicionDraft[];
  onDraftChange?: (items: RequisicionDraft[]) => void;
  onSkip?: () => void;
}) {
  const { usuario } = useUsuario();
  const [items, setItems] = useState<Requisicion[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(!embedded);
  const [saving, setSaving] = useState(false);
  const [queryProd, setQueryProd] = useState("");
  const [panelProductos, setPanelProductos] = useState(false);

  // Form nuevo item
  const [nuevoItem, setNuevoItem] = useState({
    producto_id: "",
    nombre_producto: "",
    codigo_sku: "",
    unidad: "und",
    cantidad_salida: 1,
    notas: "",
  });

  const cargar = useCallback(async () => {
    if (embedded) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from("requisicion_materiales")
      .select("*")
      .eq("orden_id", orden.id)
      .order("created_at");
    if (data) setItems(data as Requisicion[]);
    setLoading(false);
  }, [orden.id, embedded]);

  useEffect(() => {
    cargar();
    // Cargar catálogo de productos
    supabase
      .from("productos")
      .select("id, nombre, codigo_sku, stock")
      .order("nombre")
      .limit(500)
      .then(({ data }) => { if (data) setProductos(data as Producto[]); });
  }, [cargar]);

  const productosFiltrados = productos.filter(p =>
    !queryProd || p.nombre.toLowerCase().includes(queryProd.toLowerCase()) || p.codigo_sku?.toLowerCase().includes(queryProd.toLowerCase())
  );

  const seleccionarProducto = (p: Producto) => {
    setNuevoItem(prev => ({
      ...prev,
      producto_id: p.id,
      nombre_producto: p.nombre,
      codigo_sku: p.codigo_sku,
    }));
    setPanelProductos(false);
    setQueryProd("");
  };

  const listaVisible: Requisicion[] = embedded
    ? (draftItems || []).map((d) => ({
        ...d,
        cantidad_retorno: 0,
        cantidad_usada: 0,
        estado: "pendiente",
        aprobado_por: null,
        fecha_despacho: null,
      }))
    : items;

  const agregarItem = async () => {
    const nombreFinal = (nuevoItem.nombre_producto || queryProd).trim();
    if (!nombreFinal || nuevoItem.cantidad_salida < 1) return;

    if (embedded && onDraftChange) {
      const nuevo: RequisicionDraft = {
        id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        producto_id: nuevoItem.producto_id || null,
        nombre_producto: nombreFinal,
        codigo_sku: nuevoItem.codigo_sku || null,
        unidad: nuevoItem.unidad || "und",
        cantidad_salida: nuevoItem.cantidad_salida,
        notas: nuevoItem.notas || null,
      };
      onDraftChange([...(draftItems || []), nuevo]);
      setNuevoItem({ producto_id: "", nombre_producto: "", codigo_sku: "", unidad: "und", cantidad_salida: 1, notas: "" });
      setQueryProd("");
      setPanelProductos(false);
      return;
    }

    setSaving(true);
    const { data, error } = await insertarRequisicionesPendientes(
      supabase,
      orden.id,
      [
        {
          producto_id: nuevoItem.producto_id || null,
          nombre_producto: nombreFinal,
          codigo_sku: nuevoItem.codigo_sku || null,
          unidad: nuevoItem.unidad,
          cantidad_salida: nuevoItem.cantidad_salida,
          notas: nuevoItem.notas || null,
        },
      ],
      usuario?.id
    );

    if (error) {
      alert("Error al agregar material: " + error.message);
    } else if (data && data.length > 0) {
      setItems(prev => [...prev, data[0]]);
      setNuevoItem({ producto_id: "", nombre_producto: "", codigo_sku: "", unidad: "und", cantidad_salida: 1, notas: "" });
      setQueryProd("");
    }
    setSaving(false);
  };

  const recargarProductos = async () => {
    const { data } = await supabase
      .from("productos")
      .select("id, nombre, codigo_sku, stock")
      .order("nombre")
      .limit(500);
    if (data) setProductos(data as Producto[]);
  };

  const despachar = async (item: Requisicion) => {
    setSaving(true);
    await despacharRequisicion(supabase, item, usuario?.id);
    await Promise.all([cargar(), recargarProductos()]);
    setSaving(false);
  };

  const registrarRetorno = async (item: Requisicion, cantRetorno: number) => {
    setSaving(true);
    await retornarRequisicion(supabase, item, cantRetorno);
    await Promise.all([cargar(), recargarProductos()]);
    setSaving(false);
  };

  const eliminar = async (id: string) => {
    if (embedded && onDraftChange) {
      onDraftChange((draftItems || []).filter((i) => i.id !== id));
      return;
    }
    await supabase.from("requisicion_materiales").delete().eq("id", id);
    setItems(prev => prev.filter(i => i.id !== id));
  };

  const totalUsado = listaVisible.reduce((sum, i) => sum + (i.cantidad_usada || 0), 0);
  const totalSalida = listaVisible.reduce((sum, i) => sum + i.cantidad_salida, 0);

  const cuerpoListaYForm = (
    <>
      {/* Stats */}
      {!embedded && (
        <div className="grid grid-cols-3 gap-3 p-4 border-b ts-border">
          <div className="ts-surface rounded-xl p-3 border ts-border text-center">
            <p className="text-lg font-black ts-text">{listaVisible.length}</p>
            <p className="text-xs ts-text-muted">Items</p>
          </div>
          <div className="ts-surface rounded-xl p-3 border ts-border text-center">
            <p className="text-lg font-black text-blue-600">{totalSalida}</p>
            <p className="text-xs ts-text-muted">Unidades Salida</p>
          </div>
          <div className="ts-surface rounded-xl p-3 border ts-border text-center">
            <p className="text-lg font-black text-green-600">{totalSalida - totalUsado}</p>
            <p className="text-xs ts-text-muted">Retornadas</p>
          </div>
        </div>
      )}

      {/* Agregar nuevo item */}
      <div className="p-3 sm:p-4 border-b ts-border space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold ts-text-muted uppercase">Buscar y Agregar Material</p>
          {embedded && (
            <span className="text-[11px] ts-text-muted">Queda pendiente hasta despacho de tienda</span>
          )}
        </div>

        {/* Selector de producto del catálogo */}
        <div className="relative">
          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ts-text-muted" />
              <input
                type="text"
                value={nuevoItem.nombre_producto || queryProd}
                onChange={e => {
                  if (nuevoItem.nombre_producto) setNuevoItem(prev => ({ ...prev, nombre_producto: e.target.value, producto_id: "" }));
                  else setQueryProd(e.target.value);
                  setPanelProductos(true);
                }}
                onFocus={() => setPanelProductos(true)}
                placeholder="Buscar producto o escribir nombre..."
                className="w-full text-base sm:text-xs min-h-[44px] sm:min-h-0 pl-9 pr-3 py-2 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text focus:outline-none focus:ring-1 focus:ring-[var(--ts-red)]"
              />
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              <input
                type="number"
                min={1}
                value={nuevoItem.cantidad_salida}
                onChange={e => setNuevoItem(prev => ({ ...prev, cantidad_salida: Math.max(1, parseInt(e.target.value) || 1) }))}
                className="w-20 text-base sm:text-xs min-h-[44px] sm:min-h-0 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-2.5 py-2 focus:outline-none"
                placeholder="Cant"
              />
              <input
                type="text"
                value={nuevoItem.unidad}
                onChange={e => setNuevoItem(prev => ({ ...prev, unidad: e.target.value }))}
                className="w-20 text-base sm:text-xs min-h-[44px] sm:min-h-0 rounded-lg border ts-border bg-[var(--ts-surface-2)] ts-text px-2.5 py-2 focus:outline-none"
                placeholder="Und"
              />
              <button
                type="button"
                onClick={agregarItem}
                disabled={saving || !(nuevoItem.nombre_producto || queryProd).trim()}
                className="min-h-[44px] sm:min-h-0 flex items-center justify-center gap-1 text-xs px-4 py-2 rounded-lg bg-[var(--ts-red)] text-white hover:bg-red-700 disabled:opacity-40 transition-colors font-bold flex-1 sm:flex-none"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>Agregar</span>
              </button>
            </div>
          </div>

          {/* Dropdown productos */}
          {panelProductos && (queryProd || !nuevoItem.nombre_producto) && (
            <div className="mt-1.5 bg-[var(--ts-surface)] border ts-border rounded-xl shadow-xl max-h-48 overflow-y-auto z-20">
              {productosFiltrados.slice(0, 20).map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => seleccionarProducto(p)}
                  className="w-full text-left px-3 py-2.5 hover:bg-[var(--ts-surface-2)] transition-colors border-b last:border-b-0 ts-border"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium ts-text truncate">{p.nombre}</p>
                      {p.codigo_sku && <p className="text-[11px] ts-text-muted font-mono">{p.codigo_sku}</p>}
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 font-bold ${
                      p.stock > 5 ? "bg-green-100 dark:bg-green-900/20 text-green-600"
                      : p.stock > 0 ? "bg-yellow-100 dark:bg-yellow-900/20 text-yellow-600"
                      : "bg-red-100 dark:bg-red-900/20 text-red-600"
                    }`}>
                      Stock: {p.stock}
                    </span>
                  </div>
                </button>
              ))}
              {productosFiltrados.length === 0 && (
                <p className="text-xs ts-text-muted p-3 text-center">Escribe el nombre del material para agregarlo manual</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Lista */}
      <div className={`flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 ${embedded ? "max-h-[260px]" : ""}`}>
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin ts-text-muted" /></div>
        ) : listaVisible.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 ts-text-muted">
            <Package className="w-9 h-9 mb-2 opacity-30" />
            <p className="text-xs">Sin materiales agregados todavía</p>
          </div>
        ) : (
          listaVisible.map(item => {
            const estadoCfg = ESTADO_COLORES[item.estado];
            return (
              <div key={item.id} className="border ts-border rounded-xl p-3">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <p className="text-xs font-bold ts-text">{item.nombre_producto}</p>
                      {item.codigo_sku && (
                        <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--ts-surface-2)] ts-text-muted font-mono">{item.codigo_sku}</span>
                      )}
                      <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${estadoCfg.bg} ${estadoCfg.color}`}>
                        {estadoCfg.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 text-xs ts-text-muted">
                      <span className="flex items-center gap-1">
                        <ArrowRight className="w-3 h-3 text-blue-500" />
                        Salida: <strong className="ts-text">{item.cantidad_salida} {item.unidad}</strong>
                      </span>
                      {!embedded && item.estado !== "pendiente" && (
                        <span className="flex items-center gap-1">
                          <ArrowLeft className="w-3 h-3 text-green-500" />
                          Retorno: <strong className="ts-text">{item.cantidad_retorno} {item.unidad}</strong>
                        </span>
                      )}
                      {!embedded && item.estado !== "pendiente" && (
                        <span>Usado: <strong className="text-orange-600">{item.cantidad_usada} {item.unidad}</strong></span>
                      )}
                    </div>

                    {item.notas && <p className="text-xs ts-text-muted italic mt-1">{item.notas}</p>}
                  </div>

                  {/* Acciones según estado */}
                  <div className="flex gap-1.5 shrink-0">
                    {!embedded && item.estado === "pendiente" && (
                      <button
                        type="button"
                        onClick={() => despachar(item)}
                        disabled={saving}
                        className="flex items-center gap-1 text-xs px-2 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                      >
                        <ArrowRight className="w-3 h-3" /> Despachar
                      </button>
                    )}
                    {!embedded && item.estado === "despachado" && (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={item.cantidad_salida}
                          defaultValue={0}
                          id={`retorno-${item.id}`}
                          className="w-14 text-xs rounded border ts-border bg-[var(--ts-surface-2)] ts-text px-2 py-1 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const input = document.getElementById(`retorno-${item.id}`) as HTMLInputElement;
                            registrarRetorno(item, parseInt(input.value) || 0);
                          }}
                          className="text-xs px-2 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-700 transition-colors"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                    {item.estado === "pendiente" && (
                      <button
                        type="button"
                        onClick={() => eliminar(item.id)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center p-1.5 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/20 text-red-500 transition-colors"
                        title="Quitar renglón"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );

  if (embedded) {
    return (
      <div className="rounded-xl border ts-border ts-surface overflow-hidden flex flex-col">
        {cuerpoListaYForm}
        {onSkip && (
          <div className="p-3 border-t ts-border bg-[var(--ts-surface-2)] flex justify-end">
            <button
              type="button"
              onClick={() => {
                onDraftChange?.([]);
                onSkip();
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border ts-border text-xs font-bold ts-text-muted hover:ts-text hover:bg-[var(--ts-surface)] transition-colors"
            >
              Omitir por ahora (cargar material después)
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
      <div className="ts-surface rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl border ts-border">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b ts-border">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-1.5 -ml-1 rounded-xl hover:bg-[var(--ts-surface-2)] ts-text-muted hover:ts-text transition-colors"
                title="Volver a la orden"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h2 className="text-base font-black ts-text flex items-center gap-2">
                <Boxes className="w-4 h-4 text-[var(--ts-red)]" /> Requisición de Materiales
              </h2>
              <p className="text-xs ts-text-muted">{orden.numero} — {orden.tipo_servicio}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-[var(--ts-surface-2)] ts-text-muted" title="Cerrar">
            <X className="w-5 h-5" />
          </button>
        </div>

        {cuerpoListaYForm}
      </div>
    </div>
  );
}
