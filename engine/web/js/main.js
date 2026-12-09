// InnerROAD 화면 — 단추 · 단축키 · 시작 · 빠르게 적기 창 · 인쇄 화면
'use strict';
const $ = (s, r = document) => r.querySelector(s);

// ---------------------------------------------------------------- 적어 넣기 (쓰는 중인 내용 · 저절로 저장)
IR.startWrite = function (p = {}) {
  const books = IR.books();
  let bookId = p.bookId || IR.ui('lastBook', '');
  if (!IR.X.book[bookId]) bookId = (books.find((b) => b.status === 'reading') || books[0] || {}).id || '';
  const W = (IR.W = { mode: p.mode || 'q', bookId, qid: null, mid: null, cid: null, qtext: '', mtext: '', where: '', topics: [], ctitle: '', cbody: '', line: null, created: 0, savedMsg: '', dirty: false });
  if (p.quoteId && IR.X.quote[p.quoteId]) {
    const q = IR.X.quote[p.quoteId];
    Object.assign(W, { bookId: q.bookId, qid: q.id, qtext: q.text, where: q.where || '', topics: (q.topics || []).slice(), created: q.created });
    if (!p.newMed) { const m = (IR.X.medsOfQuote[q.id] || [])[0]; if (m) Object.assign(W, { mid: m.id, mtext: m.text }); }
  }
  if (p.medId) {
    const m = S.D.meds.find((x) => x.id === p.medId);
    if (m) {
      Object.assign(W, { bookId: m.bookId, mid: m.id, mtext: m.text, created: m.created });
      const q = m.quoteId && IR.X.quote[m.quoteId];
      if (q) Object.assign(W, { qid: q.id, qtext: q.text, where: q.where || '', topics: (q.topics || []).slice() });
    }
  }
  if (p.chapterId) {
    const c = S.D.chapters.find((x) => x.id === p.chapterId);
    if (c) Object.assign(W, { mode: 's', bookId: c.bookId, cid: c.id, ctitle: c.title || '', cbody: c.body || '', created: c.created });
  }
  if (p.text) Object.assign(W, { qtext: p.text, where: p.where || '' });
  IR.go('write', { k: Date.now() }, { replace: S.screen === 'write' });
};
let saveTimer = 0, saving = null;
function readWrite() {
  const W = IR.W;
  if (!W || S.screen !== 'write') return;
  const v = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
  if (W.mode === 'q') { W.qtext = v('wq') ?? W.qtext; W.mtext = v('wm') ?? W.mtext; W.where = v('wwhere') ?? W.where; }
  else { W.ctitle = v('wct') ?? W.ctitle; W.cbody = v('wcb') ?? W.cbody; const l = v('wline'); if (l !== null) W.line = l; }
  const b = v('wbook'); if (b) W.bookId = b;
}
IR.flushWrite = async function () {
  clearTimeout(saveTimer);
  readWrite();
  const W = IR.W;
  if (!W || !W.dirty || !W.bookId) return;
  if (saving) await saving;
  W.dirty = false;
  saving = (async () => {
    if (W.mode === 'q') {
      if (W.qtext.trim()) {
        const q = await IR.save('quotes', Object.assign({}, W.qid ? IR.X.quote[W.qid] : {}, { id: W.qid || undefined, bookId: W.bookId, text: W.qtext.trim(), where: W.where.trim(), topics: W.topics }));
        W.qid = q.id; W.created = W.created || q.created;
      }
      if (W.mtext.trim()) {
        const old = W.mid ? S.D.meds.find((x) => x.id === W.mid) : {};
        const m = await IR.save('meds', Object.assign({}, old, { id: W.mid || undefined, bookId: W.bookId, quoteId: W.qid || undefined, text: W.mtext.trim() }));
        W.mid = m.id; W.created = W.created || m.created;
      }
    } else {
      if (W.ctitle.trim() || W.cbody.trim()) {
        const old = W.cid ? S.D.chapters.find((x) => x.id === W.cid) : {};
        const order = old && old.order != null ? old.order : (IR.X.chapsOf[W.bookId] || []).length;
        const c = await IR.save('chapters', Object.assign({}, old, { id: W.cid || undefined, bookId: W.bookId, title: W.ctitle.trim(), body: W.cbody, order }));
        W.cid = c.id; W.created = W.created || c.created;
      }
      const b = IR.X.book[W.bookId];
      if (b && W.line !== null && (b.line || '') !== W.line.trim()) await IR.save('books', Object.assign({}, b, { line: W.line.trim() }));
    }
    IR.setUI('lastBook', W.bookId);
    const t = new Date();
    W.savedMsg = `저장했어요 · ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}`;
    const el = document.getElementById('saved'); if (el) el.textContent = W.savedMsg;
  })().catch((e) => { W.dirty = true; IR.fail(e); }).finally(() => { saving = null; });
  return saving;
};
function touchWrite() { if (!IR.W) return; IR.W.dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(IR.flushWrite, 1200); }

