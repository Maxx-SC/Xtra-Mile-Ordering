import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8')
for(const [name,formerly,now] of [
 ['AccountPicker.jsx',"label='Retailer'","label='Business account'"],
 ['Retailers.jsx','Retailer Accounts','Partner Accounts'],
 ['Admin.jsx','Unknown retailer','Unknown account'],
 ['PhoneOrders.jsx','Retailer, city','Type to search'],
 ['App.jsx','Incomplete Retailer Profile','Incomplete Business Profile'],
 ['Partner.jsx','Est. Retail Revenue','Est. Sales Revenue'],
 ['Partner.jsx','Complete your retailer profile','Complete your business profile'],
 ['Partner.jsx','Shelf Price / Unit','Selling Price / Unit'],
 ['Catalog.jsx','Retail margin','Partner sales margin'],
 ['Campaigns.jsx','New retailer? Apply for access','New to Xtra-Mile? Apply for access'],
 ['Workspace.jsx','retailer records','business accounts'],
 ['notifications.js',"'New retailer'","'New partner'"]
]){
 const source=read(name);assert.ok(!source.includes(formerly),name+': '+formerly);assert.ok(source.includes(now),name+': '+now)
}
assert.match(read('AccountTools.jsx'),/xm-approve-retailer/)
assert.match(read('App.jsx'),/xm_save_retailer_profile/)
assert.match(read('Support.jsx'),/admin\?'retailer':'admin'/)
const legacy=readFileSync(new URL('../../xtramile-wholesale/src/App.jsx',import.meta.url),'utf8')
assert.match(legacy,/Partner Sign In/)
assert.match(legacy,/Partner Account Approvals/)
assert.doesNotMatch(legacy,/Retailer sign in|Retailer approvals|your retailer profile/)
console.log('Partner terminology: admin, partner, invitation guidance, legacy portal, and technical integrations checked.')
