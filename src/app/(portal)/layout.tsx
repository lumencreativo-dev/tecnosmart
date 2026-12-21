import type { Metadata } from "next";
import { Suspense } from "react";
import NavShell from "@/components/cotizador/NavShell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Portal Interno | TecnoSmart",
    template: "%s · TecnoSmart ERP",
  },
  description: "Sistema integral de gestión comercial, técnica y operativa de TecnoSmart VZL.",
  robots: { index: false, follow: false },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "TecnoSmart ERP",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function CotizadorLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--ts-bg)]" />}>
      <NavShell>{children}</NavShell>
    </Suspense>
  );
}
