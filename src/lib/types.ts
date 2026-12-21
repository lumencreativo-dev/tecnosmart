// ─────────────────────────────────────────────────────────────
// lib/types.ts — Interfaces globales TecnoSmart
// ─────────────────────────────────────────────────────────────

export interface Categoria {
  id: string;
  nombre: string;
  descripcion?: string;
}

export interface Producto {
  id: string;
  codigo_sku: string;
  nombre: string;
  categoria_id?: string;
  marca?: string;
  precio_costo: number;
  precio_venta: number;
  precio_bcv?: number;       // Precio en USD base para liquidación formal a Tasa BCV (Bolívares)
  precio_tecnico?: number;   // Precio especial para técnicos
  margen_bloqueado?: boolean;// Si el producto tiene el margen protegido contra cambios globales
  margen_individual?: number;// Porcentaje de margen fijado individualmente
  stock: number;
  datasheet_url?: string;
  especificaciones_json?: Record<string, unknown>;
  activo: boolean;
}

export interface ServicioManoObra {
  id: string;
  codigo: string;
  concepto: string;
  precio_base: number;
  precio_max?: number;
  precio_tecnico?: number;   // Precio especial para técnicos
  unidad: string;
  categoria?: string;
  detalles?: string;
  activo?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Cliente {
  id?: string;
  empresa?: string;
  rif_cedula?: string;
  contacto: string;
  email?: string;
  telefono?: string;
  direccion?: string;
  tipo?: "cliente_normal" | "tecnico";  // Tipo para precios diferenciados
  notas?: string;
  acepta_promociones?: boolean;
  es_contribuyente_especial?: boolean; // Contribuyente Especial / Agente de Retención
  retencion_iva_pct?: number;          // % sugerido de retención IVA (ej. 75, 100)
  retencion_islr_pct?: number;         // % sugerido de retención ISLR (ej. 2)
}

export type TipoItem = "producto" | "servicio";

// ── Modos de Cotización & Moneda en Venezuela ────────────────
export type ModoCotizacion = 
  | "USD_DIVISAS" // Dólares en efectivo/Zelle: utiliza margen de divisas (precio_venta)
  | "USD_BCV"     // Dólares Ref. BCV: se emite en $, pero usa margen alto BCV (precio_bcv)
  | "VES";        // Bolívares: se emite en Bs., usa margen alto BCV (precio_bcv * tasaBcv)

export interface LineaDetalle {
  id: string; // UUID temporal en cliente
  tipo_item: TipoItem;
  item_id?: string;
  descripcion: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number; // computed
  // Precios base para recálculo dinámico al cambiar entre modos de cotización
  precio_divisas?: number; // Precio base en $ con margen habitual de divisas
  precio_bcv?: number;     // Precio base en $ con margen de bolívares / BCV
  precio_tecnico?: number; // Precio especial para gremio técnico
}

export interface ResumenCotizacion {
  subtotal: number;
  descuento: number;
  baseImponible?: number;
  // IVA
  aplicaIva?: boolean;
  ivaPct?: number;
  ivaMonto?: number;
  // Total bruto (Base + IVA)
  total: number;
  anticipo: number; // 70% si aplica esquema
  saldo: number;    // 30%
  aplicaEsquemaPago: boolean;
  // Moneda y tasa de cambio
  moneda?: "USD" | "VES";
  modoCotizacion?: ModoCotizacion;
  tasaBcv?: number;
  // Retenciones fiscales
  aplicaRetenciones?: boolean;
  aplicaRetencionIva?: boolean;
  retencionIvaPct?: number;
  retencionIvaMonto?: number;
  aplicaRetencionIslr?: boolean;
  retencionIslrPct?: number;
  retencionIslrMonto?: number;
  totalNeto?: number;
}

// ── Configuración Estratégica de Visibilidad y Plantillas PDF ──
export interface ItemTextoPDF {
  id: string;
  texto: string;
  activo: boolean;
}

export interface OpcionesPDFCotizacion {
  plantillaId?: string;
  mostrarRefMonedaTotal: boolean;    // Ref. en Bs. o USD debajo del Total (OFF por defecto)
  mostrarTasaHeader: boolean;        // Tasa BCV del día en el encabezado (OFF por defecto)
  mostrarEtiquetaModoNotas: boolean; // Etiqueta [Cotización emitida en ...] (OFF por defecto)
  mostrarNotas: boolean;             // Bloque Notas / Observaciones en PDF
  mostrarCondiciones: boolean;       // Bloque Condiciones & Garantías en PDF
  notasPredefinidas: ItemTextoPDF[]; // Notas con switch ON/OFF individual
  condiciones: ItemTextoPDF[];       // Condiciones con switch ON/OFF individual
}

export interface PlantillaCotizacionPDF {
  id: string;
  nombre: string;
  descripcion?: string;
  esSistema?: boolean;
  opciones: OpcionesPDFCotizacion;
}

// ─────────────────────────────────────────────────────────────
// GESTIÓN ESPECIALIZADA DE FLOTA STARLINK
// ─────────────────────────────────────────────────────────────

export interface StarlinkSetupItemAdicional {
  id: string;
  concepto: string;
  cantidad: number;
  precio_unitario: number;
}

export interface StarlinkSetupInfo {
  tipo_puesta_en_marcha?: "instalacion_y_activacion" | "solo_activacion";
  incluir_instalacion?: boolean;
  costo_instalacion?: number;
  incluir_activacion?: boolean;
  costo_activacion?: number;
  requiere_equipos_red?: boolean;
  cantidad_equipos_red?: number;
  tipos_equipos_red?: string[];
  precio_unitario_equipo_red?: number;
  requiere_cableado_utp?: boolean;
  metros_utp?: number;
  precio_metro_utp?: number;
  requiere_router_nuevo?: boolean;
  requiere_mastil_especial?: boolean;
  detalle_red_cliente?: string;
  acepto_alcance?: boolean;
  otros_adicionales?: StarlinkSetupItemAdicional[];
  setup_facturado?: boolean;
  setup_total_usd?: number;
  notas_instalador?: string;
}

export interface StarlinkMetadata {
  wifi_ssid?: string;
  wifi_password?: string;
  correo_starlink?: string;
  clave_starlink?: string;
  plan_starlink?: string;
  dia_corte?: number | string;
  direccion_instalacion?: string;
  kit_serial?: string;
  fee_soporte?: number;
  es_vip?: boolean;
  cedula_frontal_url?: string;
  cedula_trasera_url?: string;
  notas_soporte?: string;
  ubicacion_detalles?: string;
  solicitud_origen_id?: string;
  setup_info?: StarlinkSetupInfo;
}

export function isStarlinkSubscription(sub: {
  servicios_recurrentes?: { nombre?: string } | null;
  equipo_serial?: string | null;
  credenciales_notas?: string | null;
}): boolean {
  const nombre = sub.servicios_recurrentes?.nombre?.toLowerCase() || "";
  if (nombre.includes("starlink")) return true;
  const serial = sub.equipo_serial?.toLowerCase() || "";
  if (serial.includes("kit") || serial.includes("starlink")) return true;
  const notas = sub.credenciales_notas?.toLowerCase() || "";
  if (notas.includes("kit4m") || notas.includes("<!--starlink_data")) return true;
  return false;
}

export function extractStarlinkData(sub: {
  credenciales_notas?: string | null;
  credenciales_usuario?: string | null;
  credenciales_clave?: string | null;
  equipo_serial?: string | null;
  costo_base?: number | null;
  monto?: number | null;
  servicios_recurrentes?: { nombre?: string; precio_sugerido?: number } | null;
  clientes?: { direccion?: string } | null;
  proximo_pago?: string | null;
}): StarlinkMetadata {
  let meta: StarlinkMetadata = {};
  const rawNotas = sub.credenciales_notas || "";

  if (rawNotas) {
    try {
      const match = rawNotas.match(/<!--STARLINK_DATA:([\s\S]*?)-->/i);
      if (match && match[1]) {
        meta = JSON.parse(match[1]);
      } else if (rawNotas.trim().startsWith("{") && rawNotas.trim().endsWith("}")) {
        meta = JSON.parse(rawNotas.trim());
      }
    } catch {
      // Ignorar error de parseo si es texto libre
    }
  }

  // Fallbacks automáticos desde las columnas existentes si no vienen en el JSON
  if (!meta.correo_starlink && sub.credenciales_usuario) {
    meta.correo_starlink = sub.credenciales_usuario;
  }
  if (!meta.clave_starlink && sub.credenciales_clave) {
    meta.clave_starlink = sub.credenciales_clave;
  }

  // Serial KIT: buscar en equipo_serial o inferir de notas como "KIT4M070688358RG"
  if (!meta.kit_serial) {
    if (sub.equipo_serial) {
      meta.kit_serial = sub.equipo_serial;
    } else {
      const kitMatch = rawNotas.match(/(KIT[0-9A-Z]+)/i);
      if (kitMatch && kitMatch[1]) {
        meta.kit_serial = kitMatch[1];
      }
    }
  }

  // Dirección de instalación fallback
  if (!meta.direccion_instalacion && sub.clientes?.direccion) {
    meta.direccion_instalacion = sub.clientes.direccion;
  }

  // Día de corte mensual fallback desde proximo_pago
  if (!meta.dia_corte && sub.proximo_pago) {
    try {
      const d = new Date(sub.proximo_pago);
      if (!isNaN(d.getDate())) {
        meta.dia_corte = d.getUTCDate();
      }
    } catch {}
  }

  // Plan Starlink fallback
  if (!meta.plan_starlink && sub.servicios_recurrentes?.nombre) {
    meta.plan_starlink = sub.servicios_recurrentes.nombre;
  }

  // Status VIP ($0) vs Regular ($10)
  const montoNum = Number(sub.monto || 0);
  if (meta.es_vip === undefined) {
    meta.es_vip = montoNum <= 0;
  }

  if (meta.fee_soporte === undefined) {
    if (meta.es_vip) {
      meta.fee_soporte = 0;
    } else {
      const costo = Number(sub.costo_base || 0);
      const diff = montoNum - costo;
      meta.fee_soporte = diff > 0 ? diff : 10;
    }
  }

  // Si en notas quedó texto humano adicional
  if (!meta.notas_soporte) {
    const cleanedNotes = rawNotas.replace(/<!--STARLINK_DATA:[\s\S]*?-->/gi, "").trim();
    if (cleanedNotes && !cleanedNotes.startsWith("KIT")) {
      meta.notas_soporte = cleanedNotes;
    }
  }

  return meta;
}

export function packStarlinkData(meta: StarlinkMetadata, humanNotes?: string): string {
  const json = JSON.stringify(meta);
  const cleanHuman = (humanNotes || "").replace(/<!--STARLINK_DATA:[\s\S]*?-->/gi, "").trim();
  return cleanHuman ? `${cleanHuman}\n\n<!--STARLINK_DATA:${json}-->` : `<!--STARLINK_DATA:${json}-->`;
}

export interface SolicitudStarlink {
  id?: string;
  nombre_completo: string;
  cedula_rif: string;
  telefono: string;
  email?: string;
  direccion: string;
  coordenadas_gps?: string;
  plan_deseado: string;
  kit_serial?: string;
  wifi_ssid_preferido?: string;
  wifi_password_preferido?: string;
  cedula_frontal_url?: string;
  cedula_trasera_url?: string;
  notas?: string;
  setup_info?: StarlinkSetupInfo;
  estado: "pendiente" | "en_proceso" | "activada" | "rechazada";
  origen?: "web_cliente" | "asistida_tienda";
  created_at?: string;
  updated_at?: string;
}


