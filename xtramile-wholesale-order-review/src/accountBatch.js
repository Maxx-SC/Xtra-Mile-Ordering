export function eligibility(c,action,uid,readiness,directory){
 if(!uid||c.user_id===uid)return 'Your own account'
 if(!c.updated_at)return 'Refresh account first'
 if(c.archive)return action==='Restore'?'':'Already archived'
 if(action==='Archive')return ''
 if(action!=='Approve'||c.approval_status!=='pending')return 'Not pending'
 if(c.is_test!==false)return 'Test or unknown account'
 if(c.unnamed||!c.email)return 'Incomplete profile'
 if(c.user_id&&!readiness?.[c.id]?.verified)return 'Email verification required'
 const review=directory?.[c.id]
 if(review?.version===c.updated_at&&review.candidates?.length)return 'Review Square matches individually'
 return ''
}

export async function archiveAccount(client,c){
 const {error}=await client.rpc('xm_portal_archive',{target:c.id,operation:c.archive?'restore':'archive',expected:c.updated_at})
 if(error)throw error
}
export async function squareAction(client,c,check,choice,inviteOnApproval){
 const {data,error}=await client.functions.invoke('xm-approve-retailer',{body:{id:c.id,version:c.updated_at,mode:choice?.separate?'create-separate':choice?'link':check?'check':'approve',...(choice?.separate?{confirmSeparate:true}:{}),selected:choice?.id,revision:choice?.revision,inviteOnApproval}})
 if(error||!data?.result)throw Error()
 return data
}

export async function runQueue(rows,perform,canContinue,progress){
 const results=[]
 for(const account of rows){
  if(!canContinue())break
  try{
   const result=await perform(account)
   results.push({...result,account})
   progress([...results])
   if(result.stop)break
  }catch{
   results.push({account,ok:false,text:'Unconfirmed. Refresh and check before retrying.'})
   progress([...results])
   break
  }
 }
 return results
}
