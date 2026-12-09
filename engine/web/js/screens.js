// InnerROAD 화면 그리기 — 확정 시안(2026-12-09) 그대로. 모든 단추는 data-act 로 main.js 가 받아요.
'use strict';
const E = IR.esc;
const icon = {
  search: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.6"/><path d="M10.6 10.6 14 14"/></svg>',
  plus: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M10 4v12M4 10h12"/></svg>',
};
const NAV = [['서랍장', 'home'], ['주제별로 보기', 'topics'], ['성경 구절', 'bible'], ['읽기 기록', 'log'], ['설정', 'settings']];
const NAV_OF = { home: 'home', book: 'home', open: 'home', card: 'home', export: 'home', bookform: 'home', topics: 'topics', bible: 'bible', log: 'log', settings: 'settings' };
const FOOT = '<footer class="foot">made by. Nevertheless_D</footer>';
const bookOptions = (sel) => IR.books().map((b) => `<option value="${b.id}" ${b.id === sel ? 'selected' : ''}>${E(b.title)}</option>`).join('');

// ---------------------------------------------------------------- 그리기
IR.render = function () {
  if (IR.mode !== 'main') return;
  const app = document.getElementById('app');
  if (!document.getElementById('top')) {
    app.innerHTML = `<header class="top ${IR.hasNative() ? '' : 'web'}" id="top">
      <span class="wordmark">InnerROAD</span>
      <nav class="nav" aria-label="메뉴">${NAV.map(([n, s]) => `<a href="#" data-act="nav" data-to="${s}">${n}</a>`).join('')}</nav>
      <label class="search">${icon.search}<input id="q" type="search" placeholder="책, 문장, 묵상에서 찾기" aria-label="찾기 (⌘F)"></label>
      <button class="btn sm pri" data-act="write" title="적어 넣기 (⌘N)">적어 넣기</button>
    </header><div class="view" id="view"></div>`;
  }
  for (const a of document.querySelectorAll('.nav a')) a.classList.toggle('on', NAV_OF[S.screen] === a.dataset.to);
  const view = document.getElementById('view');
  if (!S.ready) { view.innerHTML = '<div class="loading">서랍을 여는 중…</div>'; return; }
  const f = IR.screens[S.screen] || IR.screens.home;
  view.innerHTML = f(S.p) + FOOT;
  IR.after && IR.after();
  IR.after = null;
  IR.reportDrag && IR.reportDrag();
};
IR.screens = {};

// ---------------------------------------------------------------- 서랍장 (첫 화면)
IR.screens.home = function (p) {
  const books = IR.books();
  if (!books.length) return IR.screens.bookform({ first: true });
  const sel = IR.X.book[p.sel] ? p.sel : books[0].id;
  const tab = p.tab || 'quo';
  const t = IR.ui('todayHidden', '') === IR.ymd() ? null : IR.todayPick(p.shift || 0);
  const today = t ? `<div class="today">
      <div style="flex:1 1 360px;min-width:0">
        <p class="small" style="font-weight:600;color:var(--accent)">오늘 꺼내 볼 문장 · ${E(t.how)}</p>
        <p class="q">${E(t.q.text)}</p>
        <p class="small muted">${E((IR.X.book[t.q.bookId] || {}).title || '')} · ${IR.day(t.q.created)}에 넣어 둠</p>
      </div>
      <div class="row"><button class="btn sm ghost" data-act="today-next">다른 문장</button>
        <button class="btn sm soft" data-act="today-write" data-id="${t.q.id}">묵상 이어 쓰기</button>
        <button class="btn xs ghost" data-act="today-hide" aria-label="오늘은 그만 보기" title="오늘은 그만 보기">✕</button></div>
    </div>` : '';
  const drawers = books.map((b) => {
    const nq = IR.X.quotesOf[b.id].length, nm = IR.X.medsOf[b.id].length;
    return `<button class="drawer ${b.id === sel ? 'on' : ''}" data-act="drawer" data-id="${b.id}" aria-pressed="${b.id === sel}" title="두 번 누르면 서랍을 활짝 열어요">
      <span class="tabs" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="label"><b>${E(b.title)}</b><span>${E(b.author || ' ')}</span></span>
      <span class="handle" aria-hidden="true"></span>
      <span class="cnt">문장 ${nq} · 묵상 ${nm}</span></button>`;
  }).join('');
  return `<div class="wrap">
    <section class="col" style="flex:999 1 560px">
      <div class="row" style="align-items:baseline;gap:4px 16px"><h1 class="title">사색의 방</h1><span class="muted">책 한 권에 서랍 하나. 눌러서 열어 보세요.</span></div>
      ${today}
      <div class="cabinet">${drawers}<button class="drawer new" data-act="newbook">${icon.plus}새 책 서랍 만들기</button></div>
    </section>
    <aside class="col" style="flex:1 1 376px;gap:0">${IR.preview(IR.X.book[sel], tab)}</aside>
  </div>`;
};

IR.preview = function (b, tab) {
  const qs = IR.X.quotesOf[b.id], ms = IR.X.medsOf[b.id], cs = IR.X.chapsOf[b.id];
  const tabs = [['sum', '정리', cs.length], ['quo', '문장', qs.length], ['med', '묵상', ms.length]]
    .map(([k, n, c]) => `<button class="tab ${k} ${tab === k ? 'on' : ''}" data-act="ptab" data-tab="${k}" aria-pressed="${tab === k}">${n} ${c}</button>`).join('');
  let body = '';
  if (tab === 'sum') {
    body = (b.line ? `<p style="font-weight:600;font-size:17px">한 줄로 남긴다면</p><p class="quote">${E(b.line)}</p>` : '')
      + (cs.length ? cs.slice(0, 4).map((c) => `<p><b>${E(c.title || '제목 없는 장')}</b><br><span class="muted">${E((c.body || '').slice(0, 90))}${(c.body || '').length > 90 ? '…' : ''}</span></p>`).join('')
        : (b.line ? '' : `<p class="muted">아직 정리한 내용이 없어요.</p><button class="btn sm soft" data-act="write-sum" data-id="${b.id}" style="align-self:flex-start">책 내용 정리하기</button>`));
  } else if (tab === 'quo') {
    const q = qs[qs.length - 1];
    if (!q) body = `<p class="muted">아직 밑줄 그은 문장이 없어요.</p><button class="btn sm soft" data-act="write-q" data-id="${b.id}" style="align-self:flex-start">첫 문장 적기</button>`;
    else {
      const m = (IR.X.medsOfQuote[q.id] || [])[0];
      body = `<p class="quote" style="font-size:calc(22px * var(--fs))">${E(q.text)}</p><p class="small muted">${E([q.where, (q.topics || []).length ? '주제 서랍 ' + q.topics.map((x) => '‘' + x + '’').join(' ') : ''].filter(Boolean).join(' · '))}</p>`
        + (m ? `<div style="height:1px;background:var(--line)"></div><p class="small" style="color:var(--med);font-weight:600">이 문장에 붙인 묵상</p><p class="medtext">${IR.withRefs(m.text)}</p>` : '');
    }
  } else {
    const m = ms[ms.length - 1];
    if (!m) body = `<p class="muted">아직 적은 묵상이 없어요.</p><button class="btn sm soft" data-act="write-q" data-id="${b.id}" style="align-self:flex-start">묵상 적기</button>`;
    else {
      const q = m.quoteId && IR.X.quote[m.quoteId];
      body = `<p class="small muted">${IR.dayW(m.created)}</p><p class="medtext" style="font-size:calc(17px * var(--fs))">${IR.withRefs(m.text)}</p>`
        + (q ? `<p class="serif" style="padding:12px 16px;border-radius:var(--r2);background:var(--quo-soft)">${E(q.text)}</p>` : '');
    }
  }
  return `<div style="padding:0 8px 16px"><div class="serif" style="font-weight:700;font-size:28px;line-height:1.3;letter-spacing:-.02em">${E(b.title)}</div>
      <div class="muted">${E([b.author, IR.bookState(b)].filter(Boolean).join(' · '))}</div></div>
    <div class="tabsrow" style="padding:0 8px">${tabs}</div>
    <div class="sheet ${tab}" style="display:flex;flex-direction:column;gap:16px;overflow:auto">${body}
      <button class="link" data-act="openbook" data-id="${b.id}" style="margin-top:auto;align-self:flex-start">서랍 활짝 열기</button></div>`;
};

