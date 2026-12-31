// src/app/(portal)/actas/page.tsx
import { Metadata } from "next";
import ProtectedView from "@/components/cotizador/ProtectedView";
import ActasManager from "@/components/cotizador/ActasManager";
import ActasFeatureGate from "@/components/cotizador/ActasFeatureGate";

export const metadata: Metadata = {
  title: "Actas de Entrega | TecnoSmart VZL",
};

export default function ActasPage() {
  return (
    <ProtectedView
      permiso="proyectos.actas"
      modulo="Actas de Entrega"
    >
      <ActasFeatureGate>
        <ActasManager />
      </ActasFeatureGate>
    </ProtectedView>
  );
}
