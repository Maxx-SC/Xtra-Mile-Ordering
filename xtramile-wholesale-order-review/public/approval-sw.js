self.addEventListener('push',event=>{
 const id=event.data?.text()
 if(!/^[a-f0-9-]{36}$/.test(id||''))return
 event.waitUntil(self.registration.showNotification('Xtra-Mile • Account approval',{
  body:'A new wholesale account is ready for review.',tag:'approval-'+id,renotify:false
 }))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil(self.clients.openWindow('/?view=notifications'))
})