// ---------------------------------------------------------------- 새 책 서랍 · 책 정보 고치기
IR.screens.bookform = function (p) {
  const b = (p.id && IR.X.book[p.id]) || { status: 'reading' };
  const first = !!p.first;
  const radio = (v, n) => `<label><input type="radio" name="status" value="${v}" ${b.status === v ? 'checked' : ''}> ${n}</label>`;
  const form = `<form class="panel col" id="bookform" style="flex:1 1 376px;padding:32px;max-width:${first ? 'none' : '560px'}" autocomplete="off">
      <h1 class="title">${first ? '첫 서랍에 이름표를 붙여 볼까요?' : p.id ? '책 정보 고치기' : '새 책 서랍 만들기'}</h1>
      ${first ? '<p class="muted">지금 읽는 책 한 권이면 돼요.</p>' : ''}
      <label class="field">책 제목<input name="title" required value="${E(b.title || '')}" placeholder="예: 팡세"></label>
      <label class="field">지은이<input name="author" value="${E(b.author || '')}"></label>
      <div class="row" style="flex-wrap:nowrap;gap:12px"><label class="field grow">옮긴이<input name="translator" value="${E(b.translator || '')}"></label>
        <label class="field grow">펴낸 곳<input name="publisher" value="${E(b.publisher || '')}"></label></div>
      <fieldset class="row" style="margin:0;padding:0;border:0;gap:4px 16px"><legend class="small muted" style="padding:0 0 4px">읽기 상태</legend>
        ${radio('reading', '읽는 중')}${radio('done', '다 읽음')}${radio('want', '읽을 책')}</fieldset>
      <div class="row" style="flex-wrap:nowrap;gap:12px"><label class="field grow">읽기 시작한 날<input type="date" name="started" value="${E(b.started || (p.id ? '' : IR.ymd()))}"></label>
        <label class="field grow">다 읽은 날<input type="date" name="finished" value="${E(b.finished || '')}"></label></div>
      <div class="row" style="flex-wrap:nowrap;gap:12px"><label class="field grow">전체 쪽수<input type="number" min="0" name="pages" value="${b.pages || ''}"></label>
        <label class="field grow">읽은 쪽<input type="number" min="0" name="pageNow" value="${b.pageNow || ''}"></label></div>
      <p class="err" id="formerr" role="alert"></p>
      <div class="row" style="justify-content:flex-end">${first ? '' : '<button type="button" class="btn" data-act="back">취소 (⌫)</button>'}
        <button class="btn pri" type="submit">${p.id ? '저장' : '서랍 만들기'}</button></div>
    </form>`;
  if (!first) return `<div class="wrap" style="justify-content:center;align-items:flex-start">${form}</div>`;
  const empty = Array.from({ length: 9 }, (_, i) => `<div class="drawer" style="cursor:default"><span class="label" style="height:40px;${i ? 'background:transparent' : ''}"></span><span class="handle"></span></div>`).join('');
  return `<div class="wrap"><div class="cabinet" aria-hidden="true" style="flex:999 1 480px;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:1fr;min-height:420px">${empty}</div>${form}</div>`;
};

