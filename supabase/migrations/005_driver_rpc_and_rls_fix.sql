-- ============================================================================
-- PHASE 8.1: DRIVER RPC FALLBACK & EXPLICIT RLS WITH CHECK POLICIES
-- Jalankan SQL ini di Supabase Dashboard -> SQL Editor jika belum pernah dijalankan
-- ============================================================================

-- 1. Ensure explicit WITH CHECK on owner/admin management policies
DROP POLICY IF EXISTS drivers_manage_owner_admin ON public.drivers;
CREATE POLICY drivers_manage_owner_admin ON public.drivers
  FOR ALL
  USING (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

DROP POLICY IF EXISTS vehicles_manage_owner_admin ON public.vehicles;
CREATE POLICY vehicles_manage_owner_admin ON public.vehicles
  FOR ALL
  USING (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

DROP POLICY IF EXISTS customers_manage_owner_admin ON public.customers;
CREATE POLICY customers_manage_owner_admin ON public.customers
  FOR ALL
  USING (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

DROP POLICY IF EXISTS assignments_manage_owner_admin ON public.delivery_assignments;
CREATE POLICY assignments_manage_owner_admin ON public.delivery_assignments
  FOR ALL
  USING (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
    AND public.current_user_role() IN ('owner', 'admin')
  );

DROP POLICY IF EXISTS notifications_insert_company ON public.notifications;
CREATE POLICY notifications_insert_company ON public.notifications
  FOR INSERT
  WITH CHECK (company_id = public.current_user_company_id());

-- 2. RPC fallback for creating driver profile + driver record when Edge Function is not deployed
CREATE OR REPLACE FUNCTION public.register_driver_profile(
  p_user_id UUID,
  p_full_name TEXT,
  p_email TEXT,
  p_phone TEXT DEFAULT NULL,
  p_driver_code TEXT DEFAULT 'DRV-001',
  p_address TEXT DEFAULT NULL,
  p_license_number TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company_id UUID;
  v_role TEXT;
  v_driver_id UUID;
BEGIN
  SELECT company_id, role
  INTO v_company_id, v_role
  FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;

  IF v_company_id IS NULL OR v_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Forbidden: hanya Owner atau Admin yang dapat menambahkan driver.';
  END IF;

  -- Confirm email automatically if caller has privileges on auth.users
  BEGIN
    UPDATE auth.users
    SET email_confirmed_at = COALESCE(email_confirmed_at, NOW())
    WHERE id = p_user_id;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  INSERT INTO public.profiles (
    id,
    company_id,
    full_name,
    email,
    phone,
    role,
    is_active
  ) VALUES (
    p_user_id,
    v_company_id,
    p_full_name,
    p_email,
    NULLIF(TRIM(COALESCE(p_phone, '')), ''),
    'driver',
    TRUE
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    is_active = TRUE;

  INSERT INTO public.drivers (
    company_id,
    profile_id,
    driver_code,
    address,
    license_number,
    account_status
  ) VALUES (
    v_company_id,
    p_user_id,
    p_driver_code,
    NULLIF(TRIM(COALESCE(p_address, '')), ''),
    NULLIF(TRIM(COALESCE(p_license_number, '')), ''),
    'active'
  )
  RETURNING id INTO v_driver_id;

  INSERT INTO public.audit_logs (
    company_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) VALUES (
    v_company_id,
    auth.uid(),
    'CREATE_DRIVER',
    'driver',
    v_driver_id,
    jsonb_build_object('driver_code', p_driver_code, 'email', p_email)
  );

  RETURN v_driver_id;
END;
$$;
