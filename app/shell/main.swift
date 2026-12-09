// InnerROAD — Dock 에 보이는 맥 앱 껍데기 (사색의 방)
// made by. Nevertheless_D
//
// 구조는 다른 ROAD 앱과 같아요 (PaperROAD · FINDEROAD):
//   macOS 27 '백그라운드 앱 활동' 규칙에 따라 엔진은 이 앱의 자식으로 '앱이 켜져 있는 동안만' 돌아요 (앱 → 지킴이 → 엔진).
//   종료 신호 무시 · 숨은 도우미 앱 · 몰래 남는 엔진은 쓰지 않아요.
//
// 이 껍데기가 하는 일
//   1) 엔진을 ~/Library/Application Support/InnerROAD/bin 에 복사해서 켜고, 127.0.0.1 + 토큰 주소를 창(WKWebView)에 띄워요
//   2) 창 맨 위 52pt: 신호등을 가운데 높이에 두고, 화면이 알려 준 '단추 없는 빈 곳'에 창 옮기기 손잡이를 깔아요
//   3) 사진에서 글자 읽기 (맥에 들어 있는 Vision, 한국어 · 영어 — 사진은 맥 밖으로 나가지 않아요)
//   4) 빠르게 적기: 다른 앱을 쓰다가도 단축키(기본 ⌥⌘I)로 작은 적기 창을 열어요 (Carbon 단축키 — 손쉬운 사용 권한이 필요 없어요)
//   5) 독서 노트를 PDF로 저장 · 인쇄 (숨은 창에서 인쇄 화면을 열어 맥 인쇄 기능으로), 문장 카드를 PNG 로 저장 · 복사
//   6) 저장 창 · 파일 고르기 창, Finder 에서 끌어 놓은 사진, 모든 단계를 launcher.log 에 기록

import AppKit
import Carbon.HIToolbox
import Darwin
import ImageIO
import UniformTypeIdentifiers
import Vision
import WebKit

let headerHeight: CGFloat = 52

// MARK: - 경로 · 기록

enum Paths {
    static let support: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("InnerROAD", isDirectory: true)
    }()
    static let bin = support.appendingPathComponent("bin", isDirectory: true)
    static let engine = bin.appendingPathComponent("innerroad-engine")
    static func file(_ name: String) -> URL { support.appendingPathComponent(name) }
}

enum Log {
    static func write(_ message: String) {
        let fm = FileManager.default
        try? fm.createDirectory(at: Paths.support, withIntermediateDirectories: true)
        let url = Paths.file("launcher.log")
        if let attrs = try? fm.attributesOfItem(atPath: url.path), let size = attrs[.size] as? NSNumber, size.intValue > 262_144 {
            let prev = Paths.file("launcher.prev.log")
            try? fm.removeItem(at: prev)
            try? fm.moveItem(at: url, to: prev)
        }
        let df = DateFormatter()
        df.locale = Locale(identifier: "en_US_POSIX")
        df.dateFormat = "MM-dd HH:mm:ss"
        let line = "\(df.string(from: Date())) [앱 \(getpid())] \(message)\n"
        guard let data = line.data(using: .utf8) else { return }
        if let h = try? FileHandle(forWritingTo: url) {
            h.seekToEndOfFile()
            h.write(data)
            h.closeFile()
        } else {
            try? data.write(to: url)
        }
    }
}

func num(_ v: Any?, _ d: Double = 0) -> Double { (v as? NSNumber)?.doubleValue ?? d }

// MARK: - 엔진

final class Engine {
    var process: Process?
    var port: Int = 0
    var token: String = ""
    let build: String
    var onExit: ((Int32, Bool) -> Void)?

