// 오프라인 지원용 서비스 워커
//  1) 허브와 기본 게임 파일을 미리 캐시해 인터넷 없이도 실행
//  2) /local-games/<게임ID>/<경로> 요청을 IndexedDB에 저장된 "내 게임" 파일로 응답
// 사이트 파일을 바꿔 다시 배포할 때는 VERSION 을 올려 주세요.
importScripts('/js/db.js');

const VERSION = 'v9';
const CACHE = `offline-hub-${VERSION}`;
const ASSETS = [
  '/', '/index.html', '/css/style.css', '/js/app.js', '/js/db.js', '/js/zip.js', '/js/sync.js',
  '/vendor/firebase/firebase-app.js', '/vendor/firebase/firebase-auth.js', '/vendor/firebase/firebase-firestore-lite.js',
  '/manifest.webmanifest', '/icon.svg',
  '/games/runner/index.html', '/games/snake/index.html', '/games/breakout/index.html', '/games/mines/index.html',
  '/games/shooter/index.html', '/games/sudoku/index.html', '/games/omok/index.html', '/games/slide/index.html', '/games/memory/index.html',
  '/games/racer/index.html', '/games/solitaire/index.html', '/games/mole/index.html', '/games/baseball/index.html',
  '/games/worm/index.html', '/games/rhythm/index.html', '/games/maze/index.html'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('offline-hub-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.startsWith('/local-games/')) {
    e.respondWith(serveLocalGame(url));
    return;
  }

  // 네트워크 우선, 실패하면 캐시 (항상 최신 버전을 받되 오프라인에서도 동작)
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('/index.html');
        return new Response('오프라인 상태입니다.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      })
  );
});

async function serveLocalGame(url) {
  const rest = url.pathname.slice('/local-games/'.length).split('/');
  let id, path;
  try {
    id = decodeURIComponent(rest[0]);
    path = rest.slice(1).map(decodeURIComponent).join('/');
  } catch (err) {
    return new Response('잘못된 주소입니다.', { status: 400 });
  }
  try {
    if (!path || path.endsWith('/')) {
      const game = await HubDB.getGame(id);
      path = path ? path + 'index.html' : (game && game.entry) || 'index.html';
    }
    let rec = await HubDB.getFile(id, path);
    if (!rec) rec = await HubDB.getFile(id, path + '/index.html');
    if (!rec) {
      // 대소문자만 다른 경로도 찾아줌 (윈도우에서 만든 게임 대비)
      const all = await HubDB.getFiles(id);
      rec = all.find((f) => f.path.toLowerCase() === path.toLowerCase());
    }
    if (!rec) return new Response(`파일을 찾을 수 없어요: ${path}`, { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    let type = HubDB.mimeOf(rec.path);
    if (/^text\/|javascript|json|svg/.test(type)) type += '; charset=utf-8';
    return new Response(rec.blob, {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'Cross-Origin-Resource-Policy': 'same-origin'
      }
    });
  } catch (err) {
    return new Response('게임 파일을 읽지 못했어요.', { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}
