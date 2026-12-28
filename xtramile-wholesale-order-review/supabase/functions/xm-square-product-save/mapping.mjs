// Call only after remote Square readback and the admin authorization gate.
export async function commitVerifiedMapping(authorization,plan,ids,product,tiers){
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
 if(!url||!anon||!service)throw Error('Trusted mapping service is not configured.')
 // Verify the actual caller's identity with Supabase Auth, not user-provided claims.
 const userResponse=await fetch(url+'/auth/v1/user',{headers:{authorization,apikey:anon},signal:AbortSignal.timeout(8000)})
 if(!userResponse.ok)throw Error('Could not verify administrator identity.')
 const user=await userResponse.json()
 if(typeof user?.id!=='string'||!/^[0-9a-f-]{36}$/i.test(user.id))throw Error('Could not verify administrator identity.')
 const body={
 p_product_id:plan.id,p_sku:plan.sku,p_square_product_id:ids.parent,p_square_variation_id:ids.variations[0],
 p_performed_by:user.id,p_expected_updated_at:product.updated_at,p_mode:plan.mode??(plan.link?'link':'update'),
 p_verification_details:{environment:'production',mapping_verified:true,square_product_id:ids.parent,square_variation_id:ids.variations[0],sku:plan.sku,tiers}
 }
 const response=await fetch(url+'/rest/v1/rpc/xm_commit_verified_product_mapping',{method:'POST',signal:AbortSignal.timeout(12000),
 headers:{authorization:'Bearer '+service,apikey:service,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const value=await response.json().catch(()=>null)
 if(!response.ok||!value?.verified||value.id!==plan.id||value.sku!==plan.sku||value.square_product_id!==ids.parent||value.square_variation_id!==ids.variations[0]||value.active!==product.active||!value.audit_id)
   throw Error('Audited dashboard link was not verified.'+(typeof value?.message==='string'?' '+value.message.slice(0,250):''))
 return value
}
