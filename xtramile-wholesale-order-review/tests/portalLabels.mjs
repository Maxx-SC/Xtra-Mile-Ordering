import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {uiLabel} from '../src/uiLabels.js'
let count=0
for(const folder of ['src','../xtramile-wholesale/src']){
 for(const name of readdirSync(folder).filter(s=>s.endsWith('.jsx'))){
  const source=readFileSync(folder+'/'+name,'utf8')
  // Search fields use the same copy; ordinary notes, email and pricing fields do not.
  const searches=source.match(/<input\b(?:(?!<input\b)[\s\S])*?(?:\/>)/g)||[]
  for(const input of searches.filter(s=>/type="search"|role="combobox"|aria-label="Search beverages"/.test(s))){
   assert.match(input,/placeholder="Type to search"/,folder+'/'+name)
   count++
  }
 }
}
assert.ok(count>=17)
assert.equal(uiLabel('All dates'),'All Dates')
assert.equal(uiLabel('Follow Up On Samples'),'Follow Up on Samples')
assert.equal(uiLabel('HY.Q'),'HY.Q')
assert.equal(uiLabel('Lovely Bunch'),'Lovely Bunch')
const workspace=readFileSync('src/Workspace.jsx','utf8')
assert.match(workspace,/'Account Approval','Unit Economics'/)
assert.match(readFileSync('src/Admin.jsx','utf8'),/value=\{name\}>\{uiLabel\(name\)\}/)
console.log('Uniform placeholders across '+count+' searchable controls; menu casing preserves original filter values and proper names.')
