// ─────────────────────────────────────────────────────────────────────────────
// src/lib/armadorCctv.ts
// Motor puro de cálculo y coincidencia de inventario para Armador Rápido CCTV
// REGLA INVIOLABLE: NO importa precios.ts ni lee precio_costo.
// Lee únicamente los precios ya guardados en inventario:
//   - precio_venta (divisas)
//   - precio_bcv (BCV)
//   - precio_tecnico (técnico)
// ─────────────────────────────────────────────────────────────────────────────

import type { ServicioManoObra } from "./types";
import { round2, tempId } from "./utils";

export type TecnologiaCctv = "analog" | "ip";
export type TipoCamaraCctv = "Domo" | "Bala" | "PTZ";
export type ResolucionCctv = "2MP" | "4MP" | "5MP" | "4K";
export type TipoCableCctv = "coax" | "utp5e" | "utp6";
export type TipoFuenteCctv = "central" | "individual";
export type CapacidadDiscoCctv = "1TB" | "2TB" | "4TB" | "6TB";

export type CategoriaPartidaCctv =
  | "Grabador"
  | "Cámaras"
  | "Almacenamiento"
  | "Cableado"
  | "Accesorios"
  | "Mano de obra"
  | "Configuración"
  | "Adicionales";

export const ORDEN_CATEGORIAS_CCTV: CategoriaPartidaCctv[] = [
  "Grabador",
  "Cámaras",
  "Almacenamiento",
  "Cableado",
  "Accesorios",
  "Mano de obra",
  "Configuración",
  "Adicionales",
];

export type SlotAutoCctv =
  | "dvr"
  | "nvr"
  | "camara"
  | "hdd"
  | "cable"
  | "balun"
  | "dc"
  | "caja_paso"
  | "fuente_central"
  | "fuente_individual"
  | "rj45"
  | "switch_poe"
  | "rack"
  | "mano_obra_camaras"
  | "configuracion"
  | "canalizacion"
  | "mano_obra_rack";

export interface ProductoInventarioCctv {
  id: string;
  codigo_sku: string;
  nombre: string;
  marca?: string;
  categoria?: string;
  unidad?: string;
  precio_venta: number;
  precio_bcv: number;
  precio_tecnico: number;
  stock: number;
  activo?: boolean;
  foto_url?: string | null;
}

export interface PresentacionCableCctv {
  tipo: "bobina" | "metro";
  metrosPorUnidad: number;
  etiquetaUnidad: string;
}

export interface ConfigArmadorCctv {
  tech: TecnologiaCctv;
  cantidadCamaras: number;
  tipoCamara: TipoCamaraCctv;
  resolucion: ResolucionCctv;
  metrosPorCamara: number;
  tipoCable: TipoCableCctv;
  tipoFuente: TipoFuenteCctv;
  capacidadDisco: CapacidadDiscoCctv;
  cantidadDiscos: number;
  metrosCanalizacion: number;
  incluirRack: boolean;
  incluirManoObra: boolean;
}

export interface PartidaArmadorCctv {
  id: string;
  auto: boolean;
  slot?: SlotAutoCctv;
  categoria: CategoriaPartidaCctv;
  tipo_item: "producto" | "servicio";
  item_id?: string;
  sku?: string;
  marca?: string;
  unidad?: string;
  foto_url?: string | null;
  stock?: number | null;
  sin_stock?: boolean;
  sin_producto_vinculado?: boolean;
  precio_en_cero?: boolean;
  sugerencia_busqueda?: string;
  nota_auto?: string;
  descripcion: string;
  cantidad: number;
  precio_divisas: number;
  precio_bcv: number;
  precio_tecnico: number;
}

export interface TotalesArmadorCctv {
  subtotalDivisasExacto: number;
  totalDivisasRedondeado: number;
  ajusteRedondeoDivisas: number;
  totalBcvUsd: number;
  totalBcvBs: number;
  totalTecnico: number;
  cantidadSinStock: number;
  cantidadSinProducto: number;
  cantidadSinPrecioBcv: number;
  cantidadPrecioCero: number;
}

export const CONFIG_ARMADOR_DEFAULT: ConfigArmadorCctv = {
  tech: "analog",
  cantidadCamaras: 4,
  tipoCamara: "Domo",
  resolucion: "2MP",
  metrosPorCamara: 25,
  tipoCable: "coax",
  tipoFuente: "central",
  capacidadDisco: "1TB",
  cantidadDiscos: 1,
  metrosCanalizacion: 0,
  incluirRack: false,
  incluirManoObra: true,
};

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function esUuidValido(val?: string | null): boolean {
  return Boolean(val && UUID_REGEX.test(val));
}

