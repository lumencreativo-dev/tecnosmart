// ─────────────────────────────────────────────────────────────────────────────
// src/lib/features.ts — Interruptores de funcionalidades (Feature Flags)
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useState, useEffect } from "react";

/**
 * Interruptor maestro de Actas de Entrega con firma e Informes Técnicos.
 * Permanece APAGADO (false) para el flujo corto de campo.
 * Cambiar a `true` o activar `habilitarActasFirma: true` en `ts_sistema_config`
 * para reactivarlo sin perder código ni tablas.
 */
export const FEATURE_ACTAS_FIRMA_ENABLED = false;
export const STORAGE_KEY_SISTEMA_CONFIG = "ts_sistema_config";

export function isActasFirmaEnabled(): boolean {
  if (FEATURE_ACTAS_FIRMA_ENABLED) return true;
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_SISTEMA_CONFIG);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.habilitarActasFirma === true;
  } catch {
    return false;
  }
}

export function useActasFirmaEnabled(): boolean {
  // Inicia en el valor de la constante para evitar hydration mismatch en SSR
  const [enabled, setEnabled] = useState<boolean>(FEATURE_ACTAS_FIRMA_ENABLED);

  useEffect(() => {
    const sync = () => setEnabled(isActasFirmaEnabled());
    sync();

    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === STORAGE_KEY_SISTEMA_CONFIG) sync();
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener("ts_sistema_config_change", sync);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("ts_sistema_config_change", sync);
    };
  }, []);

  return enabled;
}
