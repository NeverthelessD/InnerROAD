// 성경 구절 알아보기 — 묵상 · 문장 · 정리에 적은 '롬 8:28', '로마서 8장 28절', '시편 23편' 같은 표기를 찾아요.
// 성경 본문은 저작권 때문에 앱에 넣지 않고, 홀리바이블(biblenote.kr)에서 그 장을 열어요 (장 단위 주소만 있어요).
(function (root) {
  'use strict';
  const OT = [['창세기', '창'], ['출애굽기', '출'], ['레위기', '레'], ['민수기', '민'], ['신명기', '신'], ['여호수아', '수'], ['사사기', '삿'], ['룻기', '룻'],
    ['사무엘상', '삼상'], ['사무엘하', '삼하'], ['열왕기상', '왕상'], ['열왕기하', '왕하'], ['역대상', '대상'], ['역대하', '대하'], ['에스라', '스'], ['느헤미야', '느'],
    ['에스더', '에'], ['욥기', '욥'], ['시편', '시'], ['잠언', '잠'], ['전도서', '전'], ['아가', '아'], ['이사야', '사'], ['예레미야', '렘'], ['예레미야애가', '애'],
    ['에스겔', '겔'], ['다니엘', '단'], ['호세아', '호'], ['요엘', '욜'], ['아모스', '암'], ['오바댜', '옵'], ['요나', '욘'], ['미가', '미'], ['나훔', '나'],
    ['하박국', '합'], ['스바냐', '습'], ['학개', '학'], ['스가랴', '슥'], ['말라기', '말']];
  const NT = [['마태복음', '마'], ['마가복음', '막'], ['누가복음', '눅'], ['요한복음', '요'], ['사도행전', '행'], ['로마서', '롬'], ['고린도전서', '고전'],
    ['고린도후서', '고후'], ['갈라디아서', '갈'], ['에베소서', '엡'], ['빌립보서', '빌'], ['골로새서', '골'], ['데살로니가전서', '살전'], ['데살로니가후서', '살후'],
    ['디모데전서', '딤전'], ['디모데후서', '딤후'], ['디도서', '딛'], ['빌레몬서', '몬'], ['히브리서', '히'], ['야고보서', '약'], ['베드로전서', '벧전'],
    ['베드로후서', '벧후'], ['요한일서', '요일'], ['요한이서', '요이'], ['요한삼서', '요삼'], ['유다서', '유'], ['요한계시록', '계']];
  const BOOKS = [];
  OT.forEach(([n, a], i) => BOOKS.push({ name: n, abbr: a, code: 'OLD' + String(i + 1).padStart(2, '0'), order: i }));
  NT.forEach(([n, a], i) => BOOKS.push({ name: n, abbr: a, code: 'NEW' + String(i + 1).padStart(2, '0'), order: 39 + i }));
  const BY = {};
  BOOKS.forEach((b) => { BY[b.name] = b; BY[b.abbr] = b; });
  BY['계시록'] = BY['요한계시록'];
  const names = Object.keys(BY).sort((a, b) => b.length - a.length).join('|');
  // 앞 글자가 한글 · 영문 · 숫자면 낱말 한가운데라서 건너뛰어요 (예: '이요 3:16' 은 아님). 옛 사파리도 읽게 뒤돌아보기 문법은 쓰지 않아요.
  const RE = new RegExp('(^|[^가-힣A-Za-z0-9])(' + names + ')\\s?(\\d{1,3})(?:\\s?[:：]\\s?(\\d{1,3})|\\s?(?:장|편)(?:\\s?(\\d{1,3})\\s?절)?)(?:\\s?[-~–]\\s?(\\d{1,3})\\s?절?)?', 'g');
  const SITE = 'https://www.biblenote.kr/read.html?book=';

  function parse(text) {
    const out = [];
    if (!text) return out;
    RE.lastIndex = 0;
    let m;
    while ((m = RE.exec(text))) {
      const b = BY[m[2]], ch = +m[3], v = m[4] ? +m[4] : (m[5] ? +m[5] : 0), v2 = m[6] ? +m[6] : 0;
      const start = m.index + m[1].length;
      if (!b || ch < 1 || ch > 150) continue;
      const unit = b.abbr === '시' ? '편' : '장';
      const key = b.abbr + ' ' + ch + (v ? ':' + v + (v2 > v ? '-' + v2 : '') : unit);
      out.push({
        start, end: RE.lastIndex, text: text.slice(start, RE.lastIndex), key, book: b.name, order: b.order * 1e6 + ch * 1000 + v,
        name: b.name + ' ' + ch + unit + (v ? ' ' + v + (v2 > v ? '~' + v2 : '') + '절' : ''),
        chapter: b.name + ' ' + ch + unit, url: SITE + b.code + '&chapter=' + ch,
      });
    }
    return out;
  }

  const api = { parse, BOOKS, SITE };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Bible = api;
})(this);
