const version='today-display-v25'
const files=['./','./index.html','./display.js','./weather.js','./app.js','./style.css','./manifest.webmanifest','./192.png','./512.png','./180.png','./privacy.html','./terms.html']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('today-display-')&&name!==version)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!files.some(f=>new URL(f,self.registration.scope).href===e.request.url))return
 // About is a public, network-only page (not in files). Prefer current legal pages online.
 if(['./privacy.html','./terms.html'].some(f=>e.request.url===new URL(f,self.registration.scope).href)){
  e.respondWith(fetch(e.request,{cache:'no-cache'}).catch(()=>caches.open(version).then(c=>c.match(e.request))))
  return
 }
 e.respondWith(caches.open(version).then(async c=>(await c.match(e.request))||fetch(e.request)))
})
