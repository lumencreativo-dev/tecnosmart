// ─────────────────────────────────────────────────────────────────────────────
// src/components/cotizador/ActasFeatureGate.tsx
// Bloquea la vista /actas mientras el interruptor FEATURE_ACTAS_FIRMA_ENABLED
// esté apagado, sin eliminar ActasManager ni tablas existentes.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import Link from "next/link";
import { ArrowLeft, Wrench } from "lucide-react";
import { useActasFirmaEnabled } from "@/lib/features";

export default function ActasFeatureGate({ children }: { children: React.ReactNode }) {
  const actasEnabled = useActasFirmaEnabled();

  if (!actasEnabled) {
    return (
      <div className="p-6 max-w-md mx-auto my-12 ts-surface rounded-2xl border ts-border text-center space-y-4 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-[var(--ts-surface-2)] border ts-border flex items-center justify-center mx-auto text-[var(--ts-red)]">
          <Wrench className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-base font-black ts-text">Módulo desactivado temporalmente</h1>
          <p className="text-xs ts-text-muted leading-relaxed">
            El cierre de misiones ahora se realiza con el flujo corto de campo (fotos y liquidación de materiales) desde cada misión.
          </p>
        </div>
        <Link
          href="/ordenes"
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[var(--ts-red)] hover:bg-red-700 text-white text-xs font-bold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Ir a Misiones</span>
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
