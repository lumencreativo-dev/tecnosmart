"use client";

import { useState } from "react";
import Image from "next/image";
import {
  Satellite,
  Wifi,
  ShieldCheck,
  MapPin,
  Camera,
  CheckCircle2,
  AlertTriangle,
  Send,
  Lock,
  Phone,
  Mail,
  User,
  FileText,
  Sparkles,
  ArrowRight,
  Upload,
  Box,
  Wrench,
  Router,
  Cable,
} from "lucide-react";
import { guardarSolicitudStarlink } from "@/lib/starlinkSolicitudes";
import {
  STARLINK_SETUP_TARIFAS,
  STARLINK_SOPORTE_WHATSAPP,
  TIPOS_EQUIPOS_RED,
  crearSetupPorDefecto,
  formatTarifaPublica,
} from "@/lib/starlinkSetupConfig";
import type { StarlinkSetupInfo } from "@/lib/types";

const PLANES = [
  {
    id: "residencial",
    nombre: "Starlink Residencial",
    precio: "$50",
    periodo: "mes",
    badge: "Más Popular",
    desc: "Internet de alta velocidad para hogares, fincas, haciendas y comercios fijos.",
  },
  {
    id: "itinerante_100gb",
    nombre: "Starlink Itinerante 100GB",
    precio: "$70",
    periodo: "mes",
    badge: "Portátil",
    desc: "Ideal para camionetas, viajes, botes o ubicaciones temporales (100GB de alta velocidad).",
  },
  {
    id: "itinerante_ilimitado",
    nombre: "Starlink Itinerante Ilimitado",
    precio: "$120",
    periodo: "mes",
    badge: "Movilidad Total",
    desc: "Datos ilimitados para trabajo continuo en movimiento o zonas rurales remotas.",
  },
];

