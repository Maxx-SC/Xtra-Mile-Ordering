import React from 'react'

export default function DraftLink({id,number,label}){
 if(!/^inv:[A-Za-z0-9_-]+$/.test(id))return null
 return <a target="_blank" rel="noreferrer" href={'https://app.squareup.com/dashboard/invoices/'+id}>{label||'Square Draft #'+number} ↗</a>
}
