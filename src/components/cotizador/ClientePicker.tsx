"use client";
import { useState, useEffect, useCallback } from "react";
import { Search, UserPlus, ChevronRight, Building2, Phone } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import type { Cliente } from "@/lib/types";

interface Props {
  onSelect: (cliente: Cliente) => void;
  clienteSeleccionado: Cliente | null;
  enviarBienvenida?: boolean;
}

const CLIENTE_VACIO: Cliente = {
  empresa: "", rif_cedula: "", contacto: "",
  email: "", telefono: "", direccion: "", tipo: "cliente_normal",
};

export default function ClientePicker({
  onSelect,
  clienteSeleccionado,
  enviarBienvenida = true,
}: Props) {
  const [modo, setModo] = useState<"buscar" | "nuevo">("buscar");
  const [query, setQuery] = useState("");
  const [resultados, setResultados] = useState<Cliente[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [form, setForm] = useState<Cliente>(CLIENTE_VACIO);
  const [guardando, setGuardando] = useState(false);

  // Búsqueda reactiva por empresa, RIF/cédula, contacto y teléfono (local 0414... o internacional +58414...)
  const buscar = useCallback(async (q: string) => {
    const limpio = q.trim();
    if (limpio.length < 2) { setResultados([]); return; }
    setBuscando(true);

    const filtros = [
      `empresa.ilike.%${limpio}%`,
      `rif_cedula.ilike.%${limpio}%`,
      `contacto.ilike.%${limpio}%`,
      `telefono.ilike.%${limpio}%`,
    ];

    const digitos = limpio.replace(/\D/g, "");
    if (digitos.length >= 3) {
      filtros.push(`telefono.ilike.%${digitos}%`);
      if (digitos.startsWith("0")) {
        const sinCero = digitos.slice(1);
        if (sinCero.length >= 2) {
          filtros.push(`telefono.ilike.%${sinCero}%`);
          filtros.push(`telefono.ilike.%58${sinCero}%`);
        }
      } else if (digitos.startsWith("58") && digitos.length >= 4) {
        const sinPrefijo = digitos.slice(2);
        filtros.push(`telefono.ilike.%0${sinPrefijo}%`);
        filtros.push(`telefono.ilike.%${sinPrefijo}%`);
      }
    }

    const { data } = await supabase
      .from("clientes")
      .select("*")
      .or(filtros.join(","))
      .limit(12);
    setResultados(data ?? []);
    setBuscando(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => buscar(query), 300);
    return () => clearTimeout(t);
  }, [query, buscar]);

  const guardarNuevoCliente = async () => {
    if (!form.empresa && !form.contacto) return;
    setGuardando(true);
    const { data, error } = await supabase
      .from("clientes")
      .insert([form])
      .select()
      .single();
    setGuardando(false);
    if (!error && data) {
      onSelect(data as Cliente);
      setModo("buscar");
      setQuery("");
      
      // Llamar a nuestra API para enviar el correo si el cliente tiene email y está habilitado
      if (enviarBienvenida && form.email) {
        try {
          await fetch('/api/send-welcome', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              email: form.email, 
              nombre: form.contacto || form.empresa 
            }),
          });
        } catch (err) {
          console.error("Error enviando correo de bienvenida:", err);
        }
      }
    } else {
      alert("Error al guardar cliente: " + error?.message);
    }
  };

  // Si ya hay un cliente seleccionado, mostrar resumen
  if (clienteSeleccionado?.empresa || clienteSeleccionado?.contacto) {
    return (
      <div className="bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[var(--ts-red-subtle)] flex items-center justify-center">
            <Building2 className="w-5 h-5 text-[var(--ts-red)]" />
          </div>
          <div>
            <p className="font-semibold text-[var(--ts-text-primary)] text-sm">
              {clienteSeleccionado.empresa || clienteSeleccionado.contacto}
            </p>
            <p className="text-xs text-[var(--ts-text-muted)]">
              {clienteSeleccionado.rif_cedula && `${clienteSeleccionado.rif_cedula} · `}
              {clienteSeleccionado.telefono}
              {clienteSeleccionado.es_contribuyente_especial && (
                <span className="ml-1.5 text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded text-[10px] font-bold">
                  Contribuyente Especial
                </span>
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onSelect(CLIENTE_VACIO)}
          className="text-xs text-[var(--ts-red)] hover:underline"
        >
          Cambiar
        </button>
      </div>
    );
  }

  return (
    <div className="bg-[var(--ts-surface)] border border-[var(--ts-border)] rounded-xl overflow-hidden">
      {/* Tabs */}
      <div className="flex border-b border-[var(--ts-border)]">
        <button
          type="button"
          onClick={() => setModo("buscar")}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${
            modo === "buscar"
              ? "text-[var(--ts-red)] border-b-2 border-[var(--ts-red)]"
              : "text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
          }`}
        >
          <Search className="w-4 h-4" /> Buscar cliente existente
        </button>
        <button
          type="button"
          onClick={() => setModo("nuevo")}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${
            modo === "nuevo"
              ? "text-[var(--ts-red)] border-b-2 border-[var(--ts-red)]"
              : "text-[var(--ts-text-muted)] hover:text-[var(--ts-text-primary)]"
          }`}
        >
          <UserPlus className="w-4 h-4" /> Nuevo cliente
        </button>
      </div>

      <div className="p-4">
        {/* ── MODO BUSCAR ── */}
        {modo === "buscar" && (
          <div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--ts-text-muted)]" />
              <input
                type="text"
                placeholder="Buscar por empresa, RIF/cédula, contacto o teléfono..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 border border-[var(--ts-border)] rounded-lg text-base sm:text-sm focus:outline-none focus:border-[var(--ts-red)] focus:ring-1 focus:ring-[#c9242b]/30"
              />
            </div>

            {buscando && (
              <p className="text-xs text-[var(--ts-text-muted)] text-center mt-3">Buscando...</p>
            )}

            {resultados.length > 0 && (
              <ul className="mt-2 space-y-1 max-h-52 overflow-y-auto">
                {resultados.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(c)}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-[var(--ts-bg)] transition-colors text-left"
                    >
                      <div>
                        <p className="text-sm font-medium text-[var(--ts-text-primary)]">
                          {c.empresa || c.contacto}
                        </p>
                        <p className="text-xs text-[var(--ts-text-muted)] flex items-center gap-2">
                          {c.rif_cedula && <span>{c.rif_cedula}</span>}
                          {c.telefono && (
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3" />{c.telefono}
                            </span>
                          )}
                          {c.tipo === "tecnico" && (
                            <span className="bg-[var(--ts-red-subtle)] text-[var(--ts-red)] px-1.5 py-0.5 rounded text-[10px] font-bold">
                              TÉCNICO
                            </span>
                          )}
                          {c.es_contribuyente_especial && (
                            <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded text-[10px] font-bold">
                              CONTRIB. ESPECIAL
                            </span>
                          )}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[var(--ts-text-muted)]" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {query.length >= 2 && !buscando && resultados.length === 0 && (
              <div className="text-center py-4">
                <p className="text-sm text-[var(--ts-text-muted)]">No encontrado.</p>
                <button
                  type="button"
                  onClick={() => { setModo("nuevo"); setForm({ ...CLIENTE_VACIO, empresa: query }); }}
                  className="mt-2 text-sm text-[var(--ts-red)] hover:underline font-medium"
                >
                  + Crear "{query}" como nuevo cliente
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── MODO NUEVO ── */}
        {modo === "nuevo" && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { key: "empresa",    label: "Empresa / Razón Social", required: true },
                { key: "rif_cedula", label: "RIF / Cédula" },
                { key: "contacto",   label: "Nombre de Contacto", required: true },
                { key: "telefono",   label: "Teléfono / WhatsApp" },
                { key: "email",      label: "Email" },
                { key: "direccion",  label: "Dirección" },
              ].map(({ key, label, required }) => (
                <div key={key} className={key === "direccion" ? "sm:col-span-2" : ""}>
                  <label className="block text-xs font-medium text-[var(--ts-text-muted)] mb-1">
                    {label}{required && <span className="text-[var(--ts-red)]"> *</span>}
                  </label>
                  <input
                    type="text"
                    value={form[key as keyof Cliente] as string ?? ""}
                    onChange={(e) => setForm(f => ({ ...f, [key]: e.target.value }))}
                    className="w-full px-3 py-2 border border-[var(--ts-border)] rounded-lg text-sm focus:outline-none focus:border-[var(--ts-red)] focus:ring-1 focus:ring-[#c9242b]/30"
                  />
                </div>
              ))}
            </div>

            {/* Tipo de cliente */}
            <div>
              <label className="block text-xs font-medium text-[var(--ts-text-muted)] mb-1">Tipo de cliente</label>
              <div className="flex gap-3">
                {[
                  { val: "cliente_normal", label: "Cliente Final" },
                  { val: "tecnico",        label: "Técnico / Instalador" },
                ].map(({ val, label }) => (
                  <button
                    type="button"
                    key={val}
                    onClick={() => setForm(f => ({ ...f, tipo: val as Cliente["tipo"] }))}
                    className={`flex-1 py-2 text-sm rounded-lg border font-medium transition-colors ${
                      form.tipo === val
                        ? "bg-[var(--ts-red)] border-[var(--ts-red)] text-white"
                        : "border-[var(--ts-border)] text-[var(--ts-text-muted)] hover:border-[var(--ts-red)] hover:text-[var(--ts-red)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Contribuyente Especial */}
            <div className="border-t border-[var(--ts-border)] pt-2 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="es_esp_picker"
                  checked={form.es_contribuyente_especial || false}
                  onChange={(e) => setForm(f => ({
                    ...f,
                    es_contribuyente_especial: e.target.checked,
                    retencion_iva_pct: e.target.checked ? (f.retencion_iva_pct ?? 75) : f.retencion_iva_pct,
                    retencion_islr_pct: e.target.checked ? (f.retencion_islr_pct ?? 2) : f.retencion_islr_pct,
                  }))}
                  className="w-4 h-4 text-[var(--ts-red)] focus:ring-[var(--ts-red)] border-[var(--ts-border)] rounded"
                />
                <label htmlFor="es_esp_picker" className="text-xs font-semibold text-[var(--ts-text-primary)] cursor-pointer">
                  ¿Es Contribuyente Especial / Agente de Retención?
                </label>
              </div>

              {form.es_contribuyente_especial && (
                <div className="grid grid-cols-2 gap-2 pl-6">
                  <div>
                    <label className="block text-[10px] text-[var(--ts-text-muted)]">Ret. IVA %</label>
                    <input
                      type="number"
                      value={form.retencion_iva_pct ?? 75}
                      onChange={(e) => setForm(f => ({ ...f, retencion_iva_pct: parseFloat(e.target.value) || 0 }))}
                      className="w-full px-2 py-1 border border-[var(--ts-border)] rounded text-xs bg-[var(--ts-surface)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[var(--ts-text-muted)]">Ret. ISLR %</label>
                    <input
                      type="number"
                      step="0.5"
                      value={form.retencion_islr_pct ?? 2}
                      onChange={(e) => setForm(f => ({ ...f, retencion_islr_pct: parseFloat(e.target.value) || 0 }))}
                      className="w-full px-2 py-1 border border-[var(--ts-border)] rounded text-xs bg-[var(--ts-surface)]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 mt-2">
              <input
                type="checkbox"
                id="acepta_promociones_picker"
                checked={form.acepta_promociones || false}
                onChange={(e) => setForm(f => ({ ...f, acepta_promociones: e.target.checked }))}
                className="w-4 h-4 text-[var(--ts-red)] focus:ring-[var(--ts-red)] border-[var(--ts-border)] rounded"
              />
              <label htmlFor="acepta_promociones_picker" className="text-sm text-[var(--ts-text-primary)] cursor-pointer">
                El cliente acepta recibir promociones e informaciones
              </label>
            </div>

            <button
              type="button"
              onClick={guardarNuevoCliente}
              disabled={guardando || (!form.empresa && !form.contacto)}
              className="w-full min-h-[44px] bg-[var(--ts-red)] hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-lg text-sm transition-colors"
            >
              {guardando ? "Guardando..." : "Guardar y usar este cliente"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
