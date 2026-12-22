// ─────────────────────────────────────────────────────────────
// lib/precios.ts — Motor Único de Precios y Márgenes (Markup)
// ─────────────────────────────────────────────────────────────
import { supabase } from "@/lib/supabase/client";

export interface ConfigPrecios {
  markupDivisas: number;     // % sobre costo (ej. 45 -> Costo * 1.45)
  markupBcv: number;         // % sobre costo (ej. 60 -> Costo * 1.60)
  descuentoTecnico: number;  // % descuento sobre precioVenta (ej. 15)
}

export const DEFAULT_CONFIG_PRECIOS: ConfigPrecios = {
  markupDivisas: 45,
  markupBcv: 60,
  descuentoTecnico: 15,
};

export interface ResultadoPrecios {
  precioVenta: number;
  precioBcv: number;
  precioTecnico: number;
  ganancia: number;
  /** Markup real aplicado sobre el costo (%) */
  markupRealPct: number;
  /** Markup real BCV aplicado sobre el costo (%) */
  markupRealBcvPct: number;
  /** Equivalente en margen de utilidad sobre precio de venta (solo informativo) */
  utilidadEquivPct: number;
}

/**
 * Calcula los precios de venta (Divisas, BCV y Técnico) usando Markup sobre costo.
 * - Divisas: Costo * (1 + markupDivisas / 100)
 * - BCV: Costo * (1 + markupBcv / 100), con piso mínimo de Divisas * 1.10
 * - Técnico: Divisas * (1 - descuentoTecnico / 100), con piso mínimo de Costo * 1.05
 */
export function calcularPrecios(
  costo: number,
  markupDivisas: number = DEFAULT_CONFIG_PRECIOS.markupDivisas,
  descuentoTecnico: number = DEFAULT_CONFIG_PRECIOS.descuentoTecnico,
  markupBcv: number = DEFAULT_CONFIG_PRECIOS.markupBcv
): ResultadoPrecios {
  if (!costo || costo <= 0) {
    return {
      precioVenta: 0,
      precioBcv: 0,
      precioTecnico: 0,
      ganancia: 0,
      markupRealPct: 0,
      markupRealBcvPct: 0,
      utilidadEquivPct: 0,
    };
  }

  const mDivisa = Math.max(0, markupDivisas) / 100;
  const mBcv = Math.max(0, markupBcv) / 100;

  let precioVenta = Math.round(costo * (1 + mDivisa) * 100) / 100;
  let precioBcv = Math.round(costo * (1 + mBcv) * 100) / 100;

  // Piso único BCV: nunca menor que Divisas * 1.10
  if (precioBcv < precioVenta) {
    precioBcv = Math.round(precioVenta * 1.10 * 100) / 100;
  }

  // Precio Técnico: descuento sobre precio de venta sin bajar de Costo * 1.05
  let precioTecnico = Math.round(precioVenta * (1 - Math.max(0, descuentoTecnico) / 100) * 100) / 100;
  if (precioTecnico < costo) {
    precioTecnico = Math.round(costo * 1.05 * 100) / 100;
  }

  const ganancia = Math.round((precioVenta - costo) * 100) / 100;
  const markupRealPct = Math.round(((precioVenta - costo) / costo) * 1000) / 10;
  const markupRealBcvPct = Math.round(((precioBcv - costo) / costo) * 1000) / 10;
  const utilidadEquivPct = precioVenta > 0 ? Math.round(((precioVenta - costo) / precioVenta) * 1000) / 10 : 0;

  return {
    precioVenta,
    precioBcv,
    precioTecnico,
    ganancia,
    markupRealPct,
    markupRealBcvPct,
    utilidadEquivPct,
  };
}

/**
 * Deduce el porcentaje de Markup sobre costo a partir de un precio y costo dados.
 */
export function deducirMarkup(precio: number, costo: number): number {
  if (!costo || costo <= 0 || !precio || precio <= 0) return DEFAULT_CONFIG_PRECIOS.markupDivisas;
  return Math.round(((precio - costo) / costo) * 1000) / 10;
}

/**
 * Calcula la equivalencia informativa de Markup -> Utilidad sobre venta.
 */
export function markupAUtilidad(markupPct: number): number {
  const m = Math.max(0, markupPct) / 100;
  return Math.round((m / (1 + m)) * 1000) / 10;
}

/**
 * Carga la configuración global de precios desde Supabase (`configuracion`).
 */
export async function cargarConfigPrecios(): Promise<ConfigPrecios> {
  try {
    const { data } = await supabase
      .from("configuracion")
      .select("clave, valor")
      .in("clave", ["markup_divisas", "markup_bcv", "descuento_tecnico"]);

    const cfg: ConfigPrecios = { ...DEFAULT_CONFIG_PRECIOS };
    if (data) {
      for (const row of data) {
        const val = parseFloat(String(row.valor));
        if (isNaN(val)) continue;
        if (row.clave === "markup_divisas") cfg.markupDivisas = val;
        if (row.clave === "markup_bcv") cfg.markupBcv = val;
        if (row.clave === "descuento_tecnico") cfg.descuentoTecnico = val;
      }
    }
    return cfg;
  } catch {
    return { ...DEFAULT_CONFIG_PRECIOS };
  }
}

/**
 * Guarda la configuración global de precios en Supabase (`configuracion`).
 */
export async function guardarConfigPrecios(cfg: ConfigPrecios): Promise<void> {
  const rows = [
    { clave: "markup_divisas", valor: String(cfg.markupDivisas) },
    { clave: "markup_bcv", valor: String(cfg.markupBcv) },
    { clave: "descuento_tecnico", valor: String(cfg.descuentoTecnico) },
  ];
  await supabase.from("configuracion").upsert(rows, { onConflict: "clave" });
}
