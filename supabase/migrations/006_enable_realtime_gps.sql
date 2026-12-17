-- ============================================================================
-- PHASE 8.2: ENABLE SUPABASE REALTIME FOR LIVE GPS TRACKING
-- Jalankan SQL ini di Supabase Dashboard -> SQL Editor
-- ============================================================================

ALTER TABLE public.driver_live_locations REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'driver_live_locations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.driver_live_locations;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'delivery_orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_orders;
  END IF;
END $$;
