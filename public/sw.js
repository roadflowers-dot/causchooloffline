// 오프라인 지원용 서비스 워커: 앱 파일을 캐시해 인터넷 없이도 실행되게 합니다.
// 배포할 때마다 파일이 바뀌었다면 VERSION 을 올려 주세요.
const VERSION = 'v1';
const CACHE = `offline-hub-${VERSION}`;
const ASSETS = ['/', '/index.html', '/css/style.css', '/js/games.js', '/js/app.js', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 네트워크 우선, 실패하면 캐시 사용 (항상 최신 버전을 받되 오프라인에서도 동작)
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('/index.html') : undefined)))
  );
});