// ---------------------------------------------------------------- 사진에서 문장
IR.startOCR = function () {
  IR.O = { img: '', lines: [], sel: new Set(), text: null, bookId: (IR.W && IR.W.bookId) || IR.ui('lastBook', '') || (IR.books()[0] || {}).id, where: (IR.W && IR.W.where) || '', busy: false };
  IR.go('ocr');
};
IR.runOCR = async function (payload) {
  if (!IR.O) IR.O = { lines: [], sel: new Set(), bookId: (IR.books()[0] || {}).id };
  if (S.screen !== 'ocr') IR.go('ocr');
  Object.assign(IR.O, { busy: true, img: '', lines: [], sel: new Set(), text: null });
  IR.render();
  try {
    const r = await IR.native('ocr', payload);
    Object.assign(IR.O, { img: r.image, lines: r.lines || [], busy: false });
    // 처음에는 아무 줄도 고르지 않아요 — 사용자가 밑줄 그은 줄을 눌러 골라요
    IR.render();
    return r;
  } catch (e) {
    IR.O.busy = false; IR.render(); IR.fail(e);
  }
};

// ---------------------------------------------------------------- 단추
IR.C = { s: 0, z: 0, book: true, mark: true };
IR.Xp = { fmt: 'pdf', cover: true, info: true, sum: true, quo: true, bible: false };
const A = {
  nav: (el) => { const to = el.dataset.to; if (to === 'home') IR.go('home', { sel: S.p.sel }); else IR.go(to); },
  back: () => IR.back(),
  write: () => IR.startWrite(),
  newbook: () => IR.go('bookform'),
  drawer: (el, e) => {
    const id = el.dataset.id;
    if (e.detail >= 2 || S.p.sel === id) return IR.go('book', { id, tab: S.p.tab || 'quo' });
    S.p = Object.assign({}, S.p, { sel: id });
    IR.render();
  },
  ptab: (el) => { S.p = Object.assign({}, S.p, { tab: el.dataset.tab }); IR.render(); },
  btab: (el) => { S.p = Object.assign({}, S.p, { tab: el.dataset.tab }); IR.render(); },
  openbook: (el) => { const id = el.dataset.id || S.p.sel; if (S.screen === 'book') IR.go('open', { id }); else IR.go('book', { id, tab: S.p.tab || 'quo' }); },
  'openbook-list': (el) => IR.go('book', { id: el.dataset.id, tab: 'quo' }, { replace: true }),
  gobook: (el) => IR.go('book', { id: el.dataset.id, tab: el.dataset.tab || 'quo' }),
  goverse: (el) => IR.go('bible', { key: el.dataset.key }),
  'today-next': () => { S.p = Object.assign({}, S.p, { shift: (S.p.shift || 0) + 1 }); IR.render(); },
  'today-hide': () => { IR.setUI('todayHidden', IR.ymd()); IR.render(); },
  'today-write': (el) => IR.startWrite({ quoteId: el.dataset.id, newMed: true }),
  'write-q': (el) => IR.startWrite({ bookId: el.dataset.id }),
  'write-m': (el) => IR.startWrite({ bookId: el.dataset.id }),
  'write-sum': (el) => IR.startWrite({ bookId: el.dataset.id, mode: 's' }),
  'edit-q': (el) => IR.startWrite({ quoteId: el.dataset.id }),
  'edit-m': (el) => IR.startWrite({ medId: el.dataset.id }),
  'edit-ch': (el) => IR.startWrite({ chapterId: el.dataset.id }),
  'add-med': (el) => IR.startWrite({ quoteId: el.dataset.id, newMed: true }),
  editbook: (el) => IR.go('bookform', { id: el.dataset.id }),
  export: (el) => IR.go('export', { id: el.dataset.id }),
  card: (el) => IR.go('card', { id: el.dataset.id }),
  del: async (el) => {
    const k = el.dataset.kind, what = { quotes: '문장을', meds: '묵상을', chapters: '정리를' }[k];
    if (k === 'quotes' && (IR.X.medsOfQuote[el.dataset.id] || []).length && !(await IR.ask('문장을 지울까요?', '이 문장에 붙인 묵상은 지우지 않고 묵상 탭에 남겨 둬요.', '지우기', true))) return;
    try { await IR.remove(k, el.dataset.id, what); IR.render(); } catch (e) { IR.fail(e); }
  },
  delbook: async (el) => {
    const b = IR.X.book[el.dataset.id];
    const n = IR.X.quotesOf[b.id].length + IR.X.medsOf[b.id].length + IR.X.chapsOf[b.id].length;
    if (!(await IR.ask(`‘${b.title}’ 서랍을 지울까요?`, n ? `이 서랍에 든 정리 · 문장 · 묵상 ${n}개도 함께 지워져요. 지운 뒤 잠깐 동안은 되돌릴 수 있어요.` : '빈 서랍이에요.', '서랍 지우기', true))) return;
    try { await IR.remove('books', b.id, '서랍을'); S.stack = []; IR.go('home', {}, { replace: true }); } catch (e) { IR.fail(e); }
  },
  // 적어 넣기
  wmode: async (el) => { await IR.flushWrite(); IR.W.mode = el.dataset.mode; IR.W.created = 0; IR.render(); },
  wtopic: (el) => { const t = el.dataset.t, W = IR.W; W.topics = W.topics.includes(t) ? W.topics.filter((x) => x !== t) : W.topics.concat(t); readWrite(); touchWrite(); IR.render(); },
  wch: async (el) => {
    await IR.flushWrite();
    const c = S.D.chapters.find((x) => x.id === el.dataset.id);
    Object.assign(IR.W, c ? { cid: c.id, ctitle: c.title || '', cbody: c.body || '', created: c.created } : { cid: null, ctitle: '', cbody: '', created: 0 });
    IR.render();
  },
  wsave: async () => {
    readWrite();
    const W = IR.W;
    const empty = W.mode === 'q' ? !W.qtext.trim() && !W.mtext.trim() : !W.ctitle.trim() && !W.cbody.trim() && !(W.line || '').trim();
    if (empty) return IR.toast('적은 내용이 없어요');
    W.dirty = true;
    await IR.flushWrite();
    if (W.dirty) return;
    IR.toast(`‘${(IR.X.book[W.bookId] || {}).title}’ 서랍에 넣었어요`);
    IR.W = null;
    IR.go('book', { id: W.bookId, tab: W.mode === 's' ? 'sum' : W.qtext.trim() ? 'quo' : 'med' }, { replace: true });
  },
  ocr: () => { readWrite(); IR.startOCR(); },
  // 사진
  'ocr-pick': async () => {
    try { const r = await IR.native('pickFiles', { kind: 'image', multiple: false }); if (r && r.paths && r.paths[0]) IR.runOCR({ path: r.paths[0] }); } catch (e) { IR.fail(e); }
  },
  'ocr-line': (el) => { const i = +el.dataset.i, O = IR.O; if (O.sel.has(i)) O.sel.delete(i); else O.sel.add(i); O.text = null; IR.render(); },
  'ocr-use': () => {
    const O = IR.O, text = ($('#otext').value || '').trim();
    if (!text) return IR.toast('넣을 문장을 골라 주세요');
    IR.startWrite({ bookId: $('#obook').value, text, where: $('#owhere').value });
  },
  // 주제 · 성경 · 기록
  topic: (el) => IR.go('topics', { t: el.dataset.t }, { replace: true }),
  deltopic: async (el) => { await IR.api('/api/topics', { topics: S.D.topics.filter((t) => t !== el.dataset.t) }); await IR.loadData(); IR.go('topics', {}, { replace: true }); },
  verse: (el) => IR.go('bible', { key: el.dataset.key }, { replace: true }),
  logyear: (el) => IR.go('log', { year: +el.dataset.y }, { replace: true }),
  pagenow: async (el) => {
    const b = IR.X.book[el.dataset.id];
    const v = await IR.askNumber(`‘${b.title}’ 몇 쪽까지 읽었나요?`, b.pageNow || 0, b.pages || 0);
    if (v === null) return;
    const patch = { pageNow: v };
    if (b.pages && v >= b.pages && await IR.ask('다 읽었나요?', '읽기 상태를 ‘다 읽음’으로 바꾸고 오늘을 다 읽은 날로 적어요.', '다 읽음으로')) Object.assign(patch, { status: 'done', finished: IR.ymd() });
    await IR.save('books', Object.assign({}, b, patch)); IR.render();
  },
  // 카드
  cstyle: (el) => { IR.C.s = +el.dataset.i; IR.render(); },
  csize: (el) => { IR.C.z = +el.dataset.i; IR.render(); },
  cbook: () => { IR.C.book = !IR.C.book; IR.render(); },
  cmark: () => { IR.C.mark = !IR.C.mark; IR.render(); },
  csave: () => cardImage(false),
  ccopy: () => cardImage(true),
  // 내보내기
  xopt: (el) => { IR.Xp[el.dataset.k] = el.checked; IR.render(); },
  xfmt: (el) => { IR.Xp.fmt = el.value; IR.render(); },
  xpdf: () => printNote('printPDF'),
  xprint: () => printNote('print'),
  xmd: async () => {
    const b = IR.X.book[S.p.id];
    try { const r = await IR.native('saveFile', { name: `${b.title} 독서 노트.md`, text: IR.markdown(b, IR.Xp) }); if (r && r.path) IR.toast('마크다운으로 저장했어요'); } catch (e) { IR.fail(e); }
  },
  // 설정
  backup: async () => {
    try {
      const r = await IR.api('/api/backup', undefined, { raw: true });
      const text = await r.text(), name = decodeURIComponent(r.headers.get('X-File-Name') || '') || `InnerROAD-백업-${IR.ymd()}.json`;
      const s = await IR.native('saveFile', { name, text });
      if (s && s.path) IR.toast('백업 파일을 저장했어요');
    } catch (e) { IR.fail(e); }
  },
  restore: async () => {
    try {
      const r = await IR.native('pickFiles', { kind: 'json', multiple: false });
      if (!r || !r.paths || !r.paths[0]) return;
      if (!(await IR.ask('백업을 불러올까요?', '지금 기록이 모두 백업 파일의 내용으로 바뀌어요. 지금 기록은 따로 한 벌 보관해 둬요.', '불러오기', true))) return;
      const j = await IR.api('/api/import', { path: r.paths[0] });
      await IR.loadData(); IR.toast(j.message); IR.render();
    } catch (e) { IR.fail(e); }
  },
  'up-check': async () => { S.update = Object.assign({}, S.update, { status: 'checking' }); IR.render(); try { S.update = await IR.api('/api/update/check', {}); } catch (e) { IR.fail(e); } IR.render(); },
  'up-install': async () => { await IR.api('/api/update/install', {}); S.update.status = 'downloading'; IR.render(); },
  'up-restart': async () => { await IR.api('/api/update/restart', {}); },
  'up-rollback': async () => {
    if (!(await IR.ask('이전 버전으로 되돌릴까요?', `기록은 그대로 두고 앱만 ${(S.update || {}).backupVersion || '이전'} 버전으로 되돌려요.`, '되돌리기'))) return;
    try { await IR.api('/api/update/rollback', {}); await IR.api('/api/update/restart', {}); } catch (e) { IR.fail(e); }
  },
};
IR.acts = A;

