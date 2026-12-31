-- ============================================================================
-- TecnoSmart ERP — Entrega 2 Ampliada: Tipos de Misión, Seguimiento y Eventos
-- Script 100% idempotente. Ejecutar en el Editor SQL de Supabase antes de publicar.
-- ============================================================================

-- 1. Nuevas columnas sobre public.ordenes_trabajo
ALTER TABLE public.ordenes_trabajo
  ADD COLUMN IF NOT EXISTS tipo_mision text DEFAULT 'instalacion',
  ADD COLUMN IF NOT EXISTS resultado_visita text,
  ADD COLUMN IF NOT EXISTS fecha_seguimiento date,
  ADD COLUMN IF NOT EXISTS responsable_seguimiento_id uuid REFERENCES public.perfiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cobro_estado text DEFAULT 'no_aplica',
  ADD COLUMN IF NOT EXISTS ticket_id text,
  ADD COLUMN IF NOT EXISTS fecha_tentativa_ejecucion date,
  ADD COLUMN IF NOT EXISTS duracion_estimada_min integer,
  ADD COLUMN IF NOT EXISTS contacto_sitio text,
  ADD COLUMN IF NOT EXISTS telefono_contacto text,
  ADD COLUMN IF NOT EXISTS ubicacion_url text;

-- Migrar órdenes existentes sin tipo_mision o cobro_estado
UPDATE public.ordenes_trabajo
SET tipo_mision = 'instalacion'
WHERE tipo_mision IS NULL;

UPDATE public.ordenes_trabajo
SET cobro_estado = 'no_aplica'
WHERE cobro_estado IS NULL;

CREATE INDEX IF NOT EXISTS idx_ordenes_trabajo_tipo_mision
  ON public.ordenes_trabajo (tipo_mision);

-- 2. Historial de eventos de cada misión (orden_eventos)
CREATE TABLE IF NOT EXISTS public.orden_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  orden_id uuid NOT NULL REFERENCES public.ordenes_trabajo(id) ON DELETE CASCADE,
  tipo_evento text NOT NULL, -- 'creada', 'asignada', 'salimos', 'llegamos', 'resultado', 'convertida', 'completada', 'reprogramada'
  descripcion text,
  metadata jsonb DEFAULT '{}'::jsonb,
  usuario_id uuid REFERENCES public.perfiles(id) ON DELETE SET NULL,
  usuario_nombre text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orden_eventos_orden_fecha
  ON public.orden_eventos (orden_id, created_at DESC);

-- 3. RLS cerrada en orden_eventos (solo usuarios autenticados; nunca anon/public)
ALTER TABLE public.orden_eventos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura orden_eventos autenticados" ON public.orden_eventos;
CREATE POLICY "Lectura orden_eventos autenticados"
  ON public.orden_eventos
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.ordenes_trabajo ot
      JOIN public.perfiles p ON p.id = auth.uid()
      WHERE ot.id = orden_eventos.orden_id
        AND (
          p.rol_id IN ('admin', 'administrador', 'gerente')
          OR ot.tecnico_lider_id = auth.uid()
          OR auth.uid() = ANY(COALESCE(ot.ayudantes, ARRAY[]::uuid[]))
        )
    )
  );

DROP POLICY IF EXISTS "Insercion orden_eventos autenticados" ON public.orden_eventos;
CREATE POLICY "Insercion orden_eventos autenticados"
  ON public.orden_eventos
  FOR INSERT
  TO authenticated
  WITH CHECK (
    usuario_id IS NULL OR usuario_id = auth.uid()
  );

REVOKE ALL ON TABLE public.orden_eventos FROM anon, public;
GRANT SELECT, INSERT ON TABLE public.orden_eventos TO authenticated;
