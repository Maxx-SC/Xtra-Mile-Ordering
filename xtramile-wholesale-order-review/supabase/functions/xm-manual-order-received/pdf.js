// One private, downloadable PDF in the same authorized order-receipt email.
// The caller supplies the same normalized, quote-aware data used by the HTML.
export async function orderPdfAttachment(details,{PDFDocument,StandardFonts,rgb}){
 const doc=await PDFDocument.create()
 doc.setTitle('Xtra-Mile Order '+details.number)
 doc.setAuthor('Xtra-Mile Beverage Company')
 const regular=await doc.embedFont(StandardFonts.Helvetica)
 const bold=await doc.embedFont(StandardFonts.HelveticaBold)
 const navy=rgb(.067,.169,.275),teal=rgb(.075,.45,.44),muted=rgb(.30,.37,.43),pale=rgb(.93,.96,.96),white=rgb(1,1,1)
 const allowed=new Set(regular.getCharacterSet())
 const safe=value=>Array.from(String(value??'').replace(/[\r\n\t]+/g,' ').normalize('NFC')).map(c=>allowed.has(c.codePointAt(0))?c:'?').join('')
 const width=(s,font,size)=>font.widthOfTextAtSize(s,size)
 const wrap=(value,font,size,max)=>{
  const words=safe(value).trim().split(/\s+/),lines=[]
  let line=''
  for(let word of words){
   if(line&&width(line+' '+word,font,size)<=max){line+=' '+word;continue}
   if(line){lines.push(line);line=''}
   while(width(word,font,size)>max){
    let n=1;while(n<word.length&&width(word.slice(0,n+1),font,size)<=max)n++
    lines.push(word.slice(0,n));word=word.slice(n)
   }
   line=word
  }
  if(line)lines.push(line)
  return lines.length?lines:['']
 }
 let page,y
 const draw=(s,x,yy,size=11,font=regular,color=navy)=>page.drawText(safe(s),{x,y:yy,size,font,color})
 const rect=(x,yy,w,h,color)=>page.drawRectangle({x,y:yy,width:w,height:h,color})
 const line=(yy)=>page.drawLine({start:{x:42,y:yy},end:{x:570,y:yy},thickness:.6,color:rgb(.82,.87,.89)})
 const right=(s,x,yy,size=11,font=regular,color=navy)=>draw(s,x-width(safe(s),font,size),yy,size,font,color)
 function newPage(){
  page=doc.addPage([612,792])
  rect(0,684,612,108,navy)
  draw('XTRA-MILE',42,744,27,bold,white)
  draw('BEVERAGE COMPANY',43,724,10,bold,white)
  draw('Curated beverages. Local partnership.',43,703,10,regular,white)
  right(details.number,570,744,14,bold,white)
  rect(0,677,612,7,teal)
  line(49)
  draw('Charleston, SC | hello@xtra-milebeverage.com',42,32,9,regular,muted)
  right('Page '+doc.getPageCount(),570,32,9,regular,muted)
  y=648
 }
 function ensure(h){if(y-h<70)newPage()}
 function paragraph(value,size=11,font=regular,color=navy,max=528,leading=16){
  for(const s of wrap(value,font,size,max)){ensure(leading);draw(s,42,y,size,font,color);y-=leading}
 }
 function tableHeader(){
  ensure(35)
  rect(42,y-22,528,28,pale)
  draw('PRODUCT',52,y-12,10,bold,muted)
  right('CASES',462,y-12,10,bold,muted)
  if(!details.quote)right('AMOUNT',560,y-12,10,bold,muted)
  y-=42
 }
 newPage()
 paragraph(details.quote?'Quote request':details.confirmed?'Order confirmation':'Order received',24,bold,navy,528,30)
 paragraph(details.status,12,bold,teal,528,20)
 if(details.created&&Number.isFinite(Date.parse(details.created)))paragraph('Order date: '+new Date(details.created).toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric',timeZone:'America/New_York'}),10,regular,muted)
 paragraph('Business: '+details.business,11,bold)
 y-=8
 paragraph(details.delivery,11,regular,muted)
 y-=10
 tableHeader()
 for(const item of details.items){
  const names=wrap(item.name,regular,11,352)
  for(let n=0;n<names.length;n++){
   if(y<90){newPage();tableHeader()}
   draw(names[n],52,y)
   if(n===0){right(String(item.cases),462,y,11,bold);if(!details.quote&&item.total)right(item.total,560,y)}
   y-=15
  }
  line(y+5);y-=9
 }
 if(!details.items.length){paragraph('Order details available in your partner portal.',11,regular,muted);y-=6}
 ensure(82)
 rect(42,y-31,528,37,pale)
 draw('Total cases: '+details.items.reduce((n,i)=>n+i.cases,0),52,y-13,11,bold)
 right(details.quote?'Pricing pending':details.subtotal?'Subtotal: '+details.subtotal:'Subtotal pending',560,y-13,13,bold)
 y-=51
 paragraph('For your records. This document is not an invoice or proof of payment.',10,regular,muted)
 const content=await doc.saveAsBase64()
 return {filename:'Xtra-Mile-Order-'+details.number.replace(/^#/,'').replace(/[^a-f0-9]/gi,'')+'.pdf',content,content_type:'application/pdf'}
}