IR.askNumber = function (title, value, max) {
  return new Promise((res) => {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<form class="box"><h2 class="serif" style="font-size:20px">${IR.esc(title)}</h2>
      <label class="field">읽은 쪽${max ? ` (전체 ${max}쪽)` : ''}<input type="number" min="0" ${max ? `max="${max}"` : ''} value="${value}" required></label>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>취소</button><button class="btn pri">저장</button></div></form>`;
    const done = (v) => { m.remove(); res(v); };
    m.querySelector('[data-x]').onclick = () => done(null);
    m.querySelector('form').onsubmit = (e) => { e.preventDefault(); done(Math.max(0, parseInt(m.querySelector('input').value, 10) || 0)); };
    m.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } });
    document.body.appendChild(m);
    m.querySelector('input').select();
  });
};

async function cardImage(copy) {
  const el = document.getElementById('qcard');
  const q = IR.X.quote[S.p.id], sz = IR.CARD_SIZES[IR.C.z];
  const r = el.getBoundingClientRect();
  try {
    const res = await IR.native('snapshot', { x: r.left, y: r.top, w: r.width, h: r.height, out: sz[4], copy, name: `문장카드 ${(IR.X.book[q.bookId] || {}).title || ''}.png`.replace(/\s+\.png$/, '.png'), path: IR.smokeOut || '' });
    if (copy) IR.toast('복사했어요. 붙여 넣을 곳에서 ⌘V 하세요');
    else if (res && res.path) IR.toast('이미지로 저장했어요');
    return res;
  } catch (e) { IR.fail(e); }
}
IR.printURL = (id, X) => `${location.origin}/?t=${IR.token}#print=${id}&o=${encodeURIComponent(JSON.stringify(X))}`;
async function printNote(kind, out) {
  const b = IR.X.book[S.p.id];
  try {
    const r = await IR.native(kind, { url: IR.printURL(b.id, IR.Xp), name: `${b.title} 독서 노트.pdf`, path: out || '' });
    if (kind === 'printPDF' && r && r.path) IR.toast('PDF로 저장했어요');
    return r;
  } catch (e) { IR.fail(e); }
}

// ---------------------------------------------------------------- 누르기 · 입력
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault();
  if (el.tagName === 'INPUT' && el.type === 'radio' && el.dataset.act !== 'xfmt') return;
  const f = A[el.dataset.act];
  if (f) f(el, e);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.set) {
    const k = el.dataset.set, v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    IR.saveSettings({ [k]: v }).then(() => { if (k === 'hotkey' && IR.hasNative()) IR.native('setHotkey', { hotkey: v }).catch(IR.fail); if (k === 'today') IR.render(); }).catch(IR.fail);
  }
  if (el.id === 'wbook' && IR.W) {
    IR.flushWrite().then(() => {
      IR.W.bookId = el.value;
      if (IR.W.mode === 's') Object.assign(IR.W, { cid: null, ctitle: '', cbody: '', line: null, created: 0 });
      else { IR.W.dirty = true; touchWrite(); }
      IR.render();
    });
  }
});
document.addEventListener('input', (e) => {
  const id = e.target.id;
  if (['wq', 'wm', 'wwhere', 'wct', 'wcb', 'wline'].includes(id)) touchWrite();
  if (id === 'otext' && IR.O) IR.O.text = e.target.value;
  if (id === 'q') {
    const v = e.target.value;
    clearTimeout(IR._qt);
    IR._qt = setTimeout(() => { if (v.trim()) IR.go('search', { q: v }, { replace: S.screen === 'search' }); else if (S.screen === 'search') IR.back(); }, 250);
  }
});
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'bookform') return;
  e.preventDefault();
  const f = new FormData(e.target), get = (k) => (f.get(k) || '').toString().trim();
  const old = S.p.id ? IR.X.book[S.p.id] : {};
  const b = Object.assign({}, old, { title: get('title'), author: get('author'), translator: get('translator'), publisher: get('publisher'), status: get('status') || 'reading', started: get('started'), finished: get('finished'), pages: +get('pages') || 0, pageNow: +get('pageNow') || 0 });
  if (b.status === 'done' && !b.finished) b.finished = IR.ymd();
  if (b.status !== 'done' && b.finished && b.status !== old.status) b.finished = '';
  try {
    const saved = await IR.save('books', b);
    IR.toast(S.p.id ? '책 정보를 고쳤어요' : `‘${saved.title}’ 서랍을 만들었어요`);
    if (S.p.id) IR.back(); else IR.go('home', { sel: saved.id }, { replace: true });
  } catch (err) { const el = document.getElementById('formerr'); if (el) el.textContent = err.message; }
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'wnewtopic' || e.target.id === 'newtopic') {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    const t = e.target.value.trim().slice(0, 20);
    if (!t) return;
    if (e.target.id === 'wnewtopic') { readWrite(); if (!IR.W.topics.includes(t)) IR.W.topics.push(t); if (!S.D.topics.includes(t)) S.D.topics.push(t); touchWrite(); IR.render(); $('#wnewtopic')?.focus(); }
    else IR.api('/api/topics', { topics: S.D.topics.concat(S.D.topics.includes(t) ? [] : [t]) }).then(IR.loadData).then(() => IR.go('topics', { t }, { replace: true })).catch(IR.fail);
  }
});

