const publishedPaths = ["2026-12-21-drawing.html", "2026-12-19-method.html", "2026-12-17-agent.html"];
// publishedPaths 由 build.py 生成。仅处理本站发布的 HTML，图片由浏览器按内容哈希缓存。
const home = new URL('./', self.location).href;
const pages = new Set([home, home + 'index.html', ...publishedPaths.map(path => new URL(path, home).href)]);

function isPage(url) {
  return pages.has(url.split(/[?#]/, 1)[0]);
}

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // 升级时，旧版可能已把本次导航交给本地副本。只让使用旧缓存的本站页面重新联网。
    const upgraded = await caches.delete('granulomacode-home:' + home).catch(() => false);
    await self.clients.claim();
    if (!upgraded) return;
    const windows = await self.clients.matchAll({type: 'window'});
    for (const client of windows) {
      if (isPage(client.url) && client.frameType === 'top-level') {
        // 导航要等激活完成，不能在这里等待其响应。
        client.navigate(client.url).catch(() => {});
      }
    }
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method === 'GET' && request.mode === 'navigate' && isPage(request.url)) {
    event.respondWith(fetch(request, {cache: 'no-store'}));
  }
});
