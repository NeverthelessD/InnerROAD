#!/bin/bash
# InnerROAD 실제 맥 시험 (맥 빌드 서버에서 dist/InnerROAD.app 을 /Applications 에 깔고 여러 상황을 시험해요)
# 결과: $OUT/results.txt (PASS/FAIL 한 줄씩), 스크린샷, 기록 파일
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${OUT:-$ROOT/ci-out}"
mkdir -p "$OUT"
APPDIR="/Applications/InnerROAD.app"
SUP="$HOME/Library/Application Support/InnerROAD"
RES="$OUT/results.txt"
: > "$RES"

pass() { echo "PASS  $*" | tee -a "$RES"; }
fail() { echo "FAIL  $*" | tee -a "$RES"; }
info() { echo "INFO  $*" | tee -a "$RES"; }
check() { local name="$1"; shift; if "$@"; then pass "$name"; else fail "$name"; fi; }

app_pid() { pgrep -x InnerROAD | head -1; }
engines() { pgrep -x innerroad-engine | tr '\n' ' '; }
tok() { cat "$SUP/token" 2>/dev/null; }
port() { cat "$SUP/port" 2>/dev/null; }
API() { echo "http://127.0.0.1:$(port)"; }
ping_ok() { curl -fs -m 2 -H "x-token: $(tok)" "$(API)/api/ping" >/dev/null 2>&1; }
wait_ready() { for _ in $(seq 1 60); do [ -s "$SUP/port" ] && ping_ok && return 0; sleep 0.5; done; return 1; }
wait_gone() { for _ in $(seq 1 30); do [ -z "$(app_pid)" ] && [ -z "$(engines)" ] && return 0; sleep 0.5; done; return 1; }
snap() { echo "--- $1"; ps -axo pid,ppid,stat,comm | grep -E "InnerROAD|innerroad-engine" | grep -v grep; } >> "$OUT/procs.txt"
launch() { open "$APPDIR"; wait_ready; }
quit_app() { osascript -e 'tell application "InnerROAD" to quit' >/dev/null 2>&1; wait_gone; }
settings() { # settings.json (시험용 ui.smoke 는 그 화면을 열거나 껍데기 기능을 실제로 불러요)
  printf '{"appearance":"%s","autoUpdate":false,"fontSize":3,"today":"month","hotkey":"opt-cmd-i","ui":%s}' "$1" "$2" > "$SUP/settings.json"
}
smoke_has() { grep -q "$1" "$SUP/smoke.log" 2>/dev/null; }
wait_smoke() { for _ in $(seq 1 40); do smoke_has "$1" && return 0; sleep 0.5; done; return 1; }

echo "▶ 준비: 앱 설치 · 시험 사진"
rm -rf "$APPDIR"; ditto "$ROOT/dist/InnerROAD.app" "$APPDIR"
rm -rf "$SUP"; mkdir -p "$SUP"
T="$HOME/InnerROAD-시험"; rm -rf "$T"; mkdir -p "$T"
swift "$ROOT/scripts/text-image.swift" "$T/책쪽.png" > "$OUT/text-image.txt" 2>&1
cp "$T/책쪽.png" "$OUT/test-page.png" 2>/dev/null
settings light '{}'

echo "▶ A. 켜기 · 엔진"
launch; check "A1 앱을 열면 엔진이 준비됨" ping_ok
check "A2 엔진이 Dock 앱 방식으로 켜짐(shell=native)" bash -c "curl -fs -H 'x-token: $(tok)' $(API)/api/ping | grep -q '\"shell\":\"native\"'"
check "A3 주소가 47977" test "$(port)" = "47977"
sleep 4
screencapture -x "$OUT/shot-first-run.png"
check "A4 화면이 앱 창(WKWebView)에서 열림" grep -q "InnerROADShell" "$SUP/requests.log"
APID=$(app_pid); snap "A 실행 중"
SUPPID=$(ps -axo pid=,ppid=,comm= | awk -v a="$APID" '$2==a && /innerroad-engine/ {print $1}' | head -1)
CHILD=$(ps -axo pid=,ppid=,comm= | awk -v s="$SUPPID" '$2==s && /innerroad-engine/ {print $1}' | head -1)
check "A5 엔진이 InnerROAD 앱의 자식 (앱 $APID → 지킴이 ${SUPPID:-없음} → 엔진 ${CHILD:-없음})" test -n "$SUPPID" -a -n "$CHILD"
check "A6 빠르게 적기 단축키 등록" bash -c "grep -q '빠르게 적기 단축키: opt-cmd-i' '$SUP/launcher.log'"

