// The tab itself: a black shape that grows out of the notch (or the top edge), what it says, and its buttons.
// Nothing here takes the keyboard away from the app you are using.
import AppKit

enum State: String { case listen, think, work, ask, speak, note }

/* Saira is what the Jarvis page uses; without it, the Mac's own font. */
func face(_ size: CGFloat, _ w: NSFont.Weight = .regular) -> NSFont {
  if NSFont(name: "Saira", size: size) != nil, let f = NSFontManager.shared.font(withFamily: "Saira", traits: [], weight: w == .medium ? 6 : 5, size: size) { return f }
  return .systemFont(ofSize: size, weight: w)
}
extension NSColor {
  convenience init?(hex: String) { var s = hex.trimmingCharacters(in: .whitespaces); if s.hasPrefix("#") { s.removeFirst() }; if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
    guard s.count == 6, let n = UInt32(s, radix: 16) else { return nil }; self.init(srgbRed: CGFloat(n >> 16) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1) }
  var light: CGFloat { guard let c = usingColorSpace(.sRGB) else { return 1 }; let f = { (v: CGFloat) in v <= 0.04 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(c.redComponent) + 0.7152 * f(c.greenComponent) + 0.0722 * f(c.blueComponent) }
  /* A dark accent would vanish on black, so it is lightened until it can be seen. */
  var visible: NSColor { var c = self; for _ in 0..<12 where c.light < 0.16 { c = c.blended(withFraction: 0.15, of: .white) ?? .white }; return c }
}

final class Panel: NSPanel {
  override var canBecomeKey: Bool { false }
  override var canBecomeMain: Bool { false }
  override func constrainFrameRect(_ f: NSRect, to s: NSScreen?) -> NSRect { f }
}
class Flip: NSView { override var isFlipped: Bool { true }; override func acceptsFirstMouse(for e: NSEvent?) -> Bool { true } }
final class TextView: NSTextView { override func acceptsFirstMouse(for e: NSEvent?) -> Bool { true } }

final class Button: Flip {
  var label: String, icon: String?, main: Bool, hot = false, down = false, act: () -> Void = {}
  init(_ label: String, icon: String? = nil, main: Bool = false, _ act: @escaping () -> Void) {
    self.label = label; self.icon = icon; self.main = main; self.act = act; super.init(frame: .zero); wantsLayer = true; toolTip = nil
    addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .activeAlways, .inVisibleRect], owner: self))
  }
  required init?(coder: NSCoder) { fatalError() }
  var ink: NSColor { main ? .black : .white }
  var words: NSAttributedString { NSAttributedString(string: label, attributes: [.font: face(14, .medium), .foregroundColor: ink]) }
  var wide: CGFloat { ceil(words.size().width) + (icon == nil ? 32 : 49) }
  override func draw(_ r: NSRect) {
    guard let c = NSGraphicsContext.current?.cgContext else { return }
    if down { c.translateBy(x: bounds.midX, y: bounds.midY); c.scaleBy(x: 0.965, y: 0.94); c.translateBy(x: -bounds.midX, y: -bounds.midY) }
    (main ? NSColor(white: down ? 0.78 : hot ? 1 : 0.94, alpha: 1) : NSColor(white: down ? 0.32 : hot ? 0.25 : 0.17, alpha: 1)).setFill()
    NSBezierPath(roundedRect: bounds, xRadius: bounds.height / 2, yRadius: bounds.height / 2).fill()
    let full = words, s = full.size(), room = bounds.width - (icon == nil ? 24 : 45), w = min(ceil(s.width), room); var x = (bounds.width - w - (icon == nil ? 0 : 17)) / 2
    if let icon, let i = NSImage(systemSymbolName: icon, accessibilityDescription: nil)?.withSymbolConfiguration(.init(pointSize: 11, weight: .semibold).applying(.init(paletteColors: [ink]))) {
      i.draw(in: NSRect(x: x + 6 - i.size.width / 2, y: bounds.midY - i.size.height / 2, width: i.size.width, height: i.size.height), from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil); x += 17
    }
    full.draw(with: NSRect(x: x, y: (bounds.height - s.height) / 2, width: w + 1, height: s.height), options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine])
  }
  override func mouseEntered(with e: NSEvent) { hot = true; needsDisplay = true }
  override func mouseExited(with e: NSEvent) { hot = false; needsDisplay = true }
  override func mouseDown(with e: NSEvent) { down = true; needsDisplay = true }
  override func mouseDragged(with e: NSEvent) { let on = bounds.insetBy(dx: -10, dy: -10).contains(convert(e.locationInWindow, from: nil)); if on != down { down = on; needsDisplay = true } }
  override func mouseUp(with e: NSEvent) { if down { act() }; down = false; needsDisplay = true }
  override func resetCursorRects() { addCursorRect(bounds, cursor: .pointingHand) }
  override func isAccessibilityElement() -> Bool { true }
  override func accessibilityRole() -> NSAccessibility.Role? { .button }
  override func accessibilityLabel() -> String? { label }
  override func accessibilityPerformPress() -> Bool { act(); return true }
}

