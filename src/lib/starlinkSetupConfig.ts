import type { StarlinkSetupInfo } from "./types";

/**
 * Tarifas base sugeridas para Puesta en Marcha y Adicionales de Red Starlink.
 * Actualiza estos valores cuando el equipo defina los precios oficiales.
 * Mientras un valor sea 0, el Onboarding lo mostrará como "Adicional (por confirmar)"
 * para evitar mostrar "$0" al cliente, y el Cockpit permitirá editarlo manualmente.
 */
export const STARLINK_SOPORTE_WHATSAPP = "584124013960"; // Oskaryna Campoy (+58 412-4013960) - Soporte Starlink

export const STARLINK_SETUP_TARIFAS = {
  instalacionFisica: 0, // Montaje estándar en techo/pared + fijación
  activacionCuenta: 0, // Alta de cuenta Starlink + configuración Wi-Fi principal
  reconfiguracionEquipo: 0, // Por cada repetidor, router o AP existente integrado
  cableUtpPorMetro: 0, // Por cada metro de cable UTP tendido e instalado
  mastilSoporte: 0, // Mástil, tubo o soporte especial
};

export const TIPOS_EQUIPOS_RED = [
  "Repetidor / Extensor Wi-Fi",
  "Router adicional",
  "Sistema Mesh / Puntos de Acceso",
] as const;

export function formatTarifaPublica(valor: number, sufijo = ""): string {
  if (!valor || valor <= 0) return "Tarifa adicional";
  return `$${valor.toFixed(2).replace(/\.00$/, "")}${sufijo}`;
}

export function extractSetupFromNotas(rawNotas?: string | null): {
  setup?: StarlinkSetupInfo;
  notasLimpias: string;
} {
  if (!rawNotas) return { notasLimpias: "" };
  let setup: StarlinkSetupInfo | undefined;
  const match = rawNotas.match(/<!--SETUP_DATA:([\s\S]*?)-->/i);
  if (match && match[1]) {
    try {
      setup = JSON.parse(match[1]);
    } catch {
      // Ignorar si está corrupto
    }
  }
  const notasLimpias = rawNotas.replace(/<!--SETUP_DATA:[\s\S]*?-->/gi, "").trim();
  return { setup, notasLimpias };
}

export function packSetupInNotas(setup?: StarlinkSetupInfo, humanNotes?: string): string {
  const cleanHuman = (humanNotes || "").replace(/<!--SETUP_DATA:[\s\S]*?-->/gi, "").trim();
  if (!setup) return cleanHuman;
  const json = JSON.stringify(setup);
  return cleanHuman ? `${cleanHuman}\n\n<!--SETUP_DATA:${json}-->` : `<!--SETUP_DATA:${json}-->`;
}

export function crearSetupPorDefecto(
  tipo: "instalacion_y_activacion" | "solo_activacion" = "instalacion_y_activacion"
): StarlinkSetupInfo {
  const incluyeInst = tipo === "instalacion_y_activacion";
  return {
    tipo_puesta_en_marcha: tipo,
    incluir_instalacion: incluyeInst,
    costo_instalacion: incluyeInst ? STARLINK_SETUP_TARIFAS.instalacionFisica : 0,
    incluir_activacion: true,
    costo_activacion: STARLINK_SETUP_TARIFAS.activacionCuenta,
    requiere_equipos_red: false,
    cantidad_equipos_red: 0,
    tipos_equipos_red: [],
    precio_unitario_equipo_red: STARLINK_SETUP_TARIFAS.reconfiguracionEquipo,
    requiere_cableado_utp: false,
    metros_utp: 0,
    precio_metro_utp: STARLINK_SETUP_TARIFAS.cableUtpPorMetro,
    requiere_router_nuevo: false,
    requiere_mastil_especial: false,
    otros_adicionales: [],
    setup_facturado: false,
  };
}

export function calcularTotalSetup(setup?: StarlinkSetupInfo): number {
  if (!setup) return 0;
  let total = 0;

  if (setup.incluir_instalacion) {
    total += Number(setup.costo_instalacion || 0);
  }
  if (setup.incluir_activacion) {
    total += Number(setup.costo_activacion || 0);
  }
  if (setup.requiere_equipos_red && Number(setup.cantidad_equipos_red || 0) > 0) {
    total += Number(setup.cantidad_equipos_red) * Number(setup.precio_unitario_equipo_red || 0);
  }
  if (setup.requiere_cableado_utp && Number(setup.metros_utp || 0) > 0) {
    total += Number(setup.metros_utp) * Number(setup.precio_metro_utp || 0);
  }
  if (Array.isArray(setup.otros_adicionales)) {
    for (const item of setup.otros_adicionales) {
      total += Number(item.cantidad || 0) * Number(item.precio_unitario || 0);
    }
  }

  return Math.round(total * 100) / 100;
}

export interface LineaFacturaSetup {
  concepto: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

export function generarLineasSetup(setup?: StarlinkSetupInfo): LineaFacturaSetup[] {
  if (!setup) return [];
  const lineas: LineaFacturaSetup[] = [];

  if (setup.incluir_instalacion) {
    const p = Number(setup.costo_instalacion || 0);
    lineas.push({
      concepto: "Instalación Física de Antena Starlink (Montaje y fijación estándar)",
      cantidad: 1,
      precio_unitario: p,
      subtotal: p,
    });
  }

  if (setup.incluir_activacion) {
    const p = Number(setup.costo_activacion || 0);
    lineas.push({
      concepto: "Activación de Cuenta Starlink y Configuración Wi-Fi Principal",
      cantidad: 1,
      precio_unitario: p,
      subtotal: p,
    });
  }

  const cantEquipos = Number(setup.cantidad_equipos_red || 0);
  if (setup.requiere_equipos_red && cantEquipos > 0) {
    const p = Number(setup.precio_unitario_equipo_red || 0);
    const tipos = setup.tipos_equipos_red?.length ? ` (${setup.tipos_equipos_red.join(", ")})` : "";
    lineas.push({
      concepto: `Reconfiguración e Integración de Equipos de Red${tipos}`,
      cantidad: cantEquipos,
      precio_unitario: p,
      subtotal: Math.round(cantEquipos * p * 100) / 100,
    });
  }

  const metros = Number(setup.metros_utp || 0);
  if (setup.requiere_cableado_utp && metros > 0) {
    const p = Number(setup.precio_metro_utp || 0);
    lineas.push({
      concepto: `Tendido y Conectorización de Cableado UTP (${metros} mts)`,
      cantidad: metros,
      precio_unitario: p,
      subtotal: Math.round(metros * p * 100) / 100,
    });
  }

  if (Array.isArray(setup.otros_adicionales)) {
    for (const item of setup.otros_adicionales) {
      if (!item.concepto.trim()) continue;
      const cant = Number(item.cantidad || 1);
      const p = Number(item.precio_unitario || 0);
      lineas.push({
        concepto: item.concepto.trim(),
        cantidad: cant,
        precio_unitario: p,
        subtotal: Math.round(cant * p * 100) / 100,
      });
    }
  }

  return lineas;
}