// ---------------------------------------------------------------- 책 서랍 (활짝 연 모습)
IR.screens.book = function (p) {
  const b = IR.X.book[p.id];
  if (!b) return '<div class="empty">이 서랍은 지워졌어요.</div>';
  const tab = p.tab || 'quo';
  const qs = IR.X.quotesOf[b.id], ms = IR.X.medsOf[b.id], cs = IR.X.chapsOf[b.id];
  const meta = [['읽기', IR.bookState(b)], ['읽은 때', [IR.ymdText(b.started), IR.ymdText(b.finished)].filter(Boolean).join(' ~ ')], ['옮긴이', b.translator], ['펴낸 곳', b.publisher]]
    .filter((x) => x[1]).map(([k, v]) => `<dt>${k}</dt><dd>${E(v)}</dd>`).join('');
  const tabs = [['sum', '정리', cs.length], ['quo', '문장', qs.length], ['med', '묵상', ms.length]]
    .map(([k, n, c]) => `<button class="tab ${k} ${tab === k ? 'on' : ''}" data-act="btab" data-tab="${k}" aria-pressed="${tab === k}">${n} ${c}</button>`).join('');
  let body = '';
  if (tab === 'sum') {
    body = `<div class="col" style="max-width:680px;gap:24px">
      ${b.line ? `<p class="quote">${E(b.line)}</p>` : ''}
      ${cs.map((c) => `<div class="entry" style="border:0;padding:0"><h2 style="font-size:15px;margin-bottom:4px">${E(c.title || '제목 없는 장')}</h2>
        <p class="medtext">${IR.withRefs(c.body || '')}</p>
        <div class="rowacts"><button data-act="edit-ch" data-id="${c.id}">고치기</button><button data-act="del" data-kind="chapters" data-id="${c.id}">지우기</button></div></div>`).join('')}
      ${!b.line && !cs.length ? '<p class="muted">아직 정리한 내용이 없어요. 장마다 짧게 정리해 두면 나중에 꺼내 보기 좋아요.</p>' : ''}
      <button class="btn sm soft" style="align-self:flex-start;background:var(--sum-soft);color:var(--sum)" data-act="write-sum" data-id="${b.id}">정리 더하기</button></div>`;
  } else if (tab === 'quo') {
    body = `<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 48px;font-size:13px;font-weight:600;padding-bottom:8px">
        <span style="color:var(--quo)">밑줄 그은 문장</span><span style="color:var(--med)">내 묵상</span></div>`
      + qs.map((q) => {
        const qm = IR.X.medsOfQuote[q.id] || [];
        return `<div class="pair"><div class="l ${qm.length ? 'linked' : ''}">
            <p class="quote" style="margin-bottom:8px;text-wrap:balance">${IR.withRefs(q.text)}</p>
            <p class="small muted">${E([q.where, (q.topics || []).length ? '주제 ' + q.topics.map((x) => '‘' + x + '’').join(' ') : ''].filter(Boolean).join(' · '))}</p>
            <div class="rowacts"><button data-act="edit-q" data-id="${q.id}">고치기</button><button data-act="card" data-id="${q.id}">카드로 만들기</button><button data-act="del" data-kind="quotes" data-id="${q.id}">지우기</button></div></div>
          <div>${qm.map((m) => `<div class="entry" style="border:0;padding:0 0 12px"><p class="medtext">${IR.withRefs(m.text)}</p><p class="small muted">${IR.dayW(m.created)}</p>
              <div class="rowacts"><button data-act="edit-m" data-id="${m.id}">고치기</button><button data-act="del" data-kind="meds" data-id="${m.id}">지우기</button></div></div>`).join('')}
            ${qm.length ? `<button class="link small" data-act="add-med" data-id="${q.id}" style="font-weight:400">묵상 하나 더 붙이기</button>` : `<button class="addmed" data-act="add-med" data-id="${q.id}">이 문장에 묵상 붙이기</button>`}</div></div>`;
      }).join('')
      + (qs.length ? '' : '<p class="muted" style="padding:24px 0">아직 밑줄 그은 문장이 없어요.</p>')
      + `<button class="btn sm soft" style="margin-top:16px;background:var(--quo-soft);color:var(--quo)" data-act="write-q" data-id="${b.id}">문장 더하기</button>`;
  } else {
    body = `<div class="col" style="max-width:680px;gap:0">` + ms.slice().reverse().map((m) => {
      const q = m.quoteId && IR.X.quote[m.quoteId];
      return `<div class="entry"><p class="small muted">${IR.dayW(m.created)}</p><p class="medtext" style="margin:4px 0 12px">${IR.withRefs(m.text)}</p>
        ${q ? `<p class="serif" style="padding:12px 16px;border-radius:var(--r2);background:var(--quo-soft)">${E(q.text)}</p>` : ''}
        <div class="rowacts"><button data-act="edit-m" data-id="${m.id}">고치기</button><button data-act="del" data-kind="meds" data-id="${m.id}">지우기</button></div></div>`;
    }).join('') + (ms.length ? '' : '<p class="muted" style="padding:24px 0">아직 적은 묵상이 없어요.</p>')
      + `<button class="btn sm soft" style="margin-top:16px;align-self:flex-start;background:var(--med-soft);color:var(--med)" data-act="write-m" data-id="${b.id}">묵상 더하기</button></div>`;
  }
  return `<div class="wrap">
    <aside class="col" style="flex:1 1 248px;align-self:flex-start">
      <button class="back" data-act="back">‹ 서랍장으로 (⌫)</button>
      <div class="booklabel"><div class="label"><b>${E(b.title)}</b><span>${E(b.author || '')}</span></div><span class="handle" aria-hidden="true"></span></div>
      <dl class="meta">${meta}</dl>
      <div class="row"><button class="btn sm" data-act="editbook" data-id="${b.id}">책 정보 고치기</button><button class="btn sm" data-act="export" data-id="${b.id}">내보내기</button></div>
      <button class="btn xs ghost danger" style="align-self:flex-start;border:0" data-act="delbook" data-id="${b.id}">서랍 지우기</button>
    </aside>
    <section class="col" style="flex:999 1 560px;gap:0">
      <div class="tabsrow">${tabs}<button class="link" style="margin-left:auto;align-self:center" data-act="openbook" data-id="${b.id}" ${qs.length ? '' : 'disabled'}>펼친 책으로 보기</button></div>
      <div class="sheet ${tab}" style="padding:32px">${body}</div>
    </section>
  </div>`;
};

// ---------------------------------------------------------------- 펼친 책
IR.screens.open = function (p) {
  const b = IR.X.book[p.id];
  const qs = b ? IR.X.quotesOf[b.id] : [];
  if (!b || !qs.length) return '<div class="empty">펼쳐 볼 문장이 없어요.</div>';
  const i = Math.max(0, Math.min(qs.length - 1, p.i ?? qs.length - 1));
  const q = qs[i], ms = IR.X.medsOfQuote[q.id] || [];
  return `<div class="wrap" style="flex-direction:column;flex-wrap:nowrap;gap:16px">
    <div class="row" style="gap:8px 16px"><button class="back" style="align-self:center" data-act="back">‹ ${E(b.title)} 서랍으로 (⌫)</button>
      <span class="serif" style="font-weight:700;font-size:20px">${E(b.title)}</span><span class="muted">${E(b.author || '')}</span>
      <div class="seg" style="margin-left:auto"><button data-act="openbook-list" data-id="${b.id}">목록</button><button class="on" aria-current="page">펼친 책</button></div></div>
    <div class="spread">
      <section><p class="small" style="font-weight:600;color:var(--quo)">밑줄 그은 문장</p>
        <p class="big">${E(q.text)}</p>
        <div class="row small muted" style="justify-content:space-between"><span>${E(q.where || '')}</span><span class="num">문장 ${qs.length}개 가운데 ${i + 1}번째</span></div></section>
      <section><p class="small" style="font-weight:600;color:var(--med)">${ms.length ? IR.day(ms[0].created) + '의 묵상' : '아직 묵상이 없어요'}</p>
        ${ms.map((m) => `<p class="medtext" style="font-size:calc(18px * var(--fs));line-height:1.85">${IR.withRefs(m.text)}</p>`).join('')}
        ${ms.length ? '' : `<button class="addmed" style="min-height:96px" data-act="add-med" data-id="${q.id}">이 문장에 묵상 붙이기</button>`}
        <div class="row" style="margin-top:auto;justify-content:space-between">
          <button class="btn sm" data-act="open-prev" ${i ? '' : 'disabled'}>‹ 이전 장 (←)</button>
          <button class="link small" data-act="card" data-id="${q.id}">카드로 만들기</button>
          <button class="btn sm" data-act="open-next" ${i < qs.length - 1 ? '' : 'disabled'}>다음 장 (→) ›</button></div></section>
    </div></div>`;
};