// Comprimir imagen a base64 ligero antes de enviar
async function comprimirImagen(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = document.createElement("img");
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 1200;
        let width = img.width;
        let height = img.height;

        if (width > MAX_WIDTH) {
          height = Math.round((height * MAX_WIDTH) / width);
          width = MAX_WIDTH;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);

        // Calidad media para no saturar memoria ni red (aprox 150KB - 250KB)
        const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
        resolve(dataUrl);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

export default function StarlinkOnboardingPage() {
  // Datos del formulario
  const [nombreCompleto, setNombreCompleto] = useState("");
  const [cedulaRif, setCedulaRif] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [direccion, setDireccion] = useState("");
  const [coordenadasGps, setCoordenadasGps] = useState("");
  const [obteniendoGps, setObteniendoGps] = useState(false);
  const [planDeseado, setPlanDeseado] = useState(PLANES[0].nombre);
  const [kitSerial, setKitSerial] = useState("");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [notas, setNotas] = useState("");

  // Alcance de puesta en marcha y adicionales de red
  const [tipoPuestaEnMarcha, setTipoPuestaEnMarcha] = useState<"instalacion_y_activacion" | "solo_activacion">(
    "instalacion_y_activacion"
  );
  const [requiereEquiposRed, setRequiereEquiposRed] = useState(false);
  const [cantidadEquiposRed, setCantidadEquiposRed] = useState(1);
  const [tiposEquiposRed, setTiposEquiposRed] = useState<string[]>([]);
  const [requiereCableadoUtp, setRequiereCableadoUtp] = useState(false);
  const [requiereRouterNuevo, setRequiereRouterNuevo] = useState(false);
  const [requiereMastilEspecial, setRequiereMastilEspecial] = useState(false);
  const [detalleRedCliente, setDetalleRedCliente] = useState("");
  const [aceptoAlcance, setAceptoAlcance] = useState(false);

  // Fotos de cédula
  const [fotoFrontal, setFotoFrontal] = useState<string | null>(null);
  const [fotoTrasera, setFotoTrasera] = useState<string | null>(null);
  const [procesandoFoto, setProcesandoFoto] = useState(false);

  // Estados de envío
  const [enviando, setEnviando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [enviadoExitoso, setEnviadoExitoso] = useState(false);

  // Capturar coordenadas GPS del teléfono
  const capturarGps = () => {
    if (!navigator.geolocation) {
      alert("Tu dispositivo no soporta geolocalización.");
      return;
    }
    setObteniendoGps(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
        setCoordenadasGps(coords);
        setObteniendoGps(false);
      },
      (error) => {
        console.error("Error GPS:", error);
        alert("No se pudo obtener la ubicación GPS. Por favor escribe tu dirección detallada.");
        setObteniendoGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Manejar subida de foto frontal
  const handleFotoFrontal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setProcesandoFoto(true);
      const b64 = await comprimirImagen(file);
      setFotoFrontal(b64);
    } catch (err) {
      console.error(err);
      alert("Error al procesar la imagen frontal. Intenta con otra foto.");
    } finally {
      setProcesandoFoto(false);
    }
  };

  // Manejar subida de foto trasera
  const handleFotoTrasera = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setProcesandoFoto(true);
      const b64 = await comprimirImagen(file);
      setFotoTrasera(b64);
    } catch (err) {
      console.error(err);
      alert("Error al procesar la imagen trasera. Intenta con otra foto.");
    } finally {
      setProcesandoFoto(false);
    }
  };

  // Enviar formulario
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombreCompleto.trim() || !cedulaRif.trim() || !telefono.trim() || !direccion.trim()) {
      setErrorMsg("Por favor completa los campos obligatorios (*).");
      return;
    }

    if (!aceptoAlcance) {
      setErrorMsg("Por favor confirma que comprendes el alcance de instalación, activación y equipos adicionales.");
      return;
    }

    setEnviando(true);
    setErrorMsg(null);

    const setupBase = crearSetupPorDefecto(tipoPuestaEnMarcha);
    const setupInfo: StarlinkSetupInfo = {
      ...setupBase,
      requiere_equipos_red: requiereEquiposRed,
      cantidad_equipos_red: requiereEquiposRed ? cantidadEquiposRed : 0,
      tipos_equipos_red: requiereEquiposRed ? tiposEquiposRed : [],
      requiere_cableado_utp: requiereCableadoUtp,
      requiere_router_nuevo: requiereRouterNuevo,
      requiere_mastil_especial: requiereMastilEspecial,
      detalle_red_cliente: detalleRedCliente.trim() || undefined,
      acepto_alcance: aceptoAlcance,
    };

    const res = await guardarSolicitudStarlink({
      nombre_completo: nombreCompleto.trim(),
      cedula_rif: cedulaRif.trim(),
      telefono: telefono.trim(),
      email: email.trim() || undefined,
      direccion: direccion.trim(),
      coordenadas_gps: coordenadasGps || undefined,
      plan_deseado: planDeseado,
      kit_serial: kitSerial.trim() || undefined,
      wifi_ssid_preferido: wifiSsid.trim() || undefined,
      wifi_password_preferido: wifiPassword.trim() || undefined,
      cedula_frontal_url: fotoFrontal || undefined,
      cedula_trasera_url: fotoTrasera || undefined,
      notas: notas.trim() || undefined,
      setup_info: setupInfo,
      estado: "pendiente",
      origen: "web_cliente",
    });

    setEnviando(false);

    if (res.success) {
      setEnviadoExitoso(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setErrorMsg(res.error || "Ocurrió un error al enviar tus datos. Por favor inténtalo de nuevo.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4 sm:px-6 font-sans">
      <div className="max-w-2xl mx-auto space-y-6">

        {/* ── HEADER CORPORATIVO ── */}
        <div className="text-center space-y-3 bg-slate-900/80 border border-slate-800 rounded-3xl p-6 shadow-xl backdrop-blur-sm">
          <div className="inline-flex items-center gap-2 bg-[#c9242b]/15 border border-[#c9242b]/30 px-3 py-1 rounded-full text-[#ff4d4d] text-xs font-black tracking-wider uppercase">
            <Satellite className="w-3.5 h-3.5" />
            <span>TecnoSmart VZL C.A.</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Activación de Internet Starlink
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto">
            Por favor completa este formulario con los datos del titular para registrar y activar oficialmente tu antena satelital.
          </p>

          <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-xl border border-emerald-500/20">
            <Lock className="w-3 h-3" />
            <span>Tus datos y documentos están protegidos con cifrado de seguridad</span>
          </div>
        </div>

        {/* ── PANTALLA DE ÉXITO ── */}
        {enviadoExitoso ? (
          <div className="bg-slate-900 border border-emerald-500/30 rounded-3xl p-8 text-center space-y-5 shadow-2xl animate-fade-in">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-black text-white">
                ¡Solicitud Recibida con Éxito!
              </h2>
              <p className="text-sm text-slate-300 max-w-md mx-auto">
                Muchas gracias, <strong className="text-white">{nombreCompleto}</strong>. Tus datos han sido registrados en nuestro sistema de activación.
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto pt-2">
                Nuestro equipo técnico en Tinaquillo procederá a verificar tu antena y te contactaremos por WhatsApp ({telefono}) para entregarte la Ficha Técnica oficial con tus credenciales y acceso WiFi.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                href={`https://wa.me/${STARLINK_SOPORTE_WHATSAPP}?text=${encodeURIComponent(
                  `Hola TecnoSmart VZL, acabo de enviar mi formulario de activación Starlink a nombre de *${nombreCompleto}* (C.I. ${cedulaRif}). Quedo atento a la confirmación.`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all"
              >
                <span>Avisar por WhatsApp</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        ) : (
          /* ── FORMULARIO PRINCIPAL ── */
          <form onSubmit={handleSubmit} className="space-y-6">
            {errorMsg && (
              <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-2xl text-xs text-red-400 flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* ── PASO 1: DATOS DEL TITULAR ── */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 shadow-lg">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                <User className="w-4 h-4 text-[#c9242b]" />
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  1. Datos del Titular del Servicio
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Nombre y Apellido Completo *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Carlos Mendoza o Agropecuaria El Roble C.A."
                    value={nombreCompleto}
                    onChange={(e) => setNombreCompleto(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#c9242b] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Cédula de Identidad o RIF *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: V-20.123.456 o J-12345678-0"
                    value={cedulaRif}
                    onChange={(e) => setCedulaRif(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#c9242b] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Teléfono con WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="Ej: 0414-1234567"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#c9242b] transition-colors"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Correo Electrónico Personal (Opcional)
                  </label>
                  <input
                    type="email"
                    placeholder="ejemplo@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#c9242b] transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* ── PASO 2: FOTOS DE LA CÉDULA (KYC) ── */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 shadow-lg">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                <FileText className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  2. Documento de Identidad (Cédula de Identidad)
                </h3>
              </div>

              {/* Alerta de legibilidad */}
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3.5 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-200/90 space-y-1">
                  <p className="font-bold text-amber-300">Requisito obligatorio de Starlink:</p>
                  <p className="text-[11px] leading-relaxed">
                    Puedes <strong>tomar la foto directamente</strong> con tu cámara o <strong>subir una imagen</strong> desde tu galería. Asegúrate de que la foto tenga buena luz, sin reflejos ni sombras, y que el número de cédula y los 4 bordes sean 100% legibles.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                {/* Foto Frontal */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300">
                    Cédula — Cara Frontal (Delantera) *
                  </label>
                  {fotoFrontal ? (
                    <div className="relative border border-emerald-500/40 rounded-2xl overflow-hidden bg-slate-950 aspect-[3/2] flex items-center justify-center group">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={fotoFrontal} alt="Cédula Frontal" className="object-cover w-full h-full" />
                      <button
                        type="button"
                        onClick={() => setFotoFrontal(null)}
                        className="absolute bottom-2 right-2 px-2.5 py-1 bg-red-600/90 hover:bg-red-600 text-white text-[10px] font-bold rounded-lg shadow"
                      >
                        Cambiar foto
                      </button>
                    </div>
                  ) : (
                    <label className="border-2 border-dashed border-slate-700 hover:border-[#c9242b] rounded-2xl aspect-[3/2] flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-colors bg-slate-950/60 hover:bg-slate-950">
                      <Camera className="w-8 h-8 text-slate-500 mb-2" />
                      <span className="text-xs font-bold text-slate-200">Tomar foto o subir frontal</span>
                      <span className="text-[10px] text-slate-500 mt-1">Cámara o archivo de galería</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFotoFrontal}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {/* Foto Trasera */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-300">
                    Cédula — Cara Trasera (Reverso) *
                  </label>
                  {fotoTrasera ? (
                    <div className="relative border border-emerald-500/40 rounded-2xl overflow-hidden bg-slate-950 aspect-[3/2] flex items-center justify-center group">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={fotoTrasera} alt="Cédula Trasera" className="object-cover w-full h-full" />
                      <button
                        type="button"
                        onClick={() => setFotoTrasera(null)}
                        className="absolute bottom-2 right-2 px-2.5 py-1 bg-red-600/90 hover:bg-red-600 text-white text-[10px] font-bold rounded-lg shadow"
                      >
                        Cambiar foto
                      </button>
                    </div>
                  ) : (
                    <label className="border-2 border-dashed border-slate-700 hover:border-[#c9242b] rounded-2xl aspect-[3/2] flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-colors bg-slate-950/60 hover:bg-slate-950">
                      <Upload className="w-8 h-8 text-slate-500 mb-2" />
                      <span className="text-xs font-bold text-slate-200">Tomar foto o subir reverso</span>
                      <span className="text-[10px] text-slate-500 mt-1">Cámara o archivo de galería</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFotoTrasera}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>

            {/* ── PASO 3: UBICACIÓN DE INSTALACIÓN ── */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 shadow-lg">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-black uppercase tracking-wider text-white">
                    3. Ubicación de Instalación
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={capturarGps}
                  disabled={obteniendoGps}
                  className="px-3 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
                >
                  <MapPin className={`w-3.5 h-3.5 ${obteniendoGps ? "animate-spin" : ""}`} />
                  <span>{obteniendoGps ? "Localizando..." : "📍 Detectar mi GPS"}</span>
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Dirección Exacta / Punto de Referencia *
                  </label>
                  <textarea
                    rows={2}
                    required
                    placeholder="Ej: Sector Centro, Calle Bolívar c/ Av. Miranda, Casa #12-A, Tinaquillo, Cojedes"
                    value={direccion}
                    onChange={(e) => setDireccion(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#c9242b] transition-colors resize-none"
                  />
                </div>

                {coordenadasGps && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-between text-xs text-emerald-300">
                    <span className="font-mono">Coordenadas GPS: {coordenadasGps}</span>
                    <span className="text-[10px] bg-emerald-500/20 px-2 py-0.5 rounded font-bold">Capturado ✓</span>
                  </div>
                )}
              </div>
            </div>

            {/* ── PASO 4: IDENTIFICADOR DEL EQUIPO STARLINK (ETIQUETA DE LA CAJA) ── */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 shadow-lg">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                <Box className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  4. Identificador de tu Starlink (Número de KIT o Serial)
                </h3>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Introduce el código identificador de tu equipo para comenzar la activación oficial y registrar la antena a tu nombre.
              </p>

              {/* Guía Visual Estilo Starlink Oficial */}
              <div className="bg-black/70 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  {/* Ilustración Vectorial de la Caja Starlink */}
                  <div className="md:col-span-7 bg-slate-950/90 border border-slate-800 rounded-xl p-3 flex flex-col items-center justify-center relative overflow-hidden">
                    <svg viewBox="0 0 340 170" className="w-full max-w-[300px] h-auto" fill="none" stroke="currentColor">
                      {/* Fondo Caja en perspectiva isométrica */}
                      <polygon points="50,75 170,30 290,75 170,120" stroke="#475569" strokeWidth="1.5" fill="#0f172a" />
                      <polygon points="50,75 50,135 170,165 170,120" stroke="#475569" strokeWidth="1.5" fill="#090d16" />
                      <polygon points="290,75 290,135 170,165 170,120" stroke="#334155" strokeWidth="1.5" fill="#020617" />
                      
                      {/* Texto STARLINK impreso en la caja */}
                      <text x="65" y="112" fill="#cbd5e1" fontSize="11" fontWeight="900" letterSpacing="3" stroke="none">STARLINK</text>
                      
                      {/* Etiqueta 1: Tapa superior / Borde */}
                      <rect x="140" y="62" width="60" height="15" rx="2" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
                      <rect x="144" y="65" width="8" height="9" fill="#0f172a" />
                      <line x1="156" y1="69" x2="194" y2="69" stroke="#0f172a" strokeWidth="2.5" />
                      
                      {/* Línea guía Zoom etiqueta superior */}
                      <line x1="170" y1="62" x2="170" y2="22" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 3" />
                      
                      {/* Etiqueta 2: Lado posterior / Borde inferior */}
                      <rect x="250" y="95" width="20" height="30" rx="2" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
                      <rect x="254" y="99" width="12" height="10" fill="#0f172a" />
                      <line x1="254" y1="114" x2="266" y2="114" stroke="#0f172a" strokeWidth="2" />

                      {/* Línea guía Zoom etiqueta lateral */}
                      <line x1="270" y1="110" x2="310" y2="110" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 3" />
                    </svg>

                    {/* Badge indicador flotante */}
                    <div className="absolute top-2 left-2 bg-slate-900/90 border border-emerald-500/40 px-2 py-0.5 rounded text-[10px] font-mono text-emerald-400 font-bold flex items-center gap-1 shadow">
                      <span>SN: KIT0000001234</span>
                    </div>
                  </div>

                  {/* Explicación de ubicación */}
                  <div className="md:col-span-5 space-y-2.5 text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>¿Dónde encontrarlo?</span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Búscalo en la <strong>etiqueta adhesiva blanca</strong> ubicada en la caja de tu equipo. Comienza por las letras <strong className="text-white font-mono bg-slate-800 px-1.5 py-0.5 rounded">KIT...</strong> (ej: <span className="text-emerald-300 font-mono">KIT0000001234</span>) o por el código <strong className="text-white font-mono bg-slate-800 px-1.5 py-0.5 rounded">SN:...</strong>
                    </p>
                    <div className="border-t border-slate-800/80 pt-2 text-[10px] text-slate-400 leading-relaxed space-y-1">
                      <p>
                        💡 <strong>¿No tienes la caja?</strong>
                      </p>
                      <p className="text-slate-300">
                        También lo encuentras grabado en la <strong>base del mástil metálico</strong> de la antena o en el código de tu orden.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Input de Identificador */}
                <div className="pt-2">
                  <label className="block text-xs font-bold text-slate-200 mb-1.5 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <span>Número de KIT o Serial de la Antena *</span>
                    </span>
                    <span className="text-[10px] text-emerald-400 font-mono font-normal">Obligatorio para activar</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: KIT0000001234 o serial alfanumérico"
                    value={kitSerial}
                    onChange={(e) => setKitSerial(e.target.value.toUpperCase())}
                    className="w-full bg-slate-950 border-2 border-emerald-500/40 focus:border-emerald-400 rounded-xl px-4 py-3 text-sm font-mono font-black text-emerald-300 placeholder-slate-600 focus:outline-none transition-colors tracking-widest shadow-inner"
                  />
                </div>
              </div>
            </div>

            {/* ── PASO 5: PLAN STARLINK ── */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 shadow-lg">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                <Satellite className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  5. Selecciona tu Plan Starlink
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {PLANES.map((plan) => {
                  const isSelected = planDeseado === plan.nombre;
                  return (
                    <div
                      key={plan.id}
                      onClick={() => setPlanDeseado(plan.nombre)}
                      className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-start justify-between gap-4 ${
                        isSelected
                          ? "bg-slate-950 border-[#c9242b] shadow-md ring-1 ring-[#c9242b]"
                          : "bg-slate-950/50 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sm text-white">{plan.nombre}</span>
                          <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#c9242b]/20 text-[#ff6666] border border-[#c9242b]/30">
                            {plan.badge}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">{plan.desc}</p>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-lg font-black text-emerald-400">{plan.precio}</div>
                        <span className="text-[10px] text-slate-500">/ {plan.periodo}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ── PASO 6: PUESTA EN MARCHA Y RED LOCAL ── */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-5 shadow-lg">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                <Wrench className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  6. Puesta en Marcha y Red Local
                </h3>
              </div>

              {/* A. Instalación y Activación */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-slate-300">
                  ¿Cómo realizaremos la instalación y activación de tu Starlink?
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTipoPuestaEnMarcha("instalacion_y_activacion")}
                    className={`p-4 rounded-2xl border text-left transition-all space-y-1.5 ${
                      tipoPuestaEnMarcha === "instalacion_y_activacion"
                        ? "bg-slate-950 border-[#c9242b] ring-1 ring-[#c9242b] shadow-md"
                        : "bg-slate-950/50 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-xs text-white">Instalación Física + Activación</span>
                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        {formatTarifaPublica(
                          STARLINK_SETUP_TARIFAS.instalacionFisica + STARLINK_SETUP_TARIFAS.activacionCuenta
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Montaje/fijación estándar de antena en techo o pared, paso de cable original Starlink, alta de cuenta y Wi-Fi principal.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTipoPuestaEnMarcha("solo_activacion")}
                    className={`p-4 rounded-2xl border text-left transition-all space-y-1.5 ${
                      tipoPuestaEnMarcha === "solo_activacion"
                        ? "bg-slate-950 border-[#c9242b] ring-1 ring-[#c9242b] shadow-md"
                        : "bg-slate-950/50 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-xs text-white">Solo Activación de Cuenta</span>
                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                        {formatTarifaPublica(STARLINK_SETUP_TARIFAS.activacionCuenta)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Para clientes que ya montaron físicamente su antena. Incluye gestión de cuenta Starlink y configuración del Wi-Fi principal.
                    </p>
                  </button>
                </div>
              </div>

              {/* B. Repetidores / Routers adicionales */}
              <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Router className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-white">
                      ¿Necesitas reconfigurar o integrar repetidores, routers o puntos de acceso existentes?
                    </p>
                    <p className="text-[11px] text-slate-400">
                      La instalación estándar solo configura el router principal de Starlink. Equipos de terceros se presupuestan por equipo configurado.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setRequiereEquiposRed(false)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all ${
                      !requiereEquiposRed
                        ? "bg-slate-900 border-[#c9242b] text-white"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    No, solo Wi-Fi Starlink
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequiereEquiposRed(true)}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all ${
                      requiereEquiposRed
                        ? "bg-amber-500/15 border-amber-500/60 text-amber-300"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    Sí, integrar equipos extra
                  </button>
                </div>

                {requiereEquiposRed && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-300">Cantidad aproximada de equipos:</span>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setCantidadEquiposRed(n)}
                            className={`w-8 h-8 rounded-lg text-xs font-black border transition-all ${
                              cantidadEquiposRed === n
                                ? "bg-[#c9242b] border-[#c9242b] text-white"
                                : "bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500"
                            }`}
                          >
                            {n === 4 ? "4+" : n}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {TIPOS_EQUIPOS_RED.map((tipo) => {
                        const active = tiposEquiposRed.includes(tipo);
                        return (
                          <button
                            key={tipo}
                            type="button"
                            onClick={() =>
                              setTiposEquiposRed((prev) =>
                                active ? prev.filter((t) => t !== tipo) : [...prev, tipo]
                              )
                            }
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                              active
                                ? "bg-cyan-500/15 border-cyan-500/50 text-cyan-300"
                                : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                            }`}
                          >
                            {active ? "✓ " : "+ "}
                            {tipo}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* C. Cableado, Routers nuevos o Mástil */}
              <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3">
                <div className="flex items-center gap-2">
                  <Cable className="w-4 h-4 text-cyan-400" />
                  <p className="text-xs font-bold text-white">
                    ¿Requieres trabajos adicionales de cableado o equipos nuevos?
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 cursor-pointer hover:border-slate-700">
                    <input
                      type="checkbox"
                      checked={requiereCableadoUtp}
                      onChange={(e) => setRequiereCableadoUtp(e.target.checked)}
                      className="accent-[#c9242b] w-4 h-4 rounded"
                    />
                    <span className="text-xs text-slate-200 font-semibold">
                      Cableado de red UTP hacia otras habitaciones, pisos u oficinas (se cobra por metro utilizado)
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 cursor-pointer hover:border-slate-700">
                    <input
                      type="checkbox"
                      checked={requiereRouterNuevo}
                      onChange={(e) => setRequiereRouterNuevo(e.target.checked)}
                      className="accent-[#c9242b] w-4 h-4 rounded"
                    />
                    <span className="text-xs text-slate-200 font-semibold">
                      Adquirir o instalar un router / punto de acceso nuevo
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 cursor-pointer hover:border-slate-700">
                    <input
                      type="checkbox"
                      checked={requiereMastilEspecial}
                      onChange={(e) => setRequiereMastilEspecial(e.target.checked)}
                      className="accent-[#c9242b] w-4 h-4 rounded"
                    />
                    <span className="text-xs text-slate-200 font-semibold">
                      Mástil, tubo o soporte especial por altura o ubicación compleja
                    </span>
                  </label>
                </div>

                {(requiereEquiposRed || requiereCableadoUtp || requiereRouterNuevo || requiereMastilEspecial) && (
                  <input
                    type="text"
                    placeholder="Cuéntanos brevemente qué áreas quieres cubrir o cuántos metros estimas..."
                    value={detalleRedCliente}
                    onChange={(e) => setDetalleRedCliente(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-[#c9242b]"
                  />
                )}
              </div>
            </div>

            {/* ── PASO 7: RED WIFI PREFERIDA ── */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 shadow-lg">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                <Wifi className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  7. Configuración de tu Red WiFi (Opcional)
                </h3>
              </div>

              <p className="text-xs text-slate-400">
                Puedes indicarnos cómo te gustaría que se llame tu red WiFi y qué contraseña deseas para que te entreguemos el equipo listo para conectar.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Nombre deseado para tu WiFi (SSID)
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: MiWiFi-Casa o Starlink-Familia"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#c9242b] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Contraseña sugerida para tu WiFi
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Tecno2026* (mínimo 8 caracteres)"
                    value={wifiPassword}
                    onChange={(e) => setWifiPassword(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#c9242b] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Observaciones adicionales (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Requerimos instalación sobre mástil alto en el galpón..."
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-[#c9242b] transition-colors"
                />
              </div>
            </div>

            {/* ── RESUMEN TRANSPARENTE Y CONFORMIDAD ── */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 space-y-3">
              <p className="text-xs font-black uppercase tracking-wider text-slate-300">
                Resumen de tu Solicitud
              </p>
              <div className="text-xs text-slate-300 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Plan Mensual:</span>
                  <span className="font-bold text-white">{planDeseado}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Puesta en marcha:</span>
                  <span className="font-bold text-cyan-300">
                    {tipoPuestaEnMarcha === "instalacion_y_activacion"
                      ? "Instalación Física + Activación"
                      : "Solo Activación de Cuenta"}
                  </span>
                </div>
                {(requiereEquiposRed || requiereCableadoUtp || requiereRouterNuevo || requiereMastilEspecial) && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Adicionales solicitados:</span>
                    <span className="font-bold text-amber-300 text-right">
                      {[
                        requiereEquiposRed ? `${cantidadEquiposRed} equipo(s) de red` : null,
                        requiereCableadoUtp ? "Cableado UTP (por metro)" : null,
                        requiereRouterNuevo ? "Router/AP nuevo" : null,
                        requiereMastilEspecial ? "Mástil/Soporte especial" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                )}
              </div>

              <label className="flex items-start gap-2.5 pt-2 border-t border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aceptoAlcance}
                  onChange={(e) => setAceptoAlcance(e.target.checked)}
                  className="accent-[#c9242b] w-4 h-4 rounded mt-0.5 shrink-0"
                />
                <span className="text-[11px] text-slate-300 leading-relaxed">
                  Entiendo y acepto que la instalación física, la activación de cuenta y la configuración o cableado de repetidores/routers adicionales son servicios técnicos independientes al valor del plan mensual.
                </span>
              </label>
            </div>

            {/* ── BOTÓN DE ENVÍO FINAL ── */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={enviando || procesandoFoto}
                className="w-full py-4 bg-[#c9242b] hover:bg-red-700 disabled:bg-slate-800 text-white font-black text-sm rounded-2xl shadow-xl transition-all flex items-center justify-center gap-2"
              >
                <Send className={`w-4 h-4 ${enviando ? "animate-spin" : ""}`} />
                <span>
                  {enviando
                    ? "Enviando y protegiendo tus datos..."
                    : "🚀 Enviar Solicitud de Activación"}
                </span>
              </button>

              <p className="text-center text-[11px] text-slate-500 mt-3">
                Al enviar aceptas que TecnoSmart VZL C.A. gestione la activación oficial de tu antena Starlink.
              </p>
            </div>
          </form>
        )}

        {/* ── FOOTER INSTITUCIONAL ── */}
        <div className="text-center text-xs text-slate-600 pt-6 pb-4 border-t border-slate-900 space-y-1">
          <p className="font-bold text-slate-400">TECNO SMART VZL C.A. · RIF: J-50701960-8</p>
          <p>Tienda Especializada · Tinaquillo, Estado Cojedes, Venezuela</p>
          <p className="text-[10px]">Telf: 0412-2789273 / 0414-4141887 · Instagram: @tecnosmartvzl</p>
        </div>

      </div>
    </div>
  );
}
