> **이 파일을 읽은 Claude는 작업이 끝날 때마다 이 파일을 업데이트할 것.**
> (구조가 바뀌면 「구조」, 새로 정한 것은 「결정 사항」, 한 일·남은 일은 「진행 사항」에 적고 커밋·푸시까지 할 것)

# InnerROAD — 프로젝트 노트

사색의 방: 읽은 책 · 밑줄 그은 문장 · 묵상을 서랍에 넣어 두고 꺼내 보는 앱. macOS 13+ (Apple Silicon). made by. Nevertheless_D
사용자는 개발자가 아니에요. 한국어로 쉽게 설명하고, 터미널 사용을 요구하지 말 것. 결과물은 더블클릭으로 쓸 수 있게.

---

## 진행 사항

작업이 중간에 끊기면 아래 체크리스트에서 **처음으로 체크 안 된 항목부터** 이어서 하면 돼요. 각 단계가 끝날 때마다 커밋 · 푸시.

- [x] 0. 요구 정리 (2026-12-09): 독서 내용 정리 · 문장 정리 · 묵상 정리, 아이콘은 '생각의 서랍' 느낌 → 이름 고르기 → **InnerROAD · 사색의 방**
- [x] 1. 디자인 시안 (Design 캔버스 'InnerROAD 디자인 시안', claude.ai/artifact/VEXTiHLexc8ikJ26K4uVuq)
      A 서랍장 / B 펼친 책 / C 색인 → 'A + B 의 펼친 책' + 사색의 방 안 2개(창가 서재 · 골방) 비교
      → 2026-12-09 "서랍장 + 펼친 책, 색은 골방, 아이콘은 문" → 기능 1~7 추가 → **"확정"**
- [x] 2. 저장소 뼈대 · 엔진(Go): store.go(기록) · api.go · 지킴이 · 업데이트 · 진단 (go test)
- [x] 3. 화면(웹): 확정 시안 13개 화면 + 빠르게 적기 창 + 인쇄 화면, 라이트/다크, ⌫ 뒤로
- [x] 4. 리눅스 Playwright 흐름 시험 (저장 · 저절로 저장 · 되돌리기 · 정리 · 사진 줄 고르기 · 카드/PDF/마크다운 부탁 · 단축키 · 빠르게 적기 · 인쇄)
- [x] 5. 맥 앱 껍데기(Swift): Vision 글자 읽기 · Carbon 단축키 + 빠르게 적기 창 · PDF/인쇄 · 카드 스냅숏 · 저장 창 · 신호등 52pt · 빈 곳 창 옮기기
- [x] 6. 사용 가이드 이미지 (docs/InnerROAD_사용가이드.png ← docs/guide.html, scripts/guide.py)
- [x] 7. 맥 빌드 서버 build=ok · smoke=ok (31가지, macOS 15 · Apple Silicon): 한국어 글자 읽기 5줄 정확 · PDF A4 2쪽 · 카드 1080px · 빠르게 적기 창 · 창 옮기기(M1) · 앱 갑자기 꺼짐 0, 스크린샷이 시안과 같음
      디자인 점검(실제 화면): 철학 9 · 위계 8 · 완성도 8 · 기능 8 · 독창성 9
- [x] 8. v1.0.0 release.sh → releases/ · download/ · 커밋 · 푸시, '앱 받기' 링크 200 확인
- [ ] 9. 사용자 맥에서 써 보기: 빠르게 적기 단축키(다른 앱이 ⌥⌘I 를 쓰면 설정에서 바꾸기) · 사진 끌어 놓기 · PDF 저장 창

### 다음에 할 수 있는 일
- [ ] 아이폰 버전 (road-mac-app 의 아이폰 규칙: iCloud Drive 의 data.json 을 같이 쓰기)
- [ ] 책 정보 자동 채우기 (외부 서비스 키 필요 — 사용자와 먼저 상의)

---

## 구조

```
app/shell/main.swift   Dock 앱 껍데기 (엔진 켜기 · 창 · 글자 읽기 · 단축키 창 · PDF · 카드 · 저장 창 · 메뉴)
app/Info.plist         macOS 13+, 사진을 Dock 에 떨어뜨리면 '사진에서 문장 가져오기'
app/AppIcon.svg/.png   문을 닫는 방 아이콘 (안 3)
engine/                Go 엔진 (127.0.0.1:47977 + 토큰)
  main.go              설정 · 경로 · 라우트        store.go  기록 보관(data.json, backups/ 14개)
  api.go               저장 · 지우기 · 되돌리기 · 주제 · 백업 · 불러오기 · smoke 기록
  supervise.go update.go diag.go  ROAD 공통 (PaperROAD 와 같음)
  web/                 화면: index.html, css/app.css(디자인 값), js/bible.js · core.js · screens.js · main.js, fonts/
scripts/               build-mac · ci-mac · smoke-mac · release · publish-download · guide · drag-test · text-image · smoke-seed
docs/                  guide.html → InnerROAD_사용가이드.png
```

- 기록: `~/Library/Application Support/InnerROAD/data.json` — books · chapters(정리) · quotes(문장) · meds(묵상) · topics.
  엔진은 id · created · updated 만 정하고 나머지 칸은 화면이 정해요. 책을 지우면 그 책의 기록도 함께, 문장을 지우면 묵상은 남고 연결만 끊겨요(되돌리기 하면 다시 붙음).
