import test from 'node:test'
import assert from 'node:assert/strict'
import {mapQuery,photonPlaces} from '../src/mapPlaces.js'
import {serve} from '../api/places.js'
const feature=(fields)=>({properties:{countrycode:'US',type:'house',name:'New Cafe',housenumber:'100',street:'King Street',city:'Charleston',state:'South Carolina',postcode:'29401',...fields}})
const payload={features:[feature({}),feature({}),feature({name:'No street number',housenumber:undefined,postcode:'29402'}),feature({name:'Other country',countrycode:'CA'}),feature({name:'Charleston',type:'city',street:undefined,housenumber:undefined})]}
test('public map results include full, formatted US addresses; never fabricate missing house numbers',()=>{
 const [a,b]=photonPlaces(payload)
 assert.equal(photonPlaces(payload).length,2)
 assert.deepEqual(a.address,['100 King Street','Charleston','SC','29401'])
 assert.equal(a.complete,true);assert.equal(a.key,'');assert.equal(b.complete,false);assert.equal(b.address[0],'');assert.match(b.displayAddress,/King Street/)
 assert.deepEqual(photonPlaces({features:[feature({state:'NC',postcode:'28202',name:undefined,housenumber:'200',street:'South Tryon Street',city:'Charlotte'})]})[0].address,['200 South Tryon Street','Charlotte','NC','28202'])
 assert.equal(mapQuery('  446 King St  '),'446 King St');assert.equal(mapQuery('ab'),'');assert.equal(mapQuery('x'.repeat(161)),'');assert.equal(mapQuery('a\u0000bc'),'')
})
const env={VITE_SUPABASE_URL:'https://test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'public-key'}
const stub=(status,body)=>({ok:status<300,status,json:async()=>body})
async function invoke({method='POST',auth='Bearer admin-token',admin=true,query='New Cafe',provider=stub(200,payload),allowed=true}={}){
 let status,body;const calls=[]
 const res={setHeader(k,v){assert.equal(k,'Cache-Control');assert.equal(v,'private, no-store')},status(s){status=s;return this},json(j){body=j;return this}}
 await serve({method,headers:{authorization:auth},body:{query}},res,env,async(url,opts)=>{calls.push([url,opts]);return url.startsWith(env.VITE_SUPABASE_URL)?stub(200,admin):provider},()=>allowed)
 return {status,body,calls}
}
test('maps endpoint requires admin, only forwards the typed query to fixed provider, no secrets',async()=>{
 for(const [input,status] of [[{method:'GET'},405],[{auth:''},401],[{query:'a'},400],[{admin:false},403],[{allowed:false},429]]){
  const r=await invoke(input);assert.equal(r.status,status);assert.ok(!r.calls.some(([url])=>url.includes('photon.komoot.io')))
 }
 const r=await invoke({query:'446 King St Charleston SC'});assert.equal(r.status,200);assert.equal(r.calls.length,2)
 const [upstream,options]=r.calls[1],url=new URL(upstream)
 assert.equal(url.origin,'https://photon.komoot.io');assert.equal(url.pathname,'/api');assert.equal(url.searchParams.get('q'),'446 King St Charleston SC');assert.equal(url.searchParams.get('countrycode'),'US');assert.equal(url.searchParams.has('bbox'),false)
 assert.ok(!JSON.stringify(options).includes('admin-token'));assert.ok(!JSON.stringify(options).includes('public-key'));assert.equal(r.body.places.length,2)
 const err=await invoke({provider:stub(429,{})});assert.equal(err.status,429)
 const down=await invoke({provider:stub(503,{})});assert.equal(down.status,502)
})