final class Meter: Flip { var paint: (CGContext, CGRect) -> Void = { _, _ in }
  override func draw(_ r: NSRect) { if let c = NSGraphicsContext.current?.cgContext { paint(c, bounds.insetBy(dx: 6, dy: 6)) } }
}

/* Where everything goes for one state. Positions count from the top left of the tab. */
struct Layout { var size = CGSize.zero, meter = CGRect.zero, text = CGRect.zero, buttons: [CGRect] = [], scrolls = false, top: CGFloat = 0 }

final class TabView: NSObject {
  let panel = Panel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  let root = Flip(), shade = CAShapeLayer(), skin = CAShapeLayer(), rim = CAShapeLayer(), clip = CAShapeLayer(), body = Flip(), held = Flip(), meter = Meter(), scroll = NSScrollView(), type = TextView(), fade = CAGradientLayer()
  var buttons: [Button] = [], link: CADisplayLink?, state = State.listen, text = "", yes = "Yes", no = "No", ended = false, open = false, level: CGFloat = 0
  var style = Style.wave, accent = NSColor.white, calm = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
  var voice = Voice(), w = Spring(0), h = Spring(0), mx = Spring(0), my = Spring(0), mw = Spring(0), mh = Spring(0), ma = Spring(0, response: 0.25), words = Spring(0, response: 0.2), seen = Spring(1, response: 0.25)
  var plan = Layout(), shown = Layout(), swap = false, rest = CGSize(width: 190, height: 0), inset: CGFloat = 14, tallest: CGFloat = 560, centre = CGPoint.zero, copied: DispatchWorkItem?
  var preview: Bool?, onStop = {}, onAnswer: (Bool) -> Void = { _ in }, onClose = {}

  override init() {
    super.init()
    panel.isOpaque = false; panel.backgroundColor = .clear; panel.hasShadow = false; panel.hidesOnDeactivate = false; panel.isReleasedWhenClosed = false; panel.animationBehavior = .none
    panel.level = NSWindow.Level(Int(CGWindowLevelForKey(.mainMenuWindow)) + 3); panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
    panel.sharingType = .none; panel.appearance = NSAppearance(named: .darkAqua); panel.title = "Jarvis"; panel.contentView = root
    for v in [root, body, held, meter, scroll] as [NSView] { v.wantsLayer = true }
    for l in [shade, skin, rim] { root.layer!.addSublayer(l) }
    shade.shadowColor = .black; shade.shadowOffset = CGSize(width: 0, height: 7); shade.shadowRadius = 13; skin.fillColor = .black
    rim.fillColor = nil; rim.strokeColor = NSColor(white: 1, alpha: 0.2).cgColor; rim.lineWidth = 1
    root.addSubview(body); body.layer!.mask = clip; body.addSubview(held); body.addSubview(meter); held.addSubview(scroll)
    scroll.drawsBackground = false; scroll.documentView = type; scroll.hasVerticalScroller = true; scroll.scrollerStyle = .overlay; scroll.autohidesScrollers = true; scroll.verticalScrollElasticity = .automatic; scroll.contentView.postsBoundsChangedNotifications = true
    type.drawsBackground = false; type.isEditable = false; type.isRichText = true; type.textContainerInset = .zero; type.textContainer!.lineFragmentPadding = 0; type.isVerticallyResizable = true; type.isHorizontallyResizable = false
    type.selectedTextAttributes = [.backgroundColor: NSColor(white: 1, alpha: 0.28), .foregroundColor: NSColor.white]
    meter.paint = { [unowned self] c, r in drawMeter(c, r, style, voice, accent) }
    NotificationCenter.default.addObserver(self, selector: #selector(feather), name: NSView.boundsDidChangeNotification, object: scroll.contentView)
    NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.accessibilityDisplayOptionsDidChangeNotification, object: nil, queue: .main) { [weak self] _ in self?.calm = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion }
  }

