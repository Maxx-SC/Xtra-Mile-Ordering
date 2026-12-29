export function readOrderLink(search){
 const params=new URLSearchParams(search)
 const id=params.get('order')
 if(params.get('view')!=='orders'||!id||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))return null
 const action=params.get('action')
 return {id:id.toLowerCase(),action:['edit','support'].includes(action)?action:null}
}
export function prioritizeOrder(orders,id){
 const target=orders.find(o=>o.id===id)
 return target?[target,...orders.filter(o=>o.id!==id)]:orders
}
