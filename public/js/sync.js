/*
 * 구글 로그인 + 기기 간 게임 동기화 (Firebase Auth + Firestore, 무료 Spark 요금제용)
 *
 * Firestore 구조
 *   users/{uid}/games/{gameId}            게임 정보 + 파일 목록(manifest)
 *   users/{uid}/games/{gameId}/chunks/{n} 게임 파일 전체를 gzip 압축해 900KB씩 나눈 조각
 *
 * 동기화 규칙
 *   - 클라우드에만 있는 게임  → 이 기기로 내려받기 (이후 오프라인 플레이 가능)
 *   - 이 기기에만 있는 게임    → 클라우드로 올리기 (압축 후 약 22MB 이하만)
 *   - 다른 기기에서 삭제된 게임 → 이 기기에서도 삭제
 *   - 이름·아이콘 수정         → 더 최근 수정 내용으로 맞춤
 */
import { initializeApp } from '../vendor/firebase/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut as fbSignOut, connectAuthEmulator, signInWithCredential
} from '../vendor/firebase/firebase-auth.js';
import {
  getFirestore, collection, doc, getDocs, setDoc, updateDoc, writeBatch, Bytes, connectFirestoreEmulator
} from '../vendor/firebase/firebase-firestore-lite.js';

const firebaseConfig = {
  apiKey: 'AIzaSyATRsFpcLvCA854cb-BQvmGyCXH7NvMerY',
  authDomain: 'causchooloffline.firebaseapp.com',
  projectId: 'causchooloffline',
  storageBucket: 'causchooloffline.firebasestorage.app',
  messagingSenderId: '862907174241',
  appId: '1:862907174241:web:776ccd8ee554980d2a8920'
};

const CHUNK = 900000;          // Firestore 문서 1MB 한도보다 작게
const MAX_CHUNKS = 25;         // 게임 하나당 압축 후 최대 약 22MB
const CHUNKS_PER_BATCH = 5;    // 한 번의 요청 크기 10MB 한도 이하
export const MAX_BYTES = CHUNK * MAX_CHUNKS;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// 로컬 테스트용: ?emulator 로 열면 Firebase 에뮬레이터에 연결
const useEmulator = /[?&]emulator\b/.test(location.search) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
if (useEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

let user = null;
let authReady = false;
let state = { phase: 'idle', done: 0, total: 0, message: '', lastSync: 0 };
let dataVersion = 0;
const listeners = new Set();

const snapshot = () => ({
  ready: authReady,
  user: user && { uid: user.uid, name: user.displayName || '', email: user.email || '', photo: user.photoURL || '' },
  ...state,
  dataVersion
});
const emit = () => listeners.forEach((fn) => { try { fn(snapshot()); } catch (e) { console.error(e); } });
const setState = (patch) => { state = { ...state, ...patch }; emit(); };
const touchData = () => { dataVersion++; emit(); };

export function subscribe(fn) {
  listeners.add(fn);
  fn(snapshot());
  return () => listeners.delete(fn);
}

onAuthStateChanged(auth, (u) => {
  const changed = (u && u.uid) !== (user && user.uid);
  user = u;
  authReady = true;
  if (!u) state = { phase: 'idle', done: 0, total: 0, message: '', lastSync: 0 };
  emit();
  if (u && changed) syncAll();
});
getRedirectResult(auth).catch(() => {});
addEventListener('online', () => syncAll());

/* ---------- 로그인 ---------- */
export async function signIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) {
      await signInWithRedirect(auth, provider);
    } else if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) {
      throw new Error(friendly(e));
    }
  }
}

// 에뮬레이터 테스트 전용 로그인
export async function emulatorSignIn(email) {
  if (!useEmulator) throw new Error('emulator only');
  const cred = GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name: email.split('@')[0] }));
  await signInWithCredential(auth, cred);
}

export const signOut = () => fbSignOut(auth);
export const currentUser = () => user;

