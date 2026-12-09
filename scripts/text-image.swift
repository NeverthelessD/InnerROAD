// 맥 빌드 서버 시험용: 한국어 문장이 적힌 책 쪽 사진(PNG)을 만들어요 — 글자 읽기(Vision) 시험에 써요
// swift scripts/text-image.swift <저장할 파일.png>
import AppKit

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "page.png"
let lines = ["단장 139", "사람들이 저마다 분주하게 움직이는 모습을", "곰곰이 생각하다가 나는 자주 이렇게 말했다.", "사람의 모든 불행은 방 안에 조용히", "머물지 못하는 데서 온다."]
let W = 1400, H = 1000
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: W, pixelsHigh: H, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
                           isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
NSColor(srgbRed: 0.95, green: 0.93, blue: 0.87, alpha: 1).setFill()
NSRect(x: 0, y: 0, width: W, height: H).fill()
let font = NSFont(name: "AppleMyungjo", size: 46) ?? NSFont.systemFont(ofSize: 46)
for (i, l) in lines.enumerated() {
    let attrs: [NSAttributedString.Key: Any] = [.font: i == 0 ? NSFont.systemFont(ofSize: 30) : font, .foregroundColor: NSColor(white: 0.18, alpha: 1)]
    (l as NSString).draw(at: NSPoint(x: 110, y: H - 160 - i * 140), withAttributes: attrs)
}
NSGraphicsContext.restoreGraphicsState()
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
print("ok \(out)")