// ---------------------------------------------------------------- 단축키 (⌫ = 뒤로)
function typing(t) { return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); }
document.addEventListener('keydown', (e) => {
  if (IR.mode !== 'main' || document.querySelector('.modal')) return;
  const cmd = e.metaKey || e.ctrlKey;
  if (cmd && e.key === ',') { e.preventDefault(); IR.go('settings'); return; }
  if (cmd && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); IR.startWrite(); return; }
  if (cmd && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); $('#q')?.focus(); $('#q')?.select(); return; }
  if (cmd && e.key === 'Enter' && S.screen === 'write') { e.preventDefault(); A.wsave(); return; }
  if (cmd && e.key === '[') { e.preventDefault(); IR.back(); return; }
  if (S.screen === 'ocr' && cmd && (e.key === 'v' || e.key === 'V') && !typing(e.target)) { e.preventDefault(); IR.runOCR({ pasteboard: true }); return; }
  if (e.key === 'Escape' && e.target.id === 'q') { e.target.value = ''; if (S.screen === 'search') IR.back(); e.target.blur(); return; }
  if (typing(e.target) || e.isComposing || e.altKey) return;
  if (e.key === 'Backspace' && !cmd) { e.preventDefault(); IR.back(); return; }
  if (S.screen === 'open' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault();
    const n = IR.X.quotesOf[S.p.id].length, i = S.p.i ?? n - 1, j = i + (e.key === 'ArrowRight' ? 1 : -1);
    if (j >= 0 && j < n) { S.p = Object.assign({}, S.p, { i: j }); IR.render(); }
  }
});
A['open-prev'] = () => { const i = S.p.i ?? IR.X.quotesOf[S.p.id].length - 1; if (i > 0) { S.p = Object.assign({}, S.p, { i: i - 1 }); IR.render(); } };
A['open-next'] = () => { const n = IR.X.quotesOf[S.p.id].length, i = S.p.i ?? n - 1; if (i < n - 1) { S.p = Object.assign({}, S.p, { i: i + 1 }); IR.render(); } };

