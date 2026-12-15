export async function reviewKey(c){
 const input=new TextEncoder().encode(c.id+':'+Date.parse(c.updated_at))
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',input)),b=>b.toString(16).padStart(2,'0')).join('')
}
export async function pendingReview(key,accounts,control){
 if(!/^[a-f0-9]{64}$/.test(key))return null
 const rows=accounts.filter(c=>!c.archive&&c.user_id&&c.user_id!==control.uid&&!c.is_test&&c.approval_status==='pending'&&control.readiness[c.id]?.verified===true)
 const matches=(await Promise.all(rows.map(async c=>(await reviewKey(c))===key?c:null))).filter(Boolean)
 return matches.length===1?matches[0]:null
}
