# InnerROAD — notes for Claude

**Read `PROJECT_NOTES.md` first** (structure, decisions, progress checklist) and update it at the end of every task.
InnerROAD (사색의 방) is a personal macOS (Apple Silicon, macOS 13+) reading-notes app for **Nevertheless_D**, who is not a programmer:
books are "drawers" holding chapter summaries (정리), underlined sentences (문장) and meditations (묵상).
Talk to them in Korean, in plain words. Never ask them to use Terminal. Never mention GitHub (or the repo name) in anything the user sees.

Same structure as the other ROAD apps (PaperROAD is the reference): a real, visible Dock app (Swift shell `app/shell/main.swift`,
WKWebView window) with a Go engine (`engine/`) that runs as the app's child only while the app is open (app → supervisor → engine).
Follow macOS 27's "Background App Activity" rule — never add hidden helpers, nohup engines or SIGTERM-ignoring.
The engine only stores data (`engine/store.go`, data.json + daily backups); the UI (`engine/web/js`) computes views.
The shell does what only macOS can: Vision OCR, Carbon global hotkey + quick panel, PDF via print operation, card snapshot, save panels,
and drag handles in the empty spots of the 52pt header (the page reports them: `dragRegions`, like FINDEROAD).

The app can only be built on a Mac: pushing changes under app/, engine/ or VERSION triggers `.github/workflows/build-mac.yml`, which builds,
ad-hoc signs, runs real-Mac smoke tests and force-pushes results to the `ci-results` branch (read results via git). Release with `scripts/release.sh`.
In tests use `pkill -x innerroad-engin` on Linux (15-char comm limit) and `pgrep -x innerroad-engine` on the Mac.

Design was confirmed by the user on 2026-12-09 (Design canvas "InnerROAD 디자인 시안"); colors/fonts/layout are in PROJECT_NOTES.md.
Text must wrap only between words (`word-break: keep-all`).

이 앱을 고칠 때는 road-mac-app 스킬을 먼저 읽고 따를 것 (ROAD 앱 공통 규칙).
