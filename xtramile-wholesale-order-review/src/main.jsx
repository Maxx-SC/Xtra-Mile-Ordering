import ThemePicker from './ThemePicker.jsx'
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
if(retail){
 products.push({...products[0],id:'item3',brand:'Orchard Press',product_name:'Sparkling Water',flavor:'Apple',sku:'DEMO-4',pricing_tiers:priceRows('item3',[32,30,28])})
 products.push({...products[0],id:'item5',product_name:'Sparkling Lemonade',flavor:'Ginger',sku:'DEMO-6',pricing_tiers:priceRows('item5',[30,27,24])})
 orders.splice(0,orders.length,...[[1,2,2],[0,3,9],[2,2,16],[0,2,47],[1,2,76],[4,1,102]].map(([i,q,days],k)=>{
 const when=new Date(Date.now()-days*86400000),amount=q*30
 return {id:'SHOP-10'+(6-k),customer_id:customers[0].id,created_at:when.toISOString(),confirmed_delivery_date:new Date(+when+3*86400000).toISOString().slice(0,10),subtotal:amount,order_status:k?'delivered':'confirmed',requires_quote:false,is_test:false,order_items:[{quantity_cases:q,product_id:products[i].id,products:products[i],line_total:amount}]}
 }))
 products.push({...products[0],id:'item4',flavor:'Grapefruit',sku:'DEMO-5',pricing_tiers:priceRows('item4',[30,27,24])})
}
const tables={customers,products,orders,pricing_tiers:products.flatMap(p=>p.pricing_tiers)}
const blocked={error:{message:'Preview only. No changes saved.'}}
export const supabase={
 auth:{getSession:async()=>({data:{session:{user:{id:'demo',email:'Sample data'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:()=>{location.hash=retail?'admin':'retailer';location.reload()}},
 rpc:async name=>name==='is_admin'?{data:!retail}:blocked,
 from(name){
  const obj={data:tables[name],select(){return this},order(){return this},limit(){return this},eq(field,value){if(name==='orders')this.data=this.data.filter(row=>row[field]===value);return this},range(start,end){return {data:this.data.slice(start,end+1),count:this.data.length}},maybeSingle(){return {data:customers[0]}}}
  for(const method of ['insert','update','upsert','delete'])obj[method]=()=>{throw Error(blocked.error.message)}
  return obj
 }
}
createRoot(document.getElementById('root')).render(<><ThemePicker/><App/></>)
