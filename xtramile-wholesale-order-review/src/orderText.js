export function orderLabel(p){
 const name=p.product_name.trim()
 const flavor=p.flavor?.trim()
 return flavor&&!name.toLowerCase().includes(flavor.toLowerCase())?name+' · '+flavor:name
}
export function countLabel(n,unit){
 return n+' '+unit+(n===1?'':'s')
}