// ---------------------------------------------------------------- 맥 앱 껍데기가 알려 주는 것
IR.nativeHandlers.dragOver = (d) => document.body.classList.toggle('dragging', !!d.on);
IR.nativeHandlers.drop = (d) => {
  const img = (d.paths || []).find((p) => /\.(jpe?g|png|heic|heif|tiff?|gif|webp|bmp)$/i.test(p));
  if (!img) return IR.toast('사진 파일(JPG · PNG · HEIC)을 끌어다 놓아 주세요');
  if (S.screen !== 'ocr') { readWrite(); IR.startOCR(); }
  IR.runOCR({ path: img });
};
IR.nativeHandlers.menu = (d) => {
  if (d.action === 'settings') IR.go('settings');
  else if (d.action === 'write') IR.startWrite();
  else if (d.action === 'home') IR.go('home');
  else if (d.action === 'ocr') IR.startOCR();
  else if (d.action === 'find') $('#q')?.focus();
};
IR.nativeHandlers.refresh = () => IR.loadData().then(() => { if (S.screen !== 'write') IR.render(); });

// 창 맨 위(52px)에서 단추가 없는 빈 곳을 껍데기에 알려 줘요 → 껍데기가 그 자리에 '창 옮기기' 영역을 깔아요
let lastDrag = '';
IR.reportDrag = function () {
  if (!IR.hasNative() || IR.mode !== 'main') return;
  const top = document.getElementById('top');
  if (!top) return;
  const W = window.innerWidth, busy = [];
  for (const el of top.querySelectorAll('a, button, label, input')) { const r = el.getBoundingClientRect(); if (r.width) busy.push([r.left - 4, r.right + 4]); }
  busy.sort((a, b) => a[0] - b[0]);
  const free = [];
  let x = 0;
  for (const [a, b] of busy) { if (a > x + 8) free.push({ x: Math.round(x), w: Math.round(a - x) }); x = Math.max(x, b); }
  if (W > x + 8) free.push({ x: Math.round(x), w: Math.round(W - x) });
  const key = JSON.stringify(free);
  if (key === lastDrag) return;
  lastDrag = key;
  IR.native('dragRegions', { regions: free, height: 52 }).catch(() => {});
};
window.addEventListener('resize', () => { clearTimeout(IR._rz); IR._rz = setTimeout(IR.reportDrag, 120); });

