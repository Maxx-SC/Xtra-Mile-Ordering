import {build} from 'esbuild'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import React from 'react'
import {create,act} from 'react-test-renderer'
import assert from 'node:assert/strict'

const dir=await mkdtemp('node_modules/.overview-calendar-test-'),file=dir+'/bundle.mjs'
const empty='export default function Empty(){return null}'
const mocks={
 'History.jsx':empty+';export const useReport=()=>globalThis.overviewReport',
 'Priorities.jsx':"export const usePriorities=()=>({groups:[[],[],[]],all:[[],[],[]]});export const Filters=()=>null,Action=()=>null,matchesSalesStage=()=>true",
 'SalesWeek.jsx':"import React from 'react';export default function Calendar(){return React.createElement('section',{'data-test':'route-calendar'})};export const activeDetails=x=>x,useActiveCatalog=()=>({keys:[]})",
 'Support.jsx':empty+';export const useTickets=()=>({rows:[],pending:0}),supportStart=()=>false',
 'Notifications.jsx':empty,
 'QuickReview.jsx':empty,
 'Routes.jsx':empty,
 'Campaigns.jsx':empty,
 'Catalog.jsx':empty+';export const UnitEconomics=()=>null',
 'SquareDirectory.jsx':empty,
 'main.jsx':'export const supabase={}'
}
try{
 await build({entryPoints:['src/Workspace.jsx'],outfile:file,bundle:true,platform:'node',format:'esm',external:['react','react-dom','lucide-react'],loader:{'.css':'empty'},plugins:[{name:'mock-live-data',setup(b){
  b.onResolve({filter:/^\.\/[^/]+\.jsx$/},args=>{const path=args.path.slice(2);if(Object.hasOwn(mocks,path))return {path,namespace:'mock'}})
  b.onLoad({filter:/.*/,namespace:'mock'},args=>({contents:mocks[args.path],loader:'js'}))
 }}]})
 const {default:Workspace}=await import(pathToFileURL(file))
 globalThis.location={search:''};let scroll=0,refresh=0
 globalThis.window={scrollTo:({top})=>{assert.equal(top,0);scroll++}}
 const props={inboxOrders:[],orders:[],accounts:[],children:[null,null],archiveControl:{readiness:{},refreshPreview(){}}}
 for(const data of [null,{Period:[{type:'Lifetime',revenue:12345,gp:3000,covered:12345}],Brand:[],invoices:[]}]){
  globalThis.overviewReport={data,state:data?'Ready':'Unavailable',load:()=>refresh++}
  let ui;await act(async()=>{ui=create(React.createElement(Workspace,props))})
  assert.equal(ui.root.findAllByProps({className:'overview-content'}).length,data?1:0)
  if(data){
   const content=ui.root.findByProps({className:'overview-content'})
   assert.equal(content.findAllByProps({className:'card metric'}).length,4)
   assert.equal(content.findAllByProps({className:'overview-priorities'}).length,1)
  }
  const shortcut=ui.root.findByProps({className:'overview-calendar'})
  assert.equal(shortcut.props.type,'button')
  assert.equal(ui.root.findAllByProps({className:'overview-calendar'}).length,1)
  assert.equal(ui.root.findAllByProps({'data-test':'route-calendar'}).length,0)
  const refreshButton=ui.root.findByProps({className:'overview-refresh'})
  const previousRefresh=refresh;await act(async()=>refreshButton.props.onClick());assert.equal(refresh,previousRefresh+1)
  const previousScroll=scroll;await act(async()=>shortcut.props.onClick())
  assert.equal(scroll,previousScroll+1)
  assert.equal(ui.root.findAllByProps({className:'overview-calendar'}).length,0)
  assert.equal(ui.root.findAllByProps({className:'overview-content'}).length,0)
  assert.equal(ui.root.findAllByProps({'data-test':'route-calendar'}).length,1)
  const tab=ui.root.findAllByType('button').find(b=>b.props.children==='Route Calendar')
  assert.equal(tab.props['aria-pressed'],true)
  await act(async()=>ui.unmount())
 }
 const css=await readFile('src/workspace.css','utf8')
 assert.match(css,/\.desk \.overview-actions button\s*\{[^}]*min-height:44px/)
 assert.match(css,/\.overview-calendar\s*\{background:var\(--accent2\);color:var\(--paper\)/)
 assert.match(css,/@media\(max-width:800px\)\s*\{\s*\.desk \.overview-actions \{display:grid;width:100%/)
 assert.match(css,/\.desk\[data-overview\]\s*\{--overview-gap:16px\}/)
 assert.match(css,/\.desk \.overview-content\s*\{display:grid;gap:var\(--overview-gap\)/)
 assert.match(css,/\.desk\[data-overview\]\s*\{--overview-gap:12px\}/)
 console.log('Business Overview shortcut opens the actual Route Calendar tab from loaded and unavailable BI states, preserves refresh, and applies themed responsive controls.')
}finally{await rm(dir,{recursive:true,force:true});delete globalThis.overviewReport}
