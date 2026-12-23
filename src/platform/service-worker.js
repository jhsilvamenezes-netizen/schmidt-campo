// Cache íntegro por versão. Não instala um conjunto misturado do CDN.
const PREFIX = 'schmidt-scope:' + encodeURIComponent(self.registration.scope) + ':';
const CACHE = PREFIX + '__SCHMIDT_CACHE__';
const VERSION = '__SCHMIDT_VERSION__';
const ASSETS = __SCHMIDT_ASSETS__;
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
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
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