// ---------------------------------------------------------------- 적어 넣기
// 쓰는 동안 1.2초 쉬면 저절로 저장해요 (IR.W 가 지금 쓰는 내용)
IR.screens.write = function (p) {
  const W = IR.W;
  if (!S.D.books.length) return `<div class="wrap" style="justify-content:center"><div class="panel col" style="padding:32px;max-width:480px">
      <h1 class="title">먼저 책 서랍을 만들어 주세요</h1><p class="muted">문장과 묵상은 책 서랍 안에 들어가요.</p>
      <button class="btn pri" style="align-self:flex-start" data-act="newbook">새 책 서랍 만들기</button></div></div>`;
  const seg = `<div class="seg"><button class="${W.mode === 'q' ? 'on' : ''}" data-act="wmode" data-mode="q">문장과 묵상</button><button class="${W.mode === 's' ? 'on' : ''}" data-act="wmode" data-mode="s">책 내용 정리</button></div>`;
  const head = `<div class="row" style="justify-content:space-between;padding-bottom:16px"><div class="row" style="gap:16px"><button class="back" style="align-self:center" data-act="back">‹ 뒤로 (⌫)</button><h1 class="title">적어 넣기</h1></div>${seg}<span class="saved" id="saved">${E(W.savedMsg || '쓰는 동안 저절로 저장돼요')}</span></div>`;
  let box;
  if (W.mode === 'q') {
    const topics = S.D.topics.map((t) => `<button class="chip ${W.topics.includes(t) ? 'on' : ''}" data-act="wtopic" data-t="${E(t)}" aria-pressed="${W.topics.includes(t)}">${E(t)}</button>`).join('');
    box = `<div class="writebox">
      <section class="qside">
        <div class="row" style="justify-content:space-between"><label for="wq" style="font-weight:600;color:var(--quo)">문장</label><button class="link small" style="color:var(--quo)" data-act="ocr">사진에서 가져오기</button></div>
        <textarea id="wq" class="bare q-in" rows="5" placeholder="밑줄 그은 문장을 옮겨 적어요">${E(W.qtext)}</textarea>
        <div style="margin-top:auto;display:grid;grid-template-columns:minmax(0,1fr) 120px;gap:12px">
          <label class="field">책 서랍<select id="wbook">${bookOptions(W.bookId)}</select></label>
          <label class="field">쪽 · 장<input id="wwhere" value="${E(W.where)}" placeholder="예: 39쪽"></label></div>
        <div><div class="small muted" style="padding-bottom:4px">주제 서랍</div><div class="row">${topics}
          <input id="wnewtopic" class="input" style="width:120px;height:30px;margin:0" placeholder="+ 새 주제" aria-label="새 주제 서랍 이름"></div></div>
      </section>
      <section class="mside">
        <label for="wm" style="font-weight:600;color:var(--med)">묵상</label>
        <textarea id="wm" class="bare m-in" placeholder="${W.qtext ? '이 문장이 오늘 나에게 묻는 것은?' : '떠오르는 생각을 적어요. 성경 구절은 ‘롬 8:28’처럼 적으면 알아서 모여요'}">${E(W.mtext)}</textarea>
        <div class="row" style="justify-content:space-between"><span class="small muted">${IR.dayW(W.created || Date.now())}</span>
          <button class="btn pri" data-act="wsave">서랍에 넣기 ⌘↩</button></div>
      </section></div>`;
  } else {
    const cs = IR.X.chapsOf[W.bookId] || [];
    const book = IR.X.book[W.bookId] || {};
    box = `<div class="writebox">
      <section class="sside">
        <label class="field">책 서랍<select id="wbook">${bookOptions(W.bookId)}</select></label>
        <div><div class="small muted" style="padding-bottom:4px">차례</div><div class="chlist">
          ${cs.map((c) => `<button class="${c.id === W.chapterId ? 'on' : ''}" data-act="wch" data-id="${c.id}">${E(c.title || '제목 없는 장')}</button>`).join('')}
          ${!W.chapterId ? `<button class="on">${E(W.ctitle || '새 장')}</button>` : ''}
          <button style="color:var(--sum);font-weight:600" data-act="wch" data-id="">+ 장 더하기</button></div></div>
        <label class="field" style="margin-top:auto">이 책을 한 줄로 남긴다면<textarea id="wline" rows="3" class="serif" style="font-size:15px">${E(W.line ?? book.line ?? '')}</textarea></label>
      </section>
      <section class="mside" style="flex:2.4 1 440px">
        <input id="wct" class="bare" style="font-size:22px;font-weight:600" value="${E(W.ctitle)}" placeholder="장 제목 (예: 1부 · 사람의 비참함)" aria-label="장 제목">
        <textarea id="wcb" class="bare m-in" style="font-size:calc(16px * var(--fs))" placeholder="이 장에서 기억하고 싶은 내용을 정리해요">${E(W.cbody)}</textarea>
        <div class="row" style="justify-content:space-between"><span class="small muted">${IR.dayW(W.created || Date.now())}</span>
          <button class="btn pri" data-act="wsave">서랍에 넣기 ⌘↩</button></div>
      </section></div>`;
  }
  return `<div class="wrap" style="flex-direction:column;flex-wrap:nowrap;align-items:center"><div style="width:100%;max-width:1080px;flex:1;display:flex;flex-direction:column">${head}${box}</div></div>`;
};

// ---------------------------------------------------------------- 사진에서 문장 가져오기
IR.screens.ocr = function () {
  const O = IR.O;
  const photo = O.img
    ? `<div class="img"><img src="${O.img}" alt="고른 사진">${O.lines.map((l, i) => `<button class="ln ${O.sel.has(i) ? 'on' : ''}" data-act="ocr-line" data-i="${i}" aria-pressed="${O.sel.has(i)}" title="${E(l.text)}"
        style="left:${l.x * 100}%;top:${l.y * 100}%;width:${l.w * 100}%;height:${l.h * 100}%"></button>`).join('')}</div>`
    : `<div class="drop">${O.busy ? '<p>글자를 읽는 중…</p>' : `<p style="font-size:17px">책 쪽을 찍은 사진을 이 창에 끌어다 놓으세요</p>
        <button class="btn pri" data-act="ocr-pick">사진 고르기</button><p class="small">복사한 사진은 ⌘V 로 붙여 넣어도 돼요</p>`}</div>`;
  const text = O.text ?? O.lines.filter((_, i) => O.sel.has(i)).map((l) => l.text).join(' ');
  return `<div class="wrap" style="flex-direction:column;flex-wrap:nowrap">
    <div class="row" style="gap:4px 16px;align-items:baseline"><button class="back" data-act="back">‹ 적어 넣기로 (⌫)</button><h1 class="title">사진에서 문장 가져오기</h1>
      <span class="small muted" style="margin-left:auto">사진은 이 맥 안에서만 읽고, 밖으로 보내지 않아요</span></div>
    <div style="flex:1;display:flex;flex-wrap:wrap;gap:24px">
      <section class="photo">${photo}</section>
      <section class="card col" style="flex:1 1 400px;padding:32px">
        <h2 style="font-size:15px">고른 문장</h2>
        <textarea id="otext" class="bare serif" rows="4" style="background:var(--quo-soft);border-radius:var(--r2);padding:16px 20px;font-size:22px;line-height:1.55" placeholder="사진 속 줄을 눌러 골라 주세요">${E(text)}</textarea>
        <p class="small muted">${O.img ? (O.lines.length ? `사진 속 줄 ${O.lines.length}개를 찾았어요. 줄을 눌러 고르거나 빼세요. 넣은 뒤에도 글자를 고칠 수 있어요.` : '사진에서 글자를 찾지 못했어요. 더 밝고 반듯하게 찍은 사진으로 해 보세요.') : '손글씨나 흐린 사진은 틀리게 읽을 수 있어요.'}</p>
        <div style="display:grid;grid-template-columns:minmax(0,1fr) 120px;gap:12px">
          <label class="field">책 서랍<select id="obook">${bookOptions(O.bookId)}</select></label>
          <label class="field">쪽 · 장<input id="owhere" value="${E(O.where || '')}"></label></div>
        <div class="row" style="margin-top:auto;justify-content:flex-end"><button class="btn" data-act="ocr-pick">${O.img ? '다른 사진 고르기' : '사진 고르기'}</button>
          <button class="btn pri" data-act="ocr-use" ${S.D.books.length ? '' : 'disabled'}>문장으로 넣기</button></div>
      </section></div></div>`;
};

