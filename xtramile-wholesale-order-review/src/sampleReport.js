const period=(name,revenue,gp,type='Monthly')=>({name,revenue,gp,type,cogs:revenue-gp,covered:revenue})
const months=[7800,11400,9350,14800,12900,17450].map((n,i)=>period('2026-0'+(i+1),n*100,n*[33,34,36,34,37,38][i]))
const sum=(list,name,type)=>period(name,list.reduce((a,r)=>a+r.revenue,0),list.reduce((a,r)=>a+r.gp,0),type)
const weeks=[3100,4200,3900,3400,2850].map((n,i)=>period('2026-06-'+String(1+i*7).padStart(2,'0'),n*100,n*38,'Weekly'))
const total=sum(months,'All periods','Lifetime')
const shares=(names,weights)=>names.map((name,i)=>period(name,total.revenue*weights[i]/100,total.gp*weights[i]/100))
const sales=['Cove Market','Birch Coffee','Spruce Bakery','Juniper Cafe','Lighthouse Foods','Harbor Pantry','Pine Street Deli','Drift Coffee','Salt Marsh Goods'].map((name,i)=>{
 const days=[30,65,14,17,13,6,7,8,11][i]
 const date=n=>new Date(Date.UTC(2026,5,30-n)).toISOString().slice(0,10)
 return {name,city:['Charleston','Summerville','Mount Pleasant'][i%3],orders:i+2,days,interval:14,late:days-14,last:date(days),expected:date(days-14),estimate:12000+i*2800,overdue:i===0?26400:0,na:true,brands:i%2?'Sample Tea':'Sample Sparkling',lastItem:i%2?'Hibiscus tea':'Citrus sparkling water',offer:i>=5?(i%2?'Pear sparkling water':'Hibiscus tea'):'',kind:'New product'}
})
sales[3].offer='Peach tea';sales[3].kind='Flavor extension'
sales[6].offer='Pear sparkling water';sales[6].kind='Flavor extension'
export const sample={generated:'June 30, 2026',Period:[total,{...total,type:'Annual',name:'2026'},sum(months.slice(0,3),'2026-Q1','Quarterly'),sum(months.slice(3),'2026-Q2','Quarterly'),...months,...weeks],Brand:shares(['Sample Sparkling','Sample Tea','Demo Juice','Demo Mate'],[42,28,18,12]),Account:shares(sales.map(s=>s.name),[22,18,14,12,10,9,7,5,3]),Product:shares(['Citrus','Pear','Hibiscus','Apple','Original Mate'],[25,17,28,18,12]),sales,reorders:sales.map(s=>({...s,priority:s.late>=0?'Review':'Upcoming'})),invoices:[{name:'Cove Market',number:'DEMO-2',due:'Jun 18',balance:26400,days:12,bucket:'1–30 days'}]}
