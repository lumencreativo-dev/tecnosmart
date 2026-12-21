"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  Satellite,
  Copy,
  Check,
  ExternalLink,
  MapPin,
  Phone,
  FileText,
  User,
  Lock,
  Wifi,
  Key,
  Calendar,
  DollarSign,
  Crown,
  Download,
  AlertCircle,
  Eye,
  EyeOff,
  Sparkles,
  Mail,
  Box,
  Pencil,
  Save,
  Wrench,
  Plus,
  Trash2,
  Receipt,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { formatUSD } from "@/lib/utils";
import type { SolicitudStarlink, StarlinkSetupInfo } from "@/lib/types";
import { packStarlinkData, extractStarlinkData, StarlinkMetadata } from "@/lib/types";
import { exportarStarlinkFichaPDF } from "@/components/pdf/StarlinkFichaPDF";
import { actualizarEstadoSolicitud, actualizarDatosSolicitud } from "@/lib/starlinkSolicitudes";
import { obtenerPoolAlias, marcarAliasAsignado, StarlinkEmailAlias } from "@/lib/starlinkEmailPool";
import {
  crearSetupPorDefecto,
  calcularTotalSetup,
  generarLineasSetup,
} from "@/lib/starlinkSetupConfig";
import type { ServicioRecurrente, Suscripcion } from "../SuscripcionesManager";

interface Props {
  solicitud: SolicitudStarlink | null;
  suscripcionEditar?: Suscripcion | null;
  isOpen: boolean;
  onClose: () => void;
  onActivated: () => void;
  servicios: ServicioRecurrente[];
}

