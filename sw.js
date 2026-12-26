// يفتح التطبيق دون اتصال، ويأخذ أحدث نسخة من الشبكة كلما توفرت. لا يحفظ بيانات العائلة.
const CACHE='batal-v2';
const SHELL=['./','config.js','manifest.webmanifest','fonts/fonts.css','fonts/tajawal-400.woff2','fonts/tajawal-700.woff2','fonts/baloo-800.woff2','icons/icon-192.png','oasis/catalog.js','oasis/index.html','oasis/art.js','oasis/stories.js','oasis/app.js','oasis/game.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('batal-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  const mine=u.origin===location.origin;
  if(e.request.method!=='GET'||!mine) return;
  const save=r=>{if(r.status===200){const c=r.clone();e.waitUntil(caches.open(CACHE).then(k=>k.put(e.request,c)));}return r;};
  e.respondWith(fetch(e.request).then(save).catch(()=>caches.match(e.request).then(h=>h||(e.request.mode==='navigate'?caches.match('./'):Response.error()))));
});
