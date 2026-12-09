// InnerROAD 화면 — 공통 (상태 · 엔진 요청 · 맥 앱 껍데기 부탁 · 화면 이동 · 알림)
// made by. Nevertheless_D
'use strict';
const IR = (window.IR = {});
const qs = new URLSearchParams(location.search);
IR.token = qs.get('t') || '';
IR.mode = location.hash.startsWith('#quick') ? 'quick' : location.hash.startsWith('#print') ? 'print' : 'main';

// ---------------------------------------------------------------- 상태
const S = (IR.S = {
  screen: 'home', p: {}, stack: [],
  D: { books: [], chapters: [], quotes: [], meds: [], topics: [], rev: 0 },
  settings: { appearance: 'system', fontSize: 3, today: 'month', hotkey: 'opt-cmd-i', ui: {} },
  ready: false, update: null, build: '',
});

// ---------------------------------------------------------------- 엔진 요청
IR.api = async function (path, body, opts = {}) {
  const r = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'x-token': IR.token, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (opts.raw) return r;
  let j = null;
  try { j = await r.json(); } catch (e) { /* 비어 있음 */ }
  if (!r.ok) throw new Error((j && j.error) || '엔진이 대답하지 않아요. 잠시 뒤 다시 해 보세요');
  return j;
};

IR.loadData = async function () {
  S.D = await IR.api('/api/data');
  for (const k of ['books', 'chapters', 'quotes', 'meds', 'topics']) S.D[k] = S.D[k] || [];
  IR.index();
};

// 저장 · 지우기 (지우면 6초 동안 '되돌리기')
IR.save = async function (kind, item) {
  const r = await IR.api('/api/save', { kind, item });
  const list = S.D[kind];
  const i = list.findIndex((x) => x.id === r.item.id);
  if (i >= 0) list[i] = r.item; else list.push(r.item);
  if (kind === 'quotes') for (const t of r.item.topics || []) if (!S.D.topics.includes(t)) S.D.topics.push(t);
  S.D.rev = r.rev;
  IR.index();
  return r.item;
};
IR.remove = async function (kind, id, what) {
  const r = await IR.api('/api/delete', { kind, id });
  await IR.loadData();
  IR.toast(what + ' 지웠어요', '되돌리기', async () => {
    await IR.api('/api/restore-items', r.removed);
    await IR.loadData();
    IR.render();
  });
};

// ---------------------------------------------------------------- 찾아보기 쉽게 묶기
IR.index = function () {
  const D = S.D, X = (IR.X = { book: {}, quotesOf: {}, medsOf: {}, chapsOf: {}, medsOfQuote: {}, quote: {} });
  for (const b of D.books) { X.book[b.id] = b; X.quotesOf[b.id] = []; X.medsOf[b.id] = []; X.chapsOf[b.id] = []; }
  for (const q of D.quotes) { X.quote[q.id] = q; (X.quotesOf[q.bookId] || []).push(q); }
  for (const m of D.meds) {
    (X.medsOf[m.bookId] || []).push(m);
    if (m.quoteId) (X.medsOfQuote[m.quoteId] = X.medsOfQuote[m.quoteId] || []).push(m);
  }
  for (const c of D.chapters) (X.chapsOf[c.bookId] || []).push(c);
  const byOrder = (a, b) => (a.order ?? a.created) - (b.order ?? b.created);
  for (const id in X.chapsOf) X.chapsOf[id].sort(byOrder);
  for (const id in X.quotesOf) X.quotesOf[id].sort((a, b) => a.created - b.created);
  for (const id in X.medsOf) X.medsOf[id].sort((a, b) => a.created - b.created);
};
IR.books = function () {
  // 서랍장 순서: 읽는 중 → 다 읽음(최근) → 읽을 책
  const rank = { reading: 0, done: 1, want: 2 };
  return S.D.books.slice().sort((a, b) => (rank[a.status] ?? 1) - (rank[b.status] ?? 1) || (b.updated || 0) - (a.updated || 0));
};
IR.statusName = { reading: '읽는 중', done: '다 읽음', want: '읽을 책' };
IR.bookState = function (b) {
  const s = IR.statusName[b.status] || '';
  if (b.status === 'reading' && b.pages) return s + ' · ' + (b.pageNow || 0) + ' / ' + b.pages + '쪽';
  return s;
};

