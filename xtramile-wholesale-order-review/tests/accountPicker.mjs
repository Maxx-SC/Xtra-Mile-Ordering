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
 const field=()=>ui.root.findByProps({role:'combobox'})
 const list=()=>ui.root.findByProps({role:'listbox'})
 const rows=()=>list().findAllByProps({role:'option'})
 const labels=()=>rows().map(x=>x.findByType('strong').props.children)
 const query=async value=>act(async()=>field().props.onChange({target:{value}}))
 const focus=async()=>act(async()=>field().props.onFocus())
 const blur=async()=>act(async()=>field().props.onBlur())
 const choose=async i=>act(async()=>rows()[i].props.onClick())
 const key=async value=>{let prevented=false;await act(async()=>field().props.onKeyDown({key:value,preventDefault(){prevented=true},stopPropagation(){}}));return prevented}
 assert.equal(ui.root.findAllByType('input').length,1)
 assert.equal(ui.root.findAllByType('select').length,0)
 assert.equal(field().props.required,true)
 assert.equal(field().props.placeholder,'Type to search')
 assert.equal(field().props['aria-expanded'],false)
 assert.equal(list().props.hidden,true)
 await focus()
 assert.equal(field().props.placeholder,'Type to search')
 assert.deepEqual(labels(),['Álcove Market','Bottles',"Charlie's Grocery","Charlie's Grocery"])
 assert.equal(field().props['aria-expanded'],true)
 await query('charlies mount')
 assert.deepEqual(labels(),["Charlie's Grocery"])
 assert.deepEqual(changes,[])
 assert.equal(await key('Enter'),true)
 assert.deepEqual(changes,[]) // typing or Enter alone never commits
 await key('ArrowDown')
 assert.equal(field().props['aria-activedescendant'],rows()[0].props.id)
 await key('Enter')
 assert.match(field().props.value,/Charlie's Grocery.*Mount Pleasant/)
 assert.equal(field().props['aria-expanded'],false)
 assert.deepEqual(changes,['c'])
 await focus();await query('Bottles')
 assert.deepEqual(labels(),['Bottles'])
 assert.deepEqual(changes,['c'])
 await blur()
 assert.match(field().props.value,/Charlie's Grocery.*Mount Pleasant/)
 await focus();await query('not found')
 assert.equal(rows().length,0)
 assert.match(ui.root.findByProps({role:'status'}).props.children,/No matching accounts.*Selected:/)
 await act(async()=>ui.root.findByProps({'aria-label':'Clear account search'}).props.onClick())
 assert.equal(rows().length,4)
 await key('Escape')
 assert.equal(field().props['aria-expanded'],false)
 assert.match(field().props.value,/Charlie's Grocery.*Mount Pleasant/)
 await focus();await query('bottles');await choose(0)
 assert.equal(field().props.value,'Bottles · Summerville')
 assert.deepEqual(changes,['c','d'])
 await act(async()=>ui.root.findByProps({'aria-label':'Clear selected account'}).props.onClick())
 assert.equal(field().props.value,'')
 assert.deepEqual(changes,['c','d',''])
 await act(async()=>setValue('c'))
 await act(async()=>setRows(accounts.filter(a=>a.id!=='c')))
 assert.equal(field().props.value,'')
 await act(async()=>setDisabled(true))
 assert.equal(field().props.disabled,true)
 await choose(0);assert.deepEqual(changes,['c','d',''])
 await act(async()=>setDisabled(false));await act(async()=>setRows([]))
 assert.equal(field().props.disabled,true)
 assert.equal(field().props.placeholder,'Type to search')
 assert.equal(rows().length,0)
 assert.equal(list().props.hidden,true)
 await act(async()=>ui.unmount())
 // All customer account selectors now share the same picker, including
 // the compact mobile order creator (which reuses AssistedOrder).
 for(const file of ['AccountTools.jsx','Deals.jsx','Activation.jsx']){
  const src=await readFile('src/'+file,'utf8');assert.match(src,/<AccountPicker accounts=\{/)
  assert.doesNotMatch(src,/<select[^>]*value=\{(?:customer|account\?\.id\|\|' '|id)\}/)
 }
 assert.match(await readFile('src/PhoneOrders.jsx','utf8'),/<AssistedOrder/)
 console.log('Account combobox: single field, partial matches, duplicate identity, alphabetical order, keyboard navigation and submit guard, explicit selection, retained selection on blur, clearing, unavailable accounts and all form entry points passed.')
}finally{await rm(temp,{recursive:true,force:true})}