echo "▶ R. 기록 저장 (책 · 문장 · 묵상 · 정리)"
python3 "$ROOT/scripts/smoke-seed.py" "$(port)" "$(tok)" > "$OUT/seed.txt" 2>&1
check "R1 예시 기록 넣기" grep -q seeded "$OUT/seed.txt"
D=$(curl -fs -H "x-token: $(tok)" "$(API)/api/data")
check "R2 책 8권 · 문장 9개" test "$(echo "$D" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(len(d["books"]),len(d["quotes"]))')" = "8 9"
check "R3 data.json 에 저장됨" grep -q "그리스도를 본받아" "$SUP/data.json"
check "R4 하루 백업" bash -c "ls '$SUP'/backups/data-*.json >/dev/null 2>&1"

echo "▶ S. 화면 (확정 시안과 비교할 스크린샷)"
shot() { # shot <이름> <밝기> <smoke json>
  quit_app; settings "$2" "{\"smoke\":$3}"; : > "$SUP/smoke.log"
  launch; sleep 5; screencapture -x "$OUT/shot-$1.png"
}
shot home light '{"screen":"home"}'
check "S1 첫 화면(서랍장)" wait_smoke '"shown":"home"'
shot book-dark dark '{"screen":"book"}'
shot open light '{"screen":"open"}'
shot write-dark dark '{"screen":"write"}'
shot bible light '{"screen":"bible"}'
shot log light '{"screen":"log"}'
shot settings dark '{"screen":"settings"}'

echo "▶ O. 사진에서 글자 읽기 (Vision · 한국어)"
shot ocr light "{\"screen\":\"ocr\",\"path\":\"$T/책쪽.png\"}"
wait_smoke '"lines"'; sleep 1; screencapture -x "$OUT/shot-ocr.png"
cp "$SUP/smoke.log" "$OUT/smoke-ocr.log" 2>/dev/null
check "O1 사진 속 한국어 문장을 읽음 (‘불행은 방 안에’)" bash -c "grep -q '불행은 방 안에' '$SUP/smoke.log'"

echo "▶ P. 독서 노트 PDF (숨은 창 → 맥 인쇄 기능)"
rm -f "$T/노트.pdf"
shot pdf light "{\"screen\":\"pdf\",\"out\":\"$T/노트.pdf\"}"
wait_smoke '"path"'
cp "$T/노트.pdf" "$OUT/note.pdf" 2>/dev/null
check "P1 PDF 저장" test -s "$T/노트.pdf"
NPAGES=$(python3 -c "import re,sys;b=open(sys.argv[1],'rb').read();print(len(re.findall(rb'/Type\s*/Page[^s]',b)))" "$T/노트.pdf" 2>/dev/null)
check "P2 PDF 가 여러 쪽 (${NPAGES:-0}쪽 · 표지 + 본문)" test "${NPAGES:-0}" -ge 2
qlmanage -t -s 800 -o "$OUT" "$T/노트.pdf" >/dev/null 2>&1

echo "▶ C. 문장 카드 PNG"
rm -f "$T/카드.png"
shot card light "{\"screen\":\"card\",\"out\":\"$T/카드.png\"}"
wait_smoke '"path"'
cp "$T/카드.png" "$OUT/card.png" 2>/dev/null
check "C1 카드 저장" test -s "$T/카드.png"
check "C2 카드 크기 1080px" test "$(sips -g pixelWidth "$T/카드.png" 2>/dev/null | awk '/pixelWidth/ {print $2}')" = "1080"

echo "▶ Q. 빠르게 적기 창"
shot quick dark '{"screen":"quick"}'
sleep 1; screencapture -x "$OUT/shot-quick.png"
check "Q1 빠르게 적기 창이 열림" bash -c "grep -q '빠르게 적기 창 열기' '$SUP/launcher.log'"

quit_app
settings light '{}'

echo "▶ B. Dock 아이콘 다시 누르기(reopen)"
launch; APID=$(app_pid)
osascript -e 'tell application "InnerROAD" to reopen' >/dev/null 2>&1; sleep 1
check "B1 다시 열기 뒤에도 앱·엔진 그대로" test "$(app_pid)" = "$APID"