// ---------------------------------------------------------------- 글자 다듬기
IR.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 성경 구절에 표시를 달아요 (누르면 성경 구절 화면으로)
IR.withRefs = function (text) {
  const refs = window.Bible ? Bible.parse(text || '') : [];
  if (!refs.length) return IR.esc(text);
  let out = '', at = 0;
  for (const r of refs) {
    out += IR.esc(text.slice(at, r.start)) + `<a href="#" class="ref" data-act="goverse" data-key="${IR.esc(r.key)}" title="${IR.esc(r.name)} 모아 보기">${IR.esc(r.text)}</a>`;
    at = r.end;
  }
  return out + IR.esc(text.slice(at));
};
const WD = ['일', '월', '화', '수', '목', '금', '토'];
IR.day = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
IR.dayW = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일`; };
IR.ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
IR.dots = (a, b) => [a, b].filter(Boolean).map((s) => s.split('-').map(Number).join('. ')).join(' ~ ');
IR.ymdText = (s) => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; };

// ---------------------------------------------------------------- 오늘 꺼내 볼 문장
// '한 달 전 오늘' 넣어 둔 문장이 있으면 그것, 없으면 날마다 바뀌는 무작위 (같은 날에는 같은 문장)
IR.todayPick = function (shift = 0) {
  const qs = S.D.quotes;
  if (!qs.length || S.settings.today === 'off') return null;
  const now = Date.now(), day = 864e5;
  let pool = [], how = '무작위';
  if (S.settings.today === 'month') {
    pool = qs.filter((q) => now - q.created >= 27 * day && now - q.created <= 34 * day);
    if (pool.length) how = '한 달 전 오늘';
  }
  if (!pool.length) pool = qs.slice().sort((a, b) => a.created - b.created);
  const seed = Math.floor(now / day);
  const q = pool[(seed * 7 + shift) % pool.length];
  if (shift && pool.length < 2) return null;
  return { q, how: shift ? '무작위' : how };
};

// ---------------------------------------------------------------- 맥 앱 껍데기에 부탁하기
// window.webkit.messageHandlers.innerroad (맥 앱 안에서만 있어요. 리눅스 시험에서는 window.__mockNative 를 써요)
IR.native = async function (type, payload = {}) {
  if (window.__mockNative) return window.__mockNative(type, payload);
  const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.innerroad;
  if (!h) throw new Error('이 기능은 맥 앱에서만 쓸 수 있어요');
  return h.postMessage(Object.assign({ type }, payload));
};
IR.hasNative = () => !!(window.__mockNative || (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.innerroad));
// 껍데기가 부르는 곳: window.IR.fromNative(name, data)
IR.nativeHandlers = {};
IR.fromNative = function (name, data) { const f = IR.nativeHandlers[name]; if (f) f(data || {}); };

// ---------------------------------------------------------------- 화면 이동 (⌫ = 뒤로)
IR.go = function (screen, p = {}, opts = {}) {
  if (IR.beforeLeave) { try { IR.beforeLeave(); } catch (e) { /* */ } IR.beforeLeave = null; }
  if (!opts.replace && !(S.screen === screen && JSON.stringify(S.p) === JSON.stringify(p))) S.stack.push({ screen: S.screen, p: S.p });
  if (S.stack.length > 40) S.stack.shift();
  S.screen = screen;
  S.p = p;
  IR.render();
  const v = document.querySelector('.view');
  if (v) v.scrollTop = 0;
  window.scrollTo(0, 0);
};
IR.back = function () {
  if (IR.beforeLeave) { try { IR.beforeLeave(); } catch (e) { /* */ } IR.beforeLeave = null; }
  const prev = S.stack.pop();
  if (!prev) { if (S.screen !== 'home') { S.screen = 'home'; S.p = {}; IR.render(); } return; }
  S.screen = prev.screen;
  S.p = prev.p;
  IR.render();
};

// ---------------------------------------------------------------- 알림 · 묻는 창
let toastTimer = 0;
IR.toast = function (msg, actLabel, act, ms = 6000) {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.innerHTML = `<span>${IR.esc(msg)}</span>` + (actLabel ? `<button>${IR.esc(actLabel)}</button>` : '');
  if (actLabel) t.querySelector('button').onclick = () => { t.remove(); act(); };
  document.body.appendChild(t);
  toastTimer = setTimeout(() => t.remove(), actLabel ? ms : 3200);
};
IR.ask = function (title, msg, okLabel = '확인', danger = false) {
  return new Promise((res) => {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<div class="box" role="alertdialog" aria-modal="true"><h2 class="serif" style="font-size:20px">${IR.esc(title)}</h2>
      <p class="muted">${IR.esc(msg)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-x="0">취소</button>
      <button class="btn pri" data-x="1" ${danger ? 'style="background:var(--danger);border-color:var(--danger)"' : ''}>${IR.esc(okLabel)}</button></div></div>`;
    const done = (v) => { m.remove(); document.removeEventListener('keydown', key, true); res(v); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } else if (e.key === 'Enter') { e.stopPropagation(); done(true); } };
    m.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (b) done(b.dataset.x === '1'); else if (e.target === m) done(false); });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(m);
    m.querySelector('[data-x="1"]').focus();
  });
};
IR.fail = (e) => IR.toast((e && e.message) || String(e));

// ---------------------------------------------------------------- 설정 · 모양
IR.applyLook = function () {
  const a = S.settings.appearance;
  if (a === 'light' || a === 'dark') document.documentElement.dataset.theme = a;
  else delete document.documentElement.dataset.theme;
  document.documentElement.style.setProperty('--fs', [0.88, 0.94, 1, 1.08, 1.18][(S.settings.fontSize || 3) - 1]);
};
IR.saveSettings = async function (patch) {
  S.settings = await IR.api('/api/settings', patch);
  IR.applyLook();
};
IR.ui = (k, d) => (S.settings.ui && k in S.settings.ui ? S.settings.ui[k] : d);
IR.setUI = (k, v) => { S.settings.ui[k] = v; IR.api('/api/settings', { ui: { [k]: v } }).catch(() => {}); };

// 화면 문제를 엔진 기록으로 보내요 (진단 정보 보기에 나와요)
const clientErrs = [];
window.addEventListener('error', (e) => { clientErrs.push(`${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`); });
window.addEventListener('unhandledrejection', (e) => { clientErrs.push('promise: ' + ((e.reason && e.reason.message) || e.reason)); });
setInterval(() => { if (clientErrs.length) IR.api('/api/clientlog', { items: clientErrs.splice(0) }).catch(() => {}); }, 4000);