    init() {
        let v = Bundle.main.url(forResource: "version", withExtension: "txt")
            .flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? "0.0.0"
        build = v.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func readText(_ name: String) -> String? {
        guard let s = try? String(contentsOf: Paths.file(name), encoding: .utf8) else { return nil }
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty ? nil : t
    }

    /// 앱 안의 엔진을 앱 전용 폴더로 복사해요 (버전이 바뀌었을 때만)
    func prepare() throws {
        let fm = FileManager.default
        try fm.createDirectory(at: Paths.bin, withIntermediateDirectories: true)
        let buildFile = Paths.bin.appendingPathComponent("build")
        let installed = (try? String(contentsOf: buildFile, encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let want = build + "-native"
        if installed != want || !fm.isExecutableFile(atPath: Paths.engine.path) {
            guard let src = Bundle.main.url(forResource: "innerroad-engine", withExtension: nil) else {
                throw NSError(domain: "InnerROAD", code: 1, userInfo: [NSLocalizedDescriptionKey: "앱 안에서 엔진을 찾지 못했어요"])
            }
            let tmp = Paths.bin.appendingPathComponent("innerroad-engine.new")
            try? fm.removeItem(at: tmp)
            try fm.copyItem(at: src, to: tmp)
            chmod(tmp.path, 0o755)
            removexattr(tmp.path, "com.apple.quarantine", 0)
            if rename(tmp.path, Paths.engine.path) != 0 {
                throw NSError(domain: "InnerROAD", code: 2, userInfo: [NSLocalizedDescriptionKey: "엔진을 준비하지 못했어요"])
            }
            try want.write(to: buildFile, atomically: true, encoding: .utf8)
            Log.write("엔진 준비 (v\(build))")
        }
        removexattr(Paths.engine.path, "com.apple.quarantine", 0)
    }

    func request(_ method: String, port: Int, path: String, token: String, timeout: TimeInterval) -> Data? {
        guard let url = URL(string: "http://127.0.0.1:\(port)\(path)") else { return nil }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        req.httpMethod = method
        req.setValue(token, forHTTPHeaderField: "x-token")
        if method == "POST" {
            req.httpBody = "{}".data(using: .utf8)
            req.setValue("application/json", forHTTPHeaderField: "content-type")
        }
        let sem = DispatchSemaphore(value: 0)
        var out: Data?
        let task = URLSession.shared.dataTask(with: req) { data, resp, _ in
            if let h = resp as? HTTPURLResponse, h.statusCode == 200 { out = data ?? Data() }
            sem.signal()
        }
        task.resume()
        if sem.wait(timeout: .now() + timeout + 0.5) == .timedOut { task.cancel() }
        return out
    }

    /// 이미 켜져 있는 엔진(예전 버전 포함)이 있으면 끄고 새로 켜요
    func stopExisting() {
        guard let p = readText("port").flatMap({ Int($0) }), let t = readText("token") else { return }
        guard request("GET", port: p, path: "/api/ping", token: t, timeout: 1) != nil else { return }
        Log.write("이미 켜져 있던 엔진(포트 \(p))을 끄고 새로 켜요")
        _ = request("POST", port: p, path: "/api/quit", token: t, timeout: 2)
        for _ in 0..<40 {
            if request("GET", port: p, path: "/api/ping", token: t, timeout: 0.5) == nil { break }
            usleep(150_000)
        }
    }

    func start() throws {
        let fm = FileManager.default
        token = readText("token") ?? Engine.randomToken()
        try? fm.removeItem(at: Paths.file("port"))
        try? fm.removeItem(at: Paths.file("restart-requested"))

        let p = Process()
        p.executableURL = Paths.engine
        var env = ProcessInfo.processInfo.environment
        for k in ["INNERROAD_RESTART", "INNERROAD_PORT", "INNERROAD_CHILD"] { env.removeValue(forKey: k) }
        env["INNERROAD_SUPERVISOR"] = "1"
        env["INNERROAD_SHELL"] = "native"
        env["INNERROAD_VIA"] = "native"
        env["INNERROAD_TOKEN"] = token
        env["INNERROAD_SUPPORT"] = Paths.support.path
        env["INNERROAD_APP"] = Bundle.main.bundlePath
        env["INNERROAD_PARENT_PID"] = String(getpid())
        env["INNERROAD_PORT_WAIT"] = "1"
        p.environment = env
        p.standardInput = FileHandle.nullDevice
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        p.terminationHandler = { [weak self] proc in
            let code = proc.terminationStatus
            DispatchQueue.main.async { self?.exited(code) }
        }
        try p.run()
        process = p
        Log.write("엔진 켬 (지킴이 pid \(p.processIdentifier))")
    }

    func waitForPort() -> Int? {
        for _ in 0..<100 {
            if let v = readText("port").flatMap({ Int($0) }) {
                port = v
                return v
            }
            usleep(150_000)
        }
        return nil
    }

    private func exited(_ code: Int32) {
        let restart = FileManager.default.fileExists(atPath: Paths.file("restart-requested").path)
        process = nil
        onExit?(code, restart)
    }

    /// 앱을 종료할 때: 엔진에게 정중히 끄라고 하고, 안 꺼지면 종료 신호를 보내요
    func stop(completion: @escaping () -> Void) {
        guard let p = process, p.isRunning else { completion(); return }
        let port = self.port, token = self.token
        DispatchQueue.global(qos: .userInitiated).async {
            _ = self.request("POST", port: port, path: "/api/quit", token: token, timeout: 2)
            for _ in 0..<30 where p.isRunning { usleep(100_000) }
            if p.isRunning {
                p.terminate()
                for _ in 0..<20 where p.isRunning { usleep(100_000) }
            }
            if p.isRunning { kill(p.processIdentifier, SIGKILL) }
            DispatchQueue.main.async { completion() }
        }
    }

    static func randomToken() -> String {
        let chars = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789")
        return String((0..<32).map { _ in chars[Int(arc4random_uniform(UInt32(chars.count)))] })
    }
}

// MARK: - 사진에서 글자 읽기 (Vision)

enum OCR {
    static func image(path: String) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil) else { return nil }
        return upright(src)
    }

    static func image(data: Data) -> CGImage? {
        guard let src = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        return upright(src)
    }

    /// 사진의 방향(EXIF)을 바로 세우고, 너무 크면 긴 변 3200px 로 줄여요
    static func upright(_ src: CGImageSource) -> CGImage? {
        let opts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 3200,
        ]
        return CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary)
    }

    /// 복사해 둔 사진: Finder 에서 복사한 파일이거나, 사진 앱 · 화면 캡처에서 복사한 그림
    static func pasteboardImage() -> CGImage? {
        let pb = NSPasteboard.general
        let opts: [NSPasteboard.ReadingOptionKey: Any] = [.urlReadingFileURLsOnly: true]
        if let urls = pb.readObjects(forClasses: [NSURL.self], options: opts) as? [URL] {
            for u in urls { if let img = image(path: u.path) { return img } }
        }
        let types: [NSPasteboard.PasteboardType] = [.png, .tiff, NSPasteboard.PasteboardType("public.jpeg"), NSPasteboard.PasteboardType("public.heic")]
        for t in types {
            if let d = pb.data(forType: t), let img = image(data: d) { return img }
        }
        return nil
    }

    static func lines(_ img: CGImage) throws -> [[String: Any]] {
        let req = VNRecognizeTextRequest()
        req.recognitionLevel = .accurate
        req.usesLanguageCorrection = true
        req.revision = VNRecognizeTextRequestRevision3
        req.recognitionLanguages = ["ko-KR", "en-US"]
        try VNImageRequestHandler(cgImage: img, options: [:]).perform([req])
        var out: [(y: Double, x: Double, item: [String: Any])] = []
        for o in req.results ?? [] {
            guard let t = o.topCandidates(1).first?.string.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { continue }
            let b = o.boundingBox  // 0~1, 왼쪽 아래가 0 → 화면처럼 왼쪽 위가 0 으로 바꿔요
            let y = 1 - Double(b.maxY)
            out.append((y: (y * 200).rounded() / 200, x: Double(b.minX),
                        item: ["text": t, "x": Double(b.minX), "y": y, "w": Double(b.width), "h": Double(b.height)]))
        }
        out.sort { $0.y != $1.y ? $0.y < $1.y : $0.x < $1.x }
        return out.map { $0.item }
    }

    /// 화면에 보여 줄 사진 (긴 변 1600px JPEG)
    static func preview(_ img: CGImage) -> String {
        let w = CGFloat(img.width), h = CGFloat(img.height)
        let s = min(1, 1600 / max(w, h))
        guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(w * s), pixelsHigh: Int(h * s), bitsPerSample: 8,
                                         samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                                         bytesPerRow: 0, bitsPerPixel: 0) else { return "" }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        NSGraphicsContext.current?.imageInterpolation = .high
        NSImage(cgImage: img, size: NSSize(width: w, height: h)).draw(in: NSRect(x: 0, y: 0, width: w * s, height: h * s))
        NSGraphicsContext.restoreGraphicsState()
        let jpg = rep.representation(using: .jpeg, properties: [.compressionFactor: 0.82]) ?? Data()
        return "data:image/jpeg;base64," + jpg.base64EncodedString()
    }
}

