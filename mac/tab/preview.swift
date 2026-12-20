// `Tab --preview <dir>` draws every state and animation to PNG from the tab's own view, so its looks can be checked without recording the screen.
import AppKit

func preview(_ dir: URL) {
  try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
  let homework = "## Worked answers\n\n1. Solve 3x + 7 = 22. Subtract 7 from both sides to get 3x = 15, so **x = 5**.\n2. Factor x^2 - 5x + 6. Two numbers that multiply to 6 and add to -5 are -2 and -3, so it is **(x - 2)(x - 3)**.\n3. Area of a circle with radius 4: A = pi * r * r = 16 * pi, which is about **50.27 square units**.\n\n"
  func shoot(_ name: String, _ s: State, _ text: String, _ style: Style = .wave, notch: Bool = true, accent: NSColor = .white, calm: Bool = false, then: (TabView) -> Void = { _ in }, secs: CGFloat = 1.4) {
    let t = TabView(); t.style = style; t.accent = accent; t.calm = calm; t.preview = notch; t.show(s, text: text, yes: "Yes, send it", no: "Not now")
    let dt: CGFloat = 1 / 120; var at: CGFloat = 0
    func on(_ secs: CGFloat) { let end = at + secs; while at < end { if s == .listen || s == .speak { t.level = max(0, 0.5 + 0.42 * sin(at * 9) * cos(at * 3.1)) }; t.step(dt); at += dt } }
    on(secs); then(t); if secs >= 1.4 { on(0.6) }; t.panel.displayIfNeeded(); CATransaction.flush()
    let b = t.root.bounds, pad: CGFloat = 30, W = Int((b.width + 2 * pad) * 2), H = Int((b.height + 24) * 2), c = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    c.scaleBy(x: 2, y: 2); let full = CGRect(x: 0, y: 0, width: b.width + 2 * pad, height: b.height + 24); c.setFillColor(NSColor(srgbRed: 0.62, green: 0.67, blue: 0.74, alpha: 1).cgColor); c.fill(full); c.setFillColor(NSColor(white: 0.93, alpha: 1).cgColor); c.fill(CGRect(x: 0, y: full.height - 32, width: full.width, height: 32))
    c.translateBy(x: pad, y: full.height); c.scaleBy(x: 1, y: -1); t.root.layer!.render(in: c)
    try? NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])!.write(to: dir.appendingPathComponent(name + ".png")); t.link?.invalidate(); t.panel.orderOut(nil)
  }
  for s in Style.allCases { shoot("listen-\(s)", .listen, "Find this product for cheaper somewhere", s); shoot("think-\(s)", .think, "", s); shoot("work-\(s)", .work, "Comparing prices at three stores", s) }
  shoot("listen-empty-plain", .listen, "", notch: false); shoot("ask", .ask, "Send this reply to Ms. Alvarez? It says you’ll have the lab report in by Friday.", accent: NSColor(hex: "#7cc4ff")!)
  shoot("speak", .speak, "The same headphones are **$38 cheaper** at Best Buy, and they can be picked up today.", .bars); shoot("note-short", .note, homework, .wave); shoot("note-links", .note, "The best price I could verify is $198.00, sir.\n\n1. $198.00, shipping not shown\n\n[electronics.sony.com $198.00](https://electronics.sony.com/p/1)\n[target.com (check price)](https://www.target.com/p/2)", .wave); shoot("note-long", .note, String(repeating: homework, count: 5), .wave, then: { $0.scroll.contentView.scroll(to: NSPoint(x: 0, y: 120)); $0.feather() })
  shoot("stopped", .work, "Looking", then: { $0.show(.work, text: "Stopped", ended: true) }); shoot("calm-think", .think, "", .dots, calm: true); shoot("accent-dark", .listen, "A dark accent is lightened", .orbit, accent: NSColor(hex: "#1a1a8c")!.visible)
  for (i, s) in [0.04, 0.09, 0.15, 0.24, 0.4].enumerated() { shoot("open-\(i)", .listen, "", .bars, secs: CGFloat(s)) }
  shoot("close-mid", .listen, "Never mind", then: { $0.hide() ; for _ in 0..<14 { $0.step(1 / 120) } }, secs: 1.2)
}
