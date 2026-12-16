// A versioned, scope-specific cache of static resources only.
const prefix='phoodo-'+self.registration.scope+'-'
const cacheName=prefix+'1.1.0'
const files=['./','index.html','app.js','style.css','app.webmanifest','icons.js','ui.js','diary.js','editor.js','camera.js','barcode.js','zip.js','report.js','assets/empty.svg','assets/mark.svg','assets/icon.svg','assets/icon-192.png','assets/icon-512.png','assets/bun.webp','assets/inter.woff','assets/manrope.woff']
const urls=files.map(file=>new URL(file,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})))
  await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!urls.includes(e.request.url))return
  e.respondWith(caches.open(cacheName).then(async c=>await c.match(e.request)||fetch(e.request)))
})