// ---------------------------------------------------------------- 주제별로 보기
IR.screens.topics = function (p) {
  const count = {};
  for (const q of S.D.quotes) for (const t of q.topics || []) count[t] = (count[t] || 0) + 1;
  const names = S.D.topics.filter((t) => count[t]).concat(S.D.topics.filter((t) => !count[t]));
  const cur = names.includes(p.t) ? p.t : names[0];
  const nav = names.map((t) => `<button class="drawer ${t === cur ? 'on' : ''}" data-act="topic" data-t="${E(t)}" aria-pressed="${t === cur}"><span class="lab">${E(t)}</span><span class="cnt">문장 ${count[t] || 0}</span></button>`).join('');
  const qs = cur ? S.D.quotes.filter((q) => (q.topics || []).includes(cur)) : [];
  const cards = qs.map((q) => {
    const b = IR.X.book[q.bookId] || {}, m = (IR.X.medsOfQuote[q.id] || [])[0];
    return `<article data-act="gobook" data-id="${q.bookId}" data-tab="quo" tabindex="0"><p class="quote" style="margin-bottom:8px">${E(q.text)}</p>
      <p class="small" style="color:var(--quo);font-weight:600">${E(b.title || '')}${b.author ? ', ' + E(b.author) : ''}</p>
      ${m ? `<p class="medtext" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">${IR.withRefs(m.text)}</p>` : ''}</article>`;
  }).join('');
  return `<div class="wrap">
    <nav class="topicnav" aria-label="주제 서랍">${nav || '<p style="color:var(--on-drawer);padding:12px">아직 주제 서랍이 없어요</p>'}
      <input id="newtopic" class="input" style="margin-top:8px;background:var(--drawer);border-color:var(--drawer-hi);color:var(--on-drawer)" placeholder="+ 주제 서랍 만들기" aria-label="새 주제 서랍 이름"></nav>
    <section class="col" style="flex:999 1 560px">
      <div class="row" style="align-items:baseline;gap:4px 16px"><h1 class="title">${E(cur || '주제별로 보기')}</h1><span class="muted">여러 책에서 같은 생각끼리 모았어요</span>
        ${cur && !count[cur] ? `<button class="btn xs ghost danger" style="margin-left:auto" data-act="deltopic" data-t="${E(cur)}">빈 주제 서랍 지우기</button>` : ''}</div>
      ${cards ? `<div class="masonry">${cards}</div>` : `<p class="muted">${cur ? '이 주제 서랍은 비어 있어요. 문장을 적을 때 주제 서랍을 골라 넣어 보세요.' : '문장을 적을 때 ‘고독’, ‘쉼’ 같은 주제 서랍을 골라 두면 여러 책의 문장이 여기에 모여요.'}</p>`}
    </section></div>`;
};

// ---------------------------------------------------------------- 성경 구절
IR.verseGroups = function () {
  const G = {};
  const add = (kind, it, text) => {
    for (const r of Bible.parse(text || '')) {
      const g = (G[r.key] = G[r.key] || { key: r.key, ref: r, items: [] });
      if (!g.items.some((x) => x.it.id === it.id)) g.items.push({ kind, it, text });
    }
  };
  for (const m of S.D.meds) add('med', m, m.text);
  for (const q of S.D.quotes) add('quote', q, q.text);
  for (const c of S.D.chapters) add('chap', c, c.body);
  return Object.values(G).sort((a, b) => a.ref.order - b.ref.order);
};
IR.screens.bible = function (p) {
  const G = IR.verseGroups();
  if (!G.length) return `<div class="wrap"><div class="col" style="max-width:640px"><h1 class="title">성경 구절</h1>
    <p class="muted">아직 성경 구절을 적은 묵상이 없어요. 묵상에 ‘롬 8:28’, ‘시편 23편’, ‘로마서 8장 28절’처럼 적으면 구절별로 여기에 모여요.</p></div></div>`;
  const cur = G.find((g) => g.key === p.key) || G.reduce((a, g) => (g.items.length > a.items.length ? g : a), G[0]);
  const list = G.map((g) => `<button class="listbtn ${g === cur ? 'on' : ''}" data-act="verse" data-key="${E(g.key)}" aria-pressed="${g === cur}"><span>${E(g.key)}</span><span class="muted num">${g.items.length}</span></button>`).join('');
  const kindName = { med: '묵상', quote: '문장', chap: '정리' };
  const items = cur.items.slice().sort((a, b) => b.it.created - a.it.created).map(({ kind, it, text }) => {
    const r = Bible.parse(text).find((x) => x.key === cur.key) || { start: 0, end: 0 };
    const b = IR.X.book[it.bookId] || {};
    return `<article class="entry" data-act="gobook" data-id="${it.bookId}" data-tab="${kind === 'chap' ? 'sum' : kind === 'quote' ? 'quo' : 'med'}" style="cursor:pointer">
      <p style="font-size:16px;line-height:1.8;${kind === 'quote' ? 'font-family:var(--serif)' : ''}">${E(text.slice(0, r.start))}<mark class="ref">${E(text.slice(r.start, r.end))}</mark>${E(text.slice(r.end))}</p>
      <p class="small muted">${kindName[kind]} · ${E(b.title || '')} · ${IR.day(it.created)}</p></article>`;
  }).join('');
  return `<div class="wrap">
    <aside class="col" style="flex:1 1 248px;gap:4px;align-self:flex-start"><h1 class="title">성경 구절</h1><p class="muted" style="margin-bottom:12px">묵상에 적은 구절을 알아서 모아요.</p>${list}</aside>
    <section class="panel col" style="flex:999 1 560px;padding:32px;gap:0">
      <div class="row" style="justify-content:space-between;gap:12px"><h2 class="serif" style="font-size:26px;font-weight:700">${E(cur.ref.name)}</h2>
        <a class="btn pri" href="${E(cur.ref.url)}" target="_blank" rel="noopener">홀리바이블에서 ${E(cur.ref.chapter)} 읽기 ↗</a></div>
      <p class="small muted" style="margin:4px 0 24px">성경 본문은 저작권 때문에 앱에 넣지 않았어요. 단추를 누르면 홀리바이블(biblenote.kr)에서 그 장을 열어요.</p>
      <h3 style="font-size:15px;margin-bottom:8px">이 구절을 적은 기록 ${cur.items.length}</h3>${items}</section></div>`;
};