- 화면이 계산: 주제별, 성경 구절(bible.js — 개역 약어 · 이름, 장 단위 홀리바이블 주소), 오늘 꺼내 볼 문장, 읽기 기록, 찾기, 마크다운.
- 껍데기 부탁(window.webkit.messageHandlers.innerroad): pickFiles · ocr(path | pasteboard) · saveFile · snapshot · printPDF · print · dragRegions · setHotkey · openQuick · closeQuick.
  껍데기 → 화면: IR.fromNative(dragOver | drop | menu | refresh | quickShown).
- 빠르게 적기 창: 같은 엔진 주소 + `#quick`. 저장하면 큰 창에 refresh. 단축키는 settings.json 의 hotkey (opt-cmd-i | ctrl-opt-i | opt-cmd-n | off).
- 인쇄 · PDF: 숨은 창에서 `#print=<책>&o=<옵션>` 을 열고 `window.__printReady` 가 되면 NSPrintOperation (A4, 여백 51pt — CSS @page 에는 여백을 안 적어요).
- 시험용 settings.ui.smoke {screen, path, out}: 화면 열기 · 글자 읽기 · PDF · 카드 · 빠르게 적기 창을 실제로 불러요 → smoke.log.

## 결정 사항 (확정 디자인 2026-12-09)

- 이름 InnerROAD, 부제 '사색의 방'. 저장소 NeverthelessD/InnerROAD. 아이콘: 문을 닫는 방(어두운 방, 문틈의 빛).
- 구조: 서랍장(첫 화면) + 책 서랍(정리 · 문장 · 묵상 탭) + 펼친 책. 메뉴: 서랍장 · 주제별로 보기 · 성경 구절 · 읽기 기록 · 설정 + 찾기 + 적어 넣기.
- 기능 1~7 (사용자 고름): 사진에서 문장, 빠르게 적기(⌥⌘I), 오늘 꺼내 볼 문장, 성경 구절(홀리바이블 https://www.biblenote.kr/read.html?book=NEW06&chapter=8 — 장 단위만), 문장 카드, 독서 노트 내보내기(PDF · 마크다운), 읽기 기록.
- 색 (골방): 라이트 desk #F1EDE6 · surf #FBF9F5 · 서랍장 #3A3430/#4A423C · 이름표 #F4EEDF · 놋쇠 #D9A441 · accent #8A5C10 · 빛 #F0C060
  다크 desk #181614 · surf #221F1C · 서랍장 #2A2522/#38312C · 놋쇠 #C9973C · accent #DDA748 · 빛 #F6D383
  정리 #2F5F86/#8FBBDD · 문장 #855600/#E3B65C · 묵상 #7B3F63/#DDA0C2 (라이트/다크). 값은 engine/web/css/app.css 의 변수에만.
- 글꼴: 제목 · 문장 = 고운바탕(Gowun Batang 400/700), 본문 = IBM Plex Sans KR(400/600), 둘 다 SIL OFL, woff2 를 앱에 넣음(한글 11,172자 전부).
- 간격 4 · 8 · 12 · 16 · 24 · 32 · 48, 모서리 6 · 10 · 14. 포인트 디테일: 열린 서랍 윗면의 촛불빛 줄, 펼친 책 왼쪽의 빛줄기.
- 창 맨 위 52pt: 신호등 가운데, 단추 없는 빈 곳에 창 옮기기 손잡이 (FINDEROAD 방식, 화면이 dragRegions 로 알려 줌).
- ROAD 공통: ⌫ 뒤로(글 칸 · 한글 조합 중 · 떠 있는 창에서는 안 함), ⌘[ 뒤로, made by. Nevertheless_D, 자동 업데이트, 진단 정보, launcher.log.
- 커밋 작성자: `Nevertheless_D <NeverthelessD@users.noreply.github.com>`

## 리눅스에서 시험하는 법

```
cd engine && go test ./... && go build -o /tmp/innerroad-engine .
INNERROAD_SUPPORT=/tmp/irt INNERROAD_TOKEN=tok /tmp/innerroad-engine &      # 127.0.0.1:47977
python3 scripts/smoke-seed.py 47977 tok
```
→ Playwright 로 `http://127.0.0.1:47977/?t=tok`. 껍데기 부탁은 `window.__mockNative = async (type, payload) => …` 로 흉내 내요.
빠르게 적기 창 `…/?t=tok#quick`, 인쇄 화면 `…/?t=tok#print=<책 id>&o={"cover":true,…}`.

## 작업 기록
- 2026-12-09 v1.0.0 — 시안 확정 후 엔진 · 화면 · 껍데기 · 가이드 → 빌드 서버 2번째에 모두 통과 → 내보냄.
  · 첫 빌드에서 PDF 저장 직후 앱이 꺼졌어요 → 인쇄가 끝난 뒤 숨은 창을 바로 닫지 말고 2초 뒤에 치우기 (printDone). smoke Z1 이 오류 보고서(DiagnosticReports)를 모아 확인해요.
  · WebKit 인쇄는 NSPrintInfo 여백(51pt)을 따라요. 표지는 228mm 로 (더 길면 빈 쪽이 생김).
  · 빌드 서버 화면은 1024×768 이라 창 가운데가 메뉴 단추 위 → drag-test.swift 에 잡을 자리(150pt, 'InnerROAD' 글자 자리)를 넘겨요.
