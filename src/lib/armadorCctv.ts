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
  precio_venta: number;
  precio_bcv: number;
  precio_tecnico: number;
  stock: number;
  activo?: boolean;
  foto_url?: string | null;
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
  foto_url?: string | null;
  stock?: number | null;
  sin_stock?: boolean;
  sin_producto_vinculado?: boolean;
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

  return {
    id: String(raw.id ?? ""),
    codigo_sku: String(raw.codigo_sku ?? ""),
    nombre: String(raw.nombre ?? ""),
    marca: raw.marca ? String(raw.marca) : undefined,
    categoria: raw.categoria ? String(raw.categoria) : undefined,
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

function esBobinaCable(p: ProductoInventarioCctv): boolean {
  const t = norm(`${p.nombre} ${p.codigo_sku}`);
  return (
    t.includes("bobina") ||
    t.includes("carrete") ||
    t.includes("305m") ||
    t.includes("305 m") ||
    t.includes("1000ft") ||
    t.includes("1000 ft") ||
    t.includes("rollo")
  );
}

function esCablePorMetro(p: ProductoInventarioCctv): boolean {
  const t = norm(`${p.nombre} ${p.codigo_sku}`);
  if (esBobinaCable(p)) return false;
  return (
    t.includes("por metro") ||
    t.includes("/m") ||
    t.includes("x metro") ||
    t.includes("(m)") ||
    t.includes("metro")
  );
}

function matchCanales(texto: string, canales: number): boolean {
  const patrones = [
    `${canales}ch`,
    `${canales} ch`,
    `${canales}-ch`,
    `${canales} canales`,
    `${canales}canales`,
  ];
  if (canales === 4) patrones.push("04ch", "04 ch", "04-ch");
  if (canales === 8) patrones.push("08ch", "08 ch", "08-ch");
  return patrones.some((pat) => texto.includes(pat));
}

function matchPuertos(texto: string, puertos: number): boolean {
  const grupos: Record<number, string[]> = {
    4: ["4p", "4 p", "4 puerto", "4-p", "5p", "5 puerto", "6p", "6 puerto", "4+2", "4+1"],
    8: ["8p", "8 p", "8 puerto", "8-p", "9p", "9 puerto", "10p", "10 puerto", "8+2", "8+1"],
    16: ["16p", "16 p", "16 puerto", "16-p", "16+2"],
    24: ["24p", "24 p", "24 puerto", "24-p", "24+2"],
  };
  return (grupos[puertos] ?? []).some((pat) => texto.includes(pat));
}

function tieneAlguno(texto: string, terminos: string[]): boolean {
  return terminos.some((term) => texto.includes(term));
}

/**
 * Busca el producto real de inventario que mejor coincide con un slot automático.
 * Retorna `null` si ningún producto supera el umbral mínimo (no inventa precios).
 */
export function buscarMejorProductoParaSlot(
  productos: ProductoInventarioCctv[],
  slot: SlotAutoCctv,
  config: ConfigArmadorCctv
): ProductoInventarioCctv | null {
  if (!productos || productos.length === 0) return null;

  const canales = canalesGrabador(config.cantidadCamaras);
  const puertos = puertosSwitchPoe(config.cantidadCamaras);

  let mejor: ProductoInventarioCctv | null = null;
  let mejorScore = 0;

  for (const p of productos) {
    if (p.activo === false) continue;
    const t = norm(`${p.nombre} ${p.codigo_sku} ${p.marca ?? ""} ${p.categoria ?? ""}`);
    let score = 0;

    switch (slot) {
      case "dvr": {
        const esGrabador = tieneAlguno(t, ["dvr", "xvr", "grabador"]);
        const esNvrPuro = t.includes("nvr") && !t.includes("dvr") && !t.includes("xvr");
        if (!esGrabador || esNvrPuro) continue;
        score += 40;
        if (matchCanales(t, canales)) score += 50;
        else if (tieneAlguno(t, ["4ch", "8ch", "16ch", "32ch"])) score -= 10;
        break;
      }

      case "nvr": {
        if (!t.includes("nvr")) continue;
        score += 40;
        if (matchCanales(t, canales)) score += 50;
        else if (tieneAlguno(t, ["4ch", "8ch", "16ch", "32ch"])) score -= 10;
        break;
      }

      case "camara": {
        const senalCam = tieneAlguno(t, [
          "camara",
          "domo",
          "dome",
          "turret",
          "bala",
          "bullet",
          "ptz",
          "colorvu",
          "thc",
          "ds-2ce",
          "ds-2cd",
          "hac-",
          "ipc",
        ]);
        if (!senalCam) continue;
        if (tieneAlguno(t, ["dvr", "nvr", "switch", "disco", "hdd", "balun", "soporte", "bracket"])) {
          continue;
        }
        const esIp = tieneAlguno(t, ["ipc", "ds-2cd", " poe", "ip-", "camara ip", "ip "]) || t.startsWith("ip ");
        const esWifi = tieneAlguno(t, ["wifi", "wi-fi", "ezviz", "tapo", "imou"]);

        if (config.tech === "analog") {
          if (esIp || esWifi) continue;
          if (tieneAlguno(t, ["analog", "tvi", "cvi", "ahd", "turbo", "hdcvi", "ds-2ce", "thc", "hac-"])) {
            score += 35;
          } else {
            score += 18;
          }
        } else {
          if (!esIp) continue;
          score += 40;
          if (esWifi) score -= 20;
        }

        // Tipo de cámara
        if (config.tipoCamara === "Domo" && tieneAlguno(t, ["domo", "dome", "turret"])) score += 28;
        if (config.tipoCamara === "Bala" && tieneAlguno(t, ["bala", "bullet"])) score += 28;
        if (config.tipoCamara === "PTZ" && t.includes("ptz")) score += 35;

        // Resolución
        if (config.resolucion === "2MP" && tieneAlguno(t, ["2mp", "2 mp", "1080"])) score += 22;
        if (config.resolucion === "4MP" && tieneAlguno(t, ["4mp", "4 mp", "2k"])) score += 22;
        if (config.resolucion === "5MP" && tieneAlguno(t, ["5mp", "5 mp"])) score += 22;
        if (config.resolucion === "4K" && tieneAlguno(t, ["4k", "8mp", "8 mp"])) score += 22;
        break;
      }

      case "hdd": {
        const esHdd = tieneAlguno(t, ["disco", "hdd", "purple", "skyhawk", "surveillance", "sata"]);
        const excluido = tieneAlguno(t, ["ssd", "nvme", "m.2", "ram", "microsd", "micro sd", "memoria"]);
        if (!esHdd || excluido) continue;
        score += 40;
        const capNum = config.capacidadDisco.replace("TB", "");
        if (tieneAlguno(t, [`${capNum}tb`, `${capNum} tb`, `${capNum}-tb`])) score += 50;
        if (tieneAlguno(t, ["purple", "skyhawk", "surveillance", "videovigilancia"])) score += 10;
        break;
      }

      case "cable": {
        if (config.tipoCable === "coax") {
          if (!tieneAlguno(t, ["coax", "rg59", "rg-59", "siames"])) continue;
          score += 50;
        } else if (config.tipoCable === "utp5e") {
          const esCable = tieneAlguno(t, ["utp", "cable", "red"]);
          const es5e = tieneAlguno(t, ["5e", "cat5", "cat 5"]);
          if (!esCable || !es5e) continue;
          score += 50;
        } else {
          const esCable = tieneAlguno(t, ["utp", "cable", "red"]);
          const es6 = tieneAlguno(t, ["cat6", "cat 6", "cat-6", "c6"]);
          if (!esCable || !es6) continue;
          score += 50;
        }
        // Preferir venta por metro frente a bobina completa
        if (esCablePorMetro(p)) score += 25;
        else if (!esBobinaCable(p)) score += 10;
        break;
      }

      case "balun": {
        if (!tieneAlguno(t, ["balun", "transceptor"])) continue;
        score += 50;
        break;
      }

      case "dc": {
        const esConector = tieneAlguno(t, ["conector", "jack", "bornera", "plug", "macho", "hembra"]);
        const esDc = tieneAlguno(t, [" dc", "dc ", "dc-", "alimentacion", "corriente", "12v"]);
        const esDcDirecto = tieneAlguno(t, ["dc macho", "dc hembra", "jack dc", "conector dc"]);
        if (!esDcDirecto && !(esConector && esDc)) continue;
        if (tieneAlguno(t, ["fuente", "adaptador", "balun", "cargador", "ups"])) continue;
        score += 45;
        if (esDcDirecto) score += 15;
        break;
      }

      case "caja_paso": {
        const esCaja = tieneAlguno(t, [
          "caja de paso",
          "cajetin",
          "caja estanca",
          "caja pvc",
          "caja 10x10",
          "caja 4x4",
          "junction",
          "caja plastica",
          "caja octogonal",
          "caja cuadrada",
        ]);
        if (!esCaja) continue;
        score += 50;
        break;
      }

      case "fuente_central": {
        if (!t.includes("fuente")) continue;
        if (tieneAlguno(t, ["ups", "regulador"])) continue;
        if (!tieneAlguno(t, ["central", "distribuidor", "9ch", "8ch", "18ch", "10a", "20a", "gabinete", "poder"])) {
          continue;
        }
        score += 50;
        if (config.cantidadCamaras <= 4 && tieneAlguno(t, ["4ch", "5a"])) score += 15;
        if (config.cantidadCamaras <= 8 && tieneAlguno(t, ["8ch", "9ch", "10a"])) score += 15;
        if (config.cantidadCamaras > 8 && tieneAlguno(t, ["16ch", "18ch", "20a"])) score += 15;
        break;
      }

      case "fuente_individual": {
        const esFuente = tieneAlguno(t, ["fuente", "adaptador", "cargador"]);
        if (!esFuente) continue;
        if (tieneAlguno(t, ["central", "9ch", "18ch", "10a", "20a", "ups", "regulador"])) continue;
        if (!tieneAlguno(t, ["12v", "12 v", "1a", "2a"])) continue;
        score += 45;
        if (tieneAlguno(t, ["1a", "1 a"])) score += 15;
        if (tieneAlguno(t, ["2a", "2 a"])) score += 10;
        break;
      }

      case "rj45": {
        if (!tieneAlguno(t, ["rj45", "rj-45", "rj 45"])) continue;
        if (tieneAlguno(t, ["ponchadora", "herramienta", "crimpeadora", "probador", "tester"])) continue;
        score += 50;
        if (tieneAlguno(t, ["conector", "plug", "capuchon"])) score += 10;
        break;
      }

      case "switch_poe": {
        if (!t.includes("switch") || !t.includes("poe")) continue;
        score += 45;
        if (matchPuertos(t, puertos)) score += 45;
        break;
      }

      case "rack": {
        const esRack = tieneAlguno(t, ["rack", "gabinete", "wall mount", "4u", "6u", "9u", "12u"]);
        if (!esRack) continue;
        if (tieneAlguno(t, ["fuente", "disco", "ups", "bateria", "bandeja", "peinado"])) continue;
        score += 50;
        break;
      }

      default:
        continue;
    }

    if (score <= 0) continue;
    // Pequeño desempate para preferir productos con existencia disponible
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
 * PROHIBIDO recalcular desde costo: copia literalmente precio_venta, precio_bcv y precio_tecnico.
 */
export function aplicarProductoAPartida(
  partida: PartidaArmadorCctv,
  producto: ProductoInventarioCctv
): PartidaArmadorCctv {
  return {
    ...partida,
    tipo_item: "producto",
    item_id: producto.id,
    sku: producto.codigo_sku,
    marca: producto.marca,
    foto_url: producto.foto_url ?? null,
    stock: producto.stock,
    sin_stock: producto.stock <= 0,
    sin_producto_vinculado: false,
    descripcion: producto.codigo_sku
      ? `${producto.codigo_sku} — ${producto.nombre}`
      : producto.nombre,
    precio_divisas: round2(producto.precio_venta),
    precio_bcv: round2(producto.precio_bcv),
    precio_tecnico: round2(producto.precio_tecnico),
  };
}

function crearPartidaProducto(params: {
  slot: SlotAutoCctv;
  categoria: CategoriaPartidaCctv;
  descripcionFallback: string;
  cantidad: number;
  sugerencia: string;
  notaAuto?: string;
  productos: ProductoInventarioCctv[];
  config: ConfigArmadorCctv;
  ajustarCantidadSiBobina?: number; // metros totales para convertir a bobinas de 305m si solo hay bobina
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
    sugerencia_busqueda: params.sugerencia,
    nota_auto: params.notaAuto,
    sin_producto_vinculado: true,
    sin_stock: false,
    stock: null,
    precio_divisas: 0,
    precio_bcv: 0,
    precio_tecnico: 0,
  };

  if (!match) return base;

  let cantidadFinal = Math.max(1, params.cantidad);
  let notaFinal = params.notaAuto;

  if (params.ajustarCantidadSiBobina && esBobinaCable(match)) {
    const bobinas = Math.max(1, Math.ceil(params.ajustarCantidadSiBobina / 305));
    cantidadFinal = bobinas;
    notaFinal = `${params.ajustarCantidadSiBobina} m est. → ${bobinas} bobina(s) de 305m`;
  }

  return {
    ...aplicarProductoAPartida(base, match),
    cantidad: cantidadFinal,
    nota_auto: notaFinal,
  };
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
  precioFallback: number;
  notaAuto?: string;
}): PartidaArmadorCctv {
  const s = params.servicio;
  const precioBase = s ? round2(numSeguro(s.precio_base)) : round2(params.precioFallback);
  const precioTec =
    s && s.precio_tecnico != null && numSeguro(s.precio_tecnico) > 0
      ? round2(numSeguro(s.precio_tecnico))
      : precioBase;

  return {
    id: tempId(),
    auto: true,
    slot: params.slot,
    categoria: params.categoria,
    tipo_item: "servicio",
    item_id: s && esUuidValido(s.id) ? s.id : undefined,
    sku: s?.codigo,
    descripcion: s ? `${s.concepto} (${s.unidad})` : params.descripcionFallback,
    cantidad: Math.max(1, params.cantidad),
    nota_auto: params.notaAuto,
    sin_producto_vinculado: false,
    sin_stock: false,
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
      sugerencia:
        config.tech === "analog"
          ? `${config.tipoCamara} ${config.resolucion}`
          : `IP ${config.tipoCamara} ${config.resolucion}`,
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
        sugerencia: sugCable,
        notaAuto: `${n} cám. × ${metrosPorCam} m = ${metrosTotales} m`,
        productos,
        config: { ...config, tipoCable: cableEfectivo },
        ajustarCantidadSiBobina: metrosTotales,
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
        sugerencia: "Caja",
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
          descripcionFallback: "Fuente de poder centralizada 12V (elegir del inventario)",
          cantidad: qtyFuente,
          sugerencia: "Fuente central",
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
        sugerencia: "Caja",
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
        sugerencia: "Switch PoE",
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

  for (const p of partidas) {
    const qty = Math.max(0, numSeguro(p.cantidad));
    subtotalDiv += qty * numSeguro(p.precio_divisas);
    totalBcvUsd += qty * numSeguro(p.precio_bcv);
    totalTec += qty * numSeguro(p.precio_tecnico);

    if (p.tipo_item === "producto") {
      if (p.sin_producto_vinculado) {
        cantidadSinProducto += 1;
      } else {
        if (p.sin_stock || (p.stock != null && p.stock <= 0)) {
          cantidadSinStock += 1;
        }
        if (numSeguro(p.precio_bcv) <= 0 && numSeguro(p.precio_divisas) > 0) {
          cantidadSinPrecioBcv += 1;
        }
      }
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
  };
}

/**
 * Precarga parámetros editables del armador a partir de `ordenes_trabajo.requerimiento`.
 */
export function mapearRequerimientoAConfigCctv(
  requerimiento: Record<string, unknown> | null | undefined
): { configParcial: Partial<ConfigArmadorCctv>; resumenAplicado: string[] } {
  const configParcial: Partial<ConfigArmadorCctv> = {};
  const resumenAplicado: string[] = [];

  if (!requerimiento || typeof requerimiento !== "object") {
    return { configParcial, resumenAplicado };
  }

  const req = requerimiento as Record<string, any>;
  const resp =
    req.respuestas && typeof req.respuestas === "object"
      ? (req.respuestas as Record<string, unknown>)
      : {};

  const cant = typeof resp.cantidad_camaras === "string" ? resp.cantidad_camaras : "";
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

  const ubic = typeof resp.ubicacion_camaras === "string" ? resp.ubicacion_camaras : "";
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

  const lugar = typeof resp.tipo_lugar === "string" ? resp.tipo_lugar : "";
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
