const trim = value => String(value ?? '').trim()
const normalize = value => trim(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export const blankAddress = ['', '', '', '']
export const validAddress = address => Array.isArray(address) && address.length === 4 &&
  address.every(field => typeof field === 'string' && field.trim()) &&
  /^\d{5}(-\d{4})?$/.test(address[3])

export function readRoute(item) {
  let fields
  try { fields = JSON.parse(item) } catch { return null }
  if (!Array.isArray(fields) || fields[0] !== 'route' || ![5,6].includes(fields.length)) return null
  const [, , accountKey, name, city, stopAddress] = fields
  if (fields.length === 6 && !validAddress(stopAddress)) return null
  return {accountKey: accountKey || null, name, city, stopAddress}
}

export function routePlaces(model, accounts) {
  const places = new Map()
  function add(key, name, fields) {
    const address = blankAddress.map((_, i) => trim(fields?.[i]))
    if (!trim(name)) return
    const id = JSON.stringify([key, normalize(name), ...address.map(normalize)])
    places.set(id, {id, key, name:trim(name), address, search:normalize([name,...address].join(' '))})
  }
  const directory = new Map()
  for (const row of model.all.flat()) {
    if (row.accountKey && !row.hidden && row.name) directory.set(row.accountKey, row)
  }
  const listed = new Set()
  for (const customer of accounts) {
    const {square_customer_id:key, business_name:name, delivery_address:street, city, state, zip_code:zip} = customer
    if (!key || !name || customer.is_test !== false) continue
    const portal = [street, city, state, zip].map(trim)
    const bi = model.addresses.get(key)
    add(key, name, validAddress(portal) ? portal : bi || portal)
    if (bi && validAddress(bi.map(trim))) add(key, name, bi)
    listed.add(key)
    for(const oldKey of customer.square_customer_aliases||[])listed.add(oldKey)
  }
  for (const [key, row] of directory) {
    if (!listed.has(key)) add(key, row.name, model.addresses.get(key) || ['',row.city,'',''])
  }
  for (const stop of model.customPlaces || []) add('', stop.name, stop.stopAddress)
  return [...places.values()].sort((a,b) => a.search.localeCompare(b.search))
}

export function findPlaces(places, query) {
  const terms = normalize(query).split(' ')
  return places.filter(place => terms.every(term => place.search.includes(term)))
}

// Read from the right so commas in a street or suite stay in the street field.
export function splitAddress(value) {
  const match = value.trim().match(/^(.+),\s*([^,]+),\s*([a-z]{2})[ ,]+(\d{5}(?:-\d{4})?)(?:,?\s+USA)?$/i)
  return match ? [match[1].trim(), match[2].trim(), match[3].toUpperCase(), match[4]] : null
}
