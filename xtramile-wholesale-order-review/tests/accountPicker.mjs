import {build} from 'esbuild'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
import assert from 'node:assert/strict'

const temp=await mkdtemp('node_modules/.account-picker-test-'),fixture=temp+'/bundle.mjs'
try{
 await build({entryPoints:['src/AccountPicker.jsx'],outfile:fixture,format:'esm',bundle:true,platform:'node',external:['react'],loader:{'.css':'empty'}})
 const {default:AccountPicker,accountMatches,accountOptions}=await import(pathToFileURL(fixture))
 const accounts=[
  {id:'b',business_name:"Charlie's Grocery",contact_name:'Danny',city:'Charleston',email:'danny@example.com',delivery_address:'119 Spring'},
  {id:'a',business_name:'Álcove Market',contact_name:'Erin',city:'Charleston'},
  {id:'c',business_name:"Charlie's Grocery",contact_name:'Cam',city:'Mount Pleasant',delivery_address:'101 Main'},
  {id:'d',business_name:'Bottles',city:'Summerville'}
 ]
 const snapshot=JSON.stringify(accounts)
 assert.deepEqual(accountOptions(accounts).map(r=>r.id),['a','d','b','c'])
 assert.equal(JSON.stringify(accounts),snapshot)
 assert.equal(accountMatches(accounts[1],'alcove'),true)
 assert.equal(accountMatches(accounts[0],'charlies spring'),true)
 assert.equal(accountMatches(accounts[2],'charlies mount'),true)
 assert.equal(accountMatches(accounts[0],'danny@example.com'),true)
 assert.equal(accountMatches(accounts[2],'danny'),false)
 assert.equal(accountMatches(accounts[0],'   '),true)
 const same=accountOptions([{id:'1',business_name:'Same'},{id:'2',business_name:'Same'}])
 assert.notEqual(same[0].label,same[1].label)
 let ui,changes=[],setValue,setRows,setDisabled
 function Fixture(){
  const [v,change]=React.useState(''),[rows,update]=React.useState(accounts),[disabled,disable]=React.useState(false)
  setValue=change;setRows=update;setDisabled=disable
  return React.createElement(AccountPicker,{accounts:rows,value:v,onChange:id=>{changes.push(id);change(id)},required:true,disabled})
 }
 await act(async()=>{ui=create(React.createElement(Fixture))})
 const search=()=>ui.root.findByType('input'),select=()=>ui.root.findByType('select')
 const values=()=>select().findAllByType('option').map(x=>x.props.value)
 const query=async value=>act(async()=>search().props.onChange({target:{value}}))
 const choose=async value=>act(async()=>select().props.onChange({target:{value}}))
 assert.deepEqual(values(),['','a','d','b','c'])
 assert.equal(select().props.required,true)
 await query('charlies mount');assert.deepEqual(values(),['','c']);assert.deepEqual(changes,[])
 let prevented=false;search().props.onKeyDown({key:'Enter',preventDefault(){prevented=true}});assert.equal(prevented,true)
 await choose('c');assert.equal(select().props.value,'c');assert.equal(search().props.value,'');assert.deepEqual(changes,['c'])
 await query('Bottles');assert.deepEqual(values(),['','c','d']);assert.equal(select().props.value,'c');assert.deepEqual(changes,['c'])
 await query('not found');assert.deepEqual(values(),['','c']);assert.equal(select().props.value,'c')
 assert.match(ui.root.findByProps({role:'status'}).props.children,/No matching accounts.*Current selection unchanged/)
 await act(async()=>ui.root.findByProps({'aria-label':'Clear account search'}).props.onClick());assert.deepEqual(values(),['','a','d','b','c'])
 await choose('missing');assert.deepEqual(changes,['c'])
 await act(async()=>setRows(accounts.filter(a=>a.id!=='c')));assert.equal(select().props.value,'');assert.ok(!values().includes('c'))
 await act(async()=>setDisabled(true));assert.equal(search().props.disabled,true);assert.equal(select().props.disabled,true)
 await choose('d');assert.deepEqual(changes,['c'])
 await act(async()=>setDisabled(false));await act(async()=>setRows([]));assert.equal(search().props.disabled,true);assert.equal(select().props.disabled,true);assert.deepEqual(values(),[''])
 await act(async()=>ui.unmount())
 // All native customer account selectors now share the same picker, including
 // the compact mobile order creator (which reuses AssistedOrder).
 for(const file of ['AccountTools.jsx','Deals.jsx','Activation.jsx']){
  const src=await readFile('src/'+file,'utf8');assert.match(src,/<AccountPicker accounts=\{/)
  assert.doesNotMatch(src,/<select[^>]*value=\{(?:customer|account\?\.id\|\|' '|id)\}/)
 }
 assert.match(await readFile('src/PhoneOrders.jsx','utf8'),/<AssistedOrder/)
 console.log('Account search: named and partial matches, duplicate identity, alphabetical order, keyboard submit guard, explicit selection, current selection retention, unavailable accounts and all form entry points passed.')
}finally{await rm(temp,{recursive:true,force:true})}