// ---------------------------------------------------------------- 읽기 기록
IR.screens.log = function (p) {
  const now = new Date(), thisYear = now.getFullYear();
  const yearsOf = (b) => { const ys = []; const a = b.started ? +b.started.slice(0, 4) : 0; const z = b.finished ? +b.finished.slice(0, 4) : (b.status === 'reading' ? thisYear : a); for (let y = a; a && y <= z; y++) ys.push(y); return ys; };
  const years = [...new Set([thisYear, ...S.D.books.flatMap(yearsOf)])].sort();
  const year = years.includes(p.year) ? p.year : thisYear;
  const Y0 = new Date(year, 0, 1).getTime(), Y1 = new Date(year + 1, 0, 1).getTime(), span = Y1 - Y0;
  const pos = (ms) => Math.max(0, Math.min(100, (ms - Y0) / span * 100));
  const rows = S.D.books.filter((b) => yearsOf(b).includes(year)).sort((a, b) => (a.started || '').localeCompare(b.started || ''));
  const done = rows.filter((b) => b.status === 'done' && b.finished && +b.finished.slice(0, 4) === year).length;
  const reading = S.D.books.filter((b) => b.status === 'reading');
  const bars = rows.map((b) => {
    const a = new Date(b.started + 'T00:00').getTime();
    const z = b.finished ? new Date(b.finished + 'T23:59').getTime() : Math.min(Date.now(), Y1);
    const tip = `${IR.ymdText(b.started)}부터 ` + (b.finished ? IR.ymdText(b.finished) + '까지' : '읽는 중');
    return `<div class="r"><button class="link serif" style="color:var(--ink);text-decoration:none;font-weight:400;font-size:15px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" data-act="gobook" data-id="${b.id}">${E(b.title)}</button>
      <div class="bar"><span class="${b.finished ? '' : 'reading'}" title="${E(tip)}" style="left:${pos(a)}%;width:${Math.max(0, pos(z) - pos(a))}%"></span></div></div>`;
  }).join('');
  const todayX = year === thisYear ? `<div class="todayline" aria-hidden="true" style="left:calc(184px + (100% - 184px) * ${pos(Date.now()) / 100})"><b>오늘</b></div>` : '';
  const cards = reading.map((b) => `<div class="card col" style="flex:1 1 300px;padding:20px 24px;gap:8px">
      <div class="row" style="justify-content:space-between;align-items:baseline"><b class="serif" style="font-size:17px">${E(b.title)}</b><span class="small muted num">${b.pages ? `${b.pageNow || 0}쪽 / ${b.pages}쪽` : '전체 쪽수를 적으면 진행이 보여요'}</span></div>
      <div class="progress"><i style="width:${b.pages ? Math.min(100, Math.round((b.pageNow || 0) / b.pages * 100)) : 0}%"></i></div>
      <div class="row small muted" style="justify-content:space-between"><span>${b.started ? IR.ymdText(b.started) + '부터 읽는 중' : '읽는 중'}</span><button class="btn xs" data-act="pagenow" data-id="${b.id}">읽은 쪽 적기</button></div></div>`).join('');
  return `<div class="wrap" style="flex-direction:column;flex-wrap:nowrap">
    <div class="row" style="align-items:baseline;gap:4px 16px"><h1 class="title">${year}년에 읽은 책</h1><span class="muted">다 읽은 책 ${done}권 · 읽는 중 ${reading.length}권</span>
      <div class="seg" style="margin-left:auto">${years.map((y) => `<button class="${y === year ? 'on' : ''}" data-act="logyear" data-y="${y}">${y}</button>`).join('')}</div></div>
    <section class="panel" style="padding:24px 32px">
      ${rows.length ? `<div style="display:grid;grid-template-columns:168px minmax(0,1fr);gap:16px;padding-bottom:8px" class="small muted"><span></span>
        <div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr))">${Array.from({ length: 12 }, (_, i) => `<span>${i + 1}월</span>`).join('')}</div></div>
        <div class="gantt">${bars}${todayX}</div>
        <div class="row small muted" style="gap:24px;padding-top:28px"><span class="row"><i style="width:16px;height:10px;border-radius:3px;background:var(--drawer)"></i>다 읽음</span><span class="row"><i style="width:16px;height:10px;border-radius:3px;background:var(--metal)"></i>읽는 중</span></div>`
        : '<p class="muted">이 해에 읽은 책이 없어요. 책 정보에 ‘읽기 시작한 날’을 적으면 여기에 막대로 나와요.</p>'}
    </section>
    ${cards ? `<section class="row" style="align-items:stretch;gap:16px">${cards}</section>` : ''}</div>`;
};

// ---------------------------------------------------------------- 문장 카드
IR.CARD_STYLES = [['골방', '#221F1C', '#EEE8DF', '#DDA748', '#F6D383'], ['종이', '#F4EEDF', '#231E1A', '#8A5C10', '#D9A441'], ['놋쇠', '#7A5210', '#FBF6EA', '#F6D383', '#F6D383']];
IR.CARD_SIZES = [['정사각형', 480, 480, 28, 1080], ['세로', 432, 540, 27, 1080], ['가로', 600, 400, 26, 1200]];
IR.screens.card = function (p) {
  const q = IR.X.quote[p.id];
  if (!q) return '<div class="empty">이 문장은 지워졌어요.</div>';
  const b = IR.X.book[q.bookId] || {}, C = IR.C;
  const st = IR.CARD_STYLES[C.s], sz = IR.CARD_SIZES[C.z];
  const fs = Math.round(sz[3] * (q.text.length > 90 ? 0.72 : q.text.length > 50 ? 0.86 : 1));
  return `<div class="wrap" style="flex-direction:column;flex-wrap:nowrap">
    <div class="row" style="gap:4px 16px;align-items:baseline"><button class="back" data-act="back">‹ 뒤로 (⌫)</button><h1 class="title">문장 카드 만들기</h1></div>
    <div style="flex:1;display:flex;flex-wrap:wrap;gap:24px">
      <section class="cardstage"><div id="qcard" class="qcard" style="width:${sz[1]}px;height:${sz[2]}px;background:${st[1]};color:${st[2]};box-shadow:0 16px 32px var(--shadow), inset 6px 0 0 ${st[4]}">
        <span class="mark" aria-hidden="true" style="color:${st[3]}">“</span>
        <p class="txt" style="font-size:${fs}px">${E(q.text)}</p>
        <div class="row" style="justify-content:space-between;align-items:flex-end;flex-wrap:nowrap">
          ${C.book ? `<span style="font-size:15px;color:${st[3]};font-weight:600">${E(b.title || '')}${b.author ? ' · ' + E(b.author) : ''}</span>` : '<span></span>'}
          ${C.mark ? '<span class="serif" style="font-size:13px;opacity:.7">InnerROAD</span>' : ''}</div></div></section>
      <aside class="card col" style="flex:1 1 320px;padding:24px">
        <h2 style="font-size:15px">모양</h2>
        <div class="stylepick">${IR.CARD_STYLES.map((s, i) => `<button class="${i === C.s ? 'on' : ''}" data-act="cstyle" data-i="${i}" aria-pressed="${i === C.s}"><i style="background:${s[1]};box-shadow:inset 4px 0 0 ${s[3]}"></i>${s[0]}</button>`).join('')}</div>
        <h2 style="font-size:15px;margin-top:8px">크기</h2>
        <div class="seg">${IR.CARD_SIZES.map((s, i) => `<button class="${i === C.z ? 'on' : ''}" style="flex:1" data-act="csize" data-i="${i}">${s[0]}</button>`).join('')}</div>
        <label class="row"><input type="checkbox" data-act="cbook" ${C.book ? 'checked' : ''}> 책 이름 넣기</label>
        <label class="row"><input type="checkbox" data-act="cmark" ${C.mark ? 'checked' : ''}> 앱 이름 작게 넣기</label>
        <div class="col" style="margin-top:auto;gap:8px"><button class="btn pri" data-act="csave">이미지로 저장</button><button class="btn" data-act="ccopy">복사하기</button>
          <p class="small muted">저장하면 ${sz[4]}픽셀 그림(PNG)이 돼요. 복사한 뒤 카톡이나 SNS에 바로 붙여 넣을 수 있어요.</p></div>
      </aside></div></div>`;
};

