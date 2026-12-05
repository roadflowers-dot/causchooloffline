(() => {
  'use strict';

  /* 기본 제공 게임 (public/games/<id>/index.html) */
  const BUILTIN = [
    { id: 'runner', title: '큐브 러너', emoji: '🟨', description: '자동으로 달리는 큐브! 가시와 블록을 점프로 피하며 최대한 멀리 가세요.', controls: '탭 · 클릭 · 스페이스: 점프 (꾹 누르면 연속 점프)' },
    { id: 'snake', title: '스네이크', emoji: '🐍', description: '먹이를 먹고 점점 길어지는 뱀. 벽과 몸에 부딪히지 마세요.', controls: '방향키 · WASD · 스와이프 · 화면 버튼' },
    { id: 'breakout', title: '벽돌깨기', emoji: '🧱', description: '공을 튕겨 벽돌을 모두 깨세요. 레벨이 오를수록 어려워져요.', controls: '마우스 · 손가락 · 좌우 방향키, 탭/스페이스로 발사' },
    { id: 'mines', title: '지뢰찾기', emoji: '💣', description: '숫자 힌트로 지뢰를 피해 모든 칸을 여세요. 초급·중급·고급.', controls: '클릭: 열기 · 우클릭/길게 누르기: 깃발' },
    { id: 'shooter', title: '별똥별 슈터', emoji: '🚀', description: '운석과 외계 우주선을 쏘아 떨어뜨리세요. 파워업(P)과 방어막(S)을 모으며 버티는 슈팅 게임.', controls: '드래그 · 마우스 · 방향키로 이동 (자동 발사)' },
    { id: 'sudoku', title: '스도쿠', emoji: '🧩', description: '매번 새로 만들어지는 숫자 퍼즐. 메모·힌트·되돌리기 지원, 진행 상황 자동 저장.', controls: '칸 선택 후 숫자 입력 · 키보드 1~9 · N: 메모' },
    { id: 'omok', title: '오목', emoji: '⚫', description: '컴퓨터와 겨루는 오목. 가로·세로·대각선으로 5개를 먼저 이으면 승리!', controls: '빈 교차점을 눌러 돌 놓기 · 무르기 가능' },
    { id: 'slide', title: '슬라이드 퍼즐', emoji: '🔢', description: '빈칸으로 숫자 조각을 밀어 1부터 순서대로 맞추세요. 3×3 · 4×4 · 5×5.', controls: '조각 누르기 · 방향키' },
    { id: 'memory', title: '짝 맞추기', emoji: '🃏', description: '카드를 두 장씩 뒤집어 같은 그림을 찾는 기억력 게임.', controls: '카드를 눌러 뒤집기' },
    { id: 'racer', title: '도로 질주', emoji: '🏎️', description: '차선을 바꿔 달리는 차들을 피하고 코인을 모으세요. 니트로(N)를 먹으면 순간 가속!', controls: '화면 왼쪽/오른쪽 탭 · 방향키' },
    { id: 'solitaire', title: '솔리테어', emoji: '🂡', description: '혼자 하는 고전 카드 게임(클론다이크). 한 장/세 장 뽑기, 되돌리기, 자동 완성 지원.', controls: '카드 탭: 자동 이동 · 드래그로 옮기기' },
    { id: 'mole', title: '두더지 잡기', emoji: '🔨', description: '30초 동안 튀어나오는 두더지를 잡으세요. 황금 두더지는 보너스, 폭탄은 조심!', controls: '두더지 탭 · 키보드 숫자 1~9' },
    { id: 'baseball', title: '숫자 야구', emoji: '⚾', description: '숨겨진 숫자를 스트라이크·볼 힌트로 10번 안에 맞히는 추리 게임. 3자리 · 4자리.', controls: '숫자 선택 후 던지기 · 길게 누르면 아닌 숫자 표시' },
    { id: 'worm', title: '지렁이 아레나', emoji: '🪱', description: '먹이를 먹고 길어지며 봇 지렁이들과 겨루는 아레나. 다른 지렁이 몸에 머리를 박으면 탈락!', controls: '마우스·터치 방향으로 이동 · 누르고 있기/스페이스 = 부스트 · ←→ 회전' },
    { id: 'rhythm', title: '리듬 탭', emoji: '🎵', description: '즉석 합성 음악에 맞춰 떨어지는 노트를 치는 4줄 리듬 게임. 3곡 · 판정 · 콤보 · 랭크.', controls: 'D F J K (← ↓ ↑ →) · 터치는 줄 탭 · Space 일시정지' },
    { id: 'maze', title: '미로 탈출', emoji: '🌀', description: '스테이지마다 커지는 미로에서 깃발까지 최대한 빨리 탈출. 갈림길까지 자동 달리기 · 어둠 모드.', controls: '방향키·WASD / 스와이프·탭 · F 어둠 모드 · R 다시' }
  ].map((g) => ({ ...g, builtin: true, src: `/games/${g.id}/index.html` }));

  const app = document.getElementById('app');
  let cleanup = null;
  let currentView = '';

  /* ---------- 로그인 / 동기화 (js/sync.js, 실패해도 허브는 정상 동작) ---------- */
  let Sync = null;
  let sync = { ready: false, user: null, phase: 'idle', dataVersion: 0 };
  import('/js/sync.js').then((m) => {
    Sync = m;
    m.subscribe((s) => {
      const prev = sync;
      sync = s;
      renderAuth();
      if (currentView === 'home' && s.dataVersion !== prev.dataVersion) renderHome();
      else updateSyncLine();
    });
  }).catch((e) => { console.warn('동기화 기능을 불러오지 못했어요', e); updateSyncLine(); });

  function renderAuth() {
    const slot = document.getElementById('authSlot');
    if (!slot) return;
    if (!Sync || !sync.ready) { slot.innerHTML = ''; return; }
    if (!sync.user) {
      slot.innerHTML = '<button class="btn btn-small btn-ghost" id="loginBtn">☁️ 로그인</button>';
      document.getElementById('loginBtn').onclick = login;
      return;
    }
    const u = sync.user;
    const initial = esc((u.name || u.email || '?').trim().charAt(0).toUpperCase());
    slot.innerHTML = `
      <div class="account">
        <button class="avatar" id="avatarBtn" aria-label="계정 메뉴">${u.photo ? `<img src="${esc(u.photo)}" alt="" referrerpolicy="no-referrer">` : initial}</button>
        <div class="account-menu" id="accountMenu" hidden>
          <div class="account-who"><b>${esc(u.name || '내 계정')}</b><small>${esc(u.email)}</small></div>
          <button class="menu-item" id="syncNow">🔄 지금 동기화</button>
          <button class="menu-item" id="logoutBtn">로그아웃</button>
        </div>
      </div>`;
    const menu = document.getElementById('accountMenu');
    document.getElementById('avatarBtn').onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; };
    document.getElementById('syncNow').onclick = () => { menu.hidden = true; if (!navigator.onLine) return toast('인터넷에 연결되면 동기화할 수 있어요.'); Sync.syncAll(); };
    document.getElementById('logoutBtn').onclick = async () => {
      menu.hidden = true;
      await Sync.signOut();
      toast('로그아웃했어요. 이 기기에 받은 게임은 그대로 남아 있어요.');
    };
  }
  document.addEventListener('click', () => { const m = document.getElementById('accountMenu'); if (m) m.hidden = true; });

  async function login() {
    if (!navigator.onLine) return toast('로그인하려면 인터넷 연결이 필요해요.');
    try { await Sync.signIn(); } catch (e) { toast(e.message); }
  }

  function updateSyncLine() {
    const el = document.getElementById('syncLine');
    if (!el) return;
    let html = '';
    if (!Sync) {
      html = navigator.onLine ? '' : '📴 오프라인 상태예요. 이 기기에 저장된 게임은 계속 플레이할 수 있어요.';
    } else if (!sync.ready) {
      html = '';
    } else if (!sync.user) {
      html = '☁️ 로그인하면 내가 추가한 게임을 다른 기기에서도 오프라인으로 플레이할 수 있어요. <button class="link-btn" id="lineLogin">구글로 로그인</button>';
    } else if (!navigator.onLine) {
      html = '📴 오프라인 · 인터넷에 연결되면 자동으로 동기화해요.';
    } else if (sync.phase === 'sync') {
      html = `<span class="spin">🔄</span> ${esc(sync.message)}${sync.total ? ` (${sync.done}/${sync.total})` : ''}`;
    } else if (sync.phase === 'error') {
      html = `⚠️ 동기화 실패: ${esc(sync.message)} <button class="link-btn" id="lineRetry">다시 시도</button>`;
    } else {
      html = `☁️ <b>${esc(sync.user.email)}</b> 계정과 동기화됨${sync.message ? ` · ${esc(sync.message)}` : ''}`;
    }
    el.innerHTML = html;
    el.hidden = !html;
    const lb = document.getElementById('lineLogin');
    if (lb) lb.onclick = login;
    const rb = document.getElementById('lineRetry');
    if (rb) rb.onclick = () => Sync.syncAll();
  }
  addEventListener('online', updateSyncLine);
  addEventListener('offline', updateSyncLine);

  function cloudBadge(g) {
    if (g.builtin) return '';
    if (g.cloud === 'synced') return '<span class="badge cloud" title="클라우드에 저장됨 · 로그인한 모든 기기에서 플레이 가능">☁️</span>';
    if (g.cloud === 'too-big') return '<span class="badge local" title="용량이 커서 이 기기에만 저장됨">📱 이 기기만</span>';
    if (sync.user && (!g.owner || g.owner === sync.user.uid)) return '<span class="badge local" title="동기화 대기 중">⏳</span>';
    return '<span class="badge local" title="이 기기에만 저장됨">📱</span>';
  }
  let pending = null; // 추가 화면에서 처리 중인 게임 파일

  /* ---------- 유틸 ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmtSize = (n) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
  const swSupported = 'serviceWorker' in navigator;

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2400);
  }

  function downloadBlob(filename, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function swReady() {
    if (!swSupported) return false;
    try {
      await Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(rej, 8000))]);
      return true;
    } catch (e) { return false; }
  }

  async function findGame(id) {
    return BUILTIN.find((g) => g.id === id) || await HubDB.getGame(id).catch(() => null);
  }

  const localSrc = (g) => `/local-games/${encodeURIComponent(g.id)}/${g.entry.split('/').map(encodeURIComponent).join('/')}`;

  /* ---------- 라우터 ---------- */
  function route() {
    if (cleanup) { cleanup(); cleanup = null; }
    document.body.classList.remove('playing');
    const hash = location.hash.replace(/^#/, '') || '/';
    const parts = hash.split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
    window.scrollTo(0, 0);
    currentView = parts[0] || 'home';
    if (!parts.length) return renderHome();
    if (parts[0] === 'play' && parts[1]) return renderPlay(parts[1]);
    if (parts[0] === 'add') return renderAdd();
    if (parts[0] === 'manage' && parts[1]) return renderManage(parts[1]);
    renderNotFound();
  }

  function renderNotFound() {
    app.innerHTML = `<div class="empty"><p>게임을 찾을 수 없어요.</p><a class="btn" href="#/">홈으로</a></div>`;
  }

  /* ---------- 홈 ---------- */
  let query = '';

  async function renderHome() {
    const mine = await HubDB.listGames().catch(() => []);
    app.innerHTML = `
      <div class="offline-banner" id="offlineBanner" hidden>
        <div class="offline-icon">📴</div>
        <div><b>지금은 오프라인이에요</b><br><small>인터넷이 없어도 기본 게임과 이 기기에 저장된 내 게임은 모두 플레이할 수 있어요.</small></div>
      </div>
      <section class="hero">
        <h1>인터넷 없이 혼자 즐기는 게임</h1>
        <p>한 번 접속해 두면 비행기 안, 지하철, 와이파이 없는 곳에서도 플레이할 수 있어요.<br>
        내가 가진 HTML 게임 파일도 추가해서 오프라인으로 즐기세요.</p>
        <div class="status" id="status"><span class="dot"></span> 오프라인 준비 확인 중…</div>
      </section>
      <input type="search" id="q" class="search" placeholder="게임 검색" value="${esc(query)}" aria-label="게임 검색">
      <h2 class="section-title">기본 게임</h2>
      <div class="grid" id="builtin"></div>
      <h2 class="section-title">내 게임 <small>${mine.length}개</small></h2>
      <div class="sync-line" id="syncLine" hidden></div>
      <div class="grid" id="mine"></div>
      <p class="muted small" id="storage"></p>`;

    const card = (g) => `
      <div class="game-card">
        <a class="game-main" href="#/play/${encodeURIComponent(g.id)}">
          <div class="game-emoji">${esc(g.emoji)}</div>
          <div class="game-body">
            <div class="game-title">${esc(g.title)} ${cloudBadge(g)}</div>
            <div class="game-desc">${esc(g.description || (g.builtin ? '' : `${g.fileCount}개 파일 · ${fmtSize(g.size)}`))}</div>
          </div>
        </a>
        ${g.builtin ? '' : `<a class="icon-btn" href="#/manage/${encodeURIComponent(g.id)}" title="관리" aria-label="${esc(g.title)} 관리">⋯</a>`}
      </div>`;

    const draw = () => {
      const q = query.toLowerCase();
      const match = (g) => !q || `${g.title} ${g.description || ''}`.toLowerCase().includes(q);
      const b = BUILTIN.filter(match);
      const m = mine.filter(match);
      document.getElementById('builtin').innerHTML = b.length ? b.map(card).join('') : '<div class="empty">검색 결과가 없어요.</div>';
      document.getElementById('mine').innerHTML = m.map(card).join('') + `
        <a class="game-card add-card" href="#/add">
          <div class="game-main"><div class="game-emoji">＋</div>
          <div class="game-body"><div class="game-title">파일로 게임 추가</div>
          <div class="game-desc">.html · .zip · 폴더를 올리면 이 기기에 저장돼 오프라인으로 플레이할 수 있어요.</div></div></div>
        </a>`;
    };
    draw();
    updateSyncLine();
    document.getElementById('q').addEventListener('input', (e) => { query = e.target.value; draw(); });
    if (Sync && sync.user && sync.phase !== 'sync' && Date.now() - (sync.lastSync || 0) > 60000) Sync.syncAll();

    // 오프라인 준비 상태
    updateStatus();
    if (swSupported && swState === null) swReady().then((ok) => { swState = ok; updateStatus(); });
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(({ usage, quota }) => {
        const el = document.getElementById('storage');
        if (el && quota) el.textContent = `저장 공간 사용: ${fmtSize(usage || 0)} / 약 ${fmtSize(quota)}`;
      });
    }
  }

  /* ---------- 온라인/오프라인 표시 (홈) ---------- */
  let swState = null; // null: 확인 중, true: 오프라인 준비 완료, false: 준비 안 됨
  function updateStatus() {
    const status = document.getElementById('status');
    const banner = document.getElementById('offlineBanner');
    if (!status) return;
    const offline = !navigator.onLine;
    if (banner) banner.hidden = !offline;
    let cls, text;
    if (offline) {
      cls = 'offline';
      text = swSupported ? '오프라인 모드로 실행 중' : '오프라인 상태예요';
    } else if (!swSupported) {
      cls = 'warn'; text = '온라인 · 이 브라우저는 오프라인 모드를 지원하지 않아요';
    } else if (swState === null) {
      cls = ''; text = '온라인 · 오프라인 준비 확인 중…';
    } else if (swState) {
      cls = 'ok'; text = '온라인 · 오프라인 플레이 준비 완료';
    } else {
      cls = 'warn'; text = '온라인 · 오프라인 준비 중… 잠시 후 새로고침해 주세요';
    }
    status.className = `status ${cls}`;
    status.innerHTML = `<span class="dot"></span> ${text}`;
  }
  addEventListener('online', updateStatus);
  addEventListener('offline', updateStatus);

  /* ---------- 플레이 ---------- */
  async function renderPlay(id) {
    const g = await findGame(id);
    if (!g) return renderNotFound();
    document.body.classList.add('playing');
    app.innerHTML = `
      <div class="player" id="player">
        <div class="player-bar">
          <a href="#/" class="btn btn-small btn-ghost">← 목록</a>
          <div class="player-title">${esc(g.emoji)} ${esc(g.title)}</div>
          <button class="btn btn-small btn-ghost" id="reload" title="처음부터">↻</button>
          <button class="btn btn-small" id="full">⛶ 전체화면</button>
        </div>
        ${g.controls ? `<div class="controls-hint">${esc(g.controls)}</div>` : ''}
        <div class="frame-wrap"><iframe id="frame" title="${esc(g.title)}" allow="fullscreen; autoplay; gamepad" allowfullscreen></iframe>
          <div class="frame-msg" id="frameMsg">불러오는 중…</div></div>
      </div>`;

    const frame = document.getElementById('frame');
    const msg = document.getElementById('frameMsg');
    let blobUrl = null;
    frame.addEventListener('load', () => { msg.hidden = true; try { frame.contentWindow.focus(); } catch (e) { /* 무시 */ } });

    if (g.builtin) {
      frame.src = g.src;
    } else if (await swReady()) {
      frame.src = localSrc(g);
    } else {
      // 서비스 워커를 쓸 수 없으면 HTML 한 파일짜리 게임만 직접 실행
      const files = await HubDB.getFiles(g.id);
      if (files.length === 1) {
        blobUrl = URL.createObjectURL(new Blob([files[0].blob], { type: 'text/html' }));
        frame.src = blobUrl;
      } else {
        msg.textContent = '이 브라우저에서는 여러 파일로 된 게임을 실행할 수 없어요. 최신 Chrome/Safari/Edge를 사용하거나, 페이지를 새로고침해 주세요.';
        return;
      }
    }

    document.getElementById('reload').onclick = () => { msg.hidden = false; frame.src = frame.src; };
    const player = document.getElementById('player');
    const fullBtn = document.getElementById('full');
    const setFull = (on) => {
      player.classList.toggle('immersive', on);
      fullBtn.textContent = on ? '✕ 닫기' : '⛶ 전체화면';
    };
    fullBtn.onclick = async () => {
      const on = !player.classList.contains('immersive');
      if (on && player.requestFullscreen) { try { await player.requestFullscreen(); } catch (e) { /* iOS 등 미지원 */ } }
      if (!on && document.fullscreenElement) { try { await document.exitFullscreen(); } catch (e) { /* 무시 */ } }
      setFull(on);
      try { frame.contentWindow.focus(); } catch (e) { /* 무시 */ }
    };
    const onFs = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener('fullscreenchange', onFs);
    cleanup = () => {
      document.removeEventListener('fullscreenchange', onFs);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }

  /* ---------- 파일 처리 ---------- */
  const IGNORE = /(^|\/)(__MACOSX|\.git)(\/|$)|(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i;

  function normalizeFiles(list) {
    let files = list
      .map((f) => ({ ...f, path: f.path.replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '') }))
      .filter((f) => f.path && !IGNORE.test(f.path));
    if (!files.length) throw new Error('파일이 비어 있어요.');
    // 모든 파일이 같은 최상위 폴더 안에 있으면 그 폴더를 벗겨냄
    while (files.every((f) => f.path.includes('/')) && new Set(files.map((f) => f.path.split('/')[0])).size === 1 &&
           !files.some((f) => /^index\.html?$/i.test(f.path))) {
      files = files.map((f) => ({ ...f, path: f.path.slice(f.path.indexOf('/') + 1) }));
    }
    const htmls = files.filter((f) => /\.html?$/i.test(f.path)).map((f) => f.path)
      .sort((a, b) => a.split('/').length - b.split('/').length || a.length - b.length);
    if (!htmls.length) throw new Error('HTML 파일이 없어요. 게임의 시작 파일(index.html)이 들어 있어야 해요.');
    const entry = htmls.find((p) => /(^|\/)index\.html?$/i.test(p) && !p.includes('/')) ||
                  htmls.find((p) => /(^|\/)index\.html?$/i.test(p)) || htmls[0];
    return { files, entry, htmls };
  }

  async function readTitle(file) {
    try {
      const text = await file.blob.text();
      const m = text.match(/<title[^>]*>([^<]*)<\/title>/i);
      return m ? m[1].trim().slice(0, 60) : '';
    } catch (e) { return ''; }
  }

  async function processInput(fileList) {
    const arr = Array.from(fileList);
    if (!arr.length) return null;
    let raw;
    let baseName;
    if (arr.length === 1 && /\.zip$/i.test(arr[0].name)) {
      baseName = arr[0].name.replace(/\.zip$/i, '');
      const entries = await MiniZip.unzip(arr[0]);
      raw = entries.map((e) => ({ path: e.path, blob: new Blob([e.bytes], { type: HubDB.mimeOf(e.path) }) }));
    } else {
      if (arr.some((f) => /\.zip$/i.test(f.name))) throw new Error('ZIP 파일은 하나씩 올려 주세요.');
      raw = arr.map((f) => ({ path: f.webkitRelativePath || f.relPath || f.name, blob: f.type ? f : new Blob([f], { type: HubDB.mimeOf(f.name) }) }));
      const first = raw[0].path.split('/');
      baseName = first.length > 1 ? first[0] : arr[0].name.replace(/\.[^.]+$/, '');
    }
    const { files, entry, htmls } = normalizeFiles(raw);
    const entryFile = files.find((f) => f.path === entry);
    const title = (await readTitle(entryFile)) || baseName || '내 게임';
    const size = files.reduce((s, f) => s + f.blob.size, 0);
    return { files, entry, htmls, title, size };
  }

  // 드래그한 폴더 안의 파일까지 모두 읽기
  async function filesFromDrop(dt) {
    const items = Array.from(dt.items || []).filter((i) => i.kind === 'file');
    const entries = items.map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (!entries.length || entries.every((e) => e.isFile)) return Array.from(dt.files);
    const out = [];
    const walk = async (entry, prefix) => {
      if (entry.isFile) {
        const f = await new Promise((res, rej) => entry.file(res, rej));
        f.relPath = prefix + f.name;
        out.push(f);
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        let batch;
        do {
          batch = await new Promise((res, rej) => reader.readEntries(res, rej));
          for (const e of batch) await walk(e, prefix + entry.name + '/');
        } while (batch.length);
      }
    };
    for (const e of entries) await walk(e, '');
    return out;
  }

  /* ---------- 게임 추가 ---------- */
  function renderAdd() {
    pending = null;
    app.innerHTML = `
      <a href="#/" class="back">← 목록</a>
      <div class="card">
        <h1>파일로 게임 추가</h1>
        <p class="muted">브라우저에서 실행되는 HTML 게임을 이 기기에 저장해요. 저장한 게임은 인터넷 없이도 플레이할 수 있어요.</p>
        <label class="drop" id="drop">
          <input type="file" id="fileInput" accept=".html,.htm,.zip,application/zip,text/html" hidden>
          <div class="drop-icon">📦</div>
          <b>여기로 파일을 끌어오거나 눌러서 선택</b>
          <span class="muted">.html 파일 하나 · 게임이 담긴 .zip · 게임 폴더</span>
        </label>
        <div class="row center-row">
          <button class="btn btn-ghost" id="pickFolder">📁 폴더 선택</button>
          <input type="file" id="folderInput" webkitdirectory directory multiple hidden>
        </div>
        <div id="result"></div>
        <div class="guide-buttons">
          <button type="button" class="btn btn-ghost" data-open="guideTypes">❓ 어떤 게임을 추가할 수 있나요?</button>
          <button type="button" class="btn btn-ghost" data-open="guideScratch">🐱 스크래치에서 올리는 법</button>
        </div>
      </div>
      <dialog class="modal" id="guideTypes">
        <div class="modal-head">
          <button type="button" class="modal-close" aria-label="닫기">✕</button>
        </div>
        <h2 class="modal-title">어떤 게임을 추가할 수 있나요?</h2>
        <ul class="list">
            <li>브라우저에서 실행되는 <b>HTML5 게임</b> (HTML/JS/CSS, 이미지·소리 포함)</li>
            <li>Scratch(TurboWarp 패키저), Construct, GDevelop, Godot(웹 내보내기), Phaser 등으로 <b>웹용으로 내보낸</b> 게임</li>
            <li>zip 안에 <code>index.html</code>이 있으면 자동으로 시작 파일로 잡아요.</li>
            <li>게임 안의 파일 경로는 <code>img/a.png</code>처럼 <b>상대 경로</b>여야 해요. (<code>/img/a.png</code>처럼 /로 시작하면 안 돼요)</li>
            <li>인터넷에서 리소스를 받아오는 게임은 오프라인에서 제대로 동작하지 않을 수 있어요.</li>
            <li>.exe, .apk 같은 설치형 게임은 브라우저에서 실행할 수 없어요.</li>
          </ul>
      </dialog>
      <dialog class="modal" id="guideScratch">
        <div class="modal-head">
          <div class="modal-links">
            <a class="btn btn-small" href="https://scratch.mit.edu/" target="_blank" rel="noopener">스크래치 바로가기 ↗</a>
            <a class="btn btn-small" href="https://packager.turbowarp.org/" target="_blank" rel="noopener">TurboWarp Packager 바로가기 ↗</a>
          </div>
          <button type="button" class="modal-close" aria-label="닫기">✕</button>
        </div>
        <h2 class="modal-title">🐱 스크래치에서 올리는 법</h2>
        <ol class="steps">
          <li>스크래치에 로그인하여 접속합니다.</li>
          <li>원하는 작품을 리믹스하고 기기에 저장합니다. <small>(파일 → 컴퓨터에 저장하기 → <code>.sb3</code> 파일)</small></li>
          <li>TurboWarp Packager 를 통해 <code>.sb3</code> 파일을 <code>.html</code> 형식으로 변환합니다.</li>
          <li>변환된 <code>.html</code> 파일을 이 화면에서 올리면 오프라인으로 플레이할 수 있어요.</li>
        </ol>
      </dialog>`;

    app.querySelectorAll('[data-open]').forEach((btn) => {
      btn.onclick = () => document.getElementById(btn.dataset.open).showModal();
    });
    app.querySelectorAll('dialog.modal').forEach((dlg) => {
      dlg.querySelector('.modal-close').onclick = () => dlg.close();
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // 바깥 누르면 닫기
    });

    const result = document.getElementById('result');
    const handle = async (fileList) => {
      result.innerHTML = '<p class="muted">파일을 읽는 중…</p>';
      try {
        pending = await processInput(fileList);
        if (!pending) { result.innerHTML = ''; return; }
        showForm();
      } catch (e) {
        pending = null;
        result.innerHTML = `<p class="error">⚠️ ${esc(e.message)}</p>`;
      }
    };

    const showForm = () => {
      const p = pending;
      result.innerHTML = `
        <form class="add-form" id="addForm">
          <p class="ok-text">✓ ${p.files.length}개 파일 · ${fmtSize(p.size)}</p>
          <div class="grid2">
            <label>게임 이름 <input name="title" maxlength="60" required value="${esc(p.title)}"></label>
            <label>아이콘(이모지) <input name="emoji" maxlength="4" value="🎮"></label>
          </div>
          <label>설명 (선택) <input name="description" maxlength="200" placeholder="예: 내가 만든 점프 게임"></label>
          <p class="muted small">${sync.user
            ? `☁️ 로그인되어 있어 저장 후 클라우드에도 올라가요. 다른 기기에서 같은 계정으로 로그인하면 내려받아 오프라인으로 플레이할 수 있어요.${p.size > (Sync ? Sync.MAX_BYTES : 0) * 2.5 ? ' (용량이 커서 이 기기에만 저장될 수 있어요. 압축 후 약 22MB까지 올라가요.)' : ''}`
            : '📱 이 기기에만 저장돼요. 로그인하면 다른 기기에서도 플레이할 수 있어요.'}</p>
          ${p.htmls.length > 1 ? `<label>시작 파일 <select name="entry">${p.htmls.map((h) => `<option ${h === p.entry ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>` : ''}
          <div class="row"><button class="btn btn-big" type="submit">저장하고 플레이</button></div>
        </form>`;
      document.getElementById('addForm').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target.elements;
        const btn = e.target.querySelector('button[type=submit]');
        btn.disabled = true; btn.textContent = '저장 중…';
        const meta = {
          id: uid(),
          title: f.title.value.trim() || p.title,
          emoji: f.emoji.value.trim() || '🎮',
          description: f.description.value.trim(),
          entry: f.entry ? f.entry.value : p.entry,
          size: p.size,
          fileCount: p.files.length,
          addedAt: Date.now(),
          updatedAt: Date.now()
        };
        try {
          await HubDB.addGame(meta, p.files);
          if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
          pending = null;
          toast('게임을 저장했어요!');
          if (Sync && sync.user) Sync.syncAll();
          location.hash = `#/play/${encodeURIComponent(meta.id)}`;
        } catch (err) {
          btn.disabled = false; btn.textContent = '저장하고 플레이';
          toast(err && err.name === 'QuotaExceededError' ? '저장 공간이 부족해요.' : `저장 실패: ${err && err.message}`);
        }
      };
    };

    document.getElementById('fileInput').onchange = (e) => handle(e.target.files);
    document.getElementById('folderInput').onchange = (e) => handle(e.target.files);
    document.getElementById('pickFolder').onclick = () => document.getElementById('folderInput').click();
    const drop = document.getElementById('drop');
    ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('over')));
    drop.addEventListener('drop', async (e) => {
      e.preventDefault();
      handle(await filesFromDrop(e.dataTransfer));
    });
  }

  /* ---------- 내 게임 관리 ---------- */
  async function renderManage(id) {
    const g = await HubDB.getGame(id).catch(() => null);
    if (!g) return renderNotFound();
    const files = await HubDB.getFiles(id);
    const htmls = files.map((f) => f.path).filter((p) => /\.html?$/i.test(p));
    app.innerHTML = `
      <a href="#/" class="back">← 목록</a>
      <div class="card">
        <h1>${esc(g.emoji)} ${esc(g.title)}</h1>
        <p class="muted">${g.fileCount}개 파일 · ${fmtSize(g.size)} · ${new Date(g.addedAt).toLocaleDateString('ko-KR')} 추가</p>
        <p class="cloud-status">${g.cloud === 'synced'
          ? '☁️ 클라우드에 저장됨 · 같은 계정으로 로그인한 모든 기기에서 플레이할 수 있어요.'
          : g.cloud === 'too-big'
            ? '📱 용량이 커서(압축 후 약 22MB 초과) 이 기기에만 저장돼 있어요. 다른 기기로는 ZIP으로 내보내 옮겨 주세요.'
            : sync.user ? '⏳ 다음 동기화 때 클라우드에 올라가요.' : '📱 이 기기에만 저장돼 있어요. 로그인하면 클라우드에 올라가요.'}</p>
        <div class="row"><a class="btn btn-big" href="#/play/${encodeURIComponent(g.id)}">▶ 플레이</a></div>
        <form id="editForm">
          <div class="grid2">
            <label>게임 이름 <input name="title" maxlength="60" value="${esc(g.title)}"></label>
            <label>아이콘(이모지) <input name="emoji" maxlength="4" value="${esc(g.emoji)}"></label>
          </div>
          <label>설명 <input name="description" maxlength="200" value="${esc(g.description)}"></label>
          ${htmls.length > 1 ? `<label>시작 파일 <select name="entry">${htmls.map((h) => `<option ${h === g.entry ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>` : ''}
          <div class="row"><button class="btn" type="submit">변경 저장</button></div>
        </form>
        <h3>백업 · 삭제</h3>
        <p class="muted">${g.cloud === 'synced' ? '삭제하면 클라우드와 모든 기기에서 지워져요.' : '로그인 없이 다른 기기로 옮기려면 ZIP으로 내보낸 뒤 그 기기에서 다시 추가하세요.'}</p>
        <div class="row">
          <button class="btn btn-ghost" id="export">ZIP으로 내보내기</button>
          <button class="btn btn-danger" id="del">삭제</button>
        </div>
      </div>`;

    document.getElementById('editForm').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target.elements;
      const next = {
        ...g,
        title: f.title.value.trim() || g.title,
        emoji: f.emoji.value.trim() || '🎮',
        description: f.description.value.trim(),
        entry: f.entry ? f.entry.value : g.entry
      };
      if (Sync) await Sync.saveMeta(next); else await HubDB.updateGame({ ...next, updatedAt: Date.now() });
      toast('저장했어요.');
      renderManage(id);
    };
    document.getElementById('export').onclick = async () => {
      const blob = await MiniZip.zip(files);
      downloadBlob(`${g.title.replace(/[\\/:*?"<>|]/g, '_')}.zip`, blob);
    };
    document.getElementById('del').onclick = async () => {
      const everywhere = g.cloud === 'synced';
      if (!confirm(`'${g.title}' 게임을 ${everywhere ? '모든 기기와 클라우드에서' : '이 기기에서'} 삭제할까요?`)) return;
      try {
        if (Sync) await Sync.removeGame(g);
        else if (everywhere) throw new Error('인터넷에 연결된 상태에서 삭제해 주세요.');
        else await HubDB.deleteGame(id);
      } catch (e) { return toast(e.message); }
      toast('삭제했어요.');
      location.hash = '#/';
    };
  }

  window.addEventListener('hashchange', route);
  route();
})();