  // What it says. Answers may come with **bold** and headings; everything else, such as 2*3, is left exactly as written.
  func styled(_ s: State, _ raw: String) -> NSAttributedString {
    let empty = raw.isEmpty, t = empty ? ["listen": "Listening", "think": "Thinking", "work": "Working"][s.rawValue] ?? "" : raw
    let size: CGFloat = s == .note || s == .work ? 15 : s == .think ? 15 : 16.5, p = NSMutableParagraphStyle(); p.lineSpacing = s == .note ? 4 : 2.5; p.alignment = [.listen, .think, .speak].contains(s) && t.count < 130 ? .center : .left
    let dim = empty || s == .think, base: [NSAttributedString.Key: Any] = [.font: face(size, s == .note || s == .speak ? .regular : .medium), .foregroundColor: NSColor(white: dim ? 0.68 : s == .note ? 0.93 : 1, alpha: 1), .paragraphStyle: p]
    guard s == .note || s == .speak else { return NSAttributedString(string: t, attributes: base) }
    let out = NSMutableAttributedString(), lines = t.components(separatedBy: "\n")
    for (i, l) in lines.enumerated() {
      var line = l, at = base
      if let r = line.range(of: "^#{1,4} +", options: .regularExpression) { line.removeSubrange(r); let q = p.mutableCopy() as! NSMutableParagraphStyle; q.paragraphSpacingBefore = i == 0 ? 0 : 6; at[.font] = face(size + 1.5, .semibold); at[.paragraphStyle] = q }
      else if let r = line.range(of: "^ *([-*•]|\\d+[.)]) +", options: .regularExpression) { let mark = line[r].trimmingCharacters(in: .whitespaces), q = p.mutableCopy() as! NSMutableParagraphStyle; q.headIndent = 24; q.alignment = .left; q.tabStops = [NSTextTab(textAlignment: .left, location: 24)]; at[.paragraphStyle] = q; line = (["-", "*"].contains(mark) ? "•" : mark) + "\t" + line[r.upperBound...] }
      let a = NSMutableAttributedString(string: line + (i < lines.count - 1 ? "\n" : ""), attributes: at), bold = try! NSRegularExpression(pattern: "(?<![\\w*])\\*\\*(?=\\S)([^*\\n]+?)(?<=\\S)\\*\\*(?![\\w*])")
      for m in bold.matches(in: a.string, range: NSRange(location: 0, length: a.length)).reversed() { let inner = a.attributedSubstring(from: m.range(at: 1)).mutableCopy() as! NSMutableAttributedString; inner.addAttributes([.font: face(size, .semibold), .foregroundColor: NSColor.white], range: NSRange(location: 0, length: inner.length)); a.replaceCharacters(in: m.range, with: inner) }
      // [store $20](https://...) becomes a link that opens in your browser. Web addresses only.
      for m in try! NSRegularExpression(pattern: "\\[([^\\]\\n]+)\\]\\((https?://[^\\s)]+)\\)").matches(in: a.string, range: NSRange(location: 0, length: a.length)).reversed() { if let u = URL(string: (a.string as NSString).substring(with: m.range(at: 2))) { let t = a.attributedSubstring(from: m.range(at: 1)).mutableCopy() as! NSMutableAttributedString; t.addAttributes([.link: u, .underlineStyle: NSUnderlineStyle.single.rawValue, .toolTip: u.absoluteString], range: NSRange(location: 0, length: t.length)); a.replaceCharacters(in: m.range, with: t) } }
      out.append(a)
    }
    return out
  }
  func measure(_ a: NSAttributedString, _ wide: CGFloat) -> CGFloat {
    let s = NSTextStorage(attributedString: a), m = NSLayoutManager(), c = NSTextContainer(size: NSSize(width: wide, height: 1e6)); c.lineFragmentPadding = 0; m.addTextContainer(c); s.addLayoutManager(m); m.ensureLayout(for: c); return ceil(m.usedRect(for: c).height)
  }
  func lay() -> Layout {
    var l = Layout(); let a = styled(state, text), pad: CGFloat = 24, line: CGFloat = 23; l.top = inset
    func body(_ x: CGFloat, _ y: CGFloat, _ wide: CGFloat, _ most: CGFloat) -> CGFloat { let full = measure(a, wide), t = min(full, most); l.scrolls = full > most + 1; l.text = CGRect(x: x, y: y, width: wide, height: t); return t }
    switch state {
    case .listen, .think, .speak:
      let wide: CGFloat = state == .speak && text.count > 130 ? 520 : 440, m = style.tall, across: CGFloat = style.tall > 60 ? 130 : 300
      l.meter = CGRect(x: (wide - across) / 2, y: inset + 4, width: across, height: m); let t = body(pad + 6, inset + m + 14, wide - 2 * pad - 12, line * (state == .speak ? 11 : 4)); l.size = CGSize(width: wide, height: inset + m + 14 + t + 20)
    case .work:
      let b: CGFloat = ended ? 0 : 84, t = body(pad + 44, inset + 4, 460 - 2 * pad - 44 - (b > 0 ? b + 14 : 0), line * 3), row = max(34, t)
      l.text.origin.y += (row - t) / 2; l.meter = CGRect(x: pad, y: inset + 4 + (row - 30) / 2, width: 30, height: 30); if b > 0 { l.buttons = [CGRect(x: 460 - pad + 4 - b, y: inset + 4 + (row - 34) / 2, width: b, height: 34)] }
      l.size = CGSize(width: ended && t < 30 ? max(rest.width + 20, ceil(a.size().width) + 2 * pad + 48) : 460, height: inset + row + 22)
      if ended && t < 30 { let spare = (l.size.width - ceil(a.size().width) - 2 * pad - 44) / 2; l.meter.origin.x += spare; l.text.origin.x += spare }
    case .ask:
      let wide: CGFloat = 460, t = body(pad + 44, inset + 4, wide - 2 * pad - 44, line * 8), row = max(34, t), y = inset + 4 + row + 18, half = (wide - 2 * pad - 10) / 2
      l.text.origin.y += (row - t) / 2; l.meter = CGRect(x: pad, y: inset + 4 + (min(row, 34) - 30) / 2, width: 30, height: 30)
      if [no, yes].contains(where: { Button($0) {}.wide > half }) { l.buttons = [CGRect(x: pad, y: y + 46, width: wide - 2 * pad, height: 38), CGRect(x: pad, y: y, width: wide - 2 * pad, height: 38)]; l.size = CGSize(width: wide, height: y + 84 + 22) }
      else { l.buttons = [CGRect(x: pad, y: y, width: half, height: 38), CGRect(x: pad + half + 10, y: y, width: half, height: 38)]; l.size = CGSize(width: wide, height: y + 38 + 22) }
    case .note:
      let wide: CGFloat = 580, chrome = inset + 6 + 16 + 34 + 18, t = body(28, inset + 6, wide - 56, max(80, tallest - chrome)), y = inset + 6 + t + 16, c = Button("Close", icon: "xmark") {}.wide, k = Button("Copied", icon: "doc.on.doc") {}.wide
      l.buttons = [CGRect(x: wide - 20 - k, y: y, width: k, height: 34), CGRect(x: wide - 20 - k - 8 - c, y: y, width: c, height: 34)]; l.meter = CGRect(x: 28, y: y + 2, width: 30, height: 30); l.size = CGSize(width: wide, height: t + chrome)
    }
    return l
  }

