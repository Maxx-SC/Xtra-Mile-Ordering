// The existing sales RPC accepts one versioned change per call.
export async function moveSelected(selection,items,due,sync){
 const current=new Map(items.map(r=>[r.item,r]))
 const changes=[]
 for(const [item,version] of selection){
  const r=current.get(item)
  if(!r||r.hidden||r.saved.stage!=='planned'||r.saved.changed!==version)
   return {error:'Selection changed. Review the calendar and select events again.'}
  const {category,note}=r.saved
  if(r.saved.due!==due)changes.push({item,version,stage:'planned',category,note,due})
 }
 let moved=0
 for(const change of changes){
  try{
   if(!await sync(change))throw Error()
   moved++
  }catch{
   return {error:moved+' of '+changes.length+' moves confirmed. Check '+current.get(change.item).name+' before retrying. No further moves attempted.'}
  }
 }
 return {moved,unchanged:selection.size-moved}
}
