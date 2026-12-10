const CACHE='gpx-explorer-offline-maps-v11';
const CORE=['./','./index.html','./app.css','./app.js','./fit-planner.js','./manifest.webmanifest','./icon.svg'];
const CDN=['https://unpkg.com/maplibre-gl@5.13.0/dist/maplibre-gl.js','https://unpkg.com/maplibre-gl@5.13.0/dist/maplibre-gl.css','https://unpkg.com/pmtiles@4.5.0/dist/pmtiles.js','https://esm.sh/fit-file-parser@6.2.12?bundle&standalone'];
self.addEventListener('install',e=>{e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(CORE);for(const u of CDN){try{const r=await fetch(u,{mode:'cors'});if(r.ok)await c.put(u,r)}catch(_){}}await self.skipWaiting()})())});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;if(u.origin===location.origin){e.respondWith((async()=>{const c=await caches.open(CACHE);const hit=await c.match(e.request);if(hit)return hit;try{const r=await fetch(e.request);if(r.ok)c.put(e.request,r.clone());return r}catch(_){return hit||Response.error()}})());return}
if(CDN.includes(e.request.url)){e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(e.request)||fetch(e.request)})())}});
