-- ============================================================================
-- PHASE 3: DELIVERY MANAGEMENT HELPERS & STORAGE BUCKET
-- ============================================================================

-- Helper function to generate unique delivery order numbers: DLV-YYYYMMDD-XXXX
CREATE OR REPLACE FUNCTION public.generate_order_number(p_company_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date_prefix TEXT;
  v_count INTEGER;
BEGIN
  v_date_prefix := TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYYMMDD');
  SELECT COUNT(*) + 1 INTO v_count
  FROM public.delivery_orders
  WHERE company_id = p_company_id
    AND order_number LIKE 'DLV-' || v_date_prefix || '-%';

  RETURN 'DLV-' || v_date_prefix || '-' || LPAD(v_count::TEXT, 4, '0');
END;
$$;

-- Create private/authenticated storage bucket for Proof of Delivery photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('delivery-proofs', 'delivery-proofs', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS policies for delivery-proofs
DROP POLICY IF EXISTS "Authenticated users can upload delivery proofs" ON storage.objects;
CREATE POLICY "Authenticated users can upload delivery proofs"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'delivery-proofs');

DROP POLICY IF EXISTS "Anyone can view delivery proofs" ON storage.objects;
CREATE POLICY "Anyone can view delivery proofs"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'delivery-proofs');
