import React,{useState} from 'react'
export default function Photo({form,edit,lock}){
 const [error,warn]=useState('')
 async function upload(e){
   const file=e.target.files[0];e.target.value=''
   if(!file)return
   warn('');lock(true)
   let image
   try{
     if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8000000)throw Error('Choose a JPEG, PNG or WebP up to 8 MB.')
     image=await createImageBitmap(file)
     const canvas=document.createElement('canvas')
     for(const size of [640,480,360,256]){
       const scale=Math.min(1,size/Math.max(image.width,image.height))
       canvas.width=Math.max(1,Math.round(scale*image.width));canvas.height=Math.max(1,Math.round(scale*image.height))
       const ctx=canvas.getContext('2d')
       ctx.drawImage(image,0,0,canvas.width,canvas.height)
       const url=canvas.toDataURL('image/webp',0.82)
       if(url.startsWith('data:image/')&&url.length<=90000){edit({...form,image_url:url});return}
     }
     throw Error('Choose a smaller photo.')
   }catch(err){warn(err.message||'Unable to read image.')}finally{image?.close();lock(false)}
 }
 return <div className="picture">
 {form.image_url?<img src={form.image_url} alt="Product preview"/>:<span>No photo</span>}
 <div><label>Product photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload}/></label>
 <small>JPEG, PNG or WebP · Up to 8 MB · Automatically resized</small>
 {form.image_url&&<button className="outline" onClick={()=>{edit({...form,image_url:null});warn('')}}>Remove photo</button>}
 {error&&<p role="alert">{error}</p>}</div></div>
}