export default function StarlinkCockpitActivacionModal({
  solicitud: solicitudProp,
  suscripcionEditar,
  isOpen,
  onClose,
  onActivated,
  servicios,
}: Props) {
  const router = useRouter();
  // ── Estados editables de los datos del cliente ──
  const [nombreCompleto, setNombreCompleto] = useState("");
  const [cedulaRif, setCedulaRif] = useState("");
  const [telefono, setTelefono] = useState("");
  const [emailCliente, setEmailCliente] = useState("");
  const [direccion, setDireccion] = useState("");
  const [planDeseado, setPlanDeseado] = useState("Starlink Residencial");
  const [modoEdicion, setModoEdicion] = useState(false);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [mensajeGuardado, setMensajeGuardado] = useState<string | null>(null);

  // Estados para datos que llena TecnoSmart en la activación
  const [correoStarlink, setCorreoStarlink] = useState("");
  const [claveStarlink, setClaveStarlink] = useState("");
  const [mostrarClaveStarlink, setMostrarClaveStarlink] = useState(false);
  const [kitSerial, setKitSerial] = useState("");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [mostrarClaveWifi, setMostrarClaveWifi] = useState(false);
  const [diaCorte, setDiaCorte] = useState<number>(new Date().getDate());
  const [esVip, setEsVip] = useState(false);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [activando, setActivando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fotoZoom, setFotoZoom] = useState<string | null>(null);
  const [descargandoFoto, setDescargandoFoto] = useState<string | null>(null);

  // Pool de Alias Cloudflare
  const [poolDisponibles, setPoolDisponibles] = useState<StarlinkEmailAlias[]>([]);

  // Liquidación de Puesta en Marcha y Materiales (Setup)
  const [setupInfo, setSetupInfo] = useState<StarlinkSetupInfo>(() => crearSetupPorDefecto());
  const [incluirPrimerMesFactura, setIncluirPrimerMesFactura] = useState(true);
  const [nuevoExtraConcepto, setNuevoExtraConcepto] = useState("");
  const [nuevoExtraCantidad, setNuevoExtraCantidad] = useState("1");
  const [nuevoExtraPrecio, setNuevoExtraPrecio] = useState("");

  // Construir objeto solicitud unificado (ya sea desde solicitud pendiente o suscripción activa en modo expediente)
  const solicitud: SolicitudStarlink | null = useMemo(() => {
    if (solicitudProp) return solicitudProp;
    if (!suscripcionEditar) return null;
    const meta = extractStarlinkData(suscripcionEditar);
    return {
      id: meta.solicitud_origen_id,
      nombre_completo: suscripcionEditar.clientes?.empresa || suscripcionEditar.clientes?.contacto || "",
      cedula_rif: suscripcionEditar.clientes?.rif_cedula || "",
      telefono: suscripcionEditar.clientes?.telefono || "",
      email: suscripcionEditar.clientes?.email || "",
      direccion: meta.direccion_instalacion || suscripcionEditar.clientes?.direccion || "",
      coordenadas_gps: meta.ubicacion_detalles,
      plan_deseado: meta.plan_starlink || suscripcionEditar.servicios_recurrentes?.nombre || "Starlink Residencial",
      kit_serial: meta.kit_serial || suscripcionEditar.equipo_serial || "",
      wifi_ssid_preferido: meta.wifi_ssid || "",
      wifi_password_preferido: meta.wifi_password || "",
      cedula_frontal_url: meta.cedula_frontal_url,
      cedula_trasera_url: meta.cedula_trasera_url,
      notas: meta.notas_soporte,
      setup_info: meta.setup_info,
      estado: "activada",
      origen: "web_cliente",
    };
  }, [solicitudProp, suscripcionEditar]);

  // Inicializar y sincronizar campos cuando se abre o cambia la solicitud/suscripción
  useEffect(() => {
    if (!isOpen) return;

    if (suscripcionEditar) {
      const meta = extractStarlinkData(suscripcionEditar);
      setNombreCompleto(suscripcionEditar.clientes?.empresa || suscripcionEditar.clientes?.contacto || "");
      setCedulaRif(suscripcionEditar.clientes?.rif_cedula || "");
      setTelefono(suscripcionEditar.clientes?.telefono || "");
      setEmailCliente(suscripcionEditar.clientes?.email || "");
      setDireccion(meta.direccion_instalacion || suscripcionEditar.clientes?.direccion || "");
      setPlanDeseado(meta.plan_starlink || suscripcionEditar.servicios_recurrentes?.nombre || "Starlink Residencial");
      setKitSerial(meta.kit_serial || suscripcionEditar.equipo_serial || "");
      setCorreoStarlink(meta.correo_starlink || suscripcionEditar.credenciales_usuario || "");
      setClaveStarlink(meta.clave_starlink || suscripcionEditar.credenciales_clave || "");
      setWifiSsid(meta.wifi_ssid || "");
      setWifiPassword(meta.wifi_password || "");
      setDiaCorte(Number(meta.dia_corte) || new Date().getDate());
      setEsVip(Boolean(meta.es_vip || Number(suscripcionEditar.monto || 0) <= 0));
      setSetupInfo(meta.setup_info || crearSetupPorDefecto("instalacion_y_activacion"));
      setModoEdicion(false);
      setErrorMsg(null);
      setMensajeGuardado(null);
    } else if (solicitudProp) {
      setNombreCompleto(solicitudProp.nombre_completo || "");
      setCedulaRif(solicitudProp.cedula_rif || "");
      setTelefono(solicitudProp.telefono || "");
      setEmailCliente(solicitudProp.email || "");
      setDireccion(solicitudProp.direccion || "");
      setPlanDeseado(solicitudProp.plan_deseado || "Starlink Residencial");

      const serial =
        solicitudProp.kit_serial ||
        (solicitudProp.notas && solicitudProp.notas.length < 35 ? solicitudProp.notas.trim() : "");
      setKitSerial(serial || "");
      setCorreoStarlink("");
      setClaveStarlink("");
      setWifiSsid(
        solicitudProp.wifi_ssid_preferido ||
          `Starlink-${(solicitudProp.nombre_completo || "").split(" ")[0]}`
      );
      setWifiPassword(solicitudProp.wifi_password_preferido || "Tecno2026*");
      setSetupInfo(solicitudProp.setup_info || crearSetupPorDefecto("instalacion_y_activacion"));
      setModoEdicion(false);
      setErrorMsg(null);
      setMensajeGuardado(null);
    }

    obtenerPoolAlias().then((res) => {
      const libres = res.pool.filter((p) => p.estado === "disponible");
      setPoolDisponibles(libres);
    });
  }, [solicitudProp, suscripcionEditar, isOpen]);

  if (!isOpen || !solicitud) return null;

  const handleCopiar = (texto: string, clave: string) => {
    if (!texto) return;
    navigator.clipboard.writeText(texto);
    setCopiado(clave);
    setTimeout(() => setCopiado(null), 2000);
  };

  const getNombreArchivoDescarga = (tipo: "anverso" | "reverso" | "frontal" | "trasera") => {
    const cleanId = (solicitud?.cedula_rif || solicitud?.nombre_completo || "cliente")
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, "_");
    const label = tipo === "frontal" || tipo === "anverso" ? "Anverso" : "Reverso";
    return `Cedula_${label}_${cleanId}.jpg`;
  };

  const handleDescargarFoto = async (url: string, tipo: "anverso" | "reverso" | "frontal" | "trasera") => {
    if (!url) return;
    setDescargandoFoto(tipo);
    const nombre = getNombreArchivoDescarga(tipo);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Error en red al descargar");
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = nombre;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      // Fallback: abrir en nueva ventana/pestaña si hay restricciones CORS o error
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.download = nombre;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDescargandoFoto(null);
    }
  };

  const handleDescargarAmbas = async () => {
    if (!solicitud) return;
    setDescargandoFoto("ambas");
    if (solicitud.cedula_frontal_url) {
      await handleDescargarFoto(solicitud.cedula_frontal_url, "frontal");
    }
    if (solicitud.cedula_trasera_url) {
      setTimeout(() => {
        handleDescargarFoto(solicitud.cedula_trasera_url!, "trasera");
      }, 600);
    }
  };

  // Guardar correcciones en la base de datos
  const handleGuardarCambiosCliente = async () => {
    if (!solicitud?.id) return;
    setGuardandoEdicion(true);
    setErrorMsg(null);
    try {
      const res = await actualizarDatosSolicitud(solicitud.id, {
        nombre_completo: nombreCompleto.trim(),
        cedula_rif: cedulaRif.trim(),
        telefono: telefono.trim(),
        email: emailCliente.trim() || undefined,
        direccion: direccion.trim(),
        plan_deseado: planDeseado,
        kit_serial: kitSerial.trim() || undefined,
        wifi_ssid_preferido: wifiSsid.trim() || undefined,
        wifi_password_preferido: wifiPassword.trim() || undefined,
      });

      if (res.success) {
        setMensajeGuardado("Correcciones guardadas exitosamente.");
        setModoEdicion(false);
        setTimeout(() => setMensajeGuardado(null), 3000);
      } else {
        setErrorMsg(res.error || "Error al guardar corrección.");
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Error al actualizar");
    } finally {
      setGuardandoEdicion(false);
    }
  };

  // Calcular montos según el plan
  const planNombre = planDeseado || "Starlink Residencial";
  let costoBase = 40;
  if (planNombre.toLowerCase().includes("100gb")) costoBase = 60;
  else if (planNombre.toLowerCase().includes("ilimitado")) costoBase = 110;

  const feeSoporte = esVip ? 0 : 10;
  const montoTotal = costoBase + feeSoporte;
  const totalSetupUSD = calcularTotalSetup(setupInfo);
  const esModoEdicionSuscripcion = Boolean(suscripcionEditar);

  const handleAgregarExtra = () => {
    if (!nuevoExtraConcepto.trim()) return;
    const nuevo = {
      id: `ext-${Date.now()}`,
      concepto: nuevoExtraConcepto.trim(),
      cantidad: Math.max(1, Number(nuevoExtraCantidad) || 1),
      precio_unitario: Math.max(0, Number(nuevoExtraPrecio) || 0),
    };
    setSetupInfo((prev) => ({
      ...prev,
      otros_adicionales: [...(prev.otros_adicionales || []), nuevo],
    }));
    setNuevoExtraConcepto("");
    setNuevoExtraCantidad("1");
    setNuevoExtraPrecio("");
  };

  const handleIrAFacturarSetup = (clienteIdParam?: string) => {
    const lineasSetup = generarLineasSetup(setupInfo);
    const lineasFactura = [...lineasSetup];
    if (incluirPrimerMesFactura && montoTotal > 0) {
      lineasFactura.push({
        concepto: `Mensualidad ${planNombre} (1er Mes)`,
        cantidad: 1,
        precio_unitario: montoTotal,
        subtotal: montoTotal,
      });
    }
    if (lineasFactura.length === 0) {
      alert("Agrega al menos un monto de instalación, activación, cableado o mensualidad para facturar.");
      return;
    }

    const params = new URLSearchParams({
      modo: "venta_directa",
      cliente_id: clienteIdParam || suscripcionEditar?.cliente_id || "",
      cliente_nombre: nombreCompleto.trim(),
      cliente_rif: cedulaRif.trim(),
      cliente_telefono: telefono.trim(),
      lineas: JSON.stringify(
        lineasFactura.map((l) => ({
          descripcion: l.concepto,
          cantidad: l.cantidad,
          precio_unitario: l.precio_unitario,
        }))
      ),
    });

    onClose();
    router.push(`/facturacion?${params.toString()}`);
  };

  // Confirmar y procesar activación (o guardar cambios en modo expediente)
  const handleConfirmarActivacion = async () => {
    if (!correoStarlink.trim() || !kitSerial.trim()) {
      setErrorMsg("El correo de la cuenta Starlink y el Serial del KIT son obligatorios.");
      return;
    }

    setActivando(true);
    setErrorMsg(null);

    try {
      const setupFinal: StarlinkSetupInfo = {
        ...setupInfo,
        setup_total_usd: totalSetupUSD,
      };

      // ── MODO EDICIÓN / EXPEDIENTE DE SUSCRIPCIÓN EXISTENTE ──
      if (suscripcionEditar) {
        if (suscripcionEditar.cliente_id) {
          await supabase
            .from("clientes")
            .update({
              contacto: nombreCompleto.trim(),
              empresa: nombreCompleto.trim(),
              rif_cedula: cedulaRif.trim(),
              telefono: telefono.trim(),
              email: emailCliente.trim() || null,
              direccion: direccion.trim(),
            })
            .eq("id", suscripcionEditar.cliente_id);
        }

        const prevMeta = extractStarlinkData(suscripcionEditar);
        const metaActualizada: StarlinkMetadata = {
          ...prevMeta,
          wifi_ssid: wifiSsid.trim(),
          wifi_password: wifiPassword.trim(),
          correo_starlink: correoStarlink.trim(),
          clave_starlink: claveStarlink.trim(),
          plan_starlink: planNombre,
          dia_corte: diaCorte,
          direccion_instalacion: direccion.trim(),
          kit_serial: kitSerial.trim(),
          fee_soporte: feeSoporte,
          es_vip: esVip,
          setup_info: setupFinal,
        };

        const serializedNotas = packStarlinkData(metaActualizada, prevMeta.notas_soporte);

        const { error: updErr } = await supabase
          .from("suscripciones")
          .update({
            monto: montoTotal,
            costo_base: costoBase,
            credenciales_usuario: correoStarlink.trim(),
            credenciales_clave: claveStarlink.trim(),
            credenciales_notas: serializedNotas,
            equipo_serial: kitSerial.trim(),
          })
          .eq("id", suscripcionEditar.id);

        if (updErr) throw updErr;

        if (prevMeta.solicitud_origen_id) {
          await actualizarDatosSolicitud(prevMeta.solicitud_origen_id, {
            nombre_completo: nombreCompleto.trim(),
            cedula_rif: cedulaRif.trim(),
            telefono: telefono.trim(),
            email: emailCliente.trim() || undefined,
            direccion: direccion.trim(),
            plan_deseado: planDeseado,
            kit_serial: kitSerial.trim() || undefined,
            setup_info: setupFinal,
          });
        }

        onActivated();
        onClose();
        return;
      }

      // 1. Crear o buscar el cliente en la tabla 'clientes' de TecnoSmart
      let clienteId: string | null = null;

      // Buscar si ya existe por RIF o Cédula (o por el RIF corregido)
      const { data: existente } = await supabase
        .from("clientes")
        .select("id")
        .eq("rif_cedula", cedulaRif.trim())
        .limit(1);

      if (existente && existente.length > 0) {
        clienteId = existente[0].id;
        // Actualizar datos de contacto y dirección con los valores corregidos
        await supabase
          .from("clientes")
          .update({
            contacto: nombreCompleto.trim(),
            empresa: nombreCompleto.trim(),
            rif_cedula: cedulaRif.trim(),
            telefono: telefono.trim(),
            email: emailCliente.trim() || null,
            direccion: direccion.trim(),
            tipo: "cliente_normal",
          })
          .eq("id", clienteId);
      } else {
        // Crear nuevo cliente con los datos limpios y corregidos
        const { data: nuevoCliente, error: errCli } = await supabase
          .from("clientes")
          .insert([
            {
              contacto: nombreCompleto.trim(),
              empresa: nombreCompleto.trim(),
              rif_cedula: cedulaRif.trim(),
              telefono: telefono.trim(),
              email: emailCliente.trim() || null,
              direccion: direccion.trim(),
              tipo: "cliente_normal",
              notas: `Cliente activado vía Onboarding Starlink. Tel: ${telefono.trim()}`,
            },
          ])
          .select("id")
          .single();

        if (errCli) throw errCli;
        clienteId = nuevoCliente.id;
      }

      // 2. Buscar servicio_id en servicios_recurrentes
      let servicioId = "";
      const servicioEncontrado = servicios.find(
        (s) =>
          s.nombre.toLowerCase().includes(planNombre.toLowerCase()) ||
          s.nombre.toLowerCase().includes("starlink")
      );
      if (servicioEncontrado) servicioId = servicioEncontrado.id;
      else if (servicios.length > 0) servicioId = servicios[0].id;

      // 3. Empaquetar metadatos Starlink
      const meta: StarlinkMetadata = {
        wifi_ssid: wifiSsid.trim(),
        wifi_password: wifiPassword.trim(),
        correo_starlink: correoStarlink.trim(),
        clave_starlink: claveStarlink.trim(),
        plan_starlink: planNombre,
        dia_corte: diaCorte,
        direccion_instalacion: direccion.trim(),
        kit_serial: kitSerial.trim(),
        fee_soporte: feeSoporte,
        es_vip: esVip,
        cedula_frontal_url: solicitud.cedula_frontal_url,
        cedula_trasera_url: solicitud.cedula_trasera_url,
        ubicacion_detalles: solicitud.coordenadas_gps,
        notas_soporte: solicitud.notas,
        solicitud_origen_id: solicitud.id,
        setup_info: setupFinal,
      };

      const serializedNotas = packStarlinkData(meta, solicitud.notas);

      // Calcular fecha de corte
      const hoy = new Date();
      let fechaCorte: Date;
      if (diaCorte >= hoy.getDate()) {
        fechaCorte = new Date(hoy.getFullYear(), hoy.getMonth(), diaCorte);
      } else {
        fechaCorte = new Date(hoy.getFullYear(), hoy.getMonth() + 1, diaCorte);
      }
      const proximoPago = fechaCorte.toISOString().split("T")[0];

      // 4. Crear la suscripción activa en 'suscripciones'
      const { data: nuevaSub, error: subErr } = await supabase
        .from("suscripciones")
        .insert([
          {
            cliente_id: clienteId,
            servicio_id: servicioId,
            estado: "Activo",
            ciclo_facturacion: "Mensual",
            monto: montoTotal,
            costo_base: costoBase,
            fecha_inicio: hoy.toISOString().split("T")[0],
            proximo_pago: proximoPago,
            credenciales_usuario: correoStarlink.trim(),
            credenciales_clave: claveStarlink.trim(),
            credenciales_notas: serializedNotas,
            equipo_serial: kitSerial.trim(),
            socios: [],
          },
        ])
        .select()
        .single();

      if (subErr) throw subErr;

      // 5. Marcar solicitud como 'activada' y sincronizar datos corregidos
      if (solicitud.id) {
        await actualizarDatosSolicitud(solicitud.id, {
          nombre_completo: nombreCompleto.trim(),
          cedula_rif: cedulaRif.trim(),
          telefono: telefono.trim(),
          email: emailCliente.trim() || undefined,
          direccion: direccion.trim(),
          plan_deseado: planDeseado,
          kit_serial: kitSerial.trim() || undefined,
          estado: "activada",
        });
        await actualizarEstadoSolicitud(solicitud.id, "activada");
      }

      // 6. Marcar el correo como asignado en el Pool de Cloudflare
      try {
        await marcarAliasAsignado(correoStarlink.trim(), {
          cliente_nombre: nombreCompleto.trim(),
          kit_serial: kitSerial.trim(),
          suscripcion_id: nuevaSub?.id,
        });
      } catch (poolErr) {
        console.warn("No se pudo actualizar pool de alias:", poolErr);
      }

      // 7. Generar y descargar inmediatamente la Ficha PDF formal con los datos corregidos
      try {
        await exportarStarlinkFichaPDF({
          clienteNombre: nombreCompleto.trim(),
          clienteTelefono: telefono.trim(),
          clienteEmail: emailCliente.trim() || undefined,
          clienteRif: cedulaRif.trim(),
          direccionInstalacion: direccion.trim(),
          correoStarlink: correoStarlink.trim(),
          claveStarlink: claveStarlink.trim(),
          wifiSsid: wifiSsid.trim() || "Starlink",
          wifiPassword: wifiPassword.trim() || "Configurado en sitio",
          planNombre: planNombre,
          estado: "Activo",
          mensualidadUSD: montoTotal,
          costoBaseUSD: costoBase,
          feeSoporteUSD: feeSoporte,
          esVip,
          diaCorte,
          kitSerial: kitSerial.trim(),
          fechaEmision: new Date(),
        });
      } catch (pdfErr) {
        console.warn("Aviso: No se pudo descargar el PDF automáticamente en este navegador:", pdfErr);
      }

      // 8. Despachar automáticamente la Ficha Técnica por Correo Oficial al cliente
      if (emailCliente.trim()) {
        try {
          await fetch("/api/starlink/send-ficha", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              toEmail: emailCliente.trim(),
              clientName: nombreCompleto.trim(),
              modalidad: feeSoporte > 0 || montoTotal > 0 ? "flota_administrada" : "cuenta_propia",
              kitSerial: kitSerial.trim(),
              wifiSsid: wifiSsid.trim() || "Starlink",
              wifiPassword: wifiPassword.trim() || "Configurado en sitio",
              diaCorte: diaCorte,
              planNombre: planNombre,
              montoMensual: montoTotal,
              ubicacion: direccion.trim(),
            }),
          });
        } catch (mailErr) {
          console.warn("Aviso: No se pudo enviar el email automático de la ficha Starlink:", mailErr);
        }
      }

      onActivated();
      onClose();
    } catch (err: any) {
      console.error("Error al activar antena:", err);
      setErrorMsg("Error al activar antena: " + (err.message || "Error desconocido"));
    } finally {
      setActivando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-5xl bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-3xl shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden my-auto">
        {/* Header Cockpit */}
        <div className="px-6 py-4 border-b border-[var(--ts-border)] bg-[var(--ts-surface-2)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--ts-red)]/15 border border-[var(--ts-red)]/30 flex items-center justify-center text-[var(--ts-red)]">
              <Satellite className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-[var(--ts-text-primary)]">
                  Cockpit de Activación Starlink
                </h2>
                <span className="text-[10px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full">
                  Por Activar
                </span>
              </div>
              <p className="text-xs text-[var(--ts-text-muted)]">
                Cliente: <strong className="text-[var(--ts-text-primary)]">{solicitud.nombre_completo}</strong> ({solicitud.cedula_rif})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="https://www.starlink.com/activate"
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow flex items-center gap-1.5 transition-all"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Starlink.com/activate</span>
            </a>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-[var(--ts-surface)] text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Cuerpo Dividido (Split Layout) */}
        <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-0 overscroll-contain">
          {/* ── PANEL IZQUIERDO: DATOS Y RECAUDOS DEL CLIENTE ── */}
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--ts-border)]">
              <h3 className="text-xs font-black uppercase tracking-wider text-[var(--ts-text-muted)] flex items-center gap-1.5">
                <User className="w-4 h-4 text-[var(--ts-red)]" /> 1. Datos para Registrar en Starlink.com
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModoEdicion(!modoEdicion)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm ${
                    modoEdicion
                      ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30"
                      : "bg-[var(--ts-surface-2)] text-[var(--ts-text-muted)] hover:text-white border border-[var(--ts-border)] hover:bg-[var(--ts-border)]"
                  }`}
                  title="Corregir errores de ortografía, cédula o dirección cometidos por el cliente"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{modoEdicion ? "Finalizar Edición" : "Editar Datos"}</span>
                </button>
                {!modoEdicion && <span className="text-[10px] text-slate-400">Toca el botón para copiar</span>}
              </div>
            </div>

            {/* Banner de Modo Edición */}
            {modoEdicion && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300 flex items-center justify-between gap-3 animate-in fade-in duration-150">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span className="text-[11px]">
                    Modifica cualquier dato erróneo del cliente. Las correcciones se guardarán y aparecerán en la Ficha PDF final.
                  </span>
                </div>
                {solicitud.id && (
                  <button
                    type="button"
                    onClick={handleGuardarCambiosCliente}
                    disabled={guardandoEdicion}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{guardandoEdicion ? "Guardando..." : "Guardar Corrección"}</span>
                  </button>
                )}
              </div>
            )}

            {/* Mensaje de éxito al guardar corrección */}
            {mensajeGuardado && (
              <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 flex items-center gap-2 animate-in fade-in">
                <Check className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{mensajeGuardado}</span>
              </div>
            )}

            {/* Tarjetas de copiado rápido o campos editables */}
            <div className="space-y-2.5 text-xs">
              {/* Nombre */}
              <div className="p-3 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-xl flex items-center justify-between gap-2">
                <div className="flex-1">
                  <span className="text-[10px] text-[var(--ts-text-muted)] block uppercase font-bold mb-0.5">Nombre del Titular</span>
                  {modoEdicion ? (
                    <input
                      type="text"
                      value={nombreCompleto}
                      onChange={(e) => setNombreCompleto(e.target.value)}
                      className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2.5 py-1 text-xs text-white font-bold focus:outline-none focus:border-[var(--ts-red)]"
                      placeholder="Nombre y Apellido"
                    />
                  ) : (
                    <span className="font-bold text-[var(--ts-text-primary)] text-sm">{nombreCompleto}</span>
                  )}
                </div>
                {!modoEdicion && (
                  <button
                    onClick={() => handleCopiar(nombreCompleto, "nombre")}
                    className="px-2.5 py-1.5 bg-[var(--ts-surface)] border border-[var(--ts-border)] hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] rounded-lg text-xs font-bold flex items-center gap-1 transition-all shrink-0"
                  >
                    {copiado === "nombre" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiado === "nombre" ? "Copiado" : "Copiar"}</span>
                  </button>
                )}
              </div>

              {/* Cédula */}
              <div className="p-3 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-xl flex items-center justify-between gap-2">
                <div className="flex-1">
                  <span className="text-[10px] text-[var(--ts-text-muted)] block uppercase font-bold mb-0.5">Cédula / Documento</span>
                  {modoEdicion ? (
                    <input
                      type="text"
                      value={cedulaRif}
                      onChange={(e) => setCedulaRif(e.target.value)}
                      className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2.5 py-1 text-xs font-mono text-white font-bold focus:outline-none focus:border-[var(--ts-red)]"
                      placeholder="Ej: V-12.345.678"
                    />
                  ) : (
                    <span className="font-mono font-bold text-[var(--ts-text-primary)] text-sm">{cedulaRif}</span>
                  )}
                </div>
                {!modoEdicion && (
                  <button
                    onClick={() => handleCopiar(cedulaRif, "cedula")}
                    className="px-2.5 py-1.5 bg-[var(--ts-surface)] border border-[var(--ts-border)] hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] rounded-lg text-xs font-bold flex items-center gap-1 transition-all shrink-0"
                  >
                    {copiado === "cedula" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiado === "cedula" ? "Copiado" : "Copiar"}</span>
                  </button>
                )}
              </div>

              {/* Correo Electrónico del Cliente */}
              <div className="p-3 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-xl flex items-center justify-between gap-2">
                <div className="flex-1">
                  <span className="text-[10px] text-[var(--ts-text-muted)] block uppercase font-bold flex items-center gap-1 mb-0.5">
                    <Mail className="w-3 h-3 text-blue-400" /> Correo Electrónico Enviado por Cliente
                  </span>
                  {modoEdicion ? (
                    <input
                      type="email"
                      value={emailCliente}
                      onChange={(e) => {
                        setEmailCliente(e.target.value);
                        if (!correoStarlink || correoStarlink === emailCliente) {
                          setCorreoStarlink(e.target.value);
                        }
                      }}
                      className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2.5 py-1 text-xs font-mono text-white font-bold focus:outline-none focus:border-[var(--ts-red)]"
                      placeholder="cliente@ejemplo.com"
                    />
                  ) : (
                    <span className="font-mono font-bold text-[var(--ts-text-primary)] text-sm">
                      {emailCliente || <span className="text-amber-400/80 font-normal italic">No especificado</span>}
                    </span>
                  )}
                </div>
                {!modoEdicion && emailCliente && (
                  <button
                    onClick={() => handleCopiar(emailCliente, "email")}
                    className="px-2.5 py-1.5 bg-[var(--ts-surface)] border border-[var(--ts-border)] hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] rounded-lg text-xs font-bold flex items-center gap-1 transition-all shrink-0"
                  >
                    {copiado === "email" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiado === "email" ? "Copiado" : "Copiar"}</span>
                  </button>
                )}
              </div>

              {/* Serial del KIT / Antena enviado por el cliente */}
              <div className="p-3.5 bg-gradient-to-r from-emerald-950/40 to-emerald-900/20 border-2 border-emerald-500/50 rounded-xl flex items-center justify-between shadow-lg shadow-emerald-950/20 gap-2">
                <div className="space-y-0.5 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-[10px] text-emerald-400 uppercase font-black tracking-wider">
                      Identificador / Serial Starlink (Etiqueta de la Caja)
                    </span>
                  </div>
                  {modoEdicion ? (
                    <input
                      type="text"
                      value={kitSerial}
                      onChange={(e) => setKitSerial(e.target.value.toUpperCase())}
                      className="w-full bg-slate-950 border border-emerald-500/60 rounded-lg px-2.5 py-1 text-xs font-mono font-black text-emerald-300 tracking-wider focus:outline-none focus:border-emerald-400"
                      placeholder="KIT0000001234 o serial alfanumérico"
                    />
                  ) : (
                    <span className="font-mono font-black text-emerald-300 text-sm tracking-wider block">
                      {kitSerial || <span className="text-slate-400 font-normal italic text-xs">No indicado por el cliente</span>}
                    </span>
                  )}
                </div>
                {!modoEdicion && kitSerial && (
                  <button
                    onClick={() => handleCopiar(kitSerial, "serial_cliente")}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition-all shadow-md shrink-0"
                  >
                    {copiado === "serial_cliente" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiado === "serial_cliente" ? "Copiado" : "Copiar Serial"}</span>
                  </button>
                )}
              </div>

              {/* Teléfono */}
              <div className="p-3 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-xl flex items-center justify-between gap-2">
                <div className="flex-1">
                  <span className="text-[10px] text-[var(--ts-text-muted)] block uppercase font-bold mb-0.5">Teléfono WhatsApp</span>
                  {modoEdicion ? (
                    <input
                      type="tel"
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2.5 py-1 text-xs font-mono text-white font-bold focus:outline-none focus:border-[var(--ts-red)]"
                      placeholder="0414-0000000"
                    />
                  ) : (
                    <span className="font-mono font-bold text-[var(--ts-text-primary)]">{telefono}</span>
                  )}
                </div>
                {!modoEdicion && (
                  <button
                    onClick={() => handleCopiar(telefono, "telefono")}
                    className="px-2.5 py-1.5 bg-[var(--ts-surface)] border border-[var(--ts-border)] hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] rounded-lg text-xs font-bold flex items-center gap-1 transition-all shrink-0"
                  >
                    {copiado === "telefono" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiado === "telefono" ? "Copiado" : "Copiar"}</span>
                  </button>
                )}
              </div>

              {/* Dirección */}
              <div className="p-3 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-xl flex items-start justify-between gap-2">
                <div className="flex-1">
                  <span className="text-[10px] text-[var(--ts-text-muted)] block uppercase font-bold mb-0.5">Dirección de Instalación</span>
                  {modoEdicion ? (
                    <textarea
                      rows={2}
                      value={direccion}
                      onChange={(e) => setDireccion(e.target.value)}
                      className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[var(--ts-red)] resize-none"
                      placeholder="Dirección detallada"
                    />
                  ) : (
                    <>
                      <p className="text-[var(--ts-text-primary)] text-xs mt-0.5 leading-relaxed">{direccion}</p>
                      {solicitud.coordenadas_gps && (
                        <a
                          href={`https://maps.google.com/?q=${encodeURIComponent(solicitud.coordenadas_gps)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-bold mt-1.5 hover:underline"
                        >
                          <MapPin className="w-3 h-3" />
                          <span>Ver coordenadas en Google Maps ({solicitud.coordenadas_gps})</span>
                        </a>
                      )}
                    </>
                  )}
                </div>
                {!modoEdicion && (
                  <button
                    onClick={() => handleCopiar(direccion, "direccion")}
                    className="px-2.5 py-1.5 bg-[var(--ts-surface)] border border-[var(--ts-border)] hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] rounded-lg text-xs font-bold flex items-center gap-1 transition-all shrink-0"
                  >
                    {copiado === "direccion" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiado === "direccion" ? "Copiado" : "Copiar"}</span>
                  </button>
                )}
              </div>

              {/* Plan Solicitado (Editable) */}
              <div className="p-3 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-xl flex items-center justify-between gap-2">
                <div className="flex-1">
                  <span className="text-[10px] text-[var(--ts-text-muted)] block uppercase font-bold mb-0.5">Plan Contratado</span>
                  {modoEdicion ? (
                    <select
                      value={planDeseado}
                      onChange={(e) => setPlanDeseado(e.target.value)}
                      className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2.5 py-1 text-xs text-white font-bold focus:outline-none focus:border-[var(--ts-red)]"
                    >
                      <option value="Starlink Residencial">Starlink Residencial ($50/mes)</option>
                      <option value="Starlink Itinerante 100GB">Starlink Itinerante 100GB ($70/mes)</option>
                      <option value="Starlink Itinerante Ilimitado">Starlink Itinerante Ilimitado ($120/mes)</option>
                    </select>
                  ) : (
                    <span className="font-bold text-[var(--ts-text-primary)] text-xs bg-[var(--ts-surface)] px-2 py-0.5 rounded border border-[var(--ts-border)]">
                      {planDeseado}
                    </span>
                  )}
                </div>
              </div>

              {/* Preferencias WiFi enviadas por el cliente */}
              {(solicitud.wifi_ssid_preferido || solicitud.wifi_password_preferido) && (
                <div className="p-3 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-[var(--ts-text-muted)] block uppercase font-bold flex items-center gap-1">
                      <Wifi className="w-3 h-3 text-cyan-400" /> WiFi Preferido por Cliente
                    </span>
                    <div className="font-mono text-xs text-[var(--ts-text-primary)] mt-0.5">
                      SSID: <strong className="text-white">{solicitud.wifi_ssid_preferido || "Starlink"}</strong>
                      {solicitud.wifi_password_preferido && (
                        <span className="ml-2 text-cyan-300">
                          | Clave: <strong>{solicitud.wifi_password_preferido}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                  {solicitud.wifi_password_preferido && (
                    <button
                      onClick={() => handleCopiar(solicitud.wifi_password_preferido!, "wifi_pass")}
                      className="px-2.5 py-1.5 bg-[var(--ts-surface)] border border-[var(--ts-border)] hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] rounded-lg text-xs font-bold flex items-center gap-1 transition-all"
                    >
                      {copiado === "wifi_pass" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiado === "wifi_pass" ? "Copiado" : "Copiar Clave"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Fotos de Cédula (Visor y Descarga) */}
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold text-[var(--ts-text-muted)] block uppercase">
                  Fotos de Cédula Adjuntas
                </span>
                {solicitud.cedula_frontal_url && solicitud.cedula_trasera_url && (
                  <button
                    type="button"
                    onClick={handleDescargarAmbas}
                    disabled={!!descargandoFoto}
                    className="text-[10px] text-blue-400 hover:text-blue-300 font-bold flex items-center gap-1.5 transition-colors px-2 py-0.5 rounded-md bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 active:scale-95 disabled:opacity-50"
                  >
                    <Download className={`w-3 h-3 ${descargandoFoto === "ambas" ? "animate-bounce" : ""}`} />
                    <span>{descargandoFoto === "ambas" ? "Descargando..." : "Descargar ambas fotos"}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Frontal (Anverso) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[var(--ts-text-muted)] font-semibold">Anverso (Frontal):</span>
                    {solicitud.cedula_frontal_url && (
                      <span className="text-[9px] text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
                        Lista
                      </span>
                    )}
                  </div>
                  {solicitud.cedula_frontal_url ? (
                    <div className="space-y-1.5">
                      <div
                        onClick={() => setFotoZoom(solicitud.cedula_frontal_url!)}
                        className="aspect-[3/2] rounded-xl overflow-hidden border border-[var(--ts-border)] cursor-pointer hover:border-[var(--ts-red)] transition-all relative group bg-black"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={solicitud.cedula_frontal_url} alt="Anverso Cédula" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-bold pointer-events-none">
                          Click para ampliar 🔍
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDescargarFoto(solicitud.cedula_frontal_url!, "frontal")}
                        disabled={!!descargandoFoto}
                        className="w-full py-1.5 px-2 bg-[var(--ts-surface)] border border-[var(--ts-border)] hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] hover:text-blue-400 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-98 disabled:opacity-50"
                      >
                        <Download className={`w-3.5 h-3.5 ${descargandoFoto === "frontal" ? "animate-bounce" : ""}`} />
                        <span>{descargandoFoto === "frontal" ? "Descargando..." : "Descargar Anverso"}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="aspect-[3/2] rounded-xl border border-dashed border-[var(--ts-border)] flex items-center justify-center text-[10px] text-[var(--ts-text-muted)]">
                      Sin foto anverso
                    </div>
                  )}
                </div>

                {/* Trasera (Reverso) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[var(--ts-text-muted)] font-semibold">Reverso (Trasera):</span>
                    {solicitud.cedula_trasera_url && (
                      <span className="text-[9px] text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
                        Lista
                      </span>
                    )}
                  </div>
                  {solicitud.cedula_trasera_url ? (
                    <div className="space-y-1.5">
                      <div
                        onClick={() => setFotoZoom(solicitud.cedula_trasera_url!)}
                        className="aspect-[3/2] rounded-xl overflow-hidden border border-[var(--ts-border)] cursor-pointer hover:border-[var(--ts-red)] transition-all relative group bg-black"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={solicitud.cedula_trasera_url} alt="Reverso Cédula" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-bold pointer-events-none">
                          Click para ampliar 🔍
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDescargarFoto(solicitud.cedula_trasera_url!, "trasera")}
                        disabled={!!descargandoFoto}
                        className="w-full py-1.5 px-2 bg-[var(--ts-surface)] border border-[var(--ts-border)] hover:bg-[var(--ts-surface-2)] text-[var(--ts-text-primary)] hover:text-blue-400 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-98 disabled:opacity-50"
                      >
                        <Download className={`w-3.5 h-3.5 ${descargandoFoto === "trasera" ? "animate-bounce" : ""}`} />
                        <span>{descargandoFoto === "trasera" ? "Descargando..." : "Descargar Reverso"}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="aspect-[3/2] rounded-xl border border-dashed border-[var(--ts-border)] flex items-center justify-center text-[10px] text-[var(--ts-text-muted)]">
                      Sin foto reverso
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* ── PANEL DERECHO: ASIGNACIÓN TECNOSMART & ACTIVACIÓN ── */}
          <div className="space-y-4 bg-[var(--ts-surface-2)]/40 p-5 rounded-2xl border border-[var(--ts-border)] flex flex-col justify-between">
            <div className="space-y-4">
              <div className="pb-2 border-b border-[var(--ts-border)]">
                <h3 className="text-xs font-black uppercase tracking-wider text-[var(--ts-text-primary)] flex items-center gap-1.5">
                  <Satellite className="w-4 h-4 text-emerald-400" /> 2. Asignar Hardware y Credenciales Starlink
                </h3>
                <p className="text-[10px] text-[var(--ts-text-muted)] mt-0.5">
                  Rellena los datos de la antena que acabas de activar en Starlink.com
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-3">
                {/* Correo y Clave de la Cuenta Starlink */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--ts-text-muted)] mb-1">
                      Correo Cuenta Starlink *
                    </label>
                    <input
                      type="text"
                      name="starlink_cloudflare_alias_email"
                      id="starlink_cloudflare_alias_email"
                      autoComplete="off"
                      data-lpignore="true"
                      data-form-type="other"
                      required
                      placeholder="ej. cliente@somostecnosmart.com"
                      value={correoStarlink}
                      onChange={(e) => setCorreoStarlink(e.target.value)}
                      className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl px-3.5 py-2 text-xs font-mono text-[var(--ts-text-primary)] focus:outline-none focus:border-[var(--ts-red)]"
                    />

                    {/* Selector Asistido desde el Pool de Cloudflare */}
                    {poolDisponibles.length > 0 ? (
                      <div className="mt-1.5 p-2 bg-blue-500/10 border border-blue-500/25 rounded-xl space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] text-blue-300 truncate flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-blue-400 shrink-0" />
                            Siguiente libre: <strong className="font-mono text-white">{poolDisponibles[0].email}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => setCorreoStarlink(poolDisponibles[0].email)}
                            className="px-2 py-0.5 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-[10px] font-bold shrink-0 transition-colors shadow-xs"
                          >
                            Usar este
                          </button>
                        </div>

                        {poolDisponibles.length > 1 && (
                          <div className="relative">
                            <select
                              onChange={(e) => {
                                if (e.target.value) setCorreoStarlink(e.target.value);
                              }}
                              defaultValue=""
                              className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] text-[11px] text-[var(--ts-text-muted)] focus:text-white rounded-lg px-2 py-1 appearance-none cursor-pointer focus:outline-none"
                            >
                              <option value="" disabled>
                                O elegir otro del Pool ({poolDisponibles.length} libres)...
                              </option>
                              {poolDisponibles.map((p) => (
                                <option key={p.id} value={p.email} className="bg-[#18181b] text-white font-mono">
                                  {p.email}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-[10px] text-[var(--ts-text-muted)] mt-0.5 block">
                        Alias Cloudflare que creaste para este cliente
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[var(--ts-text-muted)] mb-1">
                      Contraseña Cuenta Starlink
                    </label>
                    <div className="relative">
                      <input
                        type={mostrarClaveStarlink ? "text" : "password"}
                        name="starlink_cloudflare_alias_pass"
                        id="starlink_cloudflare_alias_pass"
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-form-type="other"
                        placeholder="Contraseña de la cuenta"
                        value={claveStarlink}
                        onChange={(e) => setClaveStarlink(e.target.value)}
                        className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl px-3.5 py-2 pr-8 text-xs font-mono text-[var(--ts-text-primary)] focus:outline-none focus:border-[var(--ts-red)]"
                      />
                      <button
                        type="button"
                        onClick={() => setMostrarClaveStarlink(!mostrarClaveStarlink)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--ts-text-muted)]"
                      >
                        {mostrarClaveStarlink ? "👁️" : "🙈"}
                      </button>
                    </div>
                    <span className="text-[10px] text-[var(--ts-text-muted)] mt-0.5 block">
                      Clave registrada en Starlink.com
                    </span>
                  </div>
                </div>

                {/* Serial del KIT */}
                <div>
                  <label className="block text-[11px] font-bold text-[var(--ts-text-muted)] mb-1">
                    Serial del KIT / Antena Starlink *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: KIT4M070688358RG"
                    value={kitSerial}
                    onChange={(e) => setKitSerial(e.target.value)}
                    className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl px-3.5 py-2 text-xs font-mono text-[var(--ts-text-primary)] focus:outline-none focus:border-[var(--ts-red)]"
                  />
                </div>

                {/* WiFi SSID & Clave */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--ts-text-muted)] mb-1">
                      Red WiFi (SSID)
                    </label>
                    <input
                      type="text"
                      placeholder="Starlink-Cliente"
                      value={wifiSsid}
                      onChange={(e) => setWifiSsid(e.target.value)}
                      className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl px-3.5 py-2 text-xs font-mono text-[var(--ts-text-primary)] focus:outline-none focus:border-[var(--ts-red)]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[var(--ts-text-muted)] mb-1">
                      Clave de la Red WiFi
                    </label>
                    <div className="relative">
                      <input
                        type={mostrarClaveWifi ? "text" : "password"}
                        placeholder="••••••••"
                        value={wifiPassword}
                        onChange={(e) => setWifiPassword(e.target.value)}
                        className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl px-3.5 py-2 pr-8 text-xs font-mono text-[var(--ts-text-primary)] focus:outline-none focus:border-[var(--ts-red)]"
                      />
                      <button
                        type="button"
                        onClick={() => setMostrarClaveWifi(!mostrarClaveWifi)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--ts-text-muted)]"
                      >
                        {mostrarClaveWifi ? "👁️" : "🙈"}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Día de Corte y Toggle VIP */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--ts-text-muted)] mb-1">
                      Día de Corte Mensual (1-31)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={diaCorte}
                      onChange={(e) => setDiaCorte(Number(e.target.value))}
                      className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl px-3.5 py-2 text-xs text-[var(--ts-text-primary)] focus:outline-none focus:border-[var(--ts-red)]"
                    />
                  </div>

                  <div className="flex items-end">
                    <label className="w-full flex items-center gap-2 p-2.5 bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl cursor-pointer">
                      <input
                        type="checkbox"
                        checked={esVip}
                        onChange={(e) => setEsVip(e.target.checked)}
                        className="w-4 h-4 text-amber-500 rounded"
                      />
                      <span className="text-xs font-bold text-[var(--ts-text-primary)] flex items-center gap-1">
                        <Crown className="w-3.5 h-3.5 text-amber-400" /> Cliente VIP ($0 Soporte)
                      </span>
                    </label>
                  </div>
                </div>

                {/* ── BLOQUE: LIQUIDACIÓN DE PUESTA EN MARCHA Y MATERIALES (SETUP) ── */}
                <div className="p-4 bg-[var(--ts-surface)] border border-cyan-500/25 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-cyan-400" />
                      <span className="text-xs font-black uppercase tracking-wider text-[var(--ts-text-primary)]">
                        Liquidación Setup & Materiales
                      </span>
                    </div>
                    <span className="text-xs font-black text-cyan-400 font-mono">
                      {formatUSD(totalSetupUSD)}
                    </span>
                  </div>

                  {/* Instalación Física & Activación */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] space-y-1.5">
                      <label className="flex items-center gap-2 text-[11px] font-bold text-[var(--ts-text-primary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(setupInfo.incluir_instalacion)}
                          onChange={(e) =>
                            setSetupInfo((prev) => ({ ...prev, incluir_instalacion: e.target.checked }))
                          }
                          className="accent-[var(--ts-red)]"
                        />
                        <span>Instalación Física</span>
                      </label>
                      {setupInfo.incluir_instalacion && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-[var(--ts-text-muted)]">$</span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={setupInfo.costo_instalacion ?? 0}
                            onChange={(e) =>
                              setSetupInfo((prev) => ({
                                ...prev,
                                costo_instalacion: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2 py-1 text-xs font-mono font-bold text-[var(--ts-text-primary)]"
                          />
                        </div>
                      )}
                    </div>

                    <div className="p-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] space-y-1.5">
                      <label className="flex items-center gap-2 text-[11px] font-bold text-[var(--ts-text-primary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(setupInfo.incluir_activacion)}
                          onChange={(e) =>
                            setSetupInfo((prev) => ({ ...prev, incluir_activacion: e.target.checked }))
                          }
                          className="accent-[var(--ts-red)]"
                        />
                        <span>Activación Cuenta</span>
                      </label>
                      {setupInfo.incluir_activacion && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-[var(--ts-text-muted)]">$</span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={setupInfo.costo_activacion ?? 0}
                            onChange={(e) =>
                              setSetupInfo((prev) => ({
                                ...prev,
                                costo_activacion: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2 py-1 text-xs font-mono font-bold text-[var(--ts-text-primary)]"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Repetidores / Equipos de Red & Cableado UTP por Metraje */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {/* Repetidores / Routers */}
                    <div className="p-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] space-y-1.5">
                      <label className="flex items-center gap-2 text-[11px] font-bold text-[var(--ts-text-primary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(setupInfo.requiere_equipos_red)}
                          onChange={(e) =>
                            setSetupInfo((prev) => ({
                              ...prev,
                              requiere_equipos_red: e.target.checked,
                              cantidad_equipos_red: e.target.checked ? prev.cantidad_equipos_red || 1 : 0,
                            }))
                          }
                          className="accent-[var(--ts-red)]"
                        />
                        <span>Repetidores / Routers</span>
                      </label>
                      {setupInfo.requiere_equipos_red && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <span className="text-[9px] text-[var(--ts-text-muted)] block">Cant.</span>
                            <input
                              type="number"
                              min={1}
                              value={setupInfo.cantidad_equipos_red ?? 1}
                              onChange={(e) =>
                                setSetupInfo((prev) => ({
                                  ...prev,
                                  cantidad_equipos_red: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2 py-1 text-xs font-mono font-bold text-[var(--ts-text-primary)]"
                            />
                          </div>
                          <div>
                            <span className="text-[9px] text-[var(--ts-text-muted)] block">$/Und</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={setupInfo.precio_unitario_equipo_red ?? 0}
                              onChange={(e) =>
                                setSetupInfo((prev) => ({
                                  ...prev,
                                  precio_unitario_equipo_red: Number(e.target.value) || 0,
                                }))
                              }
                              className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2 py-1 text-xs font-mono font-bold text-[var(--ts-text-primary)]"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Cableado UTP por Metraje */}
                    <div className="p-2.5 rounded-xl bg-[var(--ts-surface-2)] border border-[var(--ts-border)] space-y-1.5">
                      <label className="flex items-center gap-2 text-[11px] font-bold text-[var(--ts-text-primary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(setupInfo.requiere_cableado_utp)}
                          onChange={(e) =>
                            setSetupInfo((prev) => ({ ...prev, requiere_cableado_utp: e.target.checked }))
                          }
                          className="accent-[var(--ts-red)]"
                        />
                        <span>Cableado UTP (Metros)</span>
                      </label>
                      {setupInfo.requiere_cableado_utp && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <span className="text-[9px] text-[var(--ts-text-muted)] block">Metros</span>
                            <input
                              type="number"
                              min={0}
                              value={setupInfo.metros_utp ?? 0}
                              onChange={(e) =>
                                setSetupInfo((prev) => ({
                                  ...prev,
                                  metros_utp: Math.max(0, Number(e.target.value) || 0),
                                }))
                              }
                              className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2 py-1 text-xs font-mono font-bold text-[var(--ts-text-primary)]"
                            />
                          </div>
                          <div>
                            <span className="text-[9px] text-[var(--ts-text-muted)] block">$/Metro</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={setupInfo.precio_metro_utp ?? 0}
                              onChange={(e) =>
                                setSetupInfo((prev) => ({
                                  ...prev,
                                  precio_metro_utp: Number(e.target.value) || 0,
                                }))
                              }
                              className="w-full bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-lg px-2 py-1 text-xs font-mono font-bold text-[var(--ts-text-primary)]"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Otros adicionales (Router nuevo, mástil, etc.) */}
                  {(setupInfo.otros_adicionales || []).length > 0 && (
                    <div className="space-y-1.5">
                      {(setupInfo.otros_adicionales || []).map((ext) => (
                        <div
                          key={ext.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--ts-surface-2)] border border-[var(--ts-border)] text-[11px]"
                        >
                          <span className="font-semibold text-[var(--ts-text-primary)] truncate">
                            {ext.cantidad}x {ext.concepto}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-bold text-cyan-400">
                              {formatUSD(ext.cantidad * ext.precio_unitario)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSetupInfo((prev) => ({
                                  ...prev,
                                  otros_adicionales: (prev.otros_adicionales || []).filter((i) => i.id !== ext.id),
                                }))
                              }
                              className="text-red-400 hover:text-red-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Mini form para añadir ítem adicional */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      placeholder="Extra (ej: Mástil, Router nuevo)"
                      value={nuevoExtraConcepto}
                      onChange={(e) => setNuevoExtraConcepto(e.target.value)}
                      className="flex-1 min-w-[140px] bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-lg px-2.5 py-1 text-[11px] text-[var(--ts-text-primary)]"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Cant"
                      value={nuevoExtraCantidad}
                      onChange={(e) => setNuevoExtraCantidad(e.target.value)}
                      className="w-12 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-lg px-2 py-1 text-[11px] text-center text-[var(--ts-text-primary)]"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder="$ Unit"
                      value={nuevoExtraPrecio}
                      onChange={(e) => setNuevoExtraPrecio(e.target.value)}
                      className="w-20 bg-[var(--ts-surface-2)] border border-[var(--ts-border)] rounded-lg px-2 py-1 text-[11px] font-mono text-[var(--ts-text-primary)]"
                    />
                    <button
                      type="button"
                      onClick={handleAgregarExtra}
                      className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Añadir
                    </button>
                  </div>
                </div>

                {/* Resumen Financiero Dual (Setup + Mensualidad) */}
                <div className="p-3 bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-[var(--ts-text-muted)] block font-bold uppercase">Plan Mensual (MRR)</span>
                      <span className="font-bold text-[var(--ts-text-primary)]">{planNombre}</span>
                    </div>
                    <span className="text-base font-black text-emerald-400 font-mono">{formatUSD(montoTotal)}/mes</span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--ts-border)]">
                    <span className="text-[11px] font-bold text-cyan-400">Setup Único (Instalación / Red / UTP):</span>
                    <span className="text-sm font-black text-cyan-400 font-mono">{formatUSD(totalSetupUSD)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Botones de Confirmación y Facturación */}
            <div className="pt-4 border-t border-[var(--ts-border)] space-y-2.5">
              {errorMsg && (
                <div className="p-3 bg-red-500/15 border border-red-500/40 rounded-xl text-xs text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              <button
                type="button"
                onClick={handleConfirmarActivacion}
                disabled={activando}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:bg-slate-700 text-white font-black text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 touch-manipulation cursor-pointer"
              >
                <Satellite className={`w-4 h-4 ${activando ? "animate-spin" : ""}`} />
                <span>
                  {activando
                    ? "Procesando..."
                    : esModoEdicionSuscripcion
                      ? "💾 Guardar Cambios del Expediente Starlink"
                      : "✅ Confirmar Activación y Descargar Ficha PDF"}
                </span>
              </button>

              {esModoEdicionSuscripcion && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-1.5 text-[11px] text-[var(--ts-text-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={incluirPrimerMesFactura}
                      onChange={(e) => setIncluirPrimerMesFactura(e.target.checked)}
                      className="accent-[var(--ts-red)]"
                    />
                    <span>Incluir 1er mes ({formatUSD(montoTotal)})</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleIrAFacturarSetup(suscripcionEditar?.cliente_id)}
                    className="px-4 py-2 bg-[var(--ts-red)] hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow transition-all flex items-center gap-1.5"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Facturar Setup en /facturacion</span>
                  </button>
                </div>
              )}

              <p className="text-[10px] text-[var(--ts-text-muted)] text-center">
                {esModoEdicionSuscripcion
                  ? "Actualiza las credenciales, metraje UTP, adicionales y datos del cliente en tiempo real."
                  : "Crea al cliente en el CRM, agrega la antena a la flota activa y emite la Ficha de Entrega al instante."}
              </p>
            </div>
          </div>
        </div>

        {/* Modal de Zoom para fotos de cédula */}
        {fotoZoom && (
          <div
            className="fixed inset-0 z-60 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setFotoZoom(null)}
          >
            <div
              className="max-w-3xl max-h-[90vh] relative flex flex-col items-center"
              onClick={(e) => e.stopPropagation()}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={fotoZoom}
                alt="Zoom Cédula"
                className="max-w-full max-h-[80vh] object-contain rounded-2xl shadow-2xl border border-white/10"
              />
              <div className="flex items-center gap-3 mt-3">
                <button
                  type="button"
                  onClick={() =>
                    handleDescargarFoto(
                      fotoZoom,
                      fotoZoom === solicitud.cedula_frontal_url ? "anverso" : "reverso"
                    )
                  }
                  disabled={!!descargandoFoto}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg transition-all active:scale-95 disabled:opacity-50"
                >
                  <Download className={`w-4 h-4 ${descargandoFoto ? "animate-bounce" : ""}`} />
                  <span>
                    {descargandoFoto
                      ? "Descargando..."
                      : `Descargar ${fotoZoom === solicitud.cedula_frontal_url ? "Anverso" : "Reverso"}`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFotoZoom(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition-all"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
