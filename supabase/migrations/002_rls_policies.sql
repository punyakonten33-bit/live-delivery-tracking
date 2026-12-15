-- ============================================================================
-- PHASE 1: ROW LEVEL SECURITY (RLS) & RBAC POLICIES
-- ============================================================================

-- Helper functions to resolve current user's company and role safely
CREATE OR REPLACE FUNCTION public.current_user_company_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT company_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_driver_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.drivers WHERE profile_id = auth.uid() LIMIT 1;
$$;

-- Enable RLS on all 14 tables
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gps_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_live_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 1. COMPANIES
CREATE POLICY companies_select ON public.companies
  FOR SELECT USING (id = public.current_user_company_id());

CREATE POLICY companies_update_owner ON public.companies
  FOR UPDATE USING (
    id = public.current_user_company_id()
    AND public.current_user_role() = 'owner'
  );

-- 2. PROFILES
CREATE POLICY profiles_select_company ON public.profiles
  FOR SELECT USING (company_id = public.current_user_company_id());

CREATE POLICY profiles_update_self_or_owner ON public.profiles
  FOR UPDATE USING (
    id = auth.uid()
    OR (
      company_id = public.current_user_company_id()
      AND public.current_user_role() = 'owner'
    )
  );

-- 3. DRIVERS
CREATE POLICY drivers_select ON public.drivers
  FOR SELECT USING (
    company_id = public.current_user_company_id()
    AND (
      public.current_user_role() IN ('owner', 'admin')
      OR profile_id = auth.uid()
    )
  );

CREATE POLICY drivers_manage_owner_admin ON public.drivers
  FOR ALL USING (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

-- 4. VEHICLES
CREATE POLICY vehicles_select_company ON public.vehicles
  FOR SELECT USING (company_id = public.current_user_company_id());

CREATE POLICY vehicles_manage_owner_admin ON public.vehicles
  FOR ALL USING (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

-- 5. CUSTOMERS
CREATE POLICY customers_select_company ON public.customers
  FOR SELECT USING (company_id = public.current_user_company_id());

CREATE POLICY customers_manage_owner_admin ON public.customers
  FOR ALL USING (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

-- 6. DELIVERY ORDERS
CREATE POLICY orders_select ON public.delivery_orders
  FOR SELECT USING (
    company_id = public.current_user_company_id()
    AND (
      public.current_user_role() IN ('owner', 'admin')
      OR EXISTS (
        SELECT 1 FROM public.delivery_assignments da
        WHERE da.delivery_order_id = delivery_orders.id
          AND da.driver_id = public.current_driver_id()
          AND da.is_active = TRUE
      )
    )
  );

CREATE POLICY orders_insert_owner_admin ON public.delivery_orders
  FOR INSERT WITH CHECK (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

CREATE POLICY orders_update_owner_admin_or_assigned_driver ON public.delivery_orders
  FOR UPDATE USING (
    company_id = public.current_user_company_id()
    AND (
      public.current_user_role() IN ('owner', 'admin')
      OR EXISTS (
        SELECT 1 FROM public.delivery_assignments da
        WHERE da.delivery_order_id = delivery_orders.id
          AND da.driver_id = public.current_driver_id()
          AND da.is_active = TRUE
      )
    )
  );

-- 7. DELIVERY ASSIGNMENTS
CREATE POLICY assignments_select ON public.delivery_assignments
  FOR SELECT USING (
    company_id = public.current_user_company_id()
    AND (
      public.current_user_role() IN ('owner', 'admin')
      OR driver_id = public.current_driver_id()
    )
  );

CREATE POLICY assignments_manage_owner_admin ON public.delivery_assignments
  FOR ALL USING (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

-- 8. GPS LOCATIONS (Driver can only insert for themselves)
CREATE POLICY gps_locations_select ON public.gps_locations
  FOR SELECT USING (
    company_id = public.current_user_company_id()
    AND (
      public.current_user_role() IN ('owner', 'admin')
      OR driver_id = public.current_driver_id()
    )
  );

CREATE POLICY gps_locations_insert_own_driver ON public.gps_locations
  FOR INSERT WITH CHECK (
    company_id = public.current_user_company_id()
    AND driver_id = public.current_driver_id()
  );

-- 9. DRIVER LIVE LOCATIONS
CREATE POLICY driver_live_select ON public.driver_live_locations
  FOR SELECT USING (
    company_id = public.current_user_company_id()
    AND (
      public.current_user_role() IN ('owner', 'admin')
      OR driver_id = public.current_driver_id()
    )
  );

CREATE POLICY driver_live_upsert_own_driver ON public.driver_live_locations
  FOR ALL USING (
    company_id = public.current_user_company_id()
    AND driver_id = public.current_driver_id()
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
    AND driver_id = public.current_driver_id()
  );

-- 10. DELIVERY ROUTES
CREATE POLICY routes_select_company ON public.delivery_routes
  FOR SELECT USING (company_id = public.current_user_company_id());

CREATE POLICY routes_manage_owner_admin ON public.delivery_routes
  FOR ALL USING (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

-- 11. DELIVERY EVENTS
CREATE POLICY events_select_company ON public.delivery_events
  FOR SELECT USING (company_id = public.current_user_company_id());

CREATE POLICY events_insert_company ON public.delivery_events
  FOR INSERT WITH CHECK (company_id = public.current_user_company_id());

-- 12. DELIVERY PROOFS
CREATE POLICY proofs_select_company ON public.delivery_proofs
  FOR SELECT USING (company_id = public.current_user_company_id());

CREATE POLICY proofs_insert_own_driver ON public.delivery_proofs
  FOR INSERT WITH CHECK (
    company_id = public.current_user_company_id()
    AND driver_id = public.current_driver_id()
  );

-- 13. NOTIFICATIONS
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT USING (
    company_id = public.current_user_company_id()
    AND (
      recipient_profile_id = auth.uid()
      OR (recipient_profile_id IS NULL AND public.current_user_role() IN ('owner', 'admin'))
    )
  );

CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE USING (
    company_id = public.current_user_company_id()
    AND recipient_profile_id = auth.uid()
  );

-- 14. AUDIT LOGS (Append-only, readable by owner/admin)
CREATE POLICY audit_logs_select_owner_admin ON public.audit_logs
  FOR SELECT USING (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

CREATE POLICY audit_logs_insert_company ON public.audit_logs
  FOR INSERT WITH CHECK (company_id = public.current_user_company_id());