  /* Puts the words and buttons for the current state in place. Called while they are faded out, or straight away when only the words changed. */
  func fill() {
    shown = plan; swap = false; let a = styled(state, text); held.frame = CGRect(x: 0, y: 0, width: plan.size.width, height: plan.size.height + 40)
    let keep = type.selectedRange(), same = type.string == a.string; scroll.frame = plan.text; if !same || type.frame.width != plan.text.width { type.frame = CGRect(origin: .zero, size: plan.text.size); type.textContainer!.size = NSSize(width: plan.text.width, height: 1e6); type.textStorage!.setAttributedString(a); type.sizeToFit() }
    type.linkTextAttributes = [.foregroundColor: NSColor.white, .cursor: NSCursor.pointingHand]; type.isSelectable = state == .note; if same && state == .note { type.setSelectedRange(keep) }; if !same { scrollTo(state == .listen) }
    buttons.forEach { $0.removeFromSuperview() }
    switch state {
    case .work: buttons = ended ? [] : [Button("Stop", icon: "stop.fill") { [unowned self] in onStop() }]
    case .ask: buttons = [Button(no) { [unowned self] in onAnswer(false) }, Button(yes, main: true) { [unowned self] in onAnswer(true) }]
    case .note: buttons = [Button("Copy", icon: "doc.on.doc", main: true) { [unowned self] in copy() }, Button("Close", icon: "xmark") { [unowned self] in onClose() }]
    default: buttons = [] }
    for (b, f) in zip(buttons, plan.buttons) { b.frame = f; held.addSubview(b) }
    feather()
  }
  func scrollTo(_ end: Bool) { scroll.contentView.scroll(to: NSPoint(x: 0, y: end ? max(0, type.frame.height - scroll.contentSize.height) : 0)); scroll.reflectScrolledClipView(scroll.contentView) }
  /* Long text melts away at the edge it continues past. */
  @objc func feather() {
    guard shown.scrolls, let l = scroll.layer else { scroll.layer?.mask = nil; return }
    let y = scroll.contentView.bounds.minY, H = scroll.bounds.height, more = type.frame.height - H - y, e = 22 / max(H, 45); CATransaction.begin(); CATransaction.setDisableActions(true)
    let a = NSColor(white: 0, alpha: 1 - min(1, max(0, y / 22))).cgColor, b = NSColor(white: 0, alpha: 1 - min(1, max(0, more / 22))).cgColor
    fade.frame = scroll.bounds; fade.colors = [a, CGColor.black, CGColor.black, b]; fade.locations = [0, NSNumber(value: e), NSNumber(value: 1 - e), 1]; if !l.isGeometryFlipped && !l.contentsAreFlipped() { fade.startPoint = CGPoint(x: 0.5, y: 1); fade.endPoint = CGPoint(x: 0.5, y: 0) } else { fade.startPoint = CGPoint(x: 0.5, y: 0); fade.endPoint = CGPoint(x: 0.5, y: 1) }
    l.mask = fade; CATransaction.commit()
  }
  /* Copies what you selected, or all of it exactly as it was sent. */
  func copy() {
    let r = type.selectedRange(), t = r.length > 0 ? (type.string as NSString).substring(with: r) : text; NSPasteboard.general.clearContents(); NSPasteboard.general.setString(t, forType: .string)
    guard let b = buttons.first, state == .note else { return }; b.label = "Copied"; b.icon = "checkmark"; b.needsDisplay = true; copied?.cancel()
    let w = DispatchWorkItem { b.label = "Copy"; b.icon = "doc.on.doc"; b.needsDisplay = true }; copied = w; DispatchQueue.main.asyncAfter(deadline: .now() + 1.4, execute: w)
  }

