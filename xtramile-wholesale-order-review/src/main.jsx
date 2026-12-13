import React from 'react'
import {createRoot} from 'react-dom/client'
import App from './App.jsx'
import './style.css'
import {priceRows} from './catalog.js'
const retail=location.hash==='#retailer'
const customers=['Sample Market','Demo Cafe','Example Grocer'].map((business_name,i)=>({business_name,id:'account'+i,approval_status:i===2?'pending':'approved',city:'Charleston',state:'SC'}))
const products=['Citrus','Pear','Hibiscus'].map((flavor,i)=>({id:'item'+i,sku:'DEMO-'+(i+1),brand:i<2?'Sample Sparkling':'Sample Tea',product_name:i<2?'Sparkling Water':'Iced Tea',flavor,units_per_case:12,active:true,pricing_tiers:priceRows('item'+i,[30,27,24]),square_product_id:'sample',square_variation_id:'sample'}))
const orders=[3,6,11,16].map((quantity_cases,i)=>{
 const subtotal=[90,162,264,null][i],product=products[i%3]
 return {id:'SAMPLE0'+(i+1),customer_id:customers[i%2].id,created_at:new Date(Date.now()-86400000*i).toISOString(),subtotal,order_status:i===1||i===2?'confirmed':'new',requires_quote:i===3,square_environment:'production',is_test:false,square_invoice_status:[null,'DRAFT','UNPAID',null][i],invoice_sync_status:i===1||i===2?'created':null,confirmed_delivery_date:i===1||i===2?'2026-10-10':null,square_invoice_number:i===1||i===2?'DEMO-'+i:null,invoice_due_date:i===2?'2026-10-10':null,order_items:[{quantity_cases,product_id:product.id,products:product,line_total:subtotal}]}
})
const tables={customers,products,orders,pricing_tiers:products.flatMap(p=>p.pricing_tiers)}
const blocked={error:{message:'Preview only. No changes saved.'}}
export const supabase={
 auth:{getSession:async()=>({data:{session:{user:{id:'demo',email:'Sample data'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:()=>{location.hash=retail?'admin':'retailer';location.reload()}},
 rpc:async name=>name==='is_admin'?{data:!retail}:blocked,
 from(name){
  const obj={data:tables[name],select(){return this},order(){return this},limit(){return this},eq(){return this},maybeSingle(){return {data:customers[0]}}}
  for(const method of ['insert','update','upsert','delete'])obj[method]=()=>{throw Error(blocked.error.message)}
  return obj
 }
}
createRoot(document.getElementById('root')).render(<><div style={{background:'#cfecff',color:'#11283b',padding:12,textAlign:'center',fontWeight:700}}>PREVIEW · Sample data only · All writes disabled</div><App/></>)
