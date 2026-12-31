-- ============================================================================
-- TecnoSmart ERP — Paso 2: Cuestionario Estructurado de Requerimientos
-- Script 100% idempotente. Ejecutar en el Editor SQL de Supabase antes de probar.
-- ============================================================================

ALTER TABLE public.ordenes_trabajo
  ADD COLUMN IF NOT EXISTS requerimiento jsonb DEFAULT '{}'::jsonb;