  /* The screen the pointer is on, and the size of its notch if it has one. */
  func settle(on s: NSScreen) {
    if let preview { rest = CGSize(width: 190, height: preview ? 32 : 0); inset = preview ? 38 : 16; tallest = 540; centre = CGPoint(x: 700, y: 900); return }
    let f = s.frame, notch = s.safeAreaInsets.top; centre = CGPoint(x: f.midX, y: f.maxY); tallest = floor(f.height * 0.6)
    if notch > 0, let l = s.auxiliaryTopLeftArea, let r = s.auxiliaryTopRightArea { rest = CGSize(width: r.minX - l.maxX, height: notch); inset = notch + 6; centre.x = (l.maxX + r.minX) / 2 } else { rest = CGSize(width: 190, height: 0); inset = 16 }
  }
  func show(_ s: State, text t: String?, yes y: String? = nil, no n: String? = nil, ended over: Bool = false) {
    if s == state && open && t != nil && t!.trimmingCharacters(in: .whitespacesAndNewlines) == text && over == ended && (s != .ask || ((y ?? "Yes") == yes && (n ?? "No") == no)) { return }
    let fresh = !open, moved = s != state || over != ended || s == .ask
    if fresh { settle(on: NSScreen.screens.first { NSMouseInRect(NSEvent.mouseLocation, $0.frame, false) } ?? NSScreen.main ?? NSScreen.screens[0]) }
    if t != nil || moved { text = (t ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }; state = s; ended = over; if s == .ask { yes = y?.isEmpty == false ? y! : "Yes"; no = n?.isEmpty == false ? n! : "No" }
    if s != .listen && s != .speak && s != .ask { level = 0 }
    open = true; plan = lay(); aim(); voice.busy.target = s == .think || (s == .work && !over) ? 1 : 0; ma.target = s == .note ? 0 : 1
    if preview == nil ? !panel.isVisible : fresh { // from shut
      let start = calm ? plan.size : rest; w.jump(start.width); h.jump(start.height); let from: [(ReferenceWritableKeyPath<TabView, Spring>, CGFloat)] = [(\.mx, plan.meter.minX - plan.size.width / 2), (\.my, plan.meter.minY), (\.mw, plan.meter.width), (\.mh, plan.meter.height)]; for (k, v) in from { self[keyPath: k].jump(v) }
      aim(); ma.jump(ma.target); words.jump(1); voice.past = voice.past.map { _ in 0 }; voice.e = 0; voice.rings = []; seen.jump(calm ? 0 : 1); fill(); fit(); place(); if preview == nil { panel.orderFrontRegardless() }
    } else if moved { swap = true; words.target = 0 } else { fill() }
    seen.target = 1; run()
  }
  func restyle(_ s: Style) { guard s != style else { return }; style = s; if open { plan = lay(); aim(); fill(); run() } }
  func aim() {
    w.response = 0.36; h.response = 0.36; w.damping = 0.84; h.damping = 0.8; w.target = plan.size.width; h.target = plan.size.height
    mx.target = plan.meter.minX - plan.size.width / 2; my.target = plan.meter.minY; mw.target = plan.meter.width; mh.target = plan.meter.height
    if calm { for k in [\TabView.w, \.h, \.mx, \.my, \.mw, \.mh] { self[keyPath: k].jump(self[keyPath: k].target) } }; fit()
  }
  func hide() {
    guard open else { return }; open = false; level = 0; if calm { seen.target = 0 } else { w.target = rest.width; h.target = rest.height; w.response = 0.3; h.response = 0.3; w.damping = 1; h.damping = 1 }; run()
  }
  /* The window is only ever as big as it has to be, so it never sits invisibly over something you want to click. */
  func fit(_ tight: Bool = false) {
    let side: CGFloat = 34, under: CGFloat = 44, W = max(plan.size.width, tight ? 0 : w.x, rest.width) + 2 * side, H = max(plan.size.height, tight ? 0 : h.x, 60) * (tight ? 1 : 1.06) + under
    let f = NSRect(x: (centre.x - W / 2).rounded(), y: centre.y - ceil(H), width: ceil(W / 2) * 2, height: ceil(H)); if panel.frame != f { panel.setFrame(f, display: false); place() }
  }
  func run() { if link == nil { link = root.displayLink(target: self, selector: #selector(tick)); link!.add(to: .main, forMode: .common) }; link!.isPaused = false }
  @objc func tick(_ l: CADisplayLink) { step(min(1 / 30, CGFloat(l.targetTimestamp - l.timestamp))) }
  func step(_ dt: CGFloat) {
    for k in [\TabView.w, \.h, \.mx, \.my, \.mw, \.mh] { self[keyPath: k].step(dt) }
    ma.step(dt * 1); words.step(dt); seen.step(dt); words.x = min(1, max(0, words.x)); voice.calm = calm; voice.heard = level; voice.step(dt)
    if swap && words.x < 0.1 { fill(); words.target = 1 }
    place()
    let moving = !(w.still && h.still && mx.still && my.still && words.x == words.target && seen.x == seen.target && ma.x == ma.target)
    if !open && (calm ? seen.x < 0.02 : h.x < rest.height + 0.6 && abs(w.x - rest.width) < 2) { panel.orderOut(nil); link?.isPaused = true; return }
    if !moving && !swap { fit(true); if state == .note { link?.isPaused = true } }
  }
  func shape(_ c: CGFloat, _ W: CGFloat, _ H: CGFloat, _ out: CGFloat, closed: Bool = true) -> CGPath {
    let l = c - W / 2, r = c + W / 2, f = min(10, H * 0.3) * out, q = min(mix(10, 28, out), H - f, W / 2), p = CGMutablePath(), k = q * 0.36
    p.move(to: CGPoint(x: l - f, y: 0)); p.addQuadCurve(to: CGPoint(x: l, y: f), control: CGPoint(x: l, y: 0)); p.addLine(to: CGPoint(x: l, y: H - q)); p.addCurve(to: CGPoint(x: l + q, y: H), control1: CGPoint(x: l, y: H - k), control2: CGPoint(x: l + k, y: H))
    p.addLine(to: CGPoint(x: r - q, y: H)); p.addCurve(to: CGPoint(x: r, y: H - q), control1: CGPoint(x: r - k, y: H), control2: CGPoint(x: r, y: H - k)); p.addLine(to: CGPoint(x: r, y: f)); p.addQuadCurve(to: CGPoint(x: r + f, y: 0), control: CGPoint(x: r, y: 0)); if closed { p.closeSubpath() }
    return p
  }
  func place() {
    CATransaction.begin(); CATransaction.setDisableActions(true); defer { CATransaction.commit() }
    let b = root.bounds, c = b.midX, H = max(0.5, h.x), W = max(20, w.x), out = smooth((H - rest.height) / 50), see = min(1, max(0, seen.x)), p = shape(c, W, H, out)
    for l in [shade, skin, rim, clip] { l.frame = b }; skin.path = p; clip.path = p; rim.path = shape(c, W - 1, H - 0.5, out, closed: false); rim.opacity = Float(out * see); shade.path = p; shade.shadowPath = p; shade.fillColor = .clear; shade.shadowOpacity = Float(0.4 * out * see); skin.opacity = Float(see)
    // The words come in once there is room for them, and leave first on the way out.
    let room = smooth((H - rest.height) / max(1, plan.size.height - rest.height) * 1.7 - 0.6) * see; body.frame = b; held.setFrameOrigin(NSPoint(x: (c - shown.size.width / 2).rounded(), y: 0)); held.alphaValue = words.x * room
    meter.alphaValue = min(1, max(0, ma.x)) * room; meter.frame = CGRect(x: c + mx.x - 6, y: my.x - 6, width: max(1, mw.x) + 12, height: max(1, mh.x) + 12); meter.isHidden = ma.x < 0.01; if !meter.isHidden { meter.needsDisplay = true }
  }
}
