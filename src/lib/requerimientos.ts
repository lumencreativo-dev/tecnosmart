// ─────────────────────────────────────────────────────────────────────────────
// src/lib/requerimientos.ts
// Configuración única y reutilizable del cuestionario de requerimientos
// (usada en Nueva Misión y reutilizable en el futuro formulario público)
// ─────────────────────────────────────────────────────────────────────────────

export type TipoPregunta = "single" | "multi" | "text";

export interface PreguntaRequerimiento {
  id: string;
  etiqueta: string;
  tipo: TipoPregunta;
  opciones?: string[];
  placeholder?: string;
}

export type CategoriaRequerimiento =
  | "cctv"
  | "starlink"
  | "redes"
  | "soporte"
  | "domotica"
  | "respaldo"
  | "otro";

export interface ConfigCategoriaRequerimiento {
  id: CategoriaRequerimiento;
  titulo: string;
  preguntas: PreguntaRequerimiento[];
}

export interface DatosRequerimiento {
  categoria: CategoriaRequerimiento;
  servicio: string;
  respuestas: Record<string, string | string[]>;
  urgencia?: "Normal" | "Urgente";
  zona?: string;
}

export const CONFIG_REQUERIMIENTOS: Record<CategoriaRequerimiento, ConfigCategoriaRequerimiento> = {
  cctv: {
    id: "cctv",
    titulo: "Detalles para Cámaras / CCTV",
    preguntas: [
      {
        id: "tipo_lugar",
        etiqueta: "Tipo de lugar",
        tipo: "single",
        opciones: ["Casa", "Negocio", "Finca", "Galpón", "Otro"],
      },
      {
        id: "ubicacion_camaras",
        etiqueta: "¿Dónde irán las cámaras?",
        tipo: "single",
        opciones: ["Interior", "Exterior", "Ambas"],
      },
      {
        id: "cantidad_camaras",
        etiqueta: "¿Cuántas cámaras aprox.?",
        tipo: "single",
        opciones: ["1-4", "5-8", "9-16", "Más de 16", "No sé"],
      },
      {
        id: "estado_equipos",
        etiqueta: "¿Ya tiene cámaras o es desde cero?",
        tipo: "single",
        opciones: ["Ya tiene cámaras", "Desde cero"],
      },
      {
        id: "internet_sitio",
        etiqueta: "¿Hay internet en el sitio?",
        tipo: "single",
        opciones: ["Sí", "No", "No sé"],
      },
      {
        id: "ver_telefono",
        etiqueta: "¿Quiere verlas desde el teléfono?",
        tipo: "single",
        opciones: ["Sí", "No"],
      },
    ],
  },
  starlink: {
    id: "starlink",
    titulo: "Detalles para Starlink",
    preguntas: [
      {
        id: "suministro_equipo",
        etiqueta: "¿Ya tiene el equipo o hay que suministrarlo?",
        tipo: "single",
        opciones: ["Ya tiene el equipo", "Hay que suministrarlo"],
      },
      {
        id: "lugar_instalacion",
        etiqueta: "¿Dónde se instalaría?",
        tipo: "single",
        opciones: ["Techo", "Poste", "Suelo", "No sé"],
      },
      {
        id: "obstrucciones",
        etiqueta: "¿Hay árboles o edificios que tapen el cielo?",
        tipo: "single",
        opciones: ["Sí", "No", "No sé"],
      },
      {
        id: "cantidad_dispositivos",
        etiqueta: "¿Cuántas personas/equipos se conectarán?",
        tipo: "single",
        opciones: ["1-5", "6-15", "Más de 15"],
      },
      {
        id: "respaldo_energia",
        etiqueta: "¿Necesita respaldo de energía?",
        tipo: "single",
        opciones: ["Sí", "No"],
      },
    ],
  },
  redes: {
    id: "redes",
    titulo: "Detalles para Redes / Wi-Fi",
    preguntas: [
      {
        id: "problema_red",
        etiqueta: "¿Cuál es el problema o necesidad?",
        tipo: "single",
        opciones: ["No llega la señal", "Se cae", "Lento", "Desde cero", "Otro"],
      },
      {
        id: "tamano_lugar",
        etiqueta: "Tamaño del lugar",
        tipo: "single",
        opciones: ["Pequeño", "Mediano", "Grande"],
      },
      {
        id: "cantidad_equipos",
        etiqueta: "¿Cuántos equipos se conectan?",
        tipo: "single",
        opciones: ["1-10", "11-30", "Más de 30"],
      },
      {
        id: "tiene_internet",
        etiqueta: "¿Hay fibra o internet contratado?",
        tipo: "single",
        opciones: ["Sí", "No"],
      },
    ],
  },
  soporte: {
    id: "soporte",
    titulo: "Detalles de Soporte / Falla",
    preguntas: [
      {
        id: "equipo_falla",
        etiqueta: "¿Qué dejó de funcionar?",
        tipo: "single",
        opciones: ["Cámara", "Grabador", "Internet", "Starlink", "Otro"],
      },
      {
        id: "sintoma",
        etiqueta: "¿Qué pasa?",
        tipo: "single",
        opciones: ["No se ve en el teléfono", "Apagado", "Imagen borrosa", "Sin internet", "Otro"],
      },
      {
        id: "desde_cuando",
        etiqueta: "¿Desde cuándo?",
        tipo: "single",
        opciones: ["Hoy", "Esta semana", "Más tiempo"],
      },
      {
        id: "probo_reiniciar",
        etiqueta: "¿Ya probó reiniciar?",
        tipo: "single",
        opciones: ["Sí", "No"],
      },
    ],
  },
  domotica: {
    id: "domotica",
    titulo: "Detalles para Domótica",
    preguntas: [
      {
        id: "automatizar",
        etiqueta: "¿Qué quiere automatizar?",
        tipo: "multi",
        opciones: ["Luces", "Portón", "Cerradura", "Aire acondicionado", "Otro"],
      },
      {
        id: "estado_equipos",
        etiqueta: "¿Ya tiene equipos o es desde cero?",
        tipo: "single",
        opciones: ["Ya tiene equipos", "Desde cero"],
      },
      {
        id: "wifi_estable",
        etiqueta: "¿Hay Wi-Fi estable?",
        tipo: "single",
        opciones: ["Sí", "No", "No sé"],
      },
    ],
  },
  respaldo: {
    id: "respaldo",
    titulo: "Detalles para Respaldo Energético",
    preguntas: [
      {
        id: "que_respaldar",
        etiqueta: "¿Qué necesita respaldar?",
        tipo: "multi",
        opciones: ["Cámaras", "Internet", "Nevera", "Toda la casa o negocio"],
      },
      {
        id: "horas_autonomia",
        etiqueta: "Horas de autonomía",
        tipo: "single",
        opciones: ["2-4", "5-8", "Más de 8", "No sé"],
      },
      {
        id: "tiene_inversor",
        etiqueta: "¿Ya tiene inversor o baterías?",
        tipo: "single",
        opciones: ["Sí", "No"],
      },
    ],
  },
  otro: {
    id: "otro",
    titulo: "Detalles del requerimiento",
    preguntas: [
      {
        id: "detalle_libre",
        etiqueta: "Cuéntenos qué necesita",
        tipo: "text",
        placeholder: "Describe brevemente qué equipos, servicio o solución necesitas...",
      },
    ],
  },
};

