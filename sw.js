// Cache íntegro por versão. Não instala um conjunto misturado do CDN.
const CACHE = 'schmidt-3-5.4.0-043a2b96bc';
const VERSION = '5.4.0';
const ASSETS = {"./":"043a2b96bc09dd7d126b0c1b0729bd4d23852f9f61a2700988f0db1624572ecb","index.html":"043a2b96bc09dd7d126b0c1b0729bd4d23852f9f61a2700988f0db1624572ecb","motor.js":"c4dae1fdd9f85687d71509f76f1d6cb57e5ba6f393e210360d869e13dd6fe5ec","app.webmanifest":"3a98b86560fb995850d37415b7a01158cebc614456beecbddbbc53149d794b16","marca.svg":"d227c4489ce5d241b7ef41c0947ac58453a107e2c751a989061708cc86bd6b6f","marca-192.png":"f320c4154a3cb805e5e4a3e5d34a83ea6cc957c5cdef80e5dbafb6649cec2465","marca-512.png":"c75c1117a11ef9a0c041b26c0d0bc3746bfe6b4438053d6c9bbb6ceaee97f0da","marca-180.png":"9c4134f79fe7f9f9c2c7dcae8313eef9d190b4e0c723c8c94b98a2ffa0b37da3","marca-logo.png":"8f611926497f85206a99a5910a3a474b4940e7e29fcb05d6130f30f6663d7c44","inter.woff2":"118792e6da2ce5de0597cf3f07777518fe9f54f73ef05a61da1c68976a8d09d1"};
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      for (const [path, expected] of Object.entries(ASSETS)) {
        const request = new Request(new URL(path, self.registration.scope), {cache:'reload'});
        const response = await fetch(request);
        if (!response.ok) throw Error('Arquivo offline ausente: ' + path);
        const hash = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
        const actual = Array.from(new Uint8Array(hash), v => v.toString(16).padStart(2,'0')).join('');
        if (actual !== expected) throw Error('Arquivo de outra versão: ' + path);
        await cache.put(request, response);
      }
    } catch (error) { await caches.delete(CACHE); throw error; }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('schmidt-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('message', event => {
  if (event.data?.type === 'schmidt-atualizar') self.skipWaiting();
  if (event.data?.type === 'schmidt-cache') event.ports?.[0]?.postMessage({cache:CACHE, version:VERSION});
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith((async () => {
    if (url.pathname.endsWith('/motor.js') && url.searchParams.has('v') && url.searchParams.get('v') !== VERSION)
      return new Response('Versão do motor incompatível', {status:409});
    const cache = await caches.open(CACHE), hit = await cache.match(request,{ignoreSearch:true});
    if (hit) return hit;
    if (request.mode === 'navigate') {
      const page = await cache.match(new URL('index.html',self.registration.scope).href);
      if (page) return page;
    }
    // Nunca substitui silenciosamente um arquivo essencial perdido por outra versão.
    const asset = url.href.split('?')[0];
    if (Object.keys(ASSETS).some(path => new URL(path,self.registration.scope).href === asset))
      return new Response('Cache incompleto. Reabra o app com sinal.', {status:503});
    return fetch(request);
  })());
});
