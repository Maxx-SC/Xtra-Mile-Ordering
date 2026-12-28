-- Trusted, audited catalog-link persistence. Direct browser writes stay prohibited.
-- Only the server-side service role may invoke the narrow public invoker wrapper.
CREATE SCHEMA IF NOT EXISTS xm_catalog_private;
REVOKE ALL ON SCHEMA xm_catalog_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA xm_catalog_private TO service_role;

CREATE OR REPLACE FUNCTION xm_catalog_private.commit_verified_product_mapping(
 p_product_id uuid, p_sku text, p_square_product_id text, p_square_variation_id text,
 p_performed_by uuid, p_expected_updated_at timestamptz, p_mode text,
 p_verification_details jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
 v_product public.products%ROWTYPE;
 v_tiers jsonb;
 v_status text;
 v_action text;
 v_audit_id uuid;
 v_saved public.products%ROWTYPE;
BEGIN
 -- Only a trusted service JWT can call; the edge derives performed_by from the
 -- validated user session, never from client input. Check administrator again.
 IF (auth.jwt()->>'role') IS DISTINCT FROM 'service_role'
    OR (auth.uid() IS NOT NULL AND auth.uid() IS DISTINCT FROM p_performed_by)
    OR NOT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id=p_performed_by) THEN
  RAISE EXCEPTION 'Trusted administrator workflow required';
 END IF;
 IF p_mode IS NULL OR p_mode NOT IN ('link','create','update') OR p_expected_updated_at IS NULL
    OR p_sku IS NULL OR p_sku='' OR p_sku<>btrim(p_sku)
    OR p_square_product_id IS NULL OR p_square_product_id !~ '^[A-Za-z0-9_-]{1,128}$'
    OR p_square_variation_id IS NULL OR p_square_variation_id !~ '^[A-Za-z0-9_-]{1,128}$'
    OR p_verification_details->>'environment' IS DISTINCT FROM 'production'
    OR p_verification_details->'mapping_verified' IS DISTINCT FROM 'true'::jsonb
    OR p_verification_details->>'square_product_id' IS DISTINCT FROM p_square_product_id
    OR p_verification_details->>'square_variation_id' IS DISTINCT FROM p_square_variation_id
    OR p_verification_details->>'sku' IS DISTINCT FROM p_sku
    OR jsonb_typeof(p_verification_details->'tiers') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Complete verified production mapping evidence required';
 END IF;
 v_tiers:=p_verification_details->'tiers';
 IF jsonb_array_length(v_tiers)<>3
    OR (SELECT count(DISTINCT r->>'square_variation_id') FROM jsonb_array_elements(v_tiers) r)<>3
    OR (SELECT count(DISTINCT r->>'tier_number') FROM jsonb_array_elements(v_tiers) r)<>3
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v_tiers) r WHERE r->>'tier_number'='1' AND r->>'square_variation_id'=p_square_variation_id)
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(v_tiers) r WHERE
       coalesce(r->>'square_variation_id','') !~ '^[A-Za-z0-9_-]{1,128}$' OR r->>'sku' IS DISTINCT FROM p_sku) THEN
  RAISE EXCEPTION 'Three uniquely verified Square price tiers required';
 END IF;
 -- Serialize links to a single parent across otherwise independent product rows.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_square_product_id,0));
 SELECT * INTO v_product FROM public.products WHERE id=p_product_id FOR UPDATE;
 IF NOT FOUND OR v_product.updated_at IS DISTINCT FROM p_expected_updated_at OR v_product.sku IS DISTINCT FROM p_sku THEN
  RAISE EXCEPTION 'Dashboard product changed during verification';
 END IF;
 IF (v_product.square_product_id IS NULL) IS DISTINCT FROM (v_product.square_variation_id IS NULL)
    OR (v_product.square_product_id IS NOT NULL AND (v_product.square_product_id IS DISTINCT FROM p_square_product_id OR v_product.square_variation_id IS DISTINCT FROM p_square_variation_id)) THEN
  RAISE EXCEPTION 'Existing Square mapping cannot be replaced';
 END IF;
 IF EXISTS(SELECT 1 FROM public.products p WHERE p.id<>p_product_id AND
   (p.square_product_id=p_square_product_id OR lower(btrim(p.sku))=lower(btrim(p_sku)) OR p.square_variation_id IN(SELECT r->>'square_variation_id' FROM jsonb_array_elements(v_tiers) r))) THEN
  RAISE EXCEPTION 'Square parent, variation or SKU already belongs to another product';
 END IF;
 -- Lock saved tiers and check the exact amounts and quantity ranges just verified.
 PERFORM 1 FROM public.pricing_tiers WHERE product_id=p_product_id FOR UPDATE;
 IF (SELECT count(*) FROM public.pricing_tiers WHERE product_id=p_product_id)<>3
    OR EXISTS (SELECT 1 FROM public.pricing_tiers t WHERE t.product_id=p_product_id AND NOT EXISTS(
      SELECT 1 FROM jsonb_array_elements(v_tiers) r WHERE (r->>'tier_number')::int=t.tier_number
       AND (r->>'min_cases')::int=t.min_cases AND (r->>'max_cases')::int=t.max_cases
       AND (r->>'cents')::numeric=round(t.price_per_case*100))) THEN
  RAISE EXCEPTION 'Saved pricing tiers changed during verification';
 END IF;
 v_status:=CASE WHEN v_product.square_product_sync_status='created' OR (v_product.square_product_id IS NULL AND p_mode='create') THEN 'created' ELSE 'linked' END;
 v_action:=CASE WHEN v_product.square_product_id IS NOT NULL THEN 'mapping_verified' WHEN p_mode='create' THEN 'created_new' ELSE 'linked_existing' END;
 UPDATE public.products SET square_product_id=p_square_product_id,square_variation_id=p_square_variation_id,
   square_product_sync_status=v_status,square_last_synced_at=clock_timestamp()
 WHERE id=p_product_id RETURNING * INTO v_saved;
 INSERT INTO public.product_mapping_log(product_id,performed_by,environment,action,
   previous_square_product_id,new_square_product_id,previous_square_variation_id,new_square_variation_id,
   previous_sync_status,new_sync_status,verification_method,verification_details,admin_notes)
 VALUES(p_product_id,p_performed_by,'production',v_action,v_product.square_product_id,p_square_product_id,
   v_product.square_variation_id,p_square_variation_id,v_product.square_product_sync_status,v_status,
   'production_catalog_reconciliation',p_verification_details,'Verified by admin catalog sync')
 RETURNING id INTO v_audit_id;
 RETURN jsonb_build_object('id',v_saved.id,'sku',v_saved.sku,'active',v_saved.active,
   'square_product_id',v_saved.square_product_id,'square_variation_id',v_saved.square_variation_id,
   'updated_at',v_saved.updated_at,'audit_id',v_audit_id,'verified',true);
END;
$function$;
REVOKE ALL ON FUNCTION xm_catalog_private.commit_verified_product_mapping(uuid,text,text,text,uuid,timestamptz,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION xm_catalog_private.commit_verified_product_mapping(uuid,text,text,text,uuid,timestamptz,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.xm_commit_verified_product_mapping(
 p_product_id uuid, p_sku text, p_square_product_id text, p_square_variation_id text,
 p_performed_by uuid, p_expected_updated_at timestamptz, p_mode text,
 p_verification_details jsonb
) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $function$
 SELECT xm_catalog_private.commit_verified_product_mapping(p_product_id,p_sku,p_square_product_id,p_square_variation_id,p_performed_by,p_expected_updated_at,p_mode,p_verification_details);
$function$;
REVOKE ALL ON FUNCTION public.xm_commit_verified_product_mapping(uuid,text,text,text,uuid,timestamptz,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.xm_commit_verified_product_mapping(uuid,text,text,text,uuid,timestamptz,text,jsonb) TO service_role;
