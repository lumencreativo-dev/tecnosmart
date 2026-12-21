import { supabase } from "@/lib/supabase/client";
import type { OpcionesPDFCotizacion, PlantillaCotizacionPDF } from "@/lib/types";

const STORAGE_KEY = "ts_plantillas_cotizacion_pdf_v1";
const CONFIG_CLAVE = "plantillas_cotizacion_pdf";

export const OPCIONES_PDF_POR_DEFECTO: OpcionesPDFCotizacion = {
  plantillaId: "estandar",
  mostrarRefMonedaTotal: false,
  mostrarTasaHeader: false,
  mostrarEtiquetaModoNotas: false,
  mostrarNotas: true,
  mostrarCondiciones: true,
  notasPredefinidas: [],
  condiciones: [
    { id: "c1", texto: "Equipos: 1 año de garantía de fábrica por defectos de manufactura.", activo: true },
    { id: "c2", texto: "Instalación: 2 años de garantía bajo materiales y mano de obra TecnoSmart.", activo: true },
    { id: "c3", texto: "Redes estructuradas: Hasta 5 años de garantía bajo protocolo TecnoSmart.", activo: true },
    { id: "c4", texto: "Validez comercial: Cotización válida por 48 horas hábiles a partir de su emisión.", activo: true },
    { id: "c5", texto: "Cláusula de Pago en Bs.: En caso de cancelar en Bolívares, el monto se liquidará según tasa oficial del BCV vigente al momento efectivo del pago.", activo: false },
  ],
};

export const PLANTILLAS_SISTEMA: PlantillaCotizacionPDF[] = [
  {
    id: "estandar",
    nombre: "Estándar TecnoSmart",
    descripcion: "Configuración general equilibrada (referencias BCV ocultas por defecto).",
    esSistema: true,
    opciones: OPCIONES_PDF_POR_DEFECTO,
  },
  {
    id: "starlink",
    nombre: "Starlink (Instalación & Activación)",
    descripcion: "Cláusulas para antenas satelitales, mástil, cableado UTP y activación.",
    esSistema: true,
    opciones: {
      plantillaId: "starlink",
      mostrarRefMonedaTotal: false,
      mostrarTasaHeader: false,
      mostrarEtiquetaModoNotas: false,
      mostrarNotas: true,
      mostrarCondiciones: true,
      notasPredefinidas: [
        { id: "ns1", texto: "La ubicación final de la antena está sujeta a prueba de línea de vista sin obstrucciones (0% obstáculos).", activo: true },
        { id: "ns2", texto: "No incluye obra civil mayor ni permisos de acceso en condominios.", activo: false },
      ],
      condiciones: [
        { id: "cs1", texto: "Instalación física, ponchado UTP exterior y fijación de mástil con 1 año de garantía TecnoSmart.", activo: true },
        { id: "cs2", texto: "Activación de cuenta Starlink y configuración Wi-Fi personalizada incluidas.", activo: true },
        { id: "cs3", texto: "El servicio mensual satelital es independiente de la instalación y se renueva según el plan contratado.", activo: true },
        { id: "cs4", texto: "Validez comercial: Cotización válida por 24 horas hábiles.", activo: true },
      ],
    },
  },
  {
    id: "cctv",
    nombre: "CCTV / Videovigilancia",
    descripcion: "Garantías de cámaras, grabadores DVR/NVR, discos y visualización móvil.",
    esSistema: true,
    opciones: {
      plantillaId: "cctv",
      mostrarRefMonedaTotal: false,
      mostrarTasaHeader: false,
      mostrarEtiquetaModoNotas: false,
      mostrarNotas: true,
      mostrarCondiciones: true,
      notasPredefinidas: [
        { id: "nc1", texto: "Incluye configuración de visualización remota en hasta 3 teléfonos móviles (requiere internet estable en sitio).", activo: true },
      ],
      condiciones: [
        { id: "cc1", texto: "Equipos CCTV (Cámaras / Grabadores / Discos): 1 año de garantía de fábrica.", activo: true },
        { id: "cc2", texto: "Mano de obra, canalización y conectores: 2 años de garantía de instalación TecnoSmart.", activo: true },
        { id: "cc3", texto: "Cualquier metro de cableado o canaleta adicional fuera de lo presupuestado se ajustará previo aviso al cliente.", activo: true },
        { id: "cc4", texto: "Validez comercial: Cotización válida por 48 horas hábiles.", activo: true },
      ],
    },
  },
  {
    id: "redes",
    nombre: "Redes Estructuradas & Wi-Fi",
    descripcion: "Garantía de 5 años en puntos certificados, racks y enlaces.",
    esSistema: true,
    opciones: {
      plantillaId: "redes",
      mostrarRefMonedaTotal: false,
      mostrarTasaHeader: false,
      mostrarEtiquetaModoNotas: false,
      mostrarNotas: true,
      mostrarCondiciones: true,
      notasPredefinidas: [
        { id: "nr1", texto: "Se entregará etiquetado completo de nodos en patch panel y faceplates.", activo: true },
      ],
      condiciones: [
        { id: "cr1", texto: "Cableado estructurado certificado bajo protocolo TecnoSmart: Hasta 5 años de garantía.", activo: true },
        { id: "cr2", texto: "Equipos activos (Routers, Switches, Access Points): 1 año de garantía de fábrica.", activo: true },
        { id: "cr3", texto: "Validez comercial: Cotización válida por 48 horas hábiles.", activo: true },
      ],
    },
  },
];

export async function cargarPlantillasPDF(): Promise<PlantillaCotizacionPDF[]> {
  let personalizadas: PlantillaCotizacionPDF[] = [];

  try {
    const { data } = await supabase
      .from("configuracion")
      .select("valor")
      .eq("clave", CONFIG_CLAVE)
      .maybeSingle();

    if (data?.valor) {
      const parsed = typeof data.valor === "string" ? JSON.parse(data.valor) : data.valor;
      if (Array.isArray(parsed)) personalizadas = parsed;
    }
  } catch {
    // Fallback a localStorage si no existe en BD
  }

  if (personalizadas.length === 0 && typeof window !== "undefined") {
    try {
      const local = localStorage.getItem(STORAGE_KEY);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed)) personalizadas = parsed;
      }
    } catch {}
  }

  // Combinar: si una plantilla del sistema fue sobreescrita por el usuario, priorizar la versión guardada
  const mapaPersonalizadas = new Map(personalizadas.map((p) => [p.id, p]));
  const resultado: PlantillaCotizacionPDF[] = PLANTILLAS_SISTEMA.map(
    (sys) => mapaPersonalizadas.get(sys.id) || sys
  );
  personalizadas.forEach((p) => {
    if (!PLANTILLAS_SISTEMA.some((s) => s.id === p.id)) {
      resultado.push(p);
    }
  });

  return resultado;
}

export async function guardarPlantillasPDF(plantillas: PlantillaCotizacionPDF[]): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(plantillas));
    } catch {}
  }

  try {
    await supabase
      .from("configuracion")
      .upsert(
        { clave: CONFIG_CLAVE, valor: JSON.stringify(plantillas) },
        { onConflict: "clave" }
      );
  } catch (e) {
    console.warn("No se pudo persistir plantillas en Supabase:", e);
  }
}