// ---------------------------------------------------------------- 독서 노트 내보내기
IR.screens.export = function (p) {
  const b = IR.X.book[p.id];
  if (!b) return '<div class="empty">이 서랍은 지워졌어요.</div>';
  const X = IR.Xp, qs = IR.X.quotesOf[b.id], ms = IR.X.medsOf[b.id], cs = IR.X.chapsOf[b.id];
  const chk = (k, n) => `<label class="row"><input type="checkbox" data-act="xopt" data-k="${k}" ${X[k] ? 'checked' : ''}> ${n}</label>`;
  const content = [];
  if (X.sum && (b.line || cs.length)) {
    content.push('<b style="font-size:11px;color:#2F5F86">책 내용 정리</b>');
    if (b.line) content.push(`<p class="serif" style="font-size:11px">${E(b.line)}</p>`);
    cs.slice(0, 3).forEach((c) => content.push(`<p><b>${E(c.title || '')}</b> ${E((c.body || '').slice(0, 120))}</p>`));
  }
  if (X.quo && qs.length) {
    content.push('<b style="margin-top:8px;font-size:11px;color:#855600">문장과 묵상</b>');
    qs.slice(0, 3).forEach((q) => { content.push(`<p class="serif" style="font-size:11px">${E(q.text)}</p>`); (IR.X.medsOfQuote[q.id] || []).slice(0, 1).forEach((m) => content.push(`<p style="color:#7B3F63">${E(m.text.slice(0, 120))} · ${IR.day(m.created)}</p>`)); });
  }
  return `<div class="wrap" style="flex-direction:column;flex-wrap:nowrap">
    <div class="row" style="gap:4px 16px;align-items:baseline"><button class="back" data-act="back">‹ ${E(b.title)} 서랍으로 (⌫)</button><h1 class="title">독서 노트 내보내기</h1></div>
    <div style="flex:1;display:flex;flex-wrap:wrap;gap:24px">
      <section class="pages"><div class="row" style="justify-content:center;gap:24px;align-items:flex-start">
        ${X.cover ? `<div class="page" style="justify-content:space-between;box-shadow:0 10px 24px rgba(0,0,0,.35), inset 4px 0 0 #D9A441"><span style="font-size:10px;letter-spacing:.1em;color:#6A5F55">독서 노트</span>
          <div><p class="serif" style="font-size:32px;font-weight:700;line-height:1.3">${E(b.title)}</p><p style="font-size:12px;margin-top:4px">${E(b.author || '')}</p>
          <p style="font-size:11px;color:#6A5F55;margin-top:12px">${E([[b.started, b.finished].filter(Boolean).join(' ~ '), '문장 ' + qs.length, '묵상 ' + ms.length].filter(Boolean).join(' · '))}</p></div>
          <span class="serif" style="font-size:10px;color:#6A5F55">InnerROAD · 사색의 방</span></div>` : ''}
        <div class="page">${content.join('') || '<p style="color:#6A5F55">담을 내용을 골라 주세요</p>'}</div></div>
        <span class="small" style="color:var(--on-drawer)">미리 보기 · 저장할 때 쪽을 알맞게 나눠요</span></section>
      <aside class="card col" style="flex:1 1 320px;padding:24px">
        <fieldset class="col" style="margin:0;padding:0;border:0;gap:4px"><legend style="font-weight:600;padding-bottom:4px">형식</legend>
          <label class="row"><input type="radio" name="xfmt" data-act="xfmt" value="pdf" ${X.fmt === 'pdf' ? 'checked' : ''}> PDF · 인쇄하거나 보관하기</label>
          <label class="row"><input type="radio" name="xfmt" data-act="xfmt" value="md" ${X.fmt === 'md' ? 'checked' : ''}> 마크다운 · 다른 글에 옮겨 쓰기</label></fieldset>
        <fieldset class="col" style="margin:0;padding:0;border:0;gap:4px"><legend style="font-weight:600;padding-bottom:4px">담을 것</legend>
          ${chk('cover', '표지')}${chk('info', '책 정보와 읽은 때')}${chk('sum', '책 내용 정리')}${chk('quo', '밑줄 그은 문장과 묵상')}${chk('bible', '성경 구절 모음')}</fieldset>
        <div class="col" style="margin-top:auto;gap:8px">
          ${X.fmt === 'pdf' ? '<button class="btn pri" data-act="xpdf">PDF로 저장</button><button class="btn" data-act="xprint">인쇄</button>' : '<button class="btn pri" data-act="xmd">마크다운으로 저장</button>'}
        </div></aside></div></div>`;
};

// 마크다운 · 인쇄용 내용 (둘 다 같은 순서)
IR.noteSections = function (b, X) {
  const qs = IR.X.quotesOf[b.id], cs = IR.X.chapsOf[b.id], ms = IR.X.medsOf[b.id];
  const out = { info: [], sum: [], quo: [], bible: [] };
  if (X.info) out.info = [['지은이', b.author], ['옮긴이', b.translator], ['펴낸 곳', b.publisher], ['읽은 때', [IR.ymdText(b.started), IR.ymdText(b.finished)].filter(Boolean).join(' ~ ')], ['읽기', IR.bookState(b)]].filter((x) => x[1]);
  if (X.sum) out.sum = { line: b.line || '', chapters: cs };
  if (X.quo) out.quo = qs.map((q) => ({ q, meds: IR.X.medsOfQuote[q.id] || [] })).concat(ms.filter((m) => !m.quoteId).map((m) => ({ q: null, meds: [m] })));
  if (X.bible) out.bible = IR.verseGroups().filter((g) => g.items.some((x) => x.it.bookId === b.id)).map((g) => g.ref);
  return out;
};
IR.markdown = function (b, X) {
  const s = IR.noteSections(b, X), L = [`# ${b.title}`, ''];
  if (b.author) L.push(`${b.author}`, '');
  if (s.info.length) { L.push('## 책 정보', ''); s.info.forEach(([k, v]) => L.push(`- ${k}: ${v}`)); L.push(''); }
  if (X.sum && (s.sum.line || s.sum.chapters.length)) {
    L.push('## 책 내용 정리', '');
    if (s.sum.line) L.push(`> ${s.sum.line}`, '');
    s.sum.chapters.forEach((c) => L.push(`### ${c.title || '제목 없는 장'}`, '', c.body || '', ''));
  }
  if (s.quo.length) {
    L.push('## 문장과 묵상', '');
    s.quo.forEach(({ q, meds }) => {
      if (q) L.push(`> ${q.text.replace(/\n/g, '\n> ')}`, q.where ? `> — ${q.where}` : '', '');
      meds.forEach((m) => L.push(m.text, '', `*${IR.dayW(m.created)}*`, ''));
    });
  }
  if (s.bible.length) { L.push('## 성경 구절 모음', ''); s.bible.forEach((r) => L.push(`- ${r.name} (${r.url})`)); L.push(''); }
  L.push('---', 'InnerROAD · 사색의 방');
  return L.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');
};

