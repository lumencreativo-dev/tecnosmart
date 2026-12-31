import { Suspense } from "react";
import ArmadorCctvManager from "@/components/cotizador/ArmadorCctvManager";
import ProtectedView from "@/components/cotizador/ProtectedView";

export const dynamic = "force-dynamic";

export default function ArmadorCctvPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-20 text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[var(--ts-red)] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-[var(--ts-text-muted)] font-medium">
            Cargando Armador Rápido CCTV...
          </p>
        </div>
      }
    >
      <ProtectedView
        permiso={["ventas.cotizar", "proyectos.crear_ordenes", "proyectos.ver_propias"]}
        modulo="Armador Rápido CCTV"
      >
        <div className="min-h-[calc(100vh-56px)] bg-[var(--ts-bg)]">
          <ArmadorCctvManager />
        </div>
      </ProtectedView>
    </Suspense>
  );
}
