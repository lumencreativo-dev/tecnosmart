-- ============================================================================
-- TecnoSmart ERP — Paso 3: Flujo de Misión en Campo y Cierre Corto
-- Script 100% idempotente. Ejecutar en el Editor SQL de Supabase antes de probar.
-- ============================================================================

-- 1. Nuevas columnas sobre public.ordenes_trabajo
ALTER TABLE public.ordenes_trabajo
  ADD COLUMN IF NOT EXISTS hora_salida timestamptz,
  ADD COLUMN IF NOT EXISTS hora_llegada timestamptz,
  ADD COLUMN IF NOT EXISTS resultado_cierre text,
  ADD COLUMN IF NOT EXISTS nota_cierre text,
  ADD COLUMN IF NOT EXISTS fotos_cierre jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS visita_origen_id uuid REFERENCES public.ordenes_trabajo(id) ON DELETE SET NULL;

-- 2. Índice para enlazar instalaciones creadas desde visitas
CREATE INDEX IF NOT EXISTS idx_ordenes_trabajo_visita_origen
  ON public.ordenes_trabajo (visita_origen_id);

-- 3. Actualizar CHECK constraint exclusivamente sobre la columna "estado"
DO $$
DECLARE
  v_relid oid := 'public.ordenes_trabajo'::regclass;
  v_estado_attnum smallint;
  v_con record;
BEGIN
  SELECT attnum
    INTO v_estado_attnum
    FROM pg_attribute
   WHERE attrelid = v_relid
     AND attname = 'estado'
     AND NOT attisdropped;

  IF v_estado_attnum IS NOT NULL THEN
    FOR v_con IN
      SELECT conname
        FROM pg_constraint
       WHERE conrelid = v_relid
         AND contype = 'c'
         AND conkey = ARRAY[v_estado_attnum]
    LOOP
      EXECUTE format('ALTER TABLE public.ordenes_trabajo DROP CONSTRAINT IF EXISTS %I', v_con.conname);
    END LOOP;

    ALTER TABLE public.ordenes_trabajo
      ADD CONSTRAINT ordenes_trabajo_estado_check
      CHECK (
        estado IN (
          'pendiente',
          'programado',
          'en_camino',
          'en_sitio',
          'inspeccion',
          'en_ejecucion',
          'pausado',
          'completado',
          'cancelado'
        )
      );
  END IF;
END $$;

-- 4. Reforzar política RLS de INSERT en public.orden_eventos
-- Solo el líder asignado, ayudantes asignados o coordinación (admin, administrador, gerente)
-- pueden registrar eventos en una misión. Siempre solo usuarios autenticados (nunca anon/public).
ALTER TABLE public.orden_eventos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Insercion orden_eventos autenticados" ON public.orden_eventos;
CREATE POLICY "Insercion orden_eventos autenticados"
  ON public.orden_eventos
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (usuario_id IS NULL OR usuario_id = auth.uid())
    AND EXISTS (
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

REVOKE ALL ON TABLE public.orden_eventos FROM anon, public;
GRANT SELECT, INSERT ON TABLE public.orden_eventos TO authenticated;