export function resolverCategoriaRequerimiento(
  servicio?: string | null,
  tipoMision?: string | null
): CategoriaRequerimiento {
  const s = (servicio || "").toLowerCase().trim();
  if (s.includes("cctv") || s.includes("cámara") || s.includes("camara")) return "cctv";
  if (s.includes("starlink")) return "starlink";
  if (s.includes("red") || s.includes("wi-fi") || s.includes("wifi") || s.includes("fibra")) return "redes";
  if (s.includes("soporte") || s.includes("falla") || s.includes("mantenimiento")) return "soporte";
  if (s.includes("domótica") || s.includes("domotica")) return "domotica";
  if (s.includes("respaldo") || s.includes("energ") || s.includes("eléctr") || s.includes("electr")) return "respaldo";
  if (tipoMision === "soporte" && !s) return "soporte";
  return "otro";
}

export function generarResumenRequerimiento(datos: DatosRequerimiento): string {
  const { categoria, servicio, respuestas, urgencia, zona } = datos;
  const partes: string[] = [];

  if (categoria === "cctv") {
    const lugar = respuestas.tipo_lugar as string;
    const ubic = respuestas.ubicacion_camaras as string;
    const cant = respuestas.cantidad_camaras as string;
    const eq = respuestas.estado_equipos as string;
    const net = respuestas.internet_sitio as string;
    const tel = respuestas.ver_telefono as string;

    const head = lugar ? `CCTV en ${lugar.toLowerCase()}` : "CCTV";
    const sub: string[] = [head];
    if (ubic) sub.push(ubic === "Ambas" ? "interior y exterior" : ubic.toLowerCase());
    if (cant) sub.push(cant === "No sé" ? "cantidad por definir" : `${cant} cámaras`);
    if (eq) sub.push(eq.toLowerCase());
    if (net) sub.push(net === "Sí" ? "con internet" : net === "No" ? "sin internet" : "internet por confirmar");
    if (tel === "Sí") sub.push("ver desde el teléfono");
    if (tel === "No") sub.push("sin vista en teléfono");
    if (sub.length > 1 || lugar) partes.push(sub.join(", "));
  } else if (categoria === "starlink") {
    const sub: string[] = ["Starlink"];
    if (respuestas.suministro_equipo) sub.push(String(respuestas.suministro_equipo).toLowerCase());
    if (respuestas.lugar_instalacion) sub.push(`en ${String(respuestas.lugar_instalacion).toLowerCase()}`);
    if (respuestas.obstrucciones === "Sí") sub.push("con posibles obstrucciones");
    if (respuestas.obstrucciones === "No") sub.push("cielo despejado");
    if (respuestas.cantidad_dispositivos) sub.push(`${respuestas.cantidad_dispositivos} equipos`);
    if (respuestas.respaldo_energia === "Sí") sub.push("con respaldo de energía");
    if (sub.length > 1) partes.push(sub.join(", "));
  } else if (categoria === "redes") {
    const sub: string[] = [servicio || "Redes / Wi-Fi"];
    if (respuestas.problema_red) sub.push(String(respuestas.problema_red).toLowerCase());
    if (respuestas.tamano_lugar) sub.push(`lugar ${String(respuestas.tamano_lugar).toLowerCase()}`);
    if (respuestas.cantidad_equipos) sub.push(`${respuestas.cantidad_equipos} equipos`);
    if (respuestas.tiene_internet) {
      sub.push(respuestas.tiene_internet === "Sí" ? "con internet contratado" : "sin internet contratado");
    }
    if (sub.length > 1) partes.push(sub.join(", "));
  } else if (categoria === "soporte") {
    const sub: string[] = ["Soporte técnico"];
    if (respuestas.equipo_falla) sub.push(String(respuestas.equipo_falla).toLowerCase());
    if (respuestas.sintoma) sub.push(String(respuestas.sintoma).toLowerCase());
    if (respuestas.desde_cuando) sub.push(`desde ${String(respuestas.desde_cuando).toLowerCase()}`);
    if (respuestas.probo_reiniciar) {
      sub.push(respuestas.probo_reiniciar === "Sí" ? "ya reinició" : "no ha reiniciado");
    }
    if (sub.length > 1) partes.push(sub.join(", "));
  } else if (categoria === "domotica") {
    const sub: string[] = ["Domótica"];
    const auto = respuestas.automatizar;
    if (Array.isArray(auto) && auto.length > 0) sub.push(auto.join(", ").toLowerCase());
    if (respuestas.estado_equipos) sub.push(String(respuestas.estado_equipos).toLowerCase());
    if (respuestas.wifi_estable) sub.push(`Wi-Fi estable: ${String(respuestas.wifi_estable).toLowerCase()}`);
    if (sub.length > 1) partes.push(sub.join(", "));
  } else if (categoria === "respaldo") {
    const sub: string[] = ["Respaldo energético"];
    const que = respuestas.que_respaldar;
    if (Array.isArray(que) && que.length > 0) sub.push(`para ${que.join(", ").toLowerCase()}`);
    if (respuestas.horas_autonomia) sub.push(`autonomía ${respuestas.horas_autonomia} h`);
    if (respuestas.tiene_inversor) {
      sub.push(respuestas.tiene_inversor === "Sí" ? "ya tiene inversor/baterías" : "sin inversor/baterías");
    }
    if (sub.length > 1) partes.push(sub.join(", "));
  } else {
    const libre = (respuestas.detalle_libre as string) || "";
    if (libre.trim()) {
      partes.push(servicio && servicio !== "Otro" ? `${servicio}: ${libre.trim()}` : libre.trim());
    }
  }

  if (urgencia) partes.push(urgencia);
  if (zona && zona.trim()) partes.push(`Zona: ${zona.trim()}`);

  return partes.join(". ");
}

export function formatearRequerimientoParaDetalle(
  req?: Record<string, unknown> | null
): Array<{ etiqueta: string; valor: string }> {
  if (!req || typeof req !== "object") return [];
  const categoria = (req.categoria as CategoriaRequerimiento) || "otro";
  const cfg = CONFIG_REQUERIMIENTOS[categoria] || CONFIG_REQUERIMIENTOS.otro;
  const respuestas = (req.respuestas as Record<string, unknown>) || {};
  const filas: Array<{ etiqueta: string; valor: string }> = [];

  cfg.preguntas.forEach((p) => {
    const val = respuestas[p.id];
    if (Array.isArray(val) && val.length > 0) {
      filas.push({ etiqueta: p.etiqueta, valor: val.join(", ") });
    } else if (typeof val === "string" && val.trim()) {
      filas.push({ etiqueta: p.etiqueta, valor: val.trim() });
    }
  });

  if (typeof req.urgencia === "string" && req.urgencia.trim()) {
    filas.push({ etiqueta: "Urgencia", valor: req.urgencia.trim() });
  }
  if (typeof req.zona === "string" && req.zona.trim()) {
    filas.push({ etiqueta: "Zona del sitio", valor: req.zona.trim() });
  }

  return filas;
}
