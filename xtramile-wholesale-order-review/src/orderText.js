export function orderLabel(p){
 const name=p.product_name.trim()
 const flavor=p.flavor?.trim()
 return flavor&&!name.toLowerCase().includes(flavor.toLowerCase())?name+' · '+flavor:name
}
export function countLabel(n,unit){
 return n+' '+unit+(n===1?'':'s')
}

// Human-readable product identity; codes are only revealed to resolve an
// otherwise identical label, or when the catalog name cannot be recovered.
export function productDisplay(p={},all=[]){
 const parts=[p.brand,p.flavor||p.product_name].filter(Boolean)
 const name=parts.join(' · ')||p.sku||'Unidentified product'
 const same=all.filter(x=>[x.brand,x.flavor||x.product_name].filter(Boolean).join(' · ').toLowerCase()===name.toLowerCase())
 if(same.length<2)return name
 const size=p.units_per_case
 const pack=size?' · '+size+' per case':''
 const duplicates=same.filter(x=>String(x.units_per_case||'')===String(size||''))
 return name+pack+(duplicates.length>1&&p.sku?' · '+p.sku:'')
}