// ---------------------------------------------------------------- 엔진 상태 살피기 (다른 창에서 넣은 기록 · 업데이트)
async function poll() {
  try {
    const r = await IR.api('/api/poll');
    S.build = r.build;
    const was = (S.update || {}).status;
    S.update = r.update;
    if (r.rev !== S.D.rev && S.screen !== 'write' && !document.querySelector('.modal')) { await IR.loadData(); IR.render(); }
    else if (S.screen === 'settings' && was !== r.update.status) IR.render();
  } catch (e) { /* 엔진이 잠깐 다시 켜지는 중 */ }
}

// ---------------------------------------------------------------- 빠르게 적기 창
const Q = { mode: 'q' };
function renderQuick() {
  document.body.className = 'quick';
  const app = document.getElementById('app');
  if (!S.D.books.length) { app.innerHTML = '<div class="quickbox"><p class="serif" style="font-size:18px">먼저 InnerROAD에서 책 서랍을 만들어 주세요.</p><p class="small muted">esc 로 닫기</p></div>'; return; }
  const bookId = IR.X.book[Q.bookId] ? Q.bookId : (IR.X.book[IR.ui('lastBook', '')] ? IR.ui('lastBook') : IR.books()[0].id);
  Q.bookId = bookId;
  app.innerHTML = `<div class="quickbox">
    <div class="row" style="justify-content:space-between"><div class="seg"><button class="${Q.mode === 'q' ? 'on' : ''}" data-q="q">문장</button><button class="${Q.mode === 'm' ? 'on' : ''}" data-q="m">묵상</button></div>
      <span class="small muted">InnerROAD 빠르게 적기 · ${IR.hotkeyName(S.settings.hotkey)}</span></div>
    <textarea id="qt" class="bare ${Q.mode === 'q' ? 'q-in' : 'm-in'}" style="flex:1" placeholder="${Q.mode === 'q' ? '밑줄 그은 문장을 붙여 넣거나 적어요' : '떠오르는 생각을 적어요'}" aria-label="${Q.mode === 'q' ? '문장' : '묵상'}">${IR.esc(Q.text || '')}</textarea>
    <div style="display:grid;grid-template-columns:minmax(0,1fr) 120px;gap:12px"><label class="field">책 서랍<select id="qb">${IR.books().map((b) => `<option value="${b.id}" ${b.id === bookId ? 'selected' : ''}>${IR.esc(b.title)}</option>`).join('')}</select></label>
      <label class="field">쪽 · 장<input id="qw" value="${IR.esc(Q.where || '')}" ${Q.mode === 'q' ? '' : 'disabled'}></label></div>
    <div class="row" style="justify-content:space-between"><span class="small muted">esc 로 닫기</span><button class="btn pri" id="qsave">서랍에 넣기 ⌘↩</button></div></div>`;
  setTimeout(() => $('#qt')?.focus(), 30);
}
async function quickSave() {
  Q.text = $('#qt').value; Q.where = $('#qw').value; Q.bookId = $('#qb').value;
  if (!Q.text.trim()) return IR.toast(Q.mode === 'q' ? '문장을 적어 주세요' : '묵상을 적어 주세요');
  try {
    if (Q.mode === 'q') await IR.save('quotes', { bookId: Q.bookId, text: Q.text.trim(), where: Q.where.trim(), topics: [] });
    else await IR.save('meds', { bookId: Q.bookId, text: Q.text.trim() });
    IR.setUI('lastBook', Q.bookId);
    Q.text = ''; Q.where = '';
    renderQuick();
    IR.native('closeQuick', { saved: true }).catch(() => {});
  } catch (e) { IR.fail(e); }
}
function bootQuick() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (b) { Q.text = $('#qt').value; Q.mode = b.dataset.q; renderQuick(); }
    if (e.target.id === 'qsave') quickSave();
  });
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); quickSave(); }
    if (e.key === 'Escape') { e.preventDefault(); IR.native('closeQuick', {}).catch(() => {}); }
  });
  IR.nativeHandlers.quickShown = async () => { await IR.loadData().catch(() => {}); renderQuick(); };
  renderQuick();
}

