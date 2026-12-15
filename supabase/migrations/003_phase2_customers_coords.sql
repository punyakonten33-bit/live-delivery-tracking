-- ============================================================================
-- PHASE 2: CUSTOMERS COORDINATES & MASTER DATA HELPERS
-- ============================================================================

-- Add explicit latitude & longitude columns to customers for clean PostgREST CRUD
-- while keeping PostGIS GEOGRAPHY(Point, 4326) synced automatically.
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)),
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180));

CREATE OR REPLACE FUNCTION public.sync_customer_location()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
    NEW.location = ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
  ELSE
    NEW.location = NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_customers_sync_location ON public.customers;
CREATE TRIGGER trg_customers_sync_location
  BEFORE INSERT OR UPDATE OF latitude, longitude ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.sync_customer_location();
