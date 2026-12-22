"use client";
import { useEffect } from "react";
import { ThemeProvider } from "next-themes";

export default function Providers({ children }: { children: React.ReactNode }) {
  // Selecciona automáticamente el contenido de inputs numéricos cuando valen 0
  // para evitar el bug clásico de escribir "050" o "500" en cualquier formulario.
  useEffect(() => {
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement &&
        target.type === "number" &&
        (target.value === "0" || target.value === "0.00")
      ) {
        requestAnimationFrame(() => {
          try {
            target.select();
          } catch {}
        });
      }
    };
    document.addEventListener("focusin", handleFocusIn);
    return () => document.removeEventListener("focusin", handleFocusIn);
  }, []);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange={false}
    >
      {children}
    </ThemeProvider>
  );
}