// ---------------------------------------------------------------- 인쇄 화면 (#print=<책>&o=<옵션>) — 껍데기가 숨은 창에서 열어 PDF 로 저장해요
function renderPrint() {
  document.body.className = 'print';
  const h = new URLSearchParams(location.hash.slice(1));
  const b = IR.X.book[h.get('print')];
  let X = IR.Xp;
  try { X = Object.assign({}, X, JSON.parse(h.get('o') || '{}')); } catch (e) { /* 기본값 */ }
  if (!b) { document.getElementById('app').innerHTML = '<p>책을 찾지 못했어요</p>'; return; }
  const s = IR.noteSections(b, X), E2 = IR.esc, out = [];
  if (X.cover) out.push(`<section class="pr-cover"><span style="font-size:9pt;letter-spacing:.15em;color:#6A5F55">독서 노트</span>
    <div><h1>${E2(b.title)}</h1><p style="font-size:13pt;margin-top:3mm">${E2(b.author || '')}</p>
    <p style="color:#6A5F55;margin-top:6mm">${E2([[b.started, b.finished].filter(Boolean).join(' ~ '), '문장 ' + IR.X.quotesOf[b.id].length, '묵상 ' + IR.X.medsOf[b.id].length].filter(Boolean).join(' · '))}</p></div>
    <span class="serif" style="font-size:9pt;color:#6A5F55">InnerROAD · 사색의 방</span></section>`);
  else out.push(`<h1 class="serif" style="font-size:22pt">${E2(b.title)}</h1><p class="pw">${E2(b.author || '')}</p>`);
  if (s.info.length) out.push('<h2>책 정보</h2>' + s.info.map(([k, v]) => `<p><span class="pw">${k}</span>&nbsp;&nbsp;${E2(v)}</p>`).join(''));
  if (X.sum && (s.sum.line || s.sum.chapters.length)) {
    out.push('<h2 style="color:#2F5F86">책 내용 정리</h2>');
    if (s.sum.line) out.push(`<p class="pq">${E2(s.sum.line)}</p>`);
    s.sum.chapters.forEach((c) => out.push(`<h3>${E2(c.title || '제목 없는 장')}</h3><p>${E2(c.body || '')}</p>`));
  }
  if (s.quo.length) {
    out.push('<h2 style="color:#855600">문장과 묵상</h2>');
    s.quo.forEach(({ q, meds }) => {
      if (q) out.push(`<p class="pq">${E2(q.text)}${q.where ? ` <span class="pw">— ${E2(q.where)}</span>` : ''}</p>`);
      meds.forEach((m) => out.push(`<p class="pm">${E2(m.text)} <span class="pw">· ${IR.day(m.created)}</span></p>`));
    });
  }
  if (s.bible.length) out.push('<h2>성경 구절 모음</h2>' + s.bible.map((r) => `<p>${E2(r.name)}</p>`).join(''));
  document.getElementById('app').innerHTML = `<div class="pr">${out.join('')}</div>`;
  document.fonts.ready.then(() => setTimeout(() => { window.__printReady = true; }, 150));
}

