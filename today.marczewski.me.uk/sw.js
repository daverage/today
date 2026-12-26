const version='today-display-v17'
const files=['./','./index.html','./display.js','./weather.js','./app.js','./style.css','./manifest.webmanifest','./192.png','./512.png','./180.png','./privacy.html']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('today-display-')&&name!==version)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!files.some(f=>new URL(f,self.registration.scope).href===e.request.url))return
 e.respondWith(caches.open(version).then(async c=>(await c.match(e.request))||fetch(e.request)))
})
