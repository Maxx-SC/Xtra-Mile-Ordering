// Supabase Edge Function xm-square-directory. Server only, never imported by Vite.
import {createClient} from 'npm:@supabase/supabase-js@2'
const origin='https://xtra-mile-ordering.vercel.app'
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const base='https://connect.squareup.com'
const fields=['company_name','given_name','family_name','nickname','email_address','phone_number']
const address=['address_line_1','address_line_2','locality','administrative_district_level_1','postal_code','country']
function profile(row){
 const pick=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,obj?.[k]??'']))
 return {id:row.id,version:row.version,...pick(row,fields),...pick(row.address,address)}
}
export async function serve(req,env,client,request){
 const reply=(value,status=200)=>Response.json(value,{headers,status})
 const error=(message,status=400)=>reply({error:message},status)
 if(req.method==='OPTIONS')return new Response(null,{headers,status:204})
 if(req.method!=='POST')return error('POST only',405)
 if(req.headers.get('origin')&&req.headers.get('origin')!==origin)return error('Forbidden',403)
 const auth=req.headers.get('authorization')||''
 if(!/^Bearer \S+$/.test(auth))return error('Sign in again.',401)
 let writing=false
 try{
  const user=client(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}})
  const {data}=await user.auth.getUser(auth.slice(7))
  if(!data?.user||(await user.rpc('is_admin')).data!==true)return error('Admin access required.',403)
  const token=env('SQUARE_PRODUCTION_ACCESS_TOKEN')
  if(!token||token===env('SQUARE_ACCESS_TOKEN')||env('SQUARE_PRODUCTION_ENVIRONMENT')!=='production'||env('SQUARE_PRODUCTION_BASE_URL')!==base)return error('Square connection unavailable.',503)
  const input=await req.json().catch(()=>null)
  if(!input)return error('Invalid request.')
  const square=async(path,body=null)=>{
   const res=await request(base+'/v2/customers'+path,{method:body?'PUT':'GET',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+token,'Square-Version':'2026-09-16','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
   const json=await res.json()
   if(!res.ok){
    if(res.status===409||json.errors?.some(e=>e.code==='VERSION_MISMATCH'))throw new Error('conflict')
    if(res.status===400&&body)throw new Error('invalid')
    if(res.status===403)throw new Error('permissions')
    throw new Error('upstream')
   }
   return json
  }
  if(input.action==='list'){
   const query=new URLSearchParams({limit:'100'})
   if(input.cursor){
    if(typeof input.cursor!=='string'||input.cursor.length>8192)return error('Invalid page.')
    query.set('cursor',input.cursor)
   }
   const page=await square('?'+query)
   return reply({customers:(page.customers||[]).map(profile),cursor:page.cursor||null})
  }
  const {id,version,changes}=input
  if(input.action!=='save'||typeof id!=='string'||!/^[-A-Za-z0-9_]{1,100}$/.test(id)||!Number.isSafeInteger(version)||version<0||!changes||typeof changes!=='object'||Array.isArray(changes)||!Object.keys(changes).length)return error('Invalid customer or changes.')
  const patch={version},location={}
  for(const [key,value] of Object.entries(changes)){
   if(![...fields,...address].includes(key)||typeof value!=='string'||value.length>500||/[\x00-\x1f]/.test(value))return error('Invalid customer field.')
   if(key==='country'&&!/^[A-Z]{2}$/.test(value))return error('Enter a two-letter country code.')
   const target=address.includes(key)?location:patch
   target[key]=value.trim()||null
  }
  if(Object.keys(location).length)patch.address=location
  const path='/'+encodeURIComponent(id)
  const current=(await square(path)).customer
  if(current?.id!==id||current.version!==version)throw new Error('conflict')
  const merged={...profile(current),...patch}
  if(!fields.some(k=>merged[k]))return error('Keep a customer name, email or phone.')
  writing=true
  const saved=(await square(path,patch)).customer
  if(saved?.id!==id||!Number.isSafeInteger(saved.version))throw new Error('upstream')
  return reply({customer:profile(saved)})
 }catch(e){
  if(e.message==='conflict')return error('Customer changed in Square. Refresh and review before saving.',409)
  if(e.message==='permissions')return error('Square customer access denied.',403)
  if(e.message==='invalid')return error('Square rejected the edit. Check the contact and address fields.',400)
  return error(writing?'Save unconfirmed. Refresh Square before retrying.':'Could not read Square. Refresh and try again.',502)
 }
}
Deno.serve(req=>serve(req,k=>Deno.env.get(k),createClient,fetch))