/// 그림(NSImage)을 정확히 pw × ph 픽셀 PNG 로
func pngData(_ img: NSImage, _ pw: Int, _ ph: Int) -> Data? {
    guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pw, pixelsHigh: ph, bitsPerSample: 8, samplesPerPixel: 4,
                                     hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return nil }
    rep.size = NSSize(width: pw, height: ph)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    NSGraphicsContext.current?.imageInterpolation = .high
    img.draw(in: NSRect(x: 0, y: 0, width: pw, height: ph))
    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:])
}

// MARK: - 빠르게 적기 단축키 (Carbon RegisterEventHotKey: 손쉬운 사용 권한 없이 쓸 수 있는 맥의 전역 단축키)

final class HotKey {
    static let shared = HotKey()
    var ref: EventHotKeyRef?
    var installed = false
    var action: (() -> Void)?

    func set(_ name: String) {
        if let r = ref { UnregisterEventHotKey(r); ref = nil }
        if name == "off" { Log.write("빠르게 적기 단축키: 쓰지 않기"); return }
        if !installed {
            var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
            InstallEventHandler(GetApplicationEventTarget(), { (_, _, _) -> OSStatus in
                DispatchQueue.main.async { HotKey.shared.action?() }
                return noErr
            }, 1, &spec, nil, nil)
            installed = true
        }
        var code = UInt32(kVK_ANSI_I)
        var mods = UInt32(cmdKey | optionKey)
        switch name {
        case "ctrl-opt-i": mods = UInt32(controlKey | optionKey)
        case "opt-cmd-n": code = UInt32(kVK_ANSI_N)
        default: break
        }
        let id = EventHotKeyID(signature: OSType(0x494E_5244), id: 1)  // 'INRD'
        let st = RegisterEventHotKey(code, mods, id, GetApplicationEventTarget(), 0, &ref)
        Log.write(st == noErr ? "빠르게 적기 단축키: \(name)" : "⚠️ 단축키(\(name))를 쓰지 못해요 — 다른 앱이 이미 쓰는 중일 수 있어요 (\(st))")
    }

    /// settings.json 의 hotkey (없으면 기본 ⌥⌘I)
    static func saved() -> String {
        guard let d = try? Data(contentsOf: Paths.file("settings.json")),
              let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let h = j["hotkey"] as? String, !h.isEmpty else { return "opt-cmd-i" }
        return h
    }
}

// MARK: - 창 · 화면 조각

/// Finder 에서 사진을 끌어 오면 경로를 화면(JS)에 알려 줘요
final class IRWebView: WKWebView {
    weak var app: AppDelegate?

    private func fileURLs(_ info: NSDraggingInfo) -> [URL] {
        let opts: [NSPasteboard.ReadingOptionKey: Any] = [.urlReadingFileURLsOnly: true]
        return (info.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: opts) as? [URL]) ?? []
    }

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        if fileURLs(sender).isEmpty { return super.draggingEntered(sender) }
        app?.callJS(self, "dragOver", ["on": true])
        return .copy
    }

    override func draggingUpdated(_ sender: NSDraggingInfo) -> NSDragOperation {
        if fileURLs(sender).isEmpty { return super.draggingUpdated(sender) }
        return .copy
    }

    override func draggingExited(_ sender: NSDraggingInfo?) {
        app?.callJS(self, "dragOver", ["on": false])
        super.draggingExited(sender)
    }

    override func prepareForDragOperation(_ sender: NSDraggingInfo) -> Bool {
        if fileURLs(sender).isEmpty { return super.prepareForDragOperation(sender) }
        return true
    }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        let urls = fileURLs(sender)
        if urls.isEmpty { return super.performDragOperation(sender) }
        app?.callJS(self, "dragOver", ["on": false])
        app?.callJS(self, "drop", ["paths": urls.map { $0.path }])
        Log.write("끌어 놓기: 파일 \(urls.count)개")
        return true
    }

    override func concludeDragOperation(_ sender: NSDraggingInfo?) {
        if let s = sender, fileURLs(s).isEmpty { super.concludeDragOperation(sender) }
    }
}

/// 위쪽 막대의 빈 곳을 잡고 창을 옮길 수 있게 해요 (두 번 누르면 맥 설정대로 확대 · 최소화)
final class DragView: NSView {
    override var mouseDownCanMoveWindow: Bool { true }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with event: NSEvent) {
        guard let w = window else { return }
        if event.clickCount == 2 {
            let action = UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") ?? "Maximize"
            if action == "Minimize" { w.performMiniaturize(nil) } else if action != "None" { w.performZoom(nil) }
            return
        }
        w.performDrag(with: event)
    }
}