function norm(texto?: string | null): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function numSeguro(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Normaliza un registro crudo de `productos` sin leer ni exponer `precio_costo`.
 */
export function normalizarProductoInventario(raw: Record<string, any>): ProductoInventarioCctv {
  const esp =
    raw.especificaciones_json && typeof raw.especificaciones_json === "object"
      ? (raw.especificaciones_json as Record<string, unknown>)
      : null;

  const foto =
    (typeof raw.imagen_url === "string" && raw.imagen_url.trim()) ||
    (typeof raw.foto_url === "string" && raw.foto_url.trim()) ||
    (typeof esp?.imagen_url === "string" && esp.imagen_url.trim()) ||
    (typeof esp?.foto_url === "string" && esp.foto_url.trim()) ||
    null;

  const unidadRaw =
    (typeof raw.unidad === "string" && raw.unidad.trim()) ||
    (typeof esp?.unidad === "string" && esp.unidad.trim()) ||
    undefined;

  return {
    id: String(raw.id ?? ""),
    codigo_sku: String(raw.codigo_sku ?? ""),
    nombre: String(raw.nombre ?? ""),
    marca: raw.marca ? String(raw.marca) : undefined,
    categoria: raw.categoria ? String(raw.categoria) : undefined,
    unidad: unidadRaw,
    precio_venta: round2(Math.max(0, numSeguro(raw.precio_venta))),
    precio_bcv: round2(Math.max(0, numSeguro(raw.precio_bcv))),
    precio_tecnico: round2(Math.max(0, numSeguro(raw.precio_tecnico))),
    stock: numSeguro(raw.stock),
    activo: raw.activo !== false,
    foto_url: foto,
  };
}

export function canalesGrabador(cantidadCamaras: number): number {
  const n = Math.max(1, Math.round(cantidadCamaras || 1));
  return [4, 8, 16, 32].find((s) => s >= n) ?? 32;
}

export function puertosSwitchPoe(cantidadCamaras: number): number {
  const n = Math.max(1, Math.round(cantidadCamaras || 1));
  return [4, 8, 16, 24].find((p) => p >= n) ?? 24;
}

function tieneAlguno(texto: string, terminos: string[]): boolean {
  return terminos.some((term) => texto.includes(term));
}

function extraerCanalesGrabador(tProd: string): number | null {
  const directo = tProd.match(/\b(0?4|0?8|16|32)\s*(?:-?\s*ch|canales?)\b/);
  if (directo) {
    return parseInt(directo[1], 10);
  }

  const porModelo = tProd.match(
    /(?:ds-7[1267]|nvr-?[1246]|xvr-?[1245]|dvr-?)(04|08|16|32)(?![0-9])/
  );
  if (porModelo) {
    return parseInt(porModelo[1], 10);
  }

  const nvrSerie = tProd.match(/\bnvr-?[1246](04|08|16|32)\b/);
  if (nvrSerie) {
    return parseInt(nvrSerie[1], 10);
  }

  const guion = tProd.match(/-(04|08|16|32)[a-z]/);
  if (guion) {
    return parseInt(guion[1], 10);
  }

  return null;
}

function mapearTotalPuertosAUtil(num: number): number {
  if (num === 5 || num === 6) return 4;
  if (num === 9 || num === 10) return 8;
  if (num === 18) return 16;
  if (num === 26) return 24;
  return num;
}

function extraerPuertosPoe(tProd: string): number | null {
  // Prioridad 1: patrón explícito "8 poe", "8 puertos poe", "8p poe"
  const poeExplicito = tProd.match(/\b(4|5|8|16|24)\s*(?:p|puertos?|pts?)?\s*poe\b/);
  if (poeExplicito) {
    return mapearTotalPuertosAUtil(parseInt(poeExplicito[1], 10));
  }

  // Prioridad 2: patrón uplink "8+2", "4+1", "16+2", "24+2"
  const uplink = tProd.match(/\b(4|8|16|24)\s*\+\s*\d+\b/);
  if (uplink) {
    return parseInt(uplink[1], 10);
  }

  // Prioridad 3: modelos conocidos de switches PoE (Hikvision, Reyee/Ruijie, Dahua, TP-Link)
  if (/ds-3e\d{2}(?:05|06)p|\bes20[56]\b|pfs300[56]|tl-sf100[56]p|tl-sg100[56]p/.test(tProd)) {
    return 4;
  }
  if (/ds-3e\d{2}(?:09|10)p|\bes209\b|\bes210\b|pfs30(?:09|10)|tl-sf100[89]p|tl-sg100[89]p|tl-sf1010p/.test(tProd)) {
    return 8;
  }
  if (/ds-3e\d{2}(?:16|18)p|\bes21[68]\b|pfs30(?:16|18)|tl-sg101[68]p|tl-sl1218mp/.test(tProd)) {
    return 16;
  }
  if (/ds-3e\d{2}(?:24|26)p|\bes22[46]\b|pfs30(?:24|26)|tl-sg102[46]p|tl-sl1226p/.test(tProd)) {
    return 24;
  }

  // Prioridad 4: puertos generales "10 puertos", "8p", "16p", "24 ports"
  const general = tProd.match(/\b(4|5|6|8|9|10|16|18|24|26)\s*(?:p|pt|pts|port|ports|puertos?|bocas?)\b/);
  if (general) {
    return mapearTotalPuertosAUtil(parseInt(general[1], 10));
  }

  return null;
}

function extraerCapacidadTb(tProd: string): number | null {
  const m = tProd.match(/\b(1|2|3|4|6|8|10|12)\s*(?:tb|t\b)/);
  if (m) return parseInt(m[1], 10);
  const wd = tProd.match(/\bwd(10|20|30|40|60|80)/);
  if (wd) return Math.round(parseInt(wd[1], 10) / 10);
  const st = tProd.match(/\bst(1000|2000|3000|4000|6000|8000)/);
  if (st) return Math.round(parseInt(st[1], 10) / 1000);
  return null;
}

/**
 * Detecta si un producto de cable se vende por bobina/caja/rollo (ej. 305 m) o por metro.
 */
export function detectarPresentacionCable(producto: ProductoInventarioCctv): PresentacionCableCctv {
  const tUnidad = norm(producto.unidad);
  const t = norm(`${producto.nombre} ${producto.codigo_sku} ${producto.unidad ?? ""}`);

  const matchMetros = t.match(/\b(305|300|200|150|100|500|1000)\s*(?:m|mt|mts|metros?)\b/);
  const es1000ft = /\b1000\s*(?:ft|pies)\b/.test(t);
  const unidadEsBobina = /\b(bobina|caja|rollo|carrete|box|reel|drum)\b/.test(tUnidad);
  const textoEsBobina = /\b(bobina|caja|carrete|rollo|box|reel|drum|305m|305\s*m|305)\b/.test(t);

  if (unidadEsBobina || textoEsBobina || es1000ft || matchMetros) {
    const metros = es1000ft
      ? 305
      : matchMetros
      ? parseInt(matchMetros[1], 10)
      : 305;
    let tipoEtiqueta = "bobina";
    if (t.includes("caja") || t.includes("box")) tipoEtiqueta = "caja";
    else if (t.includes("rollo")) tipoEtiqueta = "rollo";
    else if (t.includes("carrete")) tipoEtiqueta = "carrete";
    return {
      tipo: "bobina",
      metrosPorUnidad: metros,
      etiquetaUnidad: `${tipoEtiqueta} (${metros} m)`,
    };
  }

  const unidadEsMetro = /^(m|mt|mts|metro|metros)$/.test(tUnidad.trim());
  const textoEsMetro =
    /(por metro|x metro|\/m\b|\/mt\b|\/mts\b|\(m\)|\(mt\)|\(mts\)|al corte|fraccionado|\bmetro\b|\bmetros\b)/.test(
      t
    );

  if (unidadEsMetro || textoEsMetro) {
    return {
      tipo: "metro",
      metrosPorUnidad: 1,
      etiquetaUnidad: "metro",
    };
  }

  // Respaldo de seguridad si la descripción es ambigua y no trae unidad:
  // En Venezuela un cable ≥ $15 siempre es bobina/caja completa, nunca 1 solo metro.
  if (numSeguro(producto.precio_venta) >= 15) {
    return {
      tipo: "bobina",
      metrosPorUnidad: 305,
      etiquetaUnidad: "bobina (305 m)",
    };
  }

  return {
    tipo: "metro",
    metrosPorUnidad: 1,
    etiquetaUnidad: "metro",
  };
}

export function esProductoCableCctv(producto: ProductoInventarioCctv): boolean {
  const tProd = norm(`${producto.nombre} ${producto.codigo_sku}`);
  if (
    tieneAlguno(tProd, [
      "fibra",
      "drop",
      "patch cord",
      "patchcord",
      "hdmi",
      "canaleta",
      "tuberia",
      "keystone",
      "faceplate",
      "tester",
      "ponchadora",
      "crimpeadora",
      "conector",
      "rj45",
      "splitter",
      "balun",
      "balum",
    ])
  ) {
    return false;
  }
  return tieneAlguno(tProd, ["utp", "rg59", "rg-59", "rg 59", "rg6", "rg-6", "coax", "siames", "cat5", "cat-5", "cat 5", "cat6", "cat-6", "cat 6"]);
}

export function calcularCableParaProducto(
  producto: ProductoInventarioCctv,
  metrosTotales: number
): { cantidad: number; unidad: string; notaAuto: string } {
  const metros = Math.max(1, Math.round(metrosTotales || 1));
  const pres = detectarPresentacionCable(producto);
  if (pres.tipo === "bobina") {
    const qty = Math.max(1, Math.ceil(metros / pres.metrosPorUnidad));
    return {
      cantidad: qty,
      unidad: pres.etiquetaUnidad,
      notaAuto: `${metros} m requeridos → ${qty} ${pres.etiquetaUnidad}`,
    };
  }
  return {
    cantidad: metros,
    unidad: "metro",
    notaAuto: `${metros} m (venta por metro)`,
  };
}

function esGrabadorPorTexto(tProd: string): boolean {
  return (
    tieneAlguno(tProd, [
      "dvr",
      "nvr",
      "xvr",
      "hcvr",
      "grabador",
      "hghi",
      "hqhi",
      "huhi",
      "ds-71",
      "ds-72",
      "ds-76",
      "ds-77",
      "dhi-nvr",
      "dhi-xvr",
    ]) || /\b(?:nvr|dvr|xvr)-?\d{2,4}\b/.test(tProd)
  );
}

/**
 * Busca el producto real de inventario que mejor coincide con un slot automático.
 * - Separa `tProd` (nombre + SKU) de `tCat` (categoría) para que la categoría
 *   "Cámaras IP y NVR" nunca excluya cámaras IP reales ni deje colar grabadores.
 * - En `nvr`, `dvr` y `switch_poe`, elige el MENOR equipo con capacidad >= requerida.
 * - Retorna `null` si ningún producto supera el umbral mínimo (no inventa precios).
 */
export function buscarMejorProductoParaSlot(
  productos: ProductoInventarioCctv[],
  slot: SlotAutoCctv,
  config: ConfigArmadorCctv
): ProductoInventarioCctv | null {
  if (!productos || productos.length === 0) return null;

  const n = Math.max(1, Math.min(64, Math.round(config.cantidadCamaras || 4)));
  const canalesObjetivo = canalesGrabador(n);
  const puertosMinimos = n > 24 ? 24 : n;

  // ── Caso especial determinista: NVR (menor canales >= requerido, nunca DVR/XVR/cámara)
  if (slot === "nvr") {
    const candidatos: Array<{ p: ProductoInventarioCctv; ch: number | null; score: number }> = [];
    for (const p of productos) {
      if (p.activo === false) continue;
      const tProd = norm(`${p.nombre} ${p.codigo_sku}`);
      const esNvr =
        tieneAlguno(tProd, ["nvr", "ds-76", "ds-77", "dhi-nvr", "dh-nvr"]) ||
        /ds-71\d{2}ni/.test(tProd);
      if (!esNvr) continue;
      if (
        tieneAlguno(tProd, [
          "dvr",
          "xvr",
          "hcvr",
          "hghi",
          "hqhi",
          "huhi",
          "camara",
          "domo",
          "dome",
          "turret",
          "bala",
          "bullet",
          "ptz",
          "ipc",
          "ds-2cd",
          "switch",
          "disco",
          "hdd",
          "balun",
          "balum",
          "cable",
          "poe injector",
        ])
      ) {
        continue;
      }
      const ch = extraerCanalesGrabador(tProd);
      let score = 40;
      if (p.precio_venta > 0) score += 6;
      if (p.stock > 0) score += 4;
      candidatos.push({ p, ch, score });
    }
    if (candidatos.length === 0) return null;
    const suficientes = candidatos
      .filter((c) => c.ch !== null && c.ch >= canalesObjetivo)
      .sort((a, b) => {
        if ((a.ch ?? 999) !== (b.ch ?? 999)) return (a.ch ?? 999) - (b.ch ?? 999);
        if (b.score !== a.score) return b.score - a.score;
        return a.p.precio_venta - b.p.precio_venta;
      });
    if (suficientes.length > 0) return suficientes[0].p;
    candidatos.sort((a, b) => (b.ch ?? 0) - (a.ch ?? 0) || b.score - a.score);
    return candidatos[0].p;
  }

  // ── Caso especial determinista: DVR / XVR (menor canales >= requerido, nunca NVR puro/cámara)
  if (slot === "dvr") {
    const candidatos: Array<{ p: ProductoInventarioCctv; ch: number | null; score: number }> = [];
    for (const p of productos) {
      if (p.activo === false) continue;
      const tProd = norm(`${p.nombre} ${p.codigo_sku}`);
      const esDvr =
        tieneAlguno(tProd, ["dvr", "xvr", "hcvr", "grabador", "hghi", "hqhi", "huhi", "dhi-xvr"]) ||
        (/ds-7[12]/.test(tProd) && !/ds-71\d{2}ni/.test(tProd));
      if (!esDvr) continue;
      if (
        tieneAlguno(tProd, [
          "camara",
          "domo",
          "dome",
          "turret",
          "bala",
          "bullet",
          "ptz",
          "ipc",
          "switch",
          "disco",
          "hdd",
          "cable",
          "balun",
          "balum",
        ])
      ) {
        continue;
      }
      const esNvrPuro = tProd.includes("nvr") && !tProd.includes("dvr") && !tProd.includes("xvr");
      if (esNvrPuro) continue;

      const ch = extraerCanalesGrabador(tProd);
      let score = 40;
      if (p.precio_venta > 0) score += 6;
      if (p.stock > 0) score += 4;
      candidatos.push({ p, ch, score });
    }
    if (candidatos.length === 0) return null;
    const suficientes = candidatos
      .filter((c) => c.ch !== null && c.ch >= canalesObjetivo)
      .sort((a, b) => {
        if ((a.ch ?? 999) !== (b.ch ?? 999)) return (a.ch ?? 999) - (b.ch ?? 999);
        if (b.score !== a.score) return b.score - a.score;
        return a.p.precio_venta - b.p.precio_venta;
      });
    if (suficientes.length > 0) return suficientes[0].p;
    candidatos.sort((a, b) => (b.ch ?? 0) - (a.ch ?? 0) || b.score - a.score);
    return candidatos[0].p;
  }

  // ── Caso especial determinista: Switch PoE (menor puertos >= cámaras; 8 cám → 8p)
  if (slot === "switch_poe") {
    const candidatos: Array<{ p: ProductoInventarioCctv; puertos: number | null; score: number }> = [];
    for (const p of productos) {
      if (p.activo === false) continue;
      const tProd = norm(`${p.nombre} ${p.codigo_sku}`);
      if (!tProd.includes("switch") || !tProd.includes("poe")) continue;
      if (
        tieneAlguno(tProd, [
          "extensor",
          "inyector",
          "splitter",
          "camara",
          "dvr",
          "nvr",
          "xvr",
          "grabador",
        ])
      ) {
        continue;
      }
      const pts = extraerPuertosPoe(tProd);
      let score = 45;
      if (p.precio_venta > 0) score += 6;
      if (p.stock > 0) score += 4;
      candidatos.push({ p, puertos: pts, score });
    }
    if (candidatos.length === 0) return null;
    const suficientes = candidatos
      .filter((c) => c.puertos !== null && c.puertos >= puertosMinimos)
      .sort((a, b) => {
        if ((a.puertos ?? 999) !== (b.puertos ?? 999)) return (a.puertos ?? 999) - (b.puertos ?? 999);
        if (b.score !== a.score) return b.score - a.score;
        return a.p.precio_venta - b.p.precio_venta;
      });
    if (suficientes.length > 0) return suficientes[0].p;
    candidatos.sort((a, b) => (b.puertos ?? 0) - (a.puertos ?? 0) || b.score - a.score);
    return candidatos[0].p;
  }

  // ── Resto de slots por puntuación
  let mejor: ProductoInventarioCctv | null = null;
  let mejorScore = 0;

  for (const p of productos) {
    if (p.activo === false) continue;
    const skuNorm = norm(p.codigo_sku).trim();
    const tProd = norm(`${p.nombre} ${p.codigo_sku}`);
    const tCat = norm(p.categoria);
    let score = 0;

    switch (slot) {
      case "camara": {
        // Exclusión dura sobre tProd (nombre + SKU) — nunca grabadores ni accesorios
        if (esGrabadorPorTexto(tProd)) continue;
        if (
          tieneAlguno(tProd, [
            "switch",
            "router",
            "disco",
            "hdd",
            "ssd",
            "balun",
            "balum",
            "fuente",
            "central de poder",
            "ups",
            "cable",
            "bobina",
            "conector",
            "rj45",
            "caja",
            "cajetin",
            "rack",
            "gabinete",
            "soporte",
            "bracket",
            "microfono",
            "memoria",
            "microsd",
          ])
        ) {
          continue;
        }

        const esWifi =
          tieneAlguno(tProd, ["wifi", "wi-fi", "ezviz", "tapo", "imou"]) ||
          skuNorm.startsWith("cs-") ||
          tCat.includes("wifi");

        if (config.tech === "ip") {
          // Excluir cámaras analógicas explícitas y WiFi consumo
          if (
            esWifi ||
            tieneAlguno(tProd, [
              "ds-2ce",
              "thc-",
              "thd-",
              "thb-",
              "hac-",
              "tvi",
              "hdcvi",
              "ahd",
              "analog",
              "turbo hd",
            ])
          ) {
            continue;
          }

          const esIpProd =
            tieneAlguno(tProd, [
              "ipc",
              "ds-2cd",
              "poe",
              "camara ip",
              "bala ip",
              "domo ip",
              "turret ip",
              "ptz ip",
              "-ip",
              "ip-",
              "dhi-ipc",
              "dh-ipc",
            ]) ||
            /\bip\b/.test(tProd);
          const esCatIp = tCat.includes("camaras ip");

          if (!esIpProd && !esCatIp) continue;
          score += esIpProd ? 45 : 38;
        } else {
          // Análogo: excluir IP y WiFi
          const esIpProd =
            tieneAlguno(tProd, [
              "ipc",
              "ds-2cd",
              "poe",
              "camara ip",
              "bala ip",
              "domo ip",
              "turret ip",
              "ptz ip",
              "dhi-ipc",
              "dh-ipc",
            ]) ||
            /\bip\b/.test(tProd) ||
            tCat.includes("camaras ip");
          if (esIpProd || esWifi) continue;

          const senalCam =
            tieneAlguno(tProd, [
              "camara",
              "domo",
              "dome",
              "turret",
              "bala",
              "bullet",
              "ptz",
              "colorvu",
              "thc",
              "thd",
              "thb",
              "ds-2ce",
              "hac-",
              "tvi",
              "hdcvi",
              "ahd",
              "turbo",
            ]) || tCat.includes("camaras analogicas");
          if (!senalCam) continue;

          if (tieneAlguno(tProd, ["analog", "tvi", "cvi", "ahd", "turbo", "hdcvi", "ds-2ce", "thc", "thd", "thb", "hac-"])) {
            score += 42;
          } else {
            score += 28;
          }
        }

        // Tipo de cámara
        if (config.tipoCamara === "Domo" && tieneAlguno(tProd, ["domo", "dome", "turret"])) score += 28;
        if (config.tipoCamara === "Bala" && tieneAlguno(tProd, ["bala", "bullet"])) score += 28;
        if (config.tipoCamara === "PTZ" && tProd.includes("ptz")) score += 35;

        // Resolución
        if (config.resolucion === "2MP" && tieneAlguno(tProd, ["2mp", "2 mp", "1080"])) score += 22;
        if (config.resolucion === "4MP" && tieneAlguno(tProd, ["4mp", "4 mp", "2k"])) score += 22;
        if (config.resolucion === "5MP" && tieneAlguno(tProd, ["5mp", "5 mp"])) score += 22;
        if (config.resolucion === "4K" && tieneAlguno(tProd, ["4k", "8mp", "8 mp"])) score += 22;
        break;
      }

      case "hdd": {
        if (
          tieneAlguno(tProd, [
            "ssd",
            "nvme",
            "m.2",
            "solido",
            "ddr3",
            "ddr4",
            "ddr5",
            " ram",
            "ram ",
            "microsd",
            "micro sd",
            "pendrive",
            "usb",
            "memoria",
          ])
        ) {
          continue;
        }
        const esHdd =
          tieneAlguno(tProd, [
            "disco duro",
            "disco",
            "hdd",
            "purple",
            "skyhawk",
            "saegate",
            "seagate",
            "western digital",
            "surveillance",
            "videovigilancia",
            "sata",
            "wd10",
            "wd20",
            "wd40",
            "wd60",
            "st1000",
            "st2000",
            "st4000",
            "st6000",
          ]) ||
          skuNorm === "ddr" ||
          skuNorm.startsWith("wd") ||
          skuNorm.startsWith("st") ||
          tCat.includes("discos duros");
        if (!esHdd) continue;

        score += 40;
        const capObjetivo = parseInt(config.capacidadDisco.replace("TB", ""), 10);
        const capProd = extraerCapacidadTb(tProd);
        if (capProd !== null) {
          if (capProd === capObjetivo) score += 50;
          else if (capProd > capObjetivo) score += Math.max(10, 32 - (capProd - capObjetivo) * 4);
          else score += 8;
        }
        if (tieneAlguno(tProd, ["purple", "skyhawk", "surveillance", "videovigilancia", "cctv"])) {
          score += 12;
        }
        break;
      }

      case "cable": {
        if (
          tieneAlguno(tProd, [
            "fibra",
            "drop",
            "patch cord",
            "patchcord",
            "hdmi",
            "canaleta",
            "tuberia",
            "keystone",
            "faceplate",
            "tester",
            "ponchadora",
            "crimpeadora",
            "conector",
            "rj45",
            "splitter",
            "balun",
            "balum",
          ])
        ) {
          continue;
        }
        if (config.tipoCable === "coax") {
          const esCoax =
            tieneAlguno(tProd, [
              "coax",
              "coaxial",
              "rg59",
              "rg-59",
              "rg 59",
              "rg6",
              "rg-6",
              "siames",
              "video+poder",
              "video y poder",
              "video poder",
              "2x18",
              "2x20",
            ]) ||
            (tieneAlguno(tProd, ["bnc", "cctv"]) && tieneAlguno(tProd, ["cable", "bobina", "rollo", "carrete"]));
          if (!esCoax) continue;
          score += 55;
          if (tieneAlguno(tProd, ["rg59", "rg-59", "rg 59", "siames"])) score += 15;
        } else if (config.tipoCable === "utp5e") {
          const es5e = tieneAlguno(tProd, ["cat5", "cat-5", "cat 5", "5e", "cat.5"]);
          const esCable = tieneAlguno(tProd, [
            "utp",
            "cable",
            "bobina",
            "carrete",
            "rollo",
            "caja",
            "cobre",
            "cca",
            "exterior",
            "interior",
            "305",
            "metro",
            "red",
          ]);
          if (!es5e || !esCable) continue;
          score += 55;
        } else {
          const es6 = tieneAlguno(tProd, ["cat6", "cat-6", "cat 6", "cat.6", "c6"]);
          const esCable = tieneAlguno(tProd, [
            "utp",
            "cable",
            "bobina",
            "carrete",
            "rollo",
            "caja",
            "cobre",
            "cca",
            "exterior",
            "interior",
            "305",
            "metro",
            "red",
          ]);
          if (!es6 || !esCable) continue;
          score += 55;
        }

        const pres = detectarPresentacionCable(p);
        if (pres.tipo === "metro") score += 12;
        break;
      }

      case "balun": {
        if (
          !tieneAlguno(tProd, ["balun", "balum", "transceptor", "hkvb"]) &&
          !skuNorm.startsWith("vbb")
        ) {
          continue;
        }
        score += 55;
        break;
      }

      case "dc": {
        if (tieneAlguno(tProd, ["fuente", "adaptador", "balun", "balum", "cargador", "ups", "central de poder"])) {
          continue;
        }
        const esSkuDc = skuNorm === "cm" || skuNorm === "ch";
        const esDcDirecto = tieneAlguno(tProd, [
          "dc macho",
          "dc hembra",
          "jack dc",
          "conector dc",
          "conector macho",
          "conector hembra",
          "bornera",
        ]);
        const esConector = tieneAlguno(tProd, ["conector", "jack", "bornera", "plug", "macho", "hembra"]);
        const esDc = tieneAlguno(tProd, [" dc", "dc ", "dc-", "alimentacion", "corriente", "12v"]);
        if (!esSkuDc && !esDcDirecto && !(esConector && esDc)) continue;
        score += 45;
        if (esDcDirecto || esSkuDc) score += 20;
        break;
      }

      case "caja_paso": {
        if (
          tieneAlguno(tProd, [
            "bobina",
            "cable",
            "cat5",
            "cat6",
            "utp",
            "305",
            "odf",
            "nap",
            "fibra",
            "herramienta",
            "switch",
            "dvr",
            "nvr",
            "xvr",
            "central de poder",
            "fuente",
          ])
        ) {
          continue;
        }
        const esCaja = tieneAlguno(tProd, [
          "caj-plas",
          "cajetin",
          "caja de paso",
          "caja paso",
          "caja estanc",
          "caja hermet",
          "caja pvc",
          "caja plas",
          "caja conex",
          "caja deriv",
          "caja registr",
          "caja camara",
          "caja para cam",
          "caja 10",
          "caja 4x",
          "caja 100",
          "caja octog",
          "caja cuad",
          "caja rect",
          "junction",
          "box pvc",
        ]);
        if (!esCaja) continue;
        score += 55;
        if (tieneAlguno(tProd, ["cajetin", "caj-plas", "caja de paso", "caja estanc"])) score += 15;
        break;
      }

      case "fuente_central": {
        if (
          tieneAlguno(tProd, [
            "ups",
            "avr",
            "regulador de voltaje",
            "inversor",
            "bateria",
            "12v 1a",
            "12v1a",
            "f1a",
          ])
        ) {
          continue;
        }
        const esCentral =
          tieneAlguno(tProd, [
            "central de poder",
            "fuente central",
            "fuente centralizada",
            "caja de poder",
            "distribuidor de poder",
            "power supply",
            "multisalida",
            "pulpo",
            "conmutada",
            "switching",
            "regulada",
            "hkf",
            "ep5a",
            "f5a",
            "f10a",
            "f15a",
            "f20a",
            "f30a",
            "f3a",
          ]) ||
          (tProd.includes("fuente de poder") && !tieneAlguno(tProd, ["1a", "2a"])) ||
          (tProd.includes("12v") &&
            tieneAlguno(tProd, ["5a", "10a", "15a", "20a", "30a", "4ch", "8ch", "9ch", "16ch", "18ch"]));
        if (!esCentral) continue;
        score += 50;
        if (tieneAlguno(tProd, ["central de poder", "fuente central"])) score += 20;
        if (n <= 4 && tieneAlguno(tProd, ["4ch", "5a", "f5a", "ep5a"])) score += 15;
        if (n > 4 && n <= 8 && tieneAlguno(tProd, ["8ch", "9ch", "10a", "f10a"])) score += 15;
        if (n > 8 && tieneAlguno(tProd, ["16ch", "18ch", "15a", "20a", "30a", "f20a"])) score += 15;
        break;
      }

      case "fuente_individual": {
        if (
          tieneAlguno(tProd, [
            "central",
            "distribuidor",
            "9ch",
            "18ch",
            "10a",
            "15a",
            "20a",
            "30a",
            "ups",
            "avr",
            "regulador",
            "inversor",
          ])
        ) {
          continue;
        }
        const esFuente = tieneAlguno(tProd, [
          "fuente",
          "adaptador",
          "eliminador",
          "cargador",
          "f1a",
          "f2a",
        ]);
        if (!esFuente) continue;
        if (!tieneAlguno(tProd, ["12v", "12 v", "1a", "2a", "f1a", "f2a"])) continue;
        score += 45;
        if (tieneAlguno(tProd, ["1a", "1 a", "f1a"])) score += 15;
        if (tieneAlguno(tProd, ["2a", "2 a", "f2a"])) score += 10;
        break;
      }

      case "rj45": {
        if (!tieneAlguno(tProd, ["rj45", "rj-45", "rj 45"])) continue;
        if (
          tieneAlguno(tProd, [
            "ponchadora",
            "herramienta",
            "crimpeadora",
            "probador",
            "tester",
            "ups",
            "switch",
            "router",
          ])
        ) {
          continue;
        }
        score += 50;
        if (tieneAlguno(tProd, ["conector", "plug", "capuchon"])) score += 15;
        break;
      }

      case "rack": {
        const esRack = tieneAlguno(tProd, ["rack", "gabinete", "wall mount", "4u", "6u", "9u", "12u"]);
        if (!esRack) continue;
        if (tieneAlguno(tProd, ["fuente", "disco", "ups", "bateria", "bandeja", "peinado", "central de poder"])) {
          continue;
        }
        score += 50;
        break;
      }

      default:
        continue;
    }

    if (score <= 0) continue;
    // Desempates suaves: preferir productos con precio cargado (> 0) y con stock disponible
    if (p.precio_venta > 0) score += 6;
    if (p.stock > 0) score += 4;

    if (score > mejorScore) {
      mejorScore = score;
      mejor = p;
    }
  }

  return mejorScore >= 35 ? mejor : null;
}

/**
 * Aplica los datos y precios guardados de un producto real del inventario a una partida.
 * Si la partida es de cable (slot === "cable" o categoría "Cableado"), ajusta automáticamente
 * cantidad y unidad según sea bobina/caja (305m) o venta por metro.
 * PROHIBIDO recalcular desde costo: copia literalmente precio_venta, precio_bcv y precio_tecnico.
 */
export function aplicarProductoAPartida(
  partida: PartidaArmadorCctv,
  producto: ProductoInventarioCctv,
  config?: ConfigArmadorCctv
): PartidaArmadorCctv {
  const pDiv = round2(producto.precio_venta);
  const pBcv = round2(producto.precio_bcv);
  const pTec = round2(producto.precio_tecnico);

  let cantidad = partida.cantidad;
  let unidad = producto.unidad || partida.unidad || "unidad";
  let notaAuto = partida.nota_auto;

  const esPartidaCable = partida.slot === "cable" || partida.categoria === "Cableado";
  if (esPartidaCable && esProductoCableCctv(producto)) {
    const metrosCfg = config
      ? Math.max(1, Math.round(Math.max(1, config.cantidadCamaras || 1) * Math.max(0, config.metrosPorCamara || 0)))
      : 0;
    if (metrosCfg > 0) {
      const calc = calcularCableParaProducto(producto, metrosCfg);
      cantidad = calc.cantidad;
      unidad = calc.unidad;
      notaAuto = calc.notaAuto;
    } else {
      const pres = detectarPresentacionCable(producto);
      unidad = pres.etiquetaUnidad;
    }
  }

  return {
    ...partida,
    tipo_item: "producto",
    item_id: producto.id,
    sku: producto.codigo_sku,
    marca: producto.marca,
    unidad,
    nota_auto: notaAuto,
    cantidad,
    foto_url: producto.foto_url ?? null,
    stock: producto.stock,
    sin_stock: producto.stock <= 0,
    sin_producto_vinculado: false,
    precio_en_cero: pDiv <= 0 || pBcv <= 0,
    descripcion: producto.codigo_sku
      ? `${producto.codigo_sku} — ${producto.nombre}`
      : producto.nombre,
    precio_divisas: pDiv,
    precio_bcv: pBcv,
    precio_tecnico: pTec,
  };
}

function crearPartidaProducto(params: {
  slot: SlotAutoCctv;
  categoria: CategoriaPartidaCctv;
  descripcionFallback: string;
  cantidad: number;
  sugerencia: string;
  notaAuto?: string;
  unidadFallback?: string;
  productos: ProductoInventarioCctv[];
  config: ConfigArmadorCctv;
  metrosTotalesCable?: number;
}): PartidaArmadorCctv {
  const match = buscarMejorProductoParaSlot(params.productos, params.slot, params.config);

  const base: PartidaArmadorCctv = {
    id: tempId(),
    auto: true,
    slot: params.slot,
    categoria: params.categoria,
    tipo_item: "producto",
    descripcion: params.descripcionFallback,
    cantidad: Math.max(1, params.cantidad),
    unidad: params.unidadFallback || "unidad",
    sugerencia_busqueda: params.sugerencia,
    nota_auto: params.notaAuto,
    sin_producto_vinculado: true,
    sin_stock: false,
    precio_en_cero: true,
    stock: null,
    precio_divisas: 0,
    precio_bcv: 0,
    precio_tecnico: 0,
  };

  if (!match) return base;

  const aplicada = aplicarProductoAPartida(base, match, params.config);

  if (params.metrosTotalesCable && params.metrosTotalesCable > 0) {
    const calc = calcularCableParaProducto(match, params.metrosTotalesCable);
    return {
      ...aplicada,
      cantidad: calc.cantidad,
      unidad: calc.unidad,
      nota_auto: calc.notaAuto,
    };
  }

  return aplicada;
}

function buscarServicio(
  servicios: ServicioManoObra[],
  codigos: string[],
  palabrasClave: string[]
): ServicioManoObra | null {
  for (const cod of codigos) {
    const encontrado = servicios.find(
      (s) => s.activo !== false && norm(s.codigo) === norm(cod)
    );
    if (encontrado) return encontrado;
  }
  for (const s of servicios) {
    if (s.activo === false) continue;
    const t = norm(`${s.codigo} ${s.concepto} ${s.categoria ?? ""}`);
    if (palabrasClave.every((kw) => t.includes(norm(kw)))) {
      return s;
    }
  }
  return null;
}

function crearPartidaServicio(params: {
  slot: SlotAutoCctv;
  categoria: CategoriaPartidaCctv;
  servicio: ServicioManoObra | null;
  descripcionFallback: string;
  cantidad: number;
  unidadFallback: string;
  precioFallback: number;
  notaAuto?: string;
}): PartidaArmadorCctv {
  const s = params.servicio;
  const precioBase = s ? round2(numSeguro(s.precio_base)) : round2(params.precioFallback);
  const precioTec =
    s && s.precio_tecnico != null && numSeguro(s.precio_tecnico) > 0
      ? round2(numSeguro(s.precio_tecnico))
      : precioBase;
  const unidad = s?.unidad || params.unidadFallback;

  return {
    id: tempId(),
    auto: true,
    slot: params.slot,
    categoria: params.categoria,
    tipo_item: "servicio",
    item_id: s && esUuidValido(s.id) ? s.id : undefined,
    sku: s?.codigo,
    unidad,
    descripcion: s ? `${s.concepto} (${s.unidad})` : params.descripcionFallback,
    cantidad: Math.max(1, params.cantidad),
    nota_auto: params.notaAuto,
    sin_producto_vinculado: false,
    sin_stock: false,
    precio_en_cero: precioBase <= 0,
    stock: null,
    precio_divisas: precioBase,
    precio_bcv: precioBase,
    precio_tecnico: precioTec,
  };
}

/**
 * Genera todas las partidas automáticas del kit CCTV según la lógica de Gregorio,
 * enlazadas a productos reales del inventario y servicios del catálogo.
 */
export function generarPartidasCctv(
  config: ConfigArmadorCctv,
  productos: ProductoInventarioCctv[],
  servicios: ServicioManoObra[]
): PartidaArmadorCctv[] {
  const n = Math.max(1, Math.min(64, Math.round(config.cantidadCamaras || 4)));
  const canales = canalesGrabador(n);
  const qtyGrabador = n > 32 ? Math.ceil(n / 32) : 1;
  const metrosPorCam = Math.max(0, Number(config.metrosPorCamara || 0));
  const metrosTotales = Math.round(n * metrosPorCam);
  const discos = Math.max(0, Math.min(8, Math.round(config.cantidadDiscos || 0)));
  const canalizacion = Math.max(0, Math.round(config.metrosCanalizacion || 0));

  const cableEfectivo: TipoCableCctv =
    config.tech === "ip" && config.tipoCable === "coax" ? "utp6" : config.tipoCable;

  const partidas: PartidaArmadorCctv[] = [];

  // 1. Grabador (DVR / NVR según canales)
  partidas.push(
    crearPartidaProducto({
      slot: config.tech === "analog" ? "dvr" : "nvr",
      categoria: "Grabador",
      descripcionFallback: `${config.tech === "analog" ? "DVR" : "NVR"} ${canales} canales (elegir del inventario)`,
      cantidad: qtyGrabador,
      unidadFallback: "equipo",
      sugerencia: config.tech === "analog" ? `DVR ${canales}` : `NVR ${canales}`,
      notaAuto:
        n > 32
          ? `${n} cámaras → ${qtyGrabador} grabadores de 32ch`
          : `${canales} canales para ${n} cámara(s)`,
      productos,
      config,
    })
  );

  // 2. Cámaras
  partidas.push(
    crearPartidaProducto({
      slot: "camara",
      categoria: "Cámaras",
      descripcionFallback: `Cámara ${config.tech === "analog" ? "Análoga" : "IP"} ${config.tipoCamara} ${config.resolucion} (elegir del inventario)`,
      cantidad: n,
      unidadFallback: "unidad",
      sugerencia:
        config.tech === "analog"
          ? `${config.tipoCamara} ${config.resolucion}`
          : `IP ${config.tipoCamara}`,
      notaAuto: `${config.tipoCamara} · ${config.resolucion}`,
      productos,
      config,
    })
  );

  // 3. Almacenamiento (HDD)
  if (discos > 0) {
    partidas.push(
      crearPartidaProducto({
        slot: "hdd",
        categoria: "Almacenamiento",
        descripcionFallback: `Disco duro vigilancia ${config.capacidadDisco} (elegir del inventario)`,
        cantidad: discos,
        unidadFallback: "unidad",
        sugerencia: `Disco ${config.capacidadDisco}`,
        notaAuto: `${discos} × ${config.capacidadDisco}`,
        productos,
        config,
      })
    );
  }

  // 4. Cableado
  if (metrosTotales > 0) {
    const labelCable =
      cableEfectivo === "coax"
        ? "Cable Coaxial RG59"
        : cableEfectivo === "utp5e"
        ? "Cable UTP Cat5e"
        : "Cable UTP Cat6";
    const sugCable =
      cableEfectivo === "coax"
        ? "RG59"
        : cableEfectivo === "utp5e"
        ? "Cat5e"
        : "Cat6";

    partidas.push(
      crearPartidaProducto({
        slot: "cable",
        categoria: "Cableado",
        descripcionFallback: `${labelCable} — ${metrosTotales} m (elegir del inventario)`,
        cantidad: metrosTotales,
        unidadFallback: "metro",
        sugerencia: sugCable,
        notaAuto: `${n} cám. × ${metrosPorCam} m = ${metrosTotales} m`,
        productos,
        config: { ...config, tipoCable: cableEfectivo },
        metrosTotalesCable: metrosTotales,
      })
    );
  }

  // 5. Accesorios según tecnología
  if (config.tech === "analog") {
    partidas.push(
      crearPartidaProducto({
        slot: "balun",
        categoria: "Accesorios",
        descripcionFallback: "Video Balun HD (par/unidad según inventario)",
        cantidad: n,
        unidadFallback: "par/unidad",
        sugerencia: "Balun",
        notaAuto: `1 por cámara (${n})`,
        productos,
        config,
      })
    );

    partidas.push(
      crearPartidaProducto({
        slot: "dc",
        categoria: "Accesorios",
        descripcionFallback: "Conector DC alimentación (elegir del inventario)",
        cantidad: n,
        unidadFallback: "unidad",
        sugerencia: "DC",
        notaAuto: `1 por cámara (${n})`,
        productos,
        config,
      })
    );

    partidas.push(
      crearPartidaProducto({
        slot: "caja_paso",
        categoria: "Accesorios",
        descripcionFallback: "Caja de paso estanca / cajetín (elegir del inventario)",
        cantidad: n,
        unidadFallback: "unidad",
        sugerencia: "Cajetín",
        notaAuto: `1 por cámara (${n})`,
        productos,
        config,
      })
    );

    if (config.tipoFuente === "central") {
      const qtyFuente = Math.max(1, Math.ceil(n / 8));
      partidas.push(
        crearPartidaProducto({
          slot: "fuente_central",
          categoria: "Accesorios",
          descripcionFallback: "Central de poder / Fuente centralizada 12V (elegir del inventario)",
          cantidad: qtyFuente,
          unidadFallback: "equipo",
          sugerencia: "Central de poder",
          notaAuto: `${qtyFuente} fuente(s) para ${n} cámara(s)`,
          productos,
          config,
        })
      );
    } else {
      partidas.push(
        crearPartidaProducto({
          slot: "fuente_individual",
          categoria: "Accesorios",
          descripcionFallback: "Fuente de poder individual 12V 1A (elegir del inventario)",
          cantidad: n,
          unidadFallback: "unidad",
          sugerencia: "Fuente 12V",
          notaAuto: `1 fuente por cámara (${n})`,
          productos,
          config,
        })
      );
    }
  } else {
    // IP
    partidas.push(
      crearPartidaProducto({
        slot: "rj45",
        categoria: "Accesorios",
        descripcionFallback: "Conector RJ45 (elegir del inventario)",
        cantidad: n * 2,
        unidadFallback: "unidad",
        sugerencia: "RJ45",
        notaAuto: `2 por cámara (${n * 2})`,
        productos,
        config,
      })
    );

    partidas.push(
      crearPartidaProducto({
        slot: "caja_paso",
        categoria: "Accesorios",
        descripcionFallback: "Caja de paso estanca / cajetín (elegir del inventario)",
        cantidad: n,
        unidadFallback: "unidad",
        sugerencia: "Cajetín",
        notaAuto: `1 por cámara (${n})`,
        productos,
        config,
      })
    );

    const puertos = puertosSwitchPoe(n);
    const qtySwitch = n > 24 ? Math.ceil(n / 24) : 1;
    partidas.push(
      crearPartidaProducto({
        slot: "switch_poe",
        categoria: "Accesorios",
        descripcionFallback: `Switch PoE ${puertos} puertos (elegir del inventario)`,
        cantidad: qtySwitch,
        unidadFallback: "equipo",
        sugerencia: `Switch PoE ${puertos}`,
        notaAuto:
          n > 24
            ? `${n} cámaras → ${qtySwitch} switches PoE de 24p`
            : `${puertos} puertos PoE para ${n} cámara(s)`,
        productos,
        config,
      })
    );
  }

  // 6. Rack / Gabinete
  if (config.incluirRack) {
    partidas.push(
      crearPartidaProducto({
        slot: "rack",
        categoria: "Accesorios",
        descripcionFallback: "Rack / Gabinete de pared para CCTV (elegir del inventario)",
        cantidad: 1,
        unidadFallback: "unidad",
        sugerencia: "Rack",
        notaAuto: "Rack / gabinete solicitado",
        productos,
        config,
      })
    );
  }

  // 7. Mano de obra y configuración
  if (config.incluirManoObra) {
    const srvCam = buscarServicio(servicios, ["INS-CAM-STD", "INS-CAM-BAJO"], ["instalacion", "camara"]);
    partidas.push(
      crearPartidaServicio({
        slot: "mano_obra_camaras",
        categoria: "Mano de obra",
        servicio: srvCam,
        descripcionFallback: "Instalación de Cámara – Estándar (punto)",
        cantidad: n,
        unidadFallback: "punto",
        precioFallback: 30,
        notaAuto: `${n} punto(s) de cámara`,
      })
    );

    const codCfg = canales <= 16 ? ["CFG-DVR-16"] : ["CFG-DVR-32"];
    const srvCfg = buscarServicio(servicios, codCfg, ["configuracion", "dvr"]);
    partidas.push(
      crearPartidaServicio({
        slot: "configuracion",
        categoria: "Configuración",
        servicio: srvCfg,
        descripcionFallback:
          canales <= 16
            ? "Configuración DVR / NVR ≤ 16ch (equipo)"
            : "Configuración DVR / NVR > 16ch (equipo)",
        cantidad: qtyGrabador,
        unidadFallback: "equipo",
        precioFallback: canales <= 16 ? 50 : 80,
        notaAuto: "Puesta en marcha, red y app móvil",
      })
    );

    if (canalizacion > 0) {
      const srvCan = buscarServicio(servicios, ["CAB-UTP-M"], ["tendido", "canaleta"]);
      partidas.push(
        crearPartidaServicio({
          slot: "canalizacion",
          categoria: "Mano de obra",
          servicio: srvCan,
          descripcionFallback: "Tendido UTP / Red / Canaleta / Tubería (metro)",
          cantidad: canalizacion,
          unidadFallback: "metro",
          precioFallback: 0.5,
          notaAuto: `${canalizacion} m de canalización`,
        })
      );
    }

    if (config.incluirRack) {
      const srvRack = buscarServicio(servicios, ["CFG-RACK"], ["rack"]);
      partidas.push(
        crearPartidaServicio({
          slot: "mano_obra_rack",
          categoria: "Configuración",
          servicio: srvRack,
          descripcionFallback: "Instalación y peinado de Rack (global)",
          cantidad: 1,
          unidadFallback: "global",
          precioFallback: 40,
          notaAuto: "Armado y peinado de rack",
        })
      );
    }
  }

  return partidas;
}

/**
 * Calcula los totales del armado:
 *  - Divisas se redondea SIEMPRE hacia arriba al dólar entero (Math.ceil).
 *  - BCV se calcula usando únicamente la columna `precio_bcv` × `tasaBcv`.
 *  - Técnico usa únicamente `precio_tecnico`.
 */
export function calcularTotalesArmador(
  partidas: PartidaArmadorCctv[],
  tasaBcv: number
): TotalesArmadorCctv {
  let subtotalDiv = 0;
  let totalBcvUsd = 0;
  let totalTec = 0;
  let cantidadSinStock = 0;
  let cantidadSinProducto = 0;
  let cantidadSinPrecioBcv = 0;
  let cantidadPrecioCero = 0;

  for (const p of partidas) {
    const qty = Math.max(0, numSeguro(p.cantidad));
    const pDiv = numSeguro(p.precio_divisas);
    const pBcv = numSeguro(p.precio_bcv);
    subtotalDiv += qty * pDiv;
    totalBcvUsd += qty * pBcv;
    totalTec += qty * numSeguro(p.precio_tecnico);

    if (p.tipo_item === "producto") {
      if (p.sin_producto_vinculado) {
        cantidadSinProducto += 1;
      } else {
        if (p.sin_stock || (p.stock != null && p.stock <= 0)) {
          cantidadSinStock += 1;
        }
        if (pDiv <= 0) {
          cantidadPrecioCero += 1;
        } else if (pBcv <= 0) {
          cantidadSinPrecioBcv += 1;
        }
      }
    } else if (pDiv <= 0) {
      cantidadPrecioCero += 1;
    }
  }

  const subtotalDivisasExacto = round2(subtotalDiv);
  const totalDivisasRedondeado =
    subtotalDivisasExacto > 0 ? Math.ceil(subtotalDivisasExacto) : 0;
  const ajusteRedondeoDivisas = round2(totalDivisasRedondeado - subtotalDivisasExacto);
  const bcvUsdRedondeado = round2(totalBcvUsd);
  const totalBcvBs = tasaBcv > 0 ? round2(bcvUsdRedondeado * tasaBcv) : 0;

  return {
    subtotalDivisasExacto,
    totalDivisasRedondeado,
    ajusteRedondeoDivisas,
    totalBcvUsd: bcvUsdRedondeado,
    totalBcvBs,
    totalTecnico: round2(totalTec),
    cantidadSinStock,
    cantidadSinProducto,
    cantidadSinPrecioBcv,
    cantidadPrecioCero,
  };
}

/**
 * Precarga parámetros editables del armador a partir de `ordenes_trabajo.requerimiento`.
 * Tolera objeto plano, string JSON o respuestas en raíz.
 */
export function mapearRequerimientoAConfigCctv(
  requerimiento: unknown
): { configParcial: Partial<ConfigArmadorCctv>; resumenAplicado: string[] } {
  const configParcial: Partial<ConfigArmadorCctv> = {};
  const resumenAplicado: string[] = [];

  if (!requerimiento) {
    return { configParcial, resumenAplicado };
  }

  let reqObj: Record<string, any> | null = null;
  if (typeof requerimiento === "string") {
    try {
      const parsed = JSON.parse(requerimiento);
      if (parsed && typeof parsed === "object") reqObj = parsed;
    } catch {
      return { configParcial, resumenAplicado };
    }
  } else if (typeof requerimiento === "object") {
    reqObj = requerimiento as Record<string, any>;
  }

  if (!reqObj) return { configParcial, resumenAplicado };

  const resp: Record<string, unknown> =
    reqObj.respuestas && typeof reqObj.respuestas === "object"
      ? (reqObj.respuestas as Record<string, unknown>)
      : (reqObj as Record<string, unknown>);

  const cantRaw = resp.cantidad_camaras;
  const cant = typeof cantRaw === "string" ? cantRaw.trim() : "";
  if (cant === "1-4") {
    configParcial.cantidadCamaras = 4;
    resumenAplicado.push("4 cámaras (rango 1-4)");
  } else if (cant === "5-8") {
    configParcial.cantidadCamaras = 8;
    resumenAplicado.push("8 cámaras (rango 5-8)");
  } else if (cant === "9-16") {
    configParcial.cantidadCamaras = 12;
    resumenAplicado.push("12 cámaras (rango 9-16)");
  } else if (cant === "Más de 16") {
    configParcial.cantidadCamaras = 20;
    resumenAplicado.push("20 cámaras (Más de 16)");
  } else if (cant === "No sé") {
    configParcial.cantidadCamaras = 4;
    resumenAplicado.push("4 cámaras base (cliente indicó «No sé»)");
  }

  const ubicRaw = resp.ubicacion_camaras;
  const ubic = typeof ubicRaw === "string" ? ubicRaw.trim() : "";
  if (ubic === "Interior") {
    configParcial.tipoCamara = "Domo";
    resumenAplicado.push("Tipo Domo (Interior)");
  } else if (ubic === "Exterior") {
    configParcial.tipoCamara = "Bala";
    resumenAplicado.push("Tipo Bala (Exterior)");
  } else if (ubic === "Ambas") {
    configParcial.tipoCamara = "Bala";
    resumenAplicado.push("Tipo Bala base (Interior y Exterior)");
  }

  const lugarRaw = resp.tipo_lugar;
  const lugar = typeof lugarRaw === "string" ? lugarRaw.trim() : "";
  if (lugar === "Finca" || lugar === "Galpón") {
    configParcial.metrosPorCamara = 40;
    resumenAplicado.push(`40 m/cám. (${lugar})`);
  } else if (lugar === "Negocio") {
    configParcial.metrosPorCamara = 25;
    resumenAplicado.push("25 m/cám. (Negocio)");
  } else if (lugar === "Casa") {
    configParcial.metrosPorCamara = 20;
    resumenAplicado.push("20 m/cám. (Casa)");
  }

  return { configParcial, resumenAplicado };
}
