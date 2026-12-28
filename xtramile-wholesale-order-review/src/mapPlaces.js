import {validAddress} from './routePlaces.js'
const usStates=Object.fromEntries('Alabama:AL|Alaska:AK|Arizona:AZ|Arkansas:AR|California:CA|Colorado:CO|Connecticut:CT|Delaware:DE|District of Columbia:DC|Florida:FL|Georgia:GA|Hawaii:HI|Idaho:ID|Illinois:IL|Indiana:IN|Iowa:IA|Kansas:KS|Kentucky:KY|Louisiana:LA|Maine:ME|Maryland:MD|Massachusetts:MA|Michigan:MI|Minnesota:MN|Mississippi:MS|Missouri:MO|Montana:MT|Nebraska:NE|Nevada:NV|New Hampshire:NH|New Jersey:NJ|New Mexico:NM|New York:NY|North Carolina:NC|North Dakota:ND|Ohio:OH|Oklahoma:OK|Oregon:OR|Pennsylvania:PA|Rhode Island:RI|South Carolina:SC|South Dakota:SD|Tennessee:TN|Texas:TX|Utah:UT|Vermont:VT|Virginia:VA|Washington:WA|West Virginia:WV|Wisconsin:WI|Wyoming:WY|Puerto Rico:PR'.split('|').map(x=>{const [n,c]=x.split(':');return [n.toLowerCase(),c]}))
const states=new Set(Object.values(usStates))
const clean=(value,max=240)=>typeof value==='string'?value.trim().replace(/[\r\n\t]+/g,' ').slice(0,max):''
const normalize=value=>clean(value).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
function stateCode(value){const s=clean(value,80);return states.has(s.toUpperCase())?s.toUpperCase():usStates[s.toLowerCase()]||''}
export function mapQuery(value){
 const q=clean(value,240)
 return typeof value==='string'&&value.length<=240&&q.length>=3&&q.length<=160&&!/[\u0000-\u001f\u007f]/.test(value)?q:''
}
// Photon results are OSM places, not necessarily deliverable addresses. Never invent a street number or ZIP.
export function photonPlaces(payload){
 if(!Array.isArray(payload?.features))throw Error('Invalid map response')
 const rows=new Map()
 for(const feature of payload.features){
  const p=feature?.properties
  if(!p||String(p.countrycode).toUpperCase()!=='US')continue
  const number=clean(p.housenumber,40),streetName=clean(p.street,200)
  const street=number&&streetName?clean(number+' '+streetName):''
  const city=clean(p.city||p.town||p.village,80),state=stateCode(p.state),zip=clean(p.postcode,10)
  const address=[street,city,state,/^\d{5}(-\d{4})?$/.test(zip)?zip:'']
  const name=clean(p.name||street,120)
  if(!name||!city||(!street&&['country','state','county','city','district','locality','street'].includes(p.type)))continue
  const displayAddress=[street||streetName,city,state,address[3]].filter(Boolean).join(', ')
  const id=JSON.stringify([normalize(name),...address.map(normalize)])
  if(!rows.has(id))rows.set(id,{id:'map:'+id,key:'',name,address,displayAddress,complete:validAddress(address),source:'map'})
 }
 return [...rows.values()].sort((a,b)=>Number(b.complete)-Number(a.complete)).slice(0,8)
}