// ---------------------------------------------------------------- 찾기
IR.screens.search = function (p) {
  const q = (p.q || '').trim();
  if (!q) return '<div class="empty">찾을 낱말을 적어 주세요.</div>';
  const low = q.toLowerCase(), has = (s) => (s || '').toLowerCase().includes(low);
  const mark = (s) => { const t = s || '', i = t.toLowerCase().indexOf(low); if (i < 0) return E(t.slice(0, 160)); const a = Math.max(0, i - 60); return (a ? '…' : '') + E(t.slice(a, i)) + `<mark class="ref">${E(t.slice(i, i + q.length))}</mark>` + E(t.slice(i + q.length, i + q.length + 100)); };
  const sec = (title, items) => items.length ? `<h2 style="font-size:15px;margin:16px 0 4px">${title} ${items.length}</h2>${items.join('')}` : '';
  const row = (bid, tab, html, sub) => `<article class="entry" data-act="gobook" data-id="${bid}" data-tab="${tab}" style="cursor:pointer">${html}<p class="small muted">${E(sub)}</p></article>`;
  const bt = (id) => (IR.X.book[id] || {}).title || '';
  const books = S.D.books.filter((b) => has(b.title) || has(b.author)).map((b) => row(b.id, 'quo', `<p class="serif" style="font-size:17px">${mark(b.title)}</p>`, b.author || ''));
  const quotes = S.D.quotes.filter((x) => has(x.text) || has(x.where)).map((x) => row(x.bookId, 'quo', `<p class="serif" style="font-size:16px">${mark(x.text)}</p>`, bt(x.bookId)));
  const meds = S.D.meds.filter((x) => has(x.text)).map((x) => row(x.bookId, 'med', `<p>${mark(x.text)}</p>`, bt(x.bookId) + ' · ' + IR.day(x.created)));
  const chaps = S.D.chapters.filter((x) => has(x.title) || has(x.body)).map((x) => row(x.bookId, 'sum', `<p><b>${E(x.title || '')}</b> ${mark(x.body)}</p>`, bt(x.bookId)));
  const all = books.length + quotes.length + meds.length + chaps.length;
  return `<div class="wrap" style="align-items:flex-start"><section class="panel col" style="flex:1;max-width:860px;margin:0 auto;padding:32px;gap:0">
    <h1 class="title">‘${E(q)}’ 찾기</h1><p class="muted">${all ? all + '개를 찾았어요' : '찾는 내용이 없어요. 다른 낱말로 찾아보세요'}</p>
    ${sec('책', books)}${sec('문장', quotes)}${sec('묵상', meds)}${sec('정리', chaps)}</section></div>`;
};

// ---------------------------------------------------------------- 설정
const HOTKEYS = [['opt-cmd-i', '⌥⌘I'], ['ctrl-opt-i', '⌃⌥I'], ['opt-cmd-n', '⌥⌘N'], ['off', '쓰지 않기']];
IR.hotkeyName = (k) => (HOTKEYS.find((x) => x[0] === k) || HOTKEYS[0])[1];
IR.screens.settings = function () {
  const s = S.settings, u = S.update || {};
  const opt = (list, cur) => list.map(([v, n]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${n}</option>`).join('');
  const st = {
    checking: '확인하는 중…', uptodate: '지금이 가장 새 버전이에요', available: `새 버전 ${(u.latest || {}).version || ''}이 나왔어요`,
    downloading: `받는 중… ${Math.round((u.progress || 0) * 100)}%`, installing: '설치하는 중…', ready: '설치했어요. 다시 시작하면 새 버전이 돼요', error: u.error || '확인하지 못했어요',
  }[u.status] || '새 버전이 나오면 앱이 알아서 받아요';
  const upBtn = u.status === 'available' ? '<button class="btn sm pri" data-act="up-install">지금 설치</button>'
    : u.status === 'ready' ? '<button class="btn sm pri" data-act="up-restart">다시 시작</button>'
    : `<button class="btn sm pri" data-act="up-check" ${u.status === 'checking' || u.status === 'downloading' || u.status === 'installing' ? 'disabled' : ''}>업데이트 확인</button>`;
  return `<div class="wrap" style="justify-content:center"><div class="col" style="width:100%;max-width:640px;gap:24px">
    <h1 class="title">설정</h1>
    <section class="setsec">
      <div class="setrow"><span><b>화면 모드</b><small>기본은 맥 설정을 따라요</small></span><select data-set="appearance" aria-label="화면 모드">${opt([['system', '맥 설정 따름'], ['light', '라이트'], ['dark', '다크']], s.appearance)}</select></div>
      <div class="setrow"><span><b>글자 크기</b><small>문장과 묵상 글자에 적용돼요</small></span><input type="range" min="1" max="5" step="1" value="${s.fontSize}" data-set="fontSize" aria-label="글자 크기" style="width:160px"></div>
    </section>
    <section class="setsec">
      <div class="setrow"><span><b>오늘 꺼내 볼 문장</b><small>앱을 열 때 예전에 넣어 둔 문장을 하나 보여 줘요</small></span><select data-set="today" aria-label="오늘 꺼내 볼 문장">${opt([['month', '한 달 전 오늘, 없으면 무작위'], ['random', '무작위'], ['off', '보여 주지 않기']], s.today)}</select></div>
      <div class="setrow"><span><b>빠르게 적기 단축키</b><small>InnerROAD가 켜져 있으면 다른 앱을 쓰다가도 작은 적기 창을 열어요</small></span><select data-set="hotkey" aria-label="빠르게 적기 단축키">${opt(HOTKEYS, s.hotkey)}</select></div>
      <div class="setrow"><span><b>성경 구절 열기</b><small>구절을 누르면 홀리바이블(biblenote.kr)에서 그 장을 열어요</small></span><a href="https://www.biblenote.kr/" target="_blank" rel="noopener" style="font-weight:600">사이트 열어 보기</a></div>
    </section>
    <section class="setsec">
      <div class="setrow"><span><b>백업</b><small>모든 기록은 이 맥 안에 보관되고, 날마다 한 번씩 자동으로 백업해 둬요</small></span><span class="row"><button class="btn sm" data-act="backup">파일로 백업하기</button><button class="btn sm" data-act="restore">백업 불러오기</button></span></div>
      <div class="setrow"><span><b>업데이트</b><small>버전 ${E(S.build)} · ${E(st)}</small></span><span class="row"><label class="row small"><input type="checkbox" data-set="autoUpdate" ${s.autoUpdate ? 'checked' : ''}> 자동으로</label>${upBtn}</span></div>
      <div class="setrow"><span><b>이전 버전으로 되돌리기</b><small>기록은 그대로 두고 앱만 되돌려요</small></span><button class="btn sm" data-act="up-rollback" ${u.canRollback ? '' : 'disabled'}>되돌리기</button></div>
      <div class="setrow"><span><b>진단 정보</b><small>문제가 생기면 이 내용을 보내 주세요</small></span><a href="/diag" target="_blank" rel="noopener" style="font-weight:600">진단 정보 보기</a></div>
    </section>
    <div class="row" style="gap:16px"><img src="icon.png" width="64" height="64" alt=""><div><b class="serif" style="font-size:17px">InnerROAD</b><div class="small muted">사색의 방 · made by. Nevertheless_D</div></div></div>
  </div></div>`;
};
