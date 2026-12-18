import {limitFor,tiersFor} from './catalog.js'
export function terms({customer,product,scope,type,value,min,max,allTiers=false}){
 const v=Number(value),a=allTiers?1:Number(min),b=allTiers?null:Number(max)
 if(!customer||!product?.id||!product.brand||!['product','brand'].includes(scope))throw Error('Choose an approved account and product or brand.')
 if(!allTiers&&(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<a||b>limitFor(product)))throw Error('Choose a case range between 1 and '+limitFor(product)+'.')
 if(!['percentage_discount','fixed_price'].includes(type)||!/^\d+(\.\d{1,2})?$/.test(String(value))||!(v>0)||!Number.isSafeInteger(Math.round(v*100)))throw Error('Enter a positive value with up to two decimals.')
 const fixed=type==='fixed_price'
 if(!fixed&&v>=100)throw Error('Discount must be less than 100%.')
 return {customer_id:customer,product_id:scope==='product'?product.id:null,brand:scope==='brand'?product.brand:null,pricing_type:type,price_per_case:fixed?v:null,discount_percent:fixed?null:v,min_cases:a,max_cases:b,active:true,rule_name:(scope==='product'?product.sku:product.brand)+' · '+(fixed?'$'+v.toFixed(2)+' per case':v+'% off')+' · '+(allTiers?'All Tiers':a+'–'+b+' cases')}
}
export function priceInCents(standard,rule){
 const base=Math.round(Number(standard)*100)
 if(!Number.isSafeInteger(base)||base<1)return null
 if(!rule)return base
 if(rule.pricing_type==='fixed_price')return Math.round(Number(rule.price_per_case)*100)
 return Math.floor((base*(10000-Math.round(Number(rule.discount_percent)*100))+5000)/10000)
}
export function sameScope(a,b){
 return a.customer_id===b.customer_id&&a.product_id===b.product_id&&a.brand===b.brand&&a.min_cases<=(b.max_cases??Infinity)&&b.min_cases<=(a.max_cases??Infinity)
}
export function affectedPrices(products,rule,rules){
 return products.filter(p=>p.active&&(rule.product_id?p.id===rule.product_id:p.brand===rule.brand)).map(p=>{
   const values=[]
   for(let n=rule.min_cases;n<=Math.min(rule.max_cases??Infinity,limitFor(p));n++){
     const tier=p.pricing_tiers.find(t=>t.min_cases<=n&&n<=t.max_cases)
     const exception=!rule.product_id&&rules.some(r=>r.product_id===p.id&&r.customer_id===rule.customer_id&&n>=r.min_cases&&n<=(r.max_cases??Infinity))
     const base=priceInCents(tier?.price_per_case),value=priceInCents(tier?.price_per_case,rule)
     const last=values.at(-1)
     if(last&&last.base===base&&last.value===value&&last.exception===exception)last.end=n
     else values.push({start:n,end:n,base,value,exception})
   }
   return {p,values}
 })
}

// Only one identical, range-limited rule can be widened without replacing terms.
export function planTierChange(rule,rules){
 const matches=rules.filter(r=>sameScope(rule,r))
 if(!matches.length)return {}
 const [r]=matches
 if(rule.min_cases===1&&rule.max_cases==null&&matches.length===1&&
    (r.min_cases!==1||r.max_cases!=null)&&r.pricing_type===rule.pricing_type&&
    Number(r.discount_percent)===Number(rule.discount_percent)&&
    Number(r.price_per_case)===Number(rule.price_per_case))return {extend:r}
 return {conflict:true}
}


export function fixedTierRules({customer,product,scope,values,products}){
 if(!customer||!product)throw Error('Choose an approved account and product or brand.')
 if(scope==='brand'&&products.some(p=>p.active&&p.brand===product.brand&&limitFor(p)!==limitFor(product)))
   throw Error('This brand has different case ranges. Choose one product to price its tiers.')
 const rules=[]
 for(const [i,[min,max]] of tiersFor(product).entries()){
   const value=String(values[i]??'').trim()
   if(!value)continue
   rules.push(terms({customer,product,scope,type:'fixed_price',value,min,max}))
 }
 if(!rules.length)throw Error('Enter a case price for at least one tier.')
 return rules
}

export function tierConflict(proposals,existing){
 return proposals.find(rule=>existing.some(r=>sameScope(rule,r)))
}
