// يفتح التطبيق دون اتصال، ويأخذ أحدث نسخة من الشبكة كلما توفرت. لا يحفظ بيانات العائلة.
const CACHE='batal-v1';
const SHELL=['./','manifest.webmanifest','icons/icon-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('batal-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  const mine=u.origin===location.origin,font=/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if(e.request.method!=='GET'||!(mine||font)) return;
  const save=r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(CACHE).then(k=>k.put(e.request,c)));}return r;};
  if(font) e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request).then(save)));
  else e.respondWith(fetch(e.request).then(save).catch(()=>caches.match(e.request).then(h=>h||(e.request.mode==='navigate'?caches.match('./'):Response.error()))));
});