echo "▶ M. 창이 앞에 있을 때 맨 위 빈 곳을 잡고 끌어서 옮기기"
osascript -e 'tell application "InnerROAD" to activate' >/dev/null 2>&1; sleep 2
screencapture -x "$OUT/shot-drag-before.png"
MOVE=$(swift "$ROOT/scripts/drag-test.swift" InnerROAD 150 2>&1 | tail -1)   # 150pt: 'InnerROAD' 글자 자리 (단추 없는 빈 곳)
screencapture -x "$OUT/shot-drag-after.png"
echo "$MOVE" > "$OUT/drag-test.txt"
case "$MOVE" in
  moved*) pass "M1 창 맨 위를 끌면 창이 움직임 ($MOVE)" ;;
  *) info "M1 창 옮기기를 확인하지 못함 ($MOVE) — 빌드 서버가 마우스 흉내를 막았을 수 있어요" ;;
esac

echo "▶ F2. Finder 에서 사진을 앱으로 열기 ('다음으로 열기')"
open -a "$APPDIR" "$T/책쪽.png"; sleep 4
screencapture -x "$OUT/shot-open-with.png"
check "F2 앱이 사진을 받아 글자를 읽음" bash -c "tail -40 '$SUP/launcher.log' | grep -q '글자 읽기:'"
check "F3 앱은 하나만" test "$(pgrep -x InnerROAD | wc -l | tr -d ' ')" = "1"

echo "▶ C. 엔진이 고장으로 꺼지면 지킴이가 다시 켬"
SUPPID=$(ps -axo pid=,ppid=,comm= | awk -v a="$APID" '$2==a && /innerroad-engine/ {print $1}' | head -1)
CHILD=$(ps -axo pid=,ppid=,comm= | awk -v s="$SUPPID" '$2==s && /innerroad-engine/ {print $1}' | head -1)
kill -SEGV "$CHILD" 2>/dev/null; sleep 4
check "K1 엔진 다시 켜짐" ping_ok
check "K2 앱은 그대로" test "$(app_pid)" = "$APID"
check "K3 기록은 그대로" bash -c "curl -fs -H 'x-token: $(tok)' $(API)/api/data | grep -q '그리스도를 본받아'"

echo "▶ D. 앱 종료(⌘Q) → 엔진까지 모두 꺼짐"
osascript -e 'tell application "InnerROAD" to quit' >/dev/null 2>&1
check "D1 앱·엔진 모두 꺼짐" wait_gone
snap "D 종료 뒤"

echo "▶ E. /api/quit → 앱도 꺼짐"
launch
curl -fs -X POST -H "x-token: $(tok)" "$(API)/api/quit" >/dev/null
check "E1 앱·엔진 모두 꺼짐" wait_gone

echo "▶ F. 앱이 강제로 꺼지면 엔진도 스스로 꺼짐"
launch; kill -9 "$(app_pid)"; sleep 1
check "F1 남은 엔진 없음" bash -c 'for i in $(seq 1 20); do [ -z "$(pgrep -x innerroad-engine)" ] && exit 0; sleep 0.5; done; exit 1'

echo "▶ G. 업데이트 뒤 다시 열기 (/api/update/restart)"
launch; OLD=$(app_pid)
curl -fs -X POST -H "x-token: $(tok)" "$(API)/api/update/restart" >/dev/null
sleep 3
check "G1 새로 열린 앱이 엔진을 켬" wait_ready
NEW=$(app_pid)
check "G2 앱이 새로 열림 ($OLD → ${NEW:-없음})" test -n "$NEW" -a "$NEW" != "$OLD"
check "G3 앱 하나만 떠 있음" test "$(pgrep -x InnerROAD | wc -l | tr -d ' ')" = "1"
quit_app

echo "▶ 기록 모으기"
for f in launcher.log requests.log engine.log engine.prev.log engine.out engine.prev.out settings.json smoke.log; do
  [ -f "$SUP/$f" ] && cp "$SUP/$f" "$OUT/$f"
done
sw_vers > "$OUT/macos.txt"
mkdir -p "$OUT/crash"; cp ~/Library/Logs/DiagnosticReports/InnerROAD* ~/Library/Logs/DiagnosticReports/innerroad* "$OUT/crash/" 2>/dev/null
N=$(ls "$OUT/crash" 2>/dev/null | wc -l | tr -d " ")
check "Z1 앱이 갑자기 꺼진 기록 없음 (오류 보고서 ${N}개)" test "$N" = "0"
echo
echo "== 결과 =="; cat "$RES"
! grep -q '^FAIL' "$RES"
