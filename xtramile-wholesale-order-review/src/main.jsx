import React from 'react'
import {createRoot} from 'react-dom/client'
import {createClient} from '@supabase/supabase-js'
import App from './App.jsx'
import './style.css'
const url=import.meta.env.VITE_SUPABASE_URL
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||import.meta.env.VITE_SUPABASE_ANON_KEY
export function readOnlyFetch(input,init={}){
 const path=new URL(typeof input==='string'?input:input.url||input)
 const method=(init.method||input.method||'GET').toUpperCase()
 const read=method==='GET'&&/^\/rest\/v1\/(customers|orders|products|customer_pricing)$/.test(path.pathname)
 const call=method==='POST'&&/^\/rest\/v1\/rpc\/(is_admin|xm_marketing_list)$/.test(path.pathname)
 const auth=method==='POST'&&/^\/auth\/v1\/(token|logout)$/.test(path.pathname)
 if(path.origin!==new URL(url).origin||!(read||call||auth))throw Error('Read-only preview')
 return fetch(input,{...init,redirect:'error',cache:'no-store'})
}
export const supabase=url&&key?createClient(url,key,{global:{fetch:readOnlyFetch},auth:{persistSession:false,detectSessionInUrl:false}}):null
createRoot(document.getElementById('root')).render(<App/>)
