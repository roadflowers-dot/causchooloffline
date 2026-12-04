/*
 * 사용자가 파일로 추가한 게임을 IndexedDB에 저장합니다.
 * 페이지(app.js)와 서비스 워커(sw.js)가 같이 사용합니다.
 *  - games : { id, title, emoji, description, entry, size, fileCount, addedAt }
 *  - files : { gameId, path, blob }  (키: [gameId, path])
 */
(function (g) {
  const DB_NAME = 'offline-hub';
  const DB_VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: ['gameId', 'path'] });
      };
      r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      r.onerror = () => { dbPromise = null; reject(r.error); };
    });
    return dbPromise;
  }

  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error); });
  const fileRange = (id) => IDBKeyRange.bound([id], [id, []]);

  g.HubDB = {
    async listGames() {
      const db = await open();
      const list = await req(db.transaction('games').objectStore('games').getAll());
      return list.sort((a, b) => b.addedAt - a.addedAt);
    },
    async getGame(id) {
      const db = await open();
      return req(db.transaction('games').objectStore('games').get(id));
    },
    async getFile(id, path) {
      const db = await open();
      return req(db.transaction('files').objectStore('files').get([id, path]));
    },
    async getFiles(id) {
      const db = await open();
      return req(db.transaction('files').objectStore('files').getAll(fileRange(id)));
    },
    async addGame(meta, files) {
      const db = await open();
      const tx = db.transaction(['games', 'files'], 'readwrite');
      tx.objectStore('games').put(meta);
      const fs = tx.objectStore('files');
      fs.delete(fileRange(meta.id));
      files.forEach((f) => fs.put({ gameId: meta.id, path: f.path, blob: f.blob }));
      return done(tx);
    },
    async updateGame(meta) {
      const db = await open();
      const tx = db.transaction('games', 'readwrite');
      tx.objectStore('games').put(meta);
      return done(tx);
    },
    async deleteGame(id) {
      const db = await open();
      const tx = db.transaction(['games', 'files'], 'readwrite');
      tx.objectStore('games').delete(id);
      tx.objectStore('files').delete(fileRange(id));
      return done(tx);
    }
  };

  const MIME = {
    html: 'text/html', htm: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css',
    json: 'application/json', map: 'application/json', txt: 'text/plain', xml: 'application/xml',
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', bmp: 'image/bmp', avif: 'image/avif',
    mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac',
    mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg',
    woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
    wasm: 'application/wasm', data: 'application/octet-stream', bin: 'application/octet-stream', pck: 'application/octet-stream'
  };
  g.HubDB.mimeOf = (path) => MIME[(path.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
})(self);
