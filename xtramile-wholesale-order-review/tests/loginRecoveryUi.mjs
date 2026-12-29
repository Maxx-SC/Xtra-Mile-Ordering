import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {mkdtemp,rm} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
const temp=await mkdtemp('node_modules/.recovery-ui-'),file=temp+'/bundle.mjs'
try{
 await build({entryPoints:['src/LoginRecovery.jsx'],outfile:file,bundle:true,platform:'node',format:'esm',external:['react','lucide-react'],plugins:[{name:'mock-main',setup(b){b.onResolve({filter:/[.]\/main[.]jsx$/},()=>({path:'main',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const supabase=globalThis.recoveryMock',loader:'js'}))}}]})
 const calls=[],warnings=[]
 let state={result:'idle',verified:false},allow=false,refreshes=0
 globalThis.recoveryMock={rpc:async()=>({data:state}),functions:{invoke:async(name,{body})=>{calls.push({name,body});state=body.mode==='invite'?{result:'awaiting',verified:false,next_email:body.email,request_id:'request'}:{result:'complete',verified:true};return {data:{result:body.mode==='invite'?'invited':'complete'}}}}}
 globalThis.window={confirm:message=>{warnings.push(message);return allow}}
 const {default:Recovery}=await import(pathToFileURL(file))
 const account={id:'test',email:'old@example.invalid',business_name:'Test Retailer',updated_at:'2026-12-29T00:00:00Z'}
 let ui;await act(async()=>{ui=create(React.createElement(Recovery,{account,busy:false,setBusy:()=>{},refresh:async()=>refreshes++}))})
 const button=label=>ui.root.findAllByType('button').find(b=>b.props.children===label)
 const input=()=>ui.root.findByProps({type:'email'})
 const checkbox=()=>ui.root.findByProps({type:'checkbox'})
 assert.ok(button('Send Verification Invite').props.disabled)
 await act(async()=>input().props.onChange({target:{value:'new@example.invalid'}}))
 assert.ok(button('Send Verification Invite').props.disabled)
 await act(async()=>checkbox().props.onChange({target:{checked:true}}))
 assert.equal(button('Send Verification Invite').props.disabled,false)
 await act(async()=>button('Send Verification Invite').props.onClick())
 assert.equal(calls.length,0);assert.match(warnings[0],/existing login remains unchanged/)
 allow=true
 await act(async()=>button('Send Verification Invite').props.onClick())
 assert.equal(calls.length,1);assert.equal(calls[0].body.identityConfirmed,true)
 assert.equal(calls[0].body.email,'new@example.invalid')
 assert.equal(button('Finalize Verified Login'),undefined)
 state={result:'ready',verified:false,request_id:'request',next_email:'new@example.invalid'}
 await act(async()=>ui.root.findByProps({'aria-label':'Refresh recovery status'}).props.onClick())
 assert.ok(button('Finalize Verified Login').props.disabled)
 await act(async()=>checkbox().props.onChange({target:{checked:true}}))
 await act(async()=>button('Finalize Verified Login').props.onClick())
 assert.match(warnings.at(-1),/removes access from the old login/)
 assert.equal(calls[1].body.mode,'complete');assert.equal(refreshes,1)
 await act(async()=>ui.unmount())
 console.log('Themed login recovery UI: identity check, confirmation, read-only refresh and verified finalization preserved.')
}finally{await rm(temp,{recursive:true,force:true});delete globalThis.recoveryMock}
