// 只为本站首页保留一份副本，不拦截手册、图片、查询参数或其他项目。
const home = new URL('./', self.location).href;
const cacheName = 'granulomacode-home:' + home;

self.addEventListener('install', event => {
  // 首次访问时尽量复用浏览器刚下载的首页。
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(new Request(home, {cache: 'force-cache'}))));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      (request.url !== home && request.url !== home + 'index.html')) return;

  const cached = caches.match(home, {cacheName}).catch(() => undefined);
  const network = fetch(request, {cache: 'no-cache'});
  event.waitUntil(network.then(response => {
    if (response.status === 404 || response.status === 410) {
      return caches.open(cacheName).then(cache => cache.delete(home));
    }
    if (response.ok && !response.redirected && response.headers.get('Content-Type')?.startsWith('text/html')) {
      const copy = response.clone();
      return caches.open(cacheName).then(cache => cache.put(home, copy));
    }
  }).catch(() => {}));

  event.respondWith(cached.then(page => {
    const date = Date.parse(page?.headers.get('Date'));
    const fresh = Date.now() - date < 24 * 60 * 60 * 1000;
    if (fresh && !request.isReloadNavigation && request.cache !== 'reload' && request.cache !== 'no-cache') return page;
    return network.catch(error => {
      if (page) return page;
      throw error;
    });
  }));
});
