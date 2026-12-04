(() => {
  'use strict';

  const STORAGE_KEY = 'offline-hub.games.v1';
  const TYPES = {
    role: { label: '역할 배정', hint: '휴대폰을 돌려가며 각자 비밀 역할·단어 확인' },
    cards: { label: '단어 카드', hint: '제한 시간 안에 단어 카드 넘기기' },
    draw: { label: '랜덤 뽑기', hint: '목록에서 무작위로 하나씩 뽑기' },
    teams: { label: '팀 나누기', hint: '참가자를 무작위로 팀 배정' }
  };

  const app = document.getElementById('app');
  let cleanup = null; // 현재 화면의 타이머 등을 정리하는 함수

  /* ---------- 유틸 ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lines = (s) => String(s || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const uid = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const toChosung = (word) => Array.from(word).map((ch) => {
    const c = ch.charCodeAt(0);
    return c >= 0xac00 && c <= 0xd7a3 ? CHO[Math.floor((c - 0xac00) / 588)] : ch;
  }).join('');

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2200);
  }

  // UTF-8 안전 base64url 인코딩 (공유 링크용)
  const encodeShare = (obj) => {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const decodeShare = (str) => {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  };

  function download(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      o.frequency.value = 880; g.gain.value = 0.15;
      o.start(); o.stop(ctx.currentTime + 0.5);
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    } catch (e) { /* 소리 미지원 */ }
  }

  /* ---------- 저장소 ---------- */
  const store = {
    list() {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; } catch (e) { return []; }
    },
    saveAll(list) { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); },
    save(game) {
      const list = store.list();
      const i = list.findIndex((g) => g.id === game.id);
      if (i >= 0) list[i] = game; else list.unshift(game);
      store.saveAll(list);
    },
    remove(id) { store.saveAll(store.list().filter((g) => g.id !== id)); }
  };

  const allGames = () => [...store.list().map((g) => ({ ...g, custom: true })), ...window.BUILTIN_GAMES];
  const findGame = (id) => allGames().find((g) => g.id === id);

  /* ---------- 게임 데이터 검증 ---------- */
  function normalizeGame(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('게임 데이터가 올바르지 않습니다.');
    if (!TYPES[raw.type]) throw new Error(`알 수 없는 게임 종류: ${raw.type}`);
    const title = String(raw.title || '').trim();
    if (!title) throw new Error('게임 이름이 없습니다.');
    const c = raw.config || {};
    const strList = (v) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : []);
    const g = {
      id: uid(),
      title: title.slice(0, 60),
      emoji: String(raw.emoji || '🎮').slice(0, 4),
      type: raw.type,
      players: String(raw.players || '').slice(0, 40),
      time: String(raw.time || '').slice(0, 40),
      description: String(raw.description || '').slice(0, 300),
      rules: String(raw.rules || '').slice(0, 5000),
      config: {}
    };
    if (g.type === 'role') {
      const roles = (Array.isArray(c.roles) ? c.roles : []).map((r) => ({
        name: String(r.name || '').trim().slice(0, 30),
        count: Math.max(0, Math.min(50, parseInt(r.count, 10) || 0)),
        seesWord: !!r.seesWord,
        info: String(r.info || '').slice(0, 300)
      })).filter((r) => r.name);
      if (!roles.length) throw new Error('역할이 최소 1개 필요합니다.');
      g.config = { roles, words: strList(c.words), discussionSeconds: Math.max(0, parseInt(c.discussionSeconds, 10) || 0) };
    } else if (g.type === 'cards') {
      const words = strList(c.words);
      if (!words.length) throw new Error('단어가 최소 1개 필요합니다.');
      g.config = { words, seconds: Math.max(5, Math.min(3600, parseInt(c.seconds, 10) || 60)), chosung: !!c.chosung };
    } else if (g.type === 'draw') {
      const items = strList(c.items);
      if (!items.length) throw new Error('뽑을 항목이 최소 1개 필요합니다.');
      g.config = { items, unique: !!c.unique };
    } else if (g.type === 'teams') {
      g.config = { defaultTeams: Math.max(2, Math.min(20, parseInt(c.defaultTeams, 10) || 2)) };
    }
    return g;
  }

  const exportable = (g) => {
    const { id, custom, ...rest } = g;
    return rest;
  };

  /* ---------- 라우터 ---------- */
  function route() {
    if (cleanup) { cleanup(); cleanup = null; }
    const hash = location.hash.replace(/^#/, '') || '/';
    const [path, query] = hash.split('?');
    const params = new URLSearchParams(query || '');
    const parts = path.split('/').filter(Boolean);
    window.scrollTo(0, 0);

    if (parts.length === 0) return renderHome();
    if (parts[0] === 'game' && parts[1]) return renderDetail(decodeURIComponent(parts[1]));
    if (parts[0] === 'play' && parts[1]) return renderPlay(decodeURIComponent(parts[1]));
    if (parts[0] === 'new') return renderEditor(null, params.get('type'));
    if (parts[0] === 'edit' && parts[1]) return renderEditor(decodeURIComponent(parts[1]));
    if (parts[0] === 'import') return renderImport(params.get('d'));
    renderNotFound();
  }

  function renderNotFound() {
    app.innerHTML = `<div class="empty"><p>페이지를 찾을 수 없어요.</p><a class="btn" href="#/">홈으로</a></div>`;
  }

  /* ---------- 홈 ---------- */
  let homeFilter = { q: '', type: 'all' };

  function renderHome() {
    app.innerHTML = `
      <section class="hero">
        <h1>함께 모여 바로 시작하는 게임</h1>
        <p>휴대폰 하나로 진행하는 오프라인 게임 모음. 기본 게임을 플레이하거나, 우리만의 게임을 만들어 공유하세요.<br>
        <small>한 번 접속하면 인터넷 없이도 동작합니다.</small></p>
      </section>
      <div class="toolbar">
        <input type="search" id="q" placeholder="게임 검색" value="${esc(homeFilter.q)}" aria-label="게임 검색">
        <div class="chips" id="chips">
          ${[['all', '전체'], ...Object.entries(TYPES).map(([k, v]) => [k, v.label]), ['custom', '내가 만든']]
            .map(([k, l]) => `<button class="chip ${homeFilter.type === k ? 'active' : ''}" data-type="${k}">${l}</button>`).join('')}
        </div>
      </div>
      <div class="grid" id="grid"></div>
      <section class="card muted-card">
        <h2>내 게임 백업</h2>
        <p>만든 게임은 이 브라우저에만 저장됩니다. 다른 기기로 옮기려면 백업 파일을 내보내세요.</p>
        <div class="row">
          <button class="btn btn-ghost" id="exportAll">전체 내보내기 (.json)</button>
          <a class="btn btn-ghost" href="#/import">파일/코드 불러오기</a>
        </div>
      </section>`;

    const grid = document.getElementById('grid');
    const draw = () => {
      const q = homeFilter.q.toLowerCase();
      const list = allGames().filter((g) => {
        if (homeFilter.type === 'custom' && !g.custom) return false;
        if (homeFilter.type !== 'all' && homeFilter.type !== 'custom' && g.type !== homeFilter.type) return false;
        return !q || (g.title + ' ' + g.description).toLowerCase().includes(q);
      });
      grid.innerHTML = list.length ? list.map((g) => `
        <a class="game-card" href="#/game/${encodeURIComponent(g.id)}">
          <div class="game-emoji">${esc(g.emoji)}</div>
          <div class="game-body">
            <div class="game-title">${esc(g.title)} ${g.custom ? '<span class="badge">내 게임</span>' : ''}</div>
            <div class="game-desc">${esc(g.description)}</div>
            <div class="game-meta">
              <span class="tag">${esc(TYPES[g.type].label)}</span>
              ${g.players ? `<span>👤 ${esc(g.players)}</span>` : ''}
              ${g.time ? `<span>⏱ ${esc(g.time)}</span>` : ''}
            </div>
          </div>
        </a>`).join('') + (homeFilter.type === 'custom' || homeFilter.type === 'all' ? `
        <a class="game-card new-card" href="#/new"><div class="game-emoji">＋</div><div class="game-body"><div class="game-title">새 게임 만들기</div><div class="game-desc">역할·단어·뽑기 목록을 직접 입력해 나만의 게임을 만들어요.</div></div></a>` : '')
        : `<div class="empty">조건에 맞는 게임이 없어요.</div>`;
    };
    draw();

    document.getElementById('q').addEventListener('input', (e) => { homeFilter.q = e.target.value; draw(); });
    document.getElementById('chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-type]');
      if (!b) return;
      homeFilter.type = b.dataset.type;
      document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === b));
      draw();
    });
    document.getElementById('exportAll').addEventListener('click', () => {
      const list = store.list();
      if (!list.length) return toast('내보낼 게임이 없어요. 먼저 게임을 만들어 보세요.');
      download('offline-games-backup.json', { version: 1, games: list.map(exportable) });
    });
  }

  /* ---------- 상세 ---------- */
  function renderDetail(id) {
    const g = findGame(id);
    if (!g) return renderNotFound();
    const c = g.config;
    let preview = '';
    if (g.type === 'role') {
      preview = `<h3>역할</h3><ul class="list">${c.roles.map((r) => `<li><b>${esc(r.name)}</b> · ${r.count ? r.count + '명' : '나머지 전원'}${r.seesWord ? ' · 제시어 확인' : ''}<br><small>${esc(r.info)}</small></li>`).join('')}</ul>
        ${c.words.length ? `<p class="muted">제시어 ${c.words.length}개 등록됨</p>` : ''}`;
    } else if (g.type === 'cards') {
      preview = `<p class="muted">단어 ${c.words.length}개 · 제한 시간 ${fmtTime(c.seconds)}${c.chosung ? ' · 초성 모드' : ''}</p>`;
    } else if (g.type === 'draw') {
      preview = `<p class="muted">항목 ${c.items.length}개 · ${c.unique ? '중복 없이 뽑기' : '중복 허용'}</p>`;
    }

    app.innerHTML = `
      <a href="#/" class="back">← 목록</a>
      <article class="card detail">
        <div class="detail-head">
          <div class="game-emoji big">${esc(g.emoji)}</div>
          <div>
            <h1>${esc(g.title)}</h1>
            <div class="game-meta">
              <span class="tag">${esc(TYPES[g.type].label)}</span>
              ${g.players ? `<span>👤 ${esc(g.players)}</span>` : ''}
              ${g.time ? `<span>⏱ ${esc(g.time)}</span>` : ''}
            </div>
          </div>
        </div>
        <p>${esc(g.description)}</p>
        ${g.rules ? `<h3>규칙</h3><div class="rules">${esc(g.rules)}</div>` : ''}
        ${preview}
        <div class="row">
          <a class="btn btn-big" href="#/play/${encodeURIComponent(g.id)}">▶ 플레이</a>
        </div>
        <div class="row">
          ${g.custom
            ? `<a class="btn btn-ghost" href="#/edit/${encodeURIComponent(g.id)}">수정</a>`
            : `<button class="btn btn-ghost" id="copy">복사해서 수정</button>`}
          <button class="btn btn-ghost" id="share">공유 링크 복사</button>
          <button class="btn btn-ghost" id="export">파일로 내보내기</button>
          ${g.custom ? `<button class="btn btn-danger" id="del">삭제</button>` : ''}
        </div>
      </article>`;

    const copyBtn = document.getElementById('copy');
    if (copyBtn) copyBtn.onclick = () => {
      const copy = normalizeGame({ ...exportable(g), title: g.title + ' (내 버전)' });
      store.save(copy);
      location.hash = `#/edit/${encodeURIComponent(copy.id)}`;
    };
    document.getElementById('share').onclick = async () => {
      const url = `${location.origin}${location.pathname}#/import?d=${encodeShare(exportable(g))}`;
      try {
        if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
          await navigator.share({ title: g.title, url });
        } else {
          await navigator.clipboard.writeText(url);
          toast('공유 링크를 복사했어요!');
        }
      } catch (e) {
        window.prompt('아래 링크를 복사하세요', url);
      }
    };
    document.getElementById('export').onclick = () => download(`${g.title}.json`, exportable(g));
    const del = document.getElementById('del');
    if (del) del.onclick = () => {
      if (!confirm(`'${g.title}' 게임을 삭제할까요?`)) return;
      store.remove(g.id);
      toast('삭제했어요.');
      location.hash = '#/';
    };
  }

  /* ---------- 플레이 ---------- */
  function renderPlay(id) {
    const g = findGame(id);
    if (!g) return renderNotFound();
    app.innerHTML = `
      <div class="play-head">
        <a href="#/game/${encodeURIComponent(g.id)}" class="back">← ${esc(g.title)}</a>
        <button class="btn btn-small btn-ghost" id="rulesBtn">규칙</button>
      </div>
      <div id="rulesBox" class="card rules" hidden>${esc(g.rules || g.description)}</div>
      <section id="stage" class="stage"></section>`;
    document.getElementById('rulesBtn').onclick = () => {
      const b = document.getElementById('rulesBox');
      b.hidden = !b.hidden;
    };
    const stage = document.getElementById('stage');
    ({ role: playRole, cards: playCards, draw: playDraw, teams: playTeams })[g.type](g, stage);
  }

  // 공용 카운트다운 타이머
  function startTimer(seconds, onTick, onEnd) {
    let left = seconds;
    let paused = false;
    onTick(left);
    const iv = setInterval(() => {
      if (paused) return;
      left -= 1;
      onTick(left);
      if (left <= 0) { clearInterval(iv); onEnd(); }
    }, 1000);
    const ctl = {
      stop: () => clearInterval(iv),
      toggle: () => { paused = !paused; return paused; },
      get left() { return left; }
    };
    cleanup = ctl.stop;
    return ctl;
  }

  /* 역할 배정 엔진 */
  function playRole(g, stage) {
    const { roles, words } = g.config;
    const fixed = roles.reduce((s, r) => s + r.count, 0);
    const hasFill = roles.some((r) => r.count === 0);
    const minPlayers = Math.max(fixed + (hasFill ? 1 : 0), hasFill ? 3 : 1);
    const saved = parseInt(sessionStorage.getItem('players:' + g.id), 10);

    stage.innerHTML = `
      <div class="card center">
        <h2>몇 명이 플레이하나요?</h2>
        <div class="stepper">
          <button class="btn btn-round" data-d="-1">−</button>
          <input type="number" id="n" min="${minPlayers}" max="50" value="${Math.max(minPlayers, saved || minPlayers + 2)}">
          <button class="btn btn-round" data-d="1">＋</button>
        </div>
        <p class="muted">최소 ${minPlayers}명${words.length ? ` · 제시어 ${words.length}개 중 무작위` : ''}</p>
        <button class="btn btn-big" id="go">역할 나눠주기</button>
      </div>`;
    const n = document.getElementById('n');
    stage.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => {
      n.value = Math.max(minPlayers, Math.min(50, (parseInt(n.value, 10) || minPlayers) + parseInt(b.dataset.d, 10)));
    });
    document.getElementById('go').onclick = () => {
      const count = parseInt(n.value, 10);
      if (!(count >= minPlayers)) return toast(`최소 ${minPlayers}명이 필요해요.`);
      if (!hasFill && count !== fixed) return toast(`이 게임은 정확히 ${fixed}명이 필요해요.`);
      sessionStorage.setItem('players:' + g.id, count);
      const deck = [];
      roles.forEach((r) => { for (let i = 0; i < r.count; i++) deck.push(r); });
      const fill = roles.find((r) => r.count === 0);
      while (deck.length < count) deck.push(fill);
      let word = null;
      let category = null;
      if (words.length) {
        const w = pick(words);
        const idx = w.indexOf(':');
        if (idx > 0) { category = w.slice(0, idx).trim(); word = w.slice(idx + 1).trim(); } else word = w;
      }
      revealLoop(g, stage, shuffle(deck), word, category);
    };
  }

  function revealLoop(g, stage, deck, word, category) {
    let i = 0;
    const next = () => {
      if (i >= deck.length) return roleDone(g, stage, deck, word, category);
      stage.innerHTML = `
        <div class="card center pass">
          <div class="progress-dots">${deck.map((_, k) => `<span class="${k < i ? 'done' : k === i ? 'now' : ''}"></span>`).join('')}</div>
          <h2>${i + 1}번 플레이어</h2>
          <p>휴대폰을 받고, 다른 사람이 보지 않게 확인하세요.</p>
          <button class="btn btn-big" id="see">내 역할 보기</button>
        </div>`;
      document.getElementById('see').onclick = () => {
        const r = deck[i];
        stage.innerHTML = `
          <div class="card center secret">
            <p class="muted">${i + 1}번 플레이어의 역할</p>
            <div class="role-name">${esc(r.name)}</div>
            ${category ? `<p class="category">카테고리: <b>${esc(category)}</b></p>` : ''}
            ${word && r.seesWord ? `<div class="secret-word">${esc(word)}</div>` : ''}
            <p>${esc(r.info)}</p>
            <button class="btn btn-big" id="ok">확인 완료 · 화면 가리기</button>
          </div>`;
        document.getElementById('ok').onclick = () => { i += 1; next(); };
      };
    };
    next();
  }

  function roleDone(g, stage, deck, word, category) {
    const secs = g.config.discussionSeconds || 0;
    stage.innerHTML = `
      <div class="card center">
        <h2>모두 확인했어요! 🎉</h2>
        <p>이제 게임을 시작하세요.</p>
        ${secs ? `
          <div class="timer" id="timer">${fmtTime(secs)}</div>
          <div class="row center-row">
            <button class="btn" id="tStart">토론 타이머 시작</button>
            <button class="btn btn-ghost" id="tPause" hidden>일시정지</button>
          </div>` : ''}
        <div class="row center-row">
          <button class="btn btn-ghost" id="reveal">결과 공개</button>
          <button class="btn btn-ghost" id="again">다시 하기</button>
        </div>
        <div id="result"></div>
      </div>`;
    if (secs) {
      let t = null;
      const el = document.getElementById('timer');
      const pauseBtn = document.getElementById('tPause');
      document.getElementById('tStart').onclick = (e) => {
        if (t) t.stop();
        e.target.textContent = '다시 시작';
        pauseBtn.hidden = false;
        pauseBtn.textContent = '일시정지';
        el.classList.remove('ended');
        t = startTimer(secs, (left) => { el.textContent = fmtTime(left); el.classList.toggle('warn', left <= 10); },
          () => { el.classList.add('ended'); el.textContent = '시간 종료!'; beep(); });
      };
      pauseBtn.onclick = () => { if (t) pauseBtn.textContent = t.toggle() ? '계속' : '일시정지'; };
    }
    document.getElementById('reveal').onclick = () => {
      if (!confirm('모든 플레이어의 역할을 공개할까요?')) return;
      document.getElementById('result').innerHTML = `
        ${word ? `<p class="secret-word small">제시어: ${esc(word)}${category ? ` (${esc(category)})` : ''}</p>` : ''}
        <ol class="list reveal-list">${deck.map((r) => `<li><b>${esc(r.name)}</b></li>`).join('')}</ol>`;
    };
    document.getElementById('again').onclick = () => playRole(g, stage);
  }

  /* 단어 카드 엔진 */
  function playCards(g, stage) {
    const { words, chosung } = g.config;
    let deck = shuffle(words);
    let pos = 0;
    const rounds = [];

    const setup = () => {
      if (cleanup) { cleanup(); cleanup = null; }
      stage.innerHTML = `
        <div class="card center">
          <h2>${rounds.length ? `${rounds.length + 1}라운드 준비` : '준비되셨나요?'}</h2>
          <label class="inline">제한 시간(초) <input type="number" id="sec" min="5" max="3600" value="${g.config.seconds}"></label>
          <p class="muted">남은 카드 ${deck.length - pos}장</p>
          <button class="btn btn-big" id="start">시작!</button>
          ${rounds.length ? `<h3>점수판</h3><ol class="list">${rounds.map((r, k) => `<li>${k + 1}라운드: <b>${r.correct.length}점</b> <small>(패스 ${r.passed.length})</small></li>`).join('')}</ol>` : ''}
        </div>`;
      document.getElementById('start').onclick = () => {
        const sec = Math.max(5, parseInt(document.getElementById('sec').value, 10) || g.config.seconds);
        if (pos >= deck.length) { deck = shuffle(words); pos = 0; toast('카드를 모두 사용해서 다시 섞었어요.'); }
        countdown(() => run(sec));
      };
    };

    const countdown = (done) => {
      let n = 3;
      stage.innerHTML = `<div class="card center"><div class="countdown" id="cd">3</div></div>`;
      const iv = setInterval(() => {
        n -= 1;
        if (n <= 0) { clearInterval(iv); done(); return; }
        document.getElementById('cd').textContent = n;
      }, 800);
      cleanup = () => clearInterval(iv);
    };

    const run = (sec) => {
      const round = { correct: [], passed: [] };
      rounds.push(round);
      stage.innerHTML = `
        <div class="card center cards-play">
          <div class="cards-top"><span id="score">0점</span><span class="timer small" id="timer">${fmtTime(sec)}</span></div>
          <div class="bar"><div id="bar"></div></div>
          <div class="word-card" id="word"></div>
          ${chosung ? `<button class="btn btn-ghost" id="show">정답 보기</button><div class="answer" id="answer"></div>` : ''}
          <div class="row center-row big-buttons">
            <button class="btn btn-pass" id="pass">패스</button>
            <button class="btn btn-ok" id="ok">정답 ✓</button>
          </div>
          <button class="btn btn-small btn-ghost" id="stop">라운드 종료</button>
        </div>`;
      const wordEl = document.getElementById('word');
      const show = () => {
        if (pos >= deck.length) return finish();
        const w = deck[pos];
        wordEl.textContent = chosung ? toChosung(w) : w;
        wordEl.classList.remove('pop'); void wordEl.offsetWidth; wordEl.classList.add('pop');
        if (chosung) document.getElementById('answer').textContent = '';
      };
      const finish = () => {
        t.stop();
        beep();
        stage.innerHTML = `
          <div class="card center">
            <h2>라운드 종료!</h2>
            <div class="timer">${round.correct.length}점</div>
            ${round.correct.length ? `<p>✓ ${round.correct.map(esc).join(', ')}</p>` : ''}
            ${round.passed.length ? `<p class="muted">패스: ${round.passed.map(esc).join(', ')}</p>` : ''}
            <button class="btn btn-big" id="next">다음 라운드</button>
          </div>`;
        document.getElementById('next').onclick = setup;
      };
      const t = startTimer(sec, (left) => {
        document.getElementById('timer').textContent = fmtTime(left);
        document.getElementById('bar').style.width = `${(left / sec) * 100}%`;
        document.getElementById('timer').classList.toggle('warn', left <= 10);
      }, finish);
      document.getElementById('ok').onclick = () => {
        round.correct.push(deck[pos]); pos += 1;
        document.getElementById('score').textContent = `${round.correct.length}점`;
        show();
      };
      document.getElementById('pass').onclick = () => { round.passed.push(deck[pos]); pos += 1; show(); };
      document.getElementById('stop').onclick = finish;
      if (chosung) document.getElementById('show').onclick = () => { document.getElementById('answer').textContent = deck[pos] || ''; };
      show();
    };
    setup();
  }

  /* 랜덤 뽑기 엔진 */
  function playDraw(g, stage) {
    const { items, unique } = g.config;
    let pool = shuffle(items);
    const history = [];
    stage.innerHTML = `
      <div class="card center">
        <div class="draw-result" id="res">?</div>
        <button class="btn btn-big" id="draw">뽑기</button>
        <p class="muted" id="left"></p>
        <button class="btn btn-small btn-ghost" id="reset">처음부터</button>
        <ol class="list history" id="hist" reversed></ol>
      </div>`;
    const res = document.getElementById('res');
    const btn = document.getElementById('draw');
    const update = () => {
      document.getElementById('left').textContent = unique ? `남은 항목 ${pool.length}/${items.length}` : `항목 ${items.length}개 (중복 허용)`;
      document.getElementById('hist').innerHTML = history.slice().reverse().map((h) => `<li>${esc(h)}</li>`).join('');
    };
    let rolling = null;
    btn.onclick = () => {
      if (rolling) return;
      if (unique && !pool.length) return toast('모두 뽑았어요! [처음부터]를 눌러 주세요.');
      btn.disabled = true;
      let k = 0;
      rolling = setInterval(() => {
        res.textContent = pick(items);
        res.classList.add('rolling');
        if (++k >= 12) {
          clearInterval(rolling); rolling = null;
          const v = unique ? pool.pop() : pick(items);
          res.textContent = v;
          res.classList.remove('rolling');
          res.classList.remove('pop'); void res.offsetWidth; res.classList.add('pop');
          history.push(v);
          btn.disabled = false;
          update();
        }
      }, 60);
    };
    cleanup = () => { if (rolling) clearInterval(rolling); };
    document.getElementById('reset').onclick = () => {
      pool = shuffle(items); history.length = 0; res.textContent = '?'; update();
    };
    update();
  }

  /* 팀 나누기 엔진 */
  function playTeams(g, stage) {
    const savedNames = localStorage.getItem('offline-hub.teamNames') || '';
    stage.innerHTML = `
      <div class="card">
        <label>참가자 (한 줄에 한 명, 또는 인원수 숫자만)
          <textarea id="names" rows="8" placeholder="김철수&#10;이영희&#10;박민수&#10;...">${esc(savedNames)}</textarea>
        </label>
        <div class="row">
          <label class="inline">팀 수 <input type="number" id="teams" min="2" max="20" value="${g.config.defaultTeams}"></label>
          <button class="btn btn-big" id="split">팀 나누기</button>
        </div>
        <div id="out" class="teams-grid"></div>
      </div>`;
    document.getElementById('split').onclick = () => {
      const raw = document.getElementById('names').value;
      localStorage.setItem('offline-hub.teamNames', raw);
      let names = lines(raw);
      if (names.length === 1 && /^\d+$/.test(names[0])) {
        names = Array.from({ length: Math.min(200, parseInt(names[0], 10)) }, (_, k) => `${k + 1}번`);
      }
      const k = Math.max(2, Math.min(20, parseInt(document.getElementById('teams').value, 10) || 2));
      if (names.length < k) return toast(`참가자가 팀 수(${k})보다 많아야 해요.`);
      const teams = Array.from({ length: k }, () => []);
      shuffle(names).forEach((n, i) => teams[i % k].push(n));
      document.getElementById('out').innerHTML = teams.map((t, i) => `
        <div class="team team-${i % 6}"><h3>${i + 1}팀 <small>(${t.length}명)</small></h3><ul>${t.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`).join('');
    };
  }

  /* ---------- 에디터 ---------- */
  function renderEditor(id, presetType) {
    let g;
    if (id) {
      g = store.list().find((x) => x.id === id);
      if (!g) return renderNotFound();
    } else {
      const type = TYPES[presetType] ? presetType : 'role';
      g = { id: null, title: '', emoji: '🎮', type, players: '', time: '', description: '', rules: '', config: defaultConfig(type) };
    }

    app.innerHTML = `
      <a href="${id ? `#/game/${encodeURIComponent(id)}` : '#/'}" class="back">← 돌아가기</a>
      <form class="card editor" id="form" novalidate>
        <h1>${id ? '게임 수정' : '새 게임 만들기'}</h1>
        <fieldset>
          <legend>게임 종류</legend>
          <div class="type-pick">
            ${Object.entries(TYPES).map(([k, v]) => `
              <label class="type-opt"><input type="radio" name="type" value="${k}" ${g.type === k ? 'checked' : ''}>
                <span><b>${v.label}</b><small>${v.hint}</small></span></label>`).join('')}
          </div>
        </fieldset>
        <div class="grid2">
          <label>이름 <input name="title" required maxlength="60" value="${esc(g.title)}" placeholder="예: 우리 반 라이어 게임"></label>
          <label>아이콘(이모지) <input name="emoji" maxlength="4" value="${esc(g.emoji)}"></label>
          <label>인원 <input name="players" maxlength="40" value="${esc(g.players)}" placeholder="예: 4~8명"></label>
          <label>소요 시간 <input name="time" maxlength="40" value="${esc(g.time)}" placeholder="예: 10분"></label>
        </div>
        <label>한 줄 소개 <input name="description" maxlength="300" value="${esc(g.description)}"></label>
        <label>규칙 설명 <textarea name="rules" rows="5" placeholder="진행 방법을 적어 주세요">${esc(g.rules)}</textarea></label>
        <div id="cfg"></div>
        <div class="row">
          <button class="btn btn-big" type="submit">저장</button>
          <a class="btn btn-ghost" href="${id ? `#/game/${encodeURIComponent(id)}` : '#/'}">취소</a>
        </div>
      </form>`;

    const form = document.getElementById('form');
    const cfgBox = document.getElementById('cfg');
    const configs = { [g.type]: g.config };

    const drawCfg = (type) => {
      const c = configs[type] || (configs[type] = defaultConfig(type));
      if (type === 'role') {
        cfgBox.innerHTML = `
          <h3>역할 설정</h3>
          <p class="muted">인원을 <b>0</b>으로 두면 "나머지 전원"이 그 역할을 받습니다. (최대 1개 권장)</p>
          <div id="roles"></div>
          <button type="button" class="btn btn-small btn-ghost" id="addRole">＋ 역할 추가</button>
          <label>제시어 목록 <small>(선택 · 한 줄에 하나 · "카테고리: 단어" 형식이면 카테고리는 모두에게 공개)</small>
            <textarea name="words" rows="6" placeholder="음식: 김치찌개&#10;동물: 기린">${esc(c.words.join('\n'))}</textarea></label>
          <label class="inline">토론 타이머(초, 0=없음) <input type="number" name="discussionSeconds" min="0" value="${c.discussionSeconds}"></label>`;
        const rolesEl = document.getElementById('roles');
        const addRow = (r) => {
          const row = document.createElement('div');
          row.className = 'role-row';
          row.innerHTML = `
            <input class="r-name" placeholder="역할 이름" maxlength="30" value="${esc(r.name)}">
            <input class="r-count" type="number" min="0" max="50" value="${r.count}" title="인원 (0=나머지 전원)">
            <label class="check"><input type="checkbox" class="r-word" ${r.seesWord ? 'checked' : ''}> 제시어 봄</label>
            <input class="r-info" placeholder="역할 설명" maxlength="300" value="${esc(r.info)}">
            <button type="button" class="btn btn-small btn-danger r-del" aria-label="삭제">✕</button>`;
          row.querySelector('.r-del').onclick = () => row.remove();
          rolesEl.appendChild(row);
        };
        c.roles.forEach(addRow);
        document.getElementById('addRole').onclick = () => addRow({ name: '', count: 1, seesWord: false, info: '' });
      } else if (type === 'cards') {
        cfgBox.innerHTML = `
          <h3>단어 카드 설정</h3>
          <label>단어 목록 <small>(한 줄에 하나)</small><textarea name="words" rows="8">${esc(c.words.join('\n'))}</textarea></label>
          <div class="row">
            <label class="inline">제한 시간(초) <input type="number" name="seconds" min="5" value="${c.seconds}"></label>
            <label class="check"><input type="checkbox" name="chosung" ${c.chosung ? 'checked' : ''}> 초성 모드</label>
          </div>`;
      } else if (type === 'draw') {
        cfgBox.innerHTML = `
          <h3>뽑기 설정</h3>
          <label>항목 목록 <small>(한 줄에 하나)</small><textarea name="items" rows="8">${esc(c.items.join('\n'))}</textarea></label>
          <label class="check"><input type="checkbox" name="unique" ${c.unique ? 'checked' : ''}> 한 번 뽑힌 항목은 다시 나오지 않기</label>`;
      } else {
        cfgBox.innerHTML = `
          <h3>팀 나누기 설정</h3>
          <label class="inline">기본 팀 수 <input type="number" name="defaultTeams" min="2" max="20" value="${c.defaultTeams}"></label>`;
      }
    };

    const readCfg = (type) => {
      const f = form.elements;
      if (type === 'role') {
        return {
          roles: Array.from(cfgBox.querySelectorAll('.role-row')).map((row) => ({
            name: row.querySelector('.r-name').value,
            count: row.querySelector('.r-count').value,
            seesWord: row.querySelector('.r-word').checked,
            info: row.querySelector('.r-info').value
          })),
          words: lines(f.words.value),
          discussionSeconds: f.discussionSeconds.value
        };
      }
      if (type === 'cards') return { words: lines(f.words.value), seconds: f.seconds.value, chosung: f.chosung.checked };
      if (type === 'draw') return { items: lines(f.items.value), unique: f.unique.checked };
      return { defaultTeams: f.defaultTeams.value };
    };

    let current = g.type;
    drawCfg(current);
    form.querySelectorAll('input[name=type]').forEach((r) => r.onchange = () => {
      try { configs[current] = normalizeGame({ title: 'x', type: current, config: readCfg(current) }).config; } catch (e) { /* 미완성 입력은 버림 */ }
      current = r.value;
      drawCfg(current);
    });

    form.onsubmit = (e) => {
      e.preventDefault();
      const f = form.elements;
      try {
        const ng = normalizeGame({
          title: f.title.value, emoji: f.emoji.value, type: current,
          players: f.players.value, time: f.time.value,
          description: f.description.value, rules: f.rules.value,
          config: readCfg(current)
        });
        if (ng.type === 'role') {
          const fills = ng.config.roles.filter((r) => r.count === 0).length;
          if (fills > 1) throw new Error('"나머지 전원"(인원 0) 역할은 하나만 둘 수 있어요.');
        }
        if (id) ng.id = id;
        store.save(ng);
        toast('저장했어요!');
        location.hash = `#/game/${encodeURIComponent(ng.id)}`;
      } catch (err) {
        toast(err.message);
      }
    };
  }

  function defaultConfig(type) {
    if (type === 'role') return { roles: [{ name: '술래', count: 1, seesWord: false, info: '' }, { name: '참가자', count: 0, seesWord: true, info: '' }], words: [], discussionSeconds: 120 };
    if (type === 'cards') return { words: [], seconds: 60, chosung: false };
    if (type === 'draw') return { items: [], unique: true };
    return { defaultTeams: 2 };
  }

  /* ---------- 불러오기 ---------- */
  function renderImport(shared) {
    app.innerHTML = `
      <a href="#/" class="back">← 목록</a>
      <div class="card">
        <h1>게임 불러오기</h1>
        <div id="sharedBox"></div>
        <h3>파일에서 불러오기</h3>
        <p class="muted">내보내기 한 .json 파일(게임 1개 또는 전체 백업)을 선택하세요.</p>
        <input type="file" id="file" accept=".json,application/json">
        <h3>JSON 붙여넣기</h3>
        <textarea id="json" rows="8" placeholder='{"title": "...", "type": "draw", "config": {"items": ["..."]}}'></textarea>
        <div class="row"><button class="btn" id="paste">불러오기</button></div>
        <details>
          <summary>JSON 형식 안내</summary>
          <pre class="code">${esc(JSON.stringify({
            title: '우리 반 벌칙 뽑기', emoji: '🎯', type: 'draw', players: '자유', time: '자유',
            description: '진 사람이 뽑아요', rules: '버튼을 눌러 벌칙을 뽑습니다.',
            config: { items: ['노래 한 소절', '애교'], unique: false }
          }, null, 2))}</pre>
          <p class="muted">type: role(역할 배정) · cards(단어 카드) · draw(랜덤 뽑기) · teams(팀 나누기)</p>
        </details>
      </div>`;

    const importData = (data) => {
      const raw = Array.isArray(data) ? data : Array.isArray(data?.games) ? data.games : [data];
      const ok = [];
      const errors = [];
      raw.forEach((r, i) => {
        try { ok.push(normalizeGame(r)); } catch (e) { errors.push(`${i + 1}번: ${e.message}`); }
      });
      ok.slice().reverse().forEach(store.save);
      if (errors.length) alert(`일부 게임을 불러오지 못했어요.\n${errors.join('\n')}`);
      if (ok.length) {
        toast(`${ok.length}개 게임을 불러왔어요!`);
        location.hash = ok.length === 1 ? `#/game/${encodeURIComponent(ok[0].id)}` : '#/';
      }
    };

    if (shared) {
      const box = document.getElementById('sharedBox');
      try {
        const data = decodeShare(shared);
        const g = normalizeGame(data);
        box.innerHTML = `
          <div class="shared">
            <div class="game-emoji">${esc(g.emoji)}</div>
            <div><b>${esc(g.title)}</b><br><small>${esc(TYPES[g.type].label)} · ${esc(g.description)}</small></div>
            <button class="btn" id="addShared">내 게임에 추가</button>
          </div>`;
        document.getElementById('addShared').onclick = () => importData(data);
      } catch (e) {
        box.innerHTML = `<p class="error">공유 링크가 손상되었어요: ${esc(e.message)}</p>`;
      }
    }

    document.getElementById('file').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try { importData(JSON.parse(reader.result)); } catch (err) { toast('JSON 파일을 읽을 수 없어요.'); }
      };
      reader.readAsText(file);
    };
    document.getElementById('paste').onclick = () => {
      try { importData(JSON.parse(document.getElementById('json').value)); } catch (err) { toast('JSON 형식이 올바르지 않아요.'); }
    };
  }

  window.addEventListener('hashchange', route);
  route();
})();