// ---------------------------------------------------------------- 시작
async function boot() {
  try {
    S.settings = await IR.api('/api/settings');
    IR.applyLook();
    await IR.loadData();
  } catch (e) {
    document.getElementById('app').innerHTML = `<div class="loading">${IR.esc(e.message)}</div>`;
    setTimeout(boot, 1500);
    return;
  }
  if (IR.mode === 'quick') return bootQuick();
  if (IR.mode === 'print') return renderPrint();
  S.ready = true;
  IR.render();
  poll();
  setInterval(poll, 2500);
  // 맥 빌드 서버 시험용: settings.ui.smoke 로 화면을 열거나 껍데기 기능을 실제로 불러 봐요
  const sm = IR.ui('smoke', null);
  if (sm) setTimeout(() => smoke(sm).catch((e) => IR.api('/api/smoke', { step: sm.screen, error: String(e && e.message || e) })), 600);
}
async function smoke(sm) {
  const rep = (x) => IR.api('/api/smoke', Object.assign({ step: sm.screen }, x));
  const book = IR.books()[0];
  if (sm.screen === 'ocr') { const r = await IR.runOCR({ path: sm.path }); if (r) { IR.O.sel = new Set(r.lines.map((_, i) => i)); IR.render(); } return rep({ lines: (r && r.lines || []).map((l) => l.text) }); }
  if (sm.screen === 'pdf') { IR.go('export', { id: book.id }); const r = await printNote('printPDF', sm.out); return rep({ path: r && r.path }); }
  if (sm.screen === 'card') { IR.go('card', { id: IR.X.quotesOf[book.id][0].id }); await new Promise((r) => setTimeout(r, 800)); IR.smokeOut = sm.out; const r = await cardImage(false); return rep({ path: r && r.path }); }
  if (sm.screen === 'quick') { await IR.native('openQuick', {}); return rep({ ok: true }); }
  if (sm.screen === 'book') IR.go('book', { id: book.id, tab: sm.tab || 'quo' });
  else if (sm.screen === 'open') IR.go('open', { id: book.id });
  else if (sm.screen === 'write') IR.startWrite({ bookId: book.id });
  else if (IR.screens[sm.screen]) IR.go(sm.screen, {});
  return rep({ shown: sm.screen });
}
boot();
