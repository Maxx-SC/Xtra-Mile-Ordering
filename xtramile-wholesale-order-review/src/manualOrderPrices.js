// Integer cents, with no floating-point rounding or silently clamped prices.
export function manualPriceOverrides(items,values){
 const overrides=[]
 for(const item of items){
  const value=(values[item.product_id]||'').trim()
  if(!value)continue
  if(!/^\d{1,4}(?:\.\d{1,2})?$/.test(value))throw Error('Enter each custom case price in dollars (up to two decimal places).')
  const [d,f='']=value.split('.')
  const cents=Number(d)*100+Number(f.padEnd(2,'0'))
  if(cents<1||cents>999999)throw Error('Custom prices must be between $0.01 and $9,999.99 per case.')
  overrides.push({product_id:item.product_id,unit_price_cents:cents})
 }
 return overrides.sort((a,b)=>a.product_id.localeCompare(b.product_id))
}