/// 빠르게 적기 창: 다른 앱 위에 떠서 바로 글을 적을 수 있는 작은 창 (앱 전체를 앞으로 가져오지 않아요)
final class QuickPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }
}

/// 화면(JS)에서 오는 부탁: window.webkit.messageHandlers.innerroad.postMessage({type: …})
final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    weak var app: AppDelegate?
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.securityOrigin.host == "127.0.0.1",
              let body = message.body as? [String: Any], let type = body["type"] as? String, let app = app else {
            replyHandler(nil, "허용되지 않은 요청이에요")
            return
        }
        app.handle(type, body, from: message.webView, reply: replyHandler)
    }
}

// MARK: - 앱

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, NSWindowDelegate {
    var window: NSWindow!
    var web: IRWebView!
    var quick: QuickPanel?
    var quickWeb: WKWebView?
    var printWin: NSWindow?
    var printWeb: WKWebView?
    var printReply: ((Any?, String?) -> Void)?
    var printPath = ""
    var dragViews: [DragView] = []
    let engine = Engine()
    let bridge = Bridge()
    var quitting = false
    var pageURL: URL?
    var pageReady = false
    var pendingOpen: [String] = []

    func applicationDidFinishLaunching(_ notification: Notification) {
        Log.write("시작 v\(engine.build) · macOS \(ProcessInfo.processInfo.operatingSystemVersionString) · \(Bundle.main.bundlePath)")
        bridge.app = self
        buildMenu()
        makeWindow()
        showLoading()
        engine.onExit = { [weak self] code, restart in self?.engineExited(code: code, restart: restart) }
        HotKey.shared.action = { [weak self] in self?.showQuick() }
        HotKey.shared.set(HotKey.saved())
        boot()
    }

    func boot() {
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                try self.engine.prepare()
                self.engine.stopExisting()
                try self.engine.start()
                guard let port = self.engine.waitForPort() else {
                    throw NSError(domain: "InnerROAD", code: 3, userInfo: [NSLocalizedDescriptionKey: "엔진이 준비되지 않았어요"])
                }
                Log.write("엔진 준비됨 (포트 \(port))")
                DispatchQueue.main.async { self.loadApp(port: port) }
            } catch {
                Log.write("⚠️ 시작 실패: \(error.localizedDescription)")
                DispatchQueue.main.async { self.startFailed(error) }
            }
        }
    }

    func base() -> String { "http://127.0.0.1:\(engine.port)/?t=\(engine.token)" }

    func loadApp(port: Int) {
        guard let url = URL(string: base()) else { return }
        pageURL = url
        pageReady = false
        web.load(URLRequest(url: url))
        quickWeb?.load(URLRequest(url: URL(string: base() + "#quick")!))
    }

    func startFailed(_ error: Error) {
        let a = NSAlert()
        a.alertStyle = .warning
        a.messageText = "InnerROAD를 시작하지 못했어요"
        a.informativeText = "\(error.localizedDescription)\n앱을 다시 실행해 보세요. 계속 안 되면 맥을 재시동한 뒤 시도해 주세요."
        a.addButton(withTitle: "다시 시도")
        a.addButton(withTitle: "종료")
        if a.runModal() == .alertFirstButtonReturn {
            boot()
        } else {
            quitting = true
            NSApp.terminate(nil)
        }
    }

    func engineExited(code: Int32, restart: Bool) {
        if quitting { return }
        if restart { relaunch(); return }
        Log.write("엔진이 끝나서 앱도 닫아요 (코드 \(code))")
        quitting = true
        NSApp.terminate(nil)
    }

    /// 업데이트된 새 버전을 macOS 정식 방법(LaunchServices)으로 다시 열고, 지금 앱은 끝내요
    func relaunch() {
        Log.write("새 버전으로 다시 열어요")
        quitting = true
        let cfg = NSWorkspace.OpenConfiguration()
        cfg.createsNewApplicationInstance = true
        cfg.activates = true
        var env = ProcessInfo.processInfo.environment
        env.removeValue(forKey: "INNERROAD_RESTART")
        env["INNERROAD_RELAUNCHED"] = "1"
        cfg.environment = env
        NSWorkspace.shared.openApplication(at: URL(fileURLWithPath: Bundle.main.bundlePath), configuration: cfg) { _, error in
            if let error = error { Log.write("⚠️ 다시 열지 못했어요: \(error.localizedDescription)") }
            DispatchQueue.main.async { NSApp.terminate(nil) }
        }
    }

    // Dock 아이콘 위에 사진을 떨어뜨리거나 '다음으로 열기' → 사진에서 문장 가져오기
    func application(_ application: NSApplication, open urls: [URL]) {
        let paths = urls.filter { $0.isFileURL }.map { $0.path }
        guard !paths.isEmpty else { return }
        Log.write("파일 열기 요청: \(paths.count)개")
        showMain()
        if pageReady { callJS(web, "drop", ["paths": paths]) } else { pendingOpen.append(contentsOf: paths) }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag || !window.isVisible { showMain() }
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard engine.process != nil else { return .terminateNow }
        quitting = true
        Log.write("종료: 엔진을 끄는 중")
        engine.stop {
            Log.write("종료 완료")
            NSApp.reply(toApplicationShouldTerminate: true)
        }
        return .terminateLater
    }

    // MARK: 화면에 알리기

    /// window.IR.fromNative(name, data)
    func callJS(_ target: WKWebView?, _ name: String, _ data: [String: Any]) {
        guard let target = target, target !== web || pageReady,
              let json = try? JSONSerialization.data(withJSONObject: data),
              let s = String(data: json, encoding: .utf8) else { return }
        target.evaluateJavaScript("window.IR && window.IR.fromNative && window.IR.fromNative(\"\(name)\", \(s))", completionHandler: nil)
    }

    // MARK: 화면에서 온 부탁

    func handle(_ type: String, _ b: [String: Any], from: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
        switch type {
        case "pickFiles": pickFiles(b, reply: reply)
        case "ocr": ocr(b, reply: reply)
        case "saveFile": saveFile(b, reply: reply)
        case "snapshot": snapshot(b, reply: reply)
        case "printPDF", "print": printNote(b, toPDF: type == "printPDF", reply: reply)
        case "dragRegions":
            layoutDragViews((b["regions"] as? [[String: Any]]) ?? [], height: num(b["height"], 52))
            reply(["ok": true, "count": dragViews.count], nil)
        case "setHotkey":
            HotKey.shared.set((b["hotkey"] as? String) ?? "opt-cmd-i")
            reply(["ok": true], nil)
        case "openQuick": showQuick(); reply(["ok": true], nil)
        case "closeQuick":
            quick?.orderOut(nil)
            if (b["saved"] as? Bool) == true { callJS(web, "refresh", [:]) }
            reply(["ok": true], nil)
        default: reply(nil, "알 수 없는 요청이에요")
        }
    }

    // MARK: 창

    func makeConfig() -> WKWebViewConfiguration {
        let cfg = WKWebViewConfiguration()
        cfg.applicationNameForUserAgent = "InnerROADShell/\(engine.build)"
        cfg.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "innerroad")
        return cfg
    }

    static let deskColor = NSColor(name: nil) { a in
        a.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            ? NSColor(srgbRed: 0.094, green: 0.086, blue: 0.078, alpha: 1)
            : NSColor(srgbRed: 0.945, green: 0.929, blue: 0.902, alpha: 1)
    }

    func makeWindow() {
        web = IRWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 860), configuration: makeConfig())
        web.app = self
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsMagnification = false
        if #available(macOS 13.3, *) { web.isInspectable = true }
        web.setValue(false, forKey: "drawsBackground")

        // 제목 막대를 투명하게 해서 화면의 머리(InnerROAD · 메뉴 · 찾기)와 하나로 보이게 해요 (확정 시안)
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = "InnerROAD"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isMovableByWindowBackground = false
        window.minSize = NSSize(width: 1000, height: 640)
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        window.collectionBehavior.insert(.fullScreenPrimary)
        window.backgroundColor = AppDelegate.deskColor
        window.delegate = self
        let box = NSView(frame: NSRect(x: 0, y: 0, width: 1280, height: 860))
        box.autoresizingMask = [.width, .height]
        web.frame = box.bounds
        web.autoresizingMask = [.width, .height]
        box.addSubview(web)
        window.contentView = box
        if !window.setFrameUsingName("InnerROADMain") { window.center() }
        window.setFrameAutosaveName("InnerROADMain")
        window.makeKeyAndOrderFront(nil)
        layoutTrafficLights()
        for t in [0.05, 0.2, 0.6] { DispatchQueue.main.asyncAfter(deadline: .now() + t) { self.layoutTrafficLights() } }
        watchTitlebar()
        // 화면이 빈 곳을 알려 주기 전에도 맨 위를 잡을 수 있게 (오른쪽 '찾기 · 적어 넣기' 자리는 빼고)
        layoutDragViews([["x": 0, "w": 200]], height: Double(headerHeight))
        NSApp.activate(ignoringOtherApps: true)
    }

    var titlebarObserver: NSObjectProtocol?
    var layingOutLights = false
    func watchTitlebar() {
        guard titlebarObserver == nil, let container = window.standardWindowButton(.closeButton)?.superview?.superview else { return }
        container.postsFrameChangedNotifications = true
        titlebarObserver = NotificationCenter.default.addObserver(forName: NSView.frameDidChangeNotification, object: container, queue: .main) { [weak self] _ in
            guard let self = self, !self.layingOutLights else { return }
            DispatchQueue.main.async { self.layoutTrafficLights() }
        }
    }

    /// 신호등(닫기 · 최소화 · 확대)을 화면 위쪽 막대(52pt) 가운데 높이에 맞춰요
    func layoutTrafficLights() {
        if layingOutLights { return }
        layingOutLights = true
        defer { layingOutLights = false }
        guard !window.styleMask.contains(.fullScreen),
              let close = window.standardWindowButton(.closeButton),
              let mini = window.standardWindowButton(.miniaturizeButton),
              let zoom = window.standardWindowButton(.zoomButton),
              let titlebar = close.superview, let container = titlebar.superview else { return }
        var cf = container.frame
        cf.size.height = headerHeight
        cf.origin.y = window.frame.height - headerHeight
        container.frame = cf
        titlebar.frame = NSRect(x: 0, y: 0, width: cf.width, height: headerHeight)
        for (i, b) in [close, mini, zoom].enumerated() {
            b.setFrameOrigin(NSPoint(x: 20 + CGFloat(i) * 20, y: (headerHeight - b.frame.height) / 2))
        }
    }

    func windowDidResize(_ notification: Notification) {
        if (notification.object as? NSWindow) === window { layoutTrafficLights() }
    }
    func windowDidEndLiveResize(_ notification: Notification) { layoutTrafficLights() }
    func windowDidBecomeKey(_ notification: Notification) {
        if (notification.object as? NSWindow) === window { layoutTrafficLights() }
    }
    func windowDidExitFullScreen(_ notification: Notification) { layoutTrafficLights() }

    /// 화면이 알려 준 '단추 없는 빈 곳'(맨 위 52pt 안)에 투명한 손잡이를 깔아요
    func layoutDragViews(_ regions: [[String: Any]], height: Double) {
        dragViews.forEach { $0.removeFromSuperview() }
        dragViews = []
        guard let box = window.contentView else { return }
        for r in regions {
            let x = num(r["x"]), w = num(r["w"])
            if w < 4 { continue }
            let v = DragView(frame: NSRect(x: x, y: Double(box.bounds.height) - height, width: w, height: height))
            v.autoresizingMask = [.minYMargin]
            box.addSubview(v, positioned: .above, relativeTo: web)
            dragViews.append(v)
        }
    }

    func showLoading() {
        let html = """
        <!doctype html><meta charset="utf-8"><style>
        :root{color-scheme:light dark}
        body{margin:0;height:100vh;display:grid;place-items:center;font:15px "AppleMyungjo",serif;background:#F1EDE6;color:#625C55}
        @media (prefers-color-scheme: dark){body{background:#181614;color:#A59E95}}
        </style><div>사색의 방을 여는 중…</div>
        """
        web.loadHTMLString(html, baseURL: nil)
    }

    @objc func showMain() {
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func openDiag() {
        if engine.port > 0, let u = URL(string: "http://127.0.0.1:\(engine.port)/diag") { NSWorkspace.shared.open(u) }
    }

    @objc func reloadPage() { if let u = pageURL { web.load(URLRequest(url: u)) } }
    @objc func menuSettings() { showMain(); callJS(web, "menu", ["action": "settings"]) }
    @objc func menuWrite() { showMain(); callJS(web, "menu", ["action": "write"]) }
    @objc func menuHome() { showMain(); callJS(web, "menu", ["action": "home"]) }
    @objc func menuOCR() { showMain(); callJS(web, "menu", ["action": "ocr"]) }
    @objc func menuFind() { showMain(); callJS(web, "menu", ["action": "find"]) }
    @objc func menuQuick() { showQuick() }

    // MARK: 빠르게 적기 창

    func showQuick() {
        if quick == nil {
            let p = QuickPanel(contentRect: NSRect(x: 0, y: 0, width: 560, height: 330),
                               styleMask: [.titled, .closable, .nonactivatingPanel, .fullSizeContentView],
                               backing: .buffered, defer: false)
            p.title = "빠르게 적기"
            p.titlebarAppearsTransparent = true
            p.titleVisibility = .hidden
            p.isFloatingPanel = true
            p.level = .floating
            p.hidesOnDeactivate = false
            p.isReleasedWhenClosed = false
            p.becomesKeyOnlyIfNeeded = false
            p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
            p.isMovableByWindowBackground = true
            let w = WKWebView(frame: p.contentView!.bounds, configuration: makeConfig())
            w.autoresizingMask = [.width, .height]
            w.navigationDelegate = self
            w.uiDelegate = self
            w.setValue(false, forKey: "drawsBackground")
            p.contentView?.addSubview(w)
            quick = p
            quickWeb = w
            if engine.port > 0, let u = URL(string: base() + "#quick") { w.load(URLRequest(url: u)) }
        }
        guard let p = quick else { return }
        if !p.isVisible, let s = NSScreen.main?.visibleFrame {
            p.setFrameOrigin(NSPoint(x: s.midX - p.frame.width / 2, y: s.maxY - p.frame.height - s.height * 0.18))
        }
        p.makeKeyAndOrderFront(nil)
        callJS(quickWeb, "quickShown", [:])
        Log.write("빠르게 적기 창 열기")
    }

    // MARK: 파일 고르기 · 저장 창

    func pickFiles(_ b: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = (b["multiple"] as? Bool) ?? false
        if (b["kind"] as? String) == "json" {
            panel.allowedContentTypes = [UTType.json]
            panel.message = "InnerROAD 백업 파일(.json)을 골라 주세요"
            panel.prompt = "불러오기"
        } else {
            panel.allowedContentTypes = [UTType.image]
            panel.message = "책 쪽을 찍은 사진을 골라 주세요"
            panel.prompt = "고르기"
        }
        showMain()
        panel.beginSheetModal(for: window) { r in
            reply(r == .OK ? ["paths": panel.urls.map { $0.path }] : ["paths": [String](), "canceled": true], nil)
        }
    }

    /// 저장할 곳을 물어요 (시험에서는 path 로 바로 저장)
    func askSave(name: String, path: String?, done: @escaping (URL?) -> Void) {
        if let p = path, !p.isEmpty { done(URL(fileURLWithPath: p)); return }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.canCreateDirectories = true
        panel.isExtensionHidden = false
        let ext = (name as NSString).pathExtension
        if !ext.isEmpty, let t = UTType(filenameExtension: ext) { panel.allowedContentTypes = [t] }
        panel.directoryURL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
        showMain()
        panel.beginSheetModal(for: window) { r in done(r == .OK ? panel.url : nil) }
    }

    func saveFile(_ b: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        let name = (b["name"] as? String) ?? "InnerROAD.txt"
        askSave(name: name, path: b["path"] as? String) { url in
            guard let url = url else { reply(["canceled": true], nil); return }
            var data = Data()
            if let t = b["text"] as? String { data = t.data(using: .utf8) ?? Data() }
            if let s = b["b64"] as? String, let d = Data(base64Encoded: s) { data = d }
            do {
                try data.write(to: url, options: .atomic)
                Log.write("저장: \(url.lastPathComponent)")
                reply(["path": url.path], nil)
            } catch {
                reply(nil, "저장하지 못했어요: \(error.localizedDescription)")
            }
        }
    }

    // MARK: 사진에서 글자 읽기

    func ocr(_ b: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        let path = b["path"] as? String
        let paste = (b["pasteboard"] as? Bool) == true
        let img: CGImage? = paste ? OCR.pasteboardImage() : path.flatMap { OCR.image(path: $0) }
        guard let cg = img else {
            reply(nil, paste ? "복사해 둔 사진이 없어요. 사진을 복사한 뒤 ⌘V 해 주세요" : "사진을 열지 못했어요 (JPG · PNG · HEIC 를 써 주세요)")
            return
        }
        Log.write("글자 읽기 시작 (\(cg.width)×\(cg.height))")
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let lines = try OCR.lines(cg)
                let image = OCR.preview(cg)
                Log.write("글자 읽기: \(lines.count)줄")
                DispatchQueue.main.async { reply(["image": image, "width": cg.width, "height": cg.height, "lines": lines], nil) }
            } catch {
                Log.write("⚠️ 글자 읽기 실패: \(error.localizedDescription)")
                DispatchQueue.main.async { reply(nil, "글자를 읽지 못했어요: \(error.localizedDescription)") }
            }
        }
    }

    // MARK: 문장 카드 (화면의 카드 부분을 그대로 그림으로)

    func snapshot(_ b: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        let w = num(b["w"]), h = num(b["h"]), out = num(b["out"], 1080)
        guard w > 10, h > 10 else { reply(nil, "카드를 찾지 못했어요"); return }
        let cfg = WKSnapshotConfiguration()
        cfg.rect = CGRect(x: num(b["x"]), y: num(b["y"]), width: w, height: h)
        cfg.snapshotWidth = NSNumber(value: out / Double(window.backingScaleFactor))
        cfg.afterScreenUpdates = true
        let pw = Int(out), ph = Int((out * h / w).rounded())
        web.takeSnapshot(with: cfg) { img, err in
            guard let img = img, let png = pngData(img, pw, ph) else {
                reply(nil, "카드를 그리지 못했어요 \(err?.localizedDescription ?? "")")
                return
            }
            if (b["copy"] as? Bool) == true {
                let pb = NSPasteboard.general
                pb.clearContents()
                pb.setData(png, forType: .png)
                if let tiff = NSImage(data: png)?.tiffRepresentation { pb.setData(tiff, forType: .tiff) }
                Log.write("카드 복사 (\(pw)×\(ph))")
                reply(["copied": true], nil)
                return
            }
            self.askSave(name: (b["name"] as? String) ?? "문장카드.png", path: b["path"] as? String) { url in
                guard let url = url else { reply(["canceled": true], nil); return }
                do {
                    try png.write(to: url, options: .atomic)
                    Log.write("카드 저장 (\(pw)×\(ph)): \(url.lastPathComponent)")
                    reply(["path": url.path, "width": pw, "height": ph], nil)
                } catch {
                    reply(nil, "저장하지 못했어요: \(error.localizedDescription)")
                }
            }
        }
    }

    // MARK: 독서 노트 PDF · 인쇄 (숨은 창에서 인쇄 화면을 열고 맥 인쇄 기능으로)

    func printNote(_ b: [String: Any], toPDF: Bool, reply: @escaping (Any?, String?) -> Void) {
        guard printReply == nil else { reply(nil, "앞의 저장이 아직 끝나지 않았어요"); return }
        guard let s = b["url"] as? String, let url = URL(string: s), url.host == "127.0.0.1" else { reply(nil, "인쇄할 화면이 없어요"); return }
        let go = { (dest: URL?) in
            if toPDF && dest == nil { reply(["canceled": true], nil); return }
            self.printReply = reply
            self.printPath = dest?.path ?? ""
            let a4 = NSRect(x: 0, y: 0, width: 794, height: 1123)
            let win = NSWindow(contentRect: a4, styleMask: [.borderless], backing: .buffered, defer: false)
            win.isReleasedWhenClosed = false
            let w = WKWebView(frame: a4, configuration: WKWebViewConfiguration())
            w.navigationDelegate = self
            win.contentView = w
            self.printWin = win
            self.printWeb = w
            w.load(URLRequest(url: url))
            Log.write(toPDF ? "PDF 만들기 시작" : "인쇄 준비")
        }
        if toPDF { askSave(name: (b["name"] as? String) ?? "독서 노트.pdf", path: b["path"] as? String, done: go) } else { go(nil) }
    }

    func waitPrintReady(_ tries: Int = 0) {
        guard let w = printWeb else { return }
        w.evaluateJavaScript("window.__printReady === true") { v, _ in
            if (v as? Bool) == true || tries > 60 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { self.runPrint() }
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { self.waitPrintReady(tries + 1) }
            }
        }
    }

    func runPrint() {
        guard let w = printWeb else { return }
        let pi = (NSPrintInfo.shared.copy() as? NSPrintInfo) ?? NSPrintInfo()
        pi.paperSize = NSSize(width: 595.28, height: 841.89)
        pi.topMargin = 51; pi.bottomMargin = 57; pi.leftMargin = 51; pi.rightMargin = 51
        pi.horizontalPagination = .fit
        pi.verticalPagination = .automatic
        pi.isHorizontallyCentered = false
        pi.isVerticallyCentered = false
        let toPDF = !printPath.isEmpty
        if toPDF {
            pi.jobDisposition = .save
            pi.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL.rawValue] = URL(fileURLWithPath: printPath)
        }
        let op = w.printOperation(with: pi)
        op.showsPrintPanel = !toPDF
        op.showsProgressPanel = false
        op.view?.frame = w.bounds
        op.jobTitle = "InnerROAD 독서 노트"
        op.runModal(for: window, delegate: self, didRun: #selector(printDone(_:success:contextInfo:)), contextInfo: nil)
    }

    @objc func printDone(_ op: NSPrintOperation, success: Bool, contextInfo: UnsafeMutableRawPointer?) {
        let reply = printReply, path = printPath
        printReply = nil
        // 인쇄가 끝난 직후에는 맥이 아직 숨은 화면을 쓰고 있을 수 있어서, 잠시 뒤에 치워요
        let win = printWin, w = printWeb
        printWin = nil
        printWeb = nil
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
            w?.navigationDelegate = nil
            w?.stopLoading()
            win?.contentView = nil
            _ = win
        }
        let ok = success && (path.isEmpty || FileManager.default.fileExists(atPath: path))
        Log.write(path.isEmpty ? "인쇄 \(success ? "완료" : "취소")" : (ok ? "PDF 저장: \((path as NSString).lastPathComponent)" : "⚠️ PDF를 만들지 못했어요"))
        if path.isEmpty { reply?(["printed": success], nil) } else if ok { reply?(["path": path], nil) } else { reply?(nil, "PDF를 만들지 못했어요") }
    }

    // MARK: WKWebView

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === printWeb { waitPrintReady(); return }
        guard webView === web, let cur = webView.url, cur.host == "127.0.0.1" else { return }
        pageReady = true
        if !pendingOpen.isEmpty {
            let paths = pendingOpen
            pendingOpen = []
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in self?.callJS(self?.web, "drop", ["paths": paths]) }
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if webView === printWeb, let r = printReply {
            printReply = nil
            r(nil, "인쇄 화면을 열지 못했어요")
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = action.request.url else { decisionHandler(.allow); return }
        let scheme = u.scheme ?? ""
        if scheme == "about" || scheme == "data" || scheme == "blob" { decisionHandler(.allow); return }
        if u.host == "127.0.0.1" || u.host == "localhost" {
            // 화면 안의 '진단 정보 보기' 같은 링크는 브라우저로
            if u.path == "/diag" && action.navigationType == .linkActivated { NSWorkspace.shared.open(u); decisionHandler(.cancel); return }
            decisionHandler(.allow)
            return
        }
        if scheme == "file" { decisionHandler(.cancel); return }  // 화면에 파일을 떨어뜨려 생긴 이동은 막아요
        NSWorkspace.shared.open(u)  // 성경 사이트 등 바깥 주소는 기본 브라우저로
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = action.request.url, u.scheme == "http" || u.scheme == "https" { NSWorkspace.shared.open(u) }
        return nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard webView === web, pageURL != nil, !quitting else { return }
        Log.write("⚠️ 화면을 불러오지 못함: \(error.localizedDescription) → 다시 시도")
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in self?.reloadPage() }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        Log.write("⚠️ 화면 프로세스가 멈춤 → 다시 불러와요")
        if webView === web { reloadPage() } else if webView === quickWeb, let u = URL(string: base() + "#quick") { webView.load(URLRequest(url: u)) }
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert()
        a.messageText = message
        a.addButton(withTitle: "확인")
        a.beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert()
        a.messageText = message
        a.addButton(withTitle: "확인")
        a.addButton(withTitle: "취소")
        a.beginSheetModal(for: window) { r in completionHandler(r == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.beginSheetModal(for: window) { r in completionHandler(r == .OK ? panel.urls : nil) }
    }

    // MARK: 메뉴

    func buildMenu() {
        let main = NSMenu()
        func add(_ menu: NSMenu, _ title: String, _ sel: Selector?, _ key: String, _ mods: NSEvent.ModifierFlags = [.command], target: AnyObject? = nil) {
            let it = menu.addItem(withTitle: title, action: sel, keyEquivalent: key)
            it.keyEquivalentModifierMask = mods
            if let t = target { it.target = t }
        }

        let appItem = NSMenuItem(); main.addItem(appItem)
        let appMenu = NSMenu()
        add(appMenu, "InnerROAD에 관하여", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), "")
        appMenu.addItem(NSMenuItem.separator())
        add(appMenu, "설정…", #selector(menuSettings), ",", target: self)
        appMenu.addItem(NSMenuItem.separator())
        add(appMenu, "InnerROAD 가리기", #selector(NSApplication.hide(_:)), "h")
        add(appMenu, "기타 가리기", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option])
        add(appMenu, "모두 보기", #selector(NSApplication.unhideAllApplications(_:)), "")
        appMenu.addItem(NSMenuItem.separator())
        add(appMenu, "InnerROAD 종료", #selector(NSApplication.terminate(_:)), "q")
        appItem.submenu = appMenu

        let fileItem = NSMenuItem(); main.addItem(fileItem)
        let file = NSMenu(title: "파일")
        add(file, "적어 넣기", #selector(menuWrite), "n", target: self)
        add(file, "빠르게 적기 창", #selector(menuQuick), "", target: self)
        add(file, "사진에서 문장 가져오기…", #selector(menuOCR), "", target: self)
        add(file, "서랍장으로", #selector(menuHome), "", target: self)
        file.addItem(NSMenuItem.separator())
        add(file, "창 닫기", #selector(NSWindow.performClose(_:)), "w")
        fileItem.submenu = file

        let editItem = NSMenuItem(); main.addItem(editItem)
        let edit = NSMenu(title: "편집")
        add(edit, "실행 취소", Selector(("undo:")), "z")
        add(edit, "실행 복귀", Selector(("redo:")), "z", [.command, .shift])
        edit.addItem(NSMenuItem.separator())
        add(edit, "오려두기", #selector(NSText.cut(_:)), "x")
        add(edit, "복사하기", #selector(NSText.copy(_:)), "c")
        add(edit, "붙여넣기", #selector(NSText.paste(_:)), "v")
        add(edit, "모두 선택", #selector(NSText.selectAll(_:)), "a")
        edit.addItem(NSMenuItem.separator())
        add(edit, "찾기", #selector(menuFind), "f", target: self)
        editItem.submenu = edit

        let viewItem = NSMenuItem(); main.addItem(viewItem)
        let view = NSMenu(title: "보기")
        add(view, "전체 화면", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])
        view.addItem(NSMenuItem.separator())
        add(view, "진단 정보 보기", #selector(openDiag), "", target: self)
        viewItem.submenu = view

        let winItem = NSMenuItem(); main.addItem(winItem)
        let win = NSMenu(title: "윈도우")
        add(win, "최소화", #selector(NSWindow.performMiniaturize(_:)), "m")
        add(win, "확대/축소", #selector(NSWindow.performZoom(_:)), "")
        win.addItem(NSMenuItem.separator())
        add(win, "InnerROAD 창 보기", #selector(showMain), "", target: self)
        winItem.submenu = win

        NSApp.mainMenu = main
        NSApp.windowsMenu = win
    }
}

// MARK: - 시작

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