/* ---------- 묶기 / 풀기 ---------- */
async function pack(files) {
  const manifest = [];
  let off = 0;
  for (const f of files) {
    manifest.push({ p: f.path, o: off, n: f.blob.size });
    off += f.blob.size;
  }
  const raw = new Blob(files.map((f) => f.blob));
  const gz = await new Response(raw.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  return { manifest, bytes: new Uint8Array(gz) };
}

async function unpack(parts, manifest) {
  const gz = new Blob(parts);
  const raw = new Uint8Array(await new Response(gz.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return manifest.map((m) => ({
    path: m.p,
    blob: new Blob([raw.subarray(m.o, m.o + m.n)], { type: HubDB.mimeOf(m.p) })
  }));
}

/* ---------- Firestore ---------- */
const gamesCol = (uid) => collection(db, 'users', uid, 'games');
const gameDoc = (uid, id) => doc(db, 'users', uid, 'games', id);
const chunksCol = (uid, id) => collection(db, 'users', uid, 'games', id, 'chunks');
const metaFields = (g) => ({ title: g.title, emoji: g.emoji || '🎮', description: g.description || '', entry: g.entry, updatedAt: g.updatedAt || g.addedAt || Date.now() });

async function upload(uid, meta) {
  const files = await HubDB.getFiles(meta.id);
  const { manifest, bytes } = await pack(files);
  const count = Math.max(1, Math.ceil(bytes.length / CHUNK));
  if (count > MAX_CHUNKS) {
    await HubDB.updateGame({ ...meta, owner: uid, cloud: 'too-big' });
    return false;
  }
  for (let i = 0; i < count; i += CHUNKS_PER_BATCH) {
    const b = writeBatch(db);
    for (let j = i; j < Math.min(count, i + CHUNKS_PER_BATCH); j++) {
      b.set(doc(chunksCol(uid, meta.id), String(j)), { data: Bytes.fromUint8Array(bytes.subarray(j * CHUNK, (j + 1) * CHUNK)) });
    }
    await b.commit();
  }
  // 게임 정보는 조각을 모두 올린 뒤 마지막에 저장 (다른 기기가 덜 올라간 게임을 받지 않도록)
  const fields = metaFields(meta);
  await setDoc(gameDoc(uid, meta.id), {
    ...fields,
    size: meta.size, fileCount: meta.fileCount, addedAt: meta.addedAt,
    chunkCount: count, packedSize: bytes.length, compression: 'gzip', manifest
  });
  await HubDB.updateGame({ ...meta, owner: uid, cloud: 'synced', updatedAt: fields.updatedAt });
  return true;
}

async function download(uid, id, r) {
  const snap = await getDocs(chunksCol(uid, id));
  const docs = snap.docs.sort((a, b) => +a.id - +b.id);
  if (docs.length !== r.chunkCount) throw new Error(`'${r.title}' 파일이 아직 다 올라가지 않았어요. 잠시 후 다시 시도해 주세요.`);
  const files = await unpack(docs.map((d) => d.data().data.toUint8Array()), r.manifest);
  await HubDB.addGame({
    id, title: r.title, emoji: r.emoji, description: r.description, entry: r.entry,
    size: r.size, fileCount: r.fileCount, addedAt: r.addedAt, updatedAt: r.updatedAt,
    owner: uid, cloud: 'synced'
  }, files);
}

async function removeRemoteFor(uid, id) {
  const snap = await getDocs(chunksCol(uid, id));
  const b = writeBatch(db);
  b.delete(gameDoc(uid, id));
  snap.docs.forEach((d) => b.delete(d.ref));
  await b.commit();
}

/* ---------- 외부에서 쓰는 기능 ---------- */
export async function removeGame(meta) {
  // 클라우드에 있는 내 게임이면 클라우드에서도 삭제
  if (meta.owner && meta.cloud === 'synced') {
    if (!user || user.uid !== meta.owner) throw new Error('이 게임을 올린 계정으로 로그인해야 모든 기기에서 삭제할 수 있어요.');
    if (!navigator.onLine) throw new Error('인터넷에 연결된 상태에서 삭제해 주세요. (다른 기기에서도 지워야 해서요)');
    await removeRemoteFor(user.uid, meta.id);
  }
  await HubDB.deleteGame(meta.id);
  touchData();
}

export async function saveMeta(meta) {
  const updated = { ...meta, updatedAt: Date.now() };
  await HubDB.updateGame(updated);
  if (user && meta.owner === user.uid && meta.cloud === 'synced' && navigator.onLine) {
    try { await updateDoc(gameDoc(user.uid, meta.id), metaFields(updated)); } catch (e) { /* 다음 동기화 때 반영 */ }
  }
  touchData();
}

let running = null;
let again = false;
export function syncAll() {
  if (!user || !navigator.onLine) return Promise.resolve();
  if (running) { again = true; return running; }
  running = run(user.uid).finally(() => {
    running = null;
    if (again) { again = false; syncAll(); }
  });
  return running;
}

async function run(uid) {
  setState({ phase: 'sync', done: 0, total: 0, message: '동기화 확인 중…' });
  let changed = false;
  try {
    const remoteSnap = await getDocs(gamesCol(uid));
    const remote = new Map(remoteSnap.docs.map((d) => [d.id, d.data()]));
    const local = await HubDB.listGames();
    const localMap = new Map(local.map((g) => [g.id, g]));

    // 다른 기기에서 삭제된 게임
    for (const g of local) {
      if (g.owner === uid && g.cloud === 'synced' && !remote.has(g.id)) { await HubDB.deleteGame(g.id); changed = true; }
    }
    // 이름·아이콘 등 수정 사항 맞추기
    for (const g of local) {
      const r = remote.get(g.id);
      if (!r || g.owner !== uid) continue;
      if ((r.updatedAt || 0) > (g.updatedAt || 0)) {
        await HubDB.updateGame({ ...g, title: r.title, emoji: r.emoji, description: r.description, entry: r.entry, updatedAt: r.updatedAt, cloud: 'synced' });
        changed = true;
      } else if ((g.updatedAt || 0) > (r.updatedAt || 0)) {
        await updateDoc(gameDoc(uid, g.id), metaFields(g));
      }
    }

    const toDownload = [...remote.entries()].filter(([id]) => !localMap.has(id));
    const toUpload = local.filter((g) => (!g.owner || g.owner === uid) && !remote.has(g.id) && g.cloud !== 'too-big' && g.cloud !== 'synced');
    const total = toDownload.length + toUpload.length;
    let done = 0;
    const errors = [];

    for (const [id, r] of toDownload) {
      setState({ total, done, message: `내려받는 중: ${r.title}` });
      try { await download(uid, id, r); changed = true; touchData(); } catch (e) { errors.push(friendly(e)); }
      done++;
    }
    let tooBig = 0;
    for (const g of toUpload) {
      setState({ total, done, message: `올리는 중: ${g.title}` });
      try { if (!(await upload(uid, g))) tooBig++; changed = true; touchData(); } catch (e) { errors.push(friendly(e)); }
      done++;
    }

    if (errors.length) setState({ phase: 'error', done, total, message: errors[0], lastSync: Date.now() });
    else setState({
      phase: 'done', done, total, lastSync: Date.now(),
      message: tooBig ? `용량이 큰 게임 ${tooBig}개는 이 기기에만 저장돼요.` : ''
    });
  } catch (e) {
    setState({ phase: 'error', message: friendly(e), lastSync: Date.now() });
  }
  if (changed) touchData();
}

function friendly(e) {
  const code = (e && e.code) || '';
  if (code.includes('permission-denied')) return '권한이 없어요. Firestore 보안 규칙이 배포되었는지 확인해 주세요.';
  if (code.includes('resource-exhausted')) return '무료 사용량 한도에 도달했어요. 내일 다시 시도해 주세요.';
  if (code.includes('unavailable') || code.includes('network')) return '인터넷 연결을 확인해 주세요.';
  if (code.includes('not-found')) return 'Firestore 데이터베이스가 아직 만들어지지 않았어요.';
  if (code.includes('unauthorized-domain')) return '이 주소는 Firebase 로그인 허용 도메인에 없어요.';
  return (e && e.message) || String(e);
}
