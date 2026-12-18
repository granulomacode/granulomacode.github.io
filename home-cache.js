const publishedPaths = ["2026-12-17-agent.html"];
// publishedPaths 由 build.py 根据本次公开清单生成，按首页顺序排列。
const home = new URL('./', self.location).href;
const cacheName = 'granulomacode-home:' + home;
const articles = publishedPaths.map(path => new URL(path, home).href);
const pages = new Set([home, ...articles]);

function pageKey(url) {
  const key = url.split('#')[0];
  if (key === home + 'index.html') return home;
  return pages.has(key) ? key : null;
}

async function save(key, response) {
  if (response.status === 404 || response.status === 410) {
    return (await caches.open(cacheName)).delete(key);
  }
  if (response.status === 200 && !response.redirected &&
      response.headers.get('Content-Type')?.startsWith('text/html')) {
    const copy = response.clone();
    await (await caches.open(cacheName)).put(key, copy);
  }
}

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const old = (await cache.keys()).filter(request => !pages.has(request.url));
    await Promise.all(old.map(request => cache.delete(request)));
  })().catch(() => {}));
});

// 第一次打开页面时还没有受控的导航请求。复用刚下载的 HTML，不下载配图。
self.addEventListener('message', event => {
  if (event.data !== 'remember-page' || !event.source?.url) return;
  const key = pageKey(event.source.url);
  if (!key) return;
  const targets = key === home && articles.length ? [home, articles[0]] : [key];
  event.waitUntil(Promise.allSettled(targets.map(async target => {
    const response = await fetch(target, {cache: 'force-cache'});
    await save(target, response);
  })));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const key = pageKey(request.url);
  if (!key) return;

  const cached = caches.match(key, {cacheName}).catch(() => undefined);
  const network = fetch(request, {cache: 'no-cache'});
  event.waitUntil(network.then(response => save(key, response)).catch(() => {}));
  event.respondWith(cached.then(page => {
    if (!page) return network;
    const age = Date.now() - Date.parse(page.headers.get('Date'));
    const reload = request.isReloadNavigation || request.cache === 'reload' || request.cache === 'no-cache';
    if (!reload && age < 24 * 60 * 60 * 1000) return page;
    // 手动刷新或副本过期时先等网络；连接卡住时仍可看旧版，后台继续更新。
    return Promise.race([
      network.then(response => response.status >= 500 ? page : response, () => page),
      new Promise(resolve => setTimeout(() => resolve(page), 1500)),
    ]);
  }));
});
