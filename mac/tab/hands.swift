// Jarvis's eyes and hands on this Mac: a picture of the window in front, what it says, and pressing or typing in it.
// Every action is checked here, in the app, right before it happens. The server can ask, but this is what decides.
import AppKit
import Carbon.HIToolbox
import ScreenCaptureKit
import UniformTypeIdentifiers

/* Apps Jarvis never presses or types in, matched by the start of their bundle id or by name. The Jarvis apps are here too, so he cannot answer his own questions. */
let offLimits = ["com.apple.systempreferences", "com.apple.settings", "com.apple.keychainaccess", "com.apple.passwords", "com.1password", "com.agilebits", "com.bitwarden", "com.lastpass", "com.dashlane", "com.apple.terminal", "com.googlecode.iterm2", "dev.warp", "com.mitchellh.ghostty", "net.kovidgoyal.kitty", "org.alacritty", "com.github.wez.wezterm", "co.zeit.hyper", "com.anthropic.", "com.apple.securityagent", "com.apple.coreservicesuiagent", "com.apple.coreservices.uiagent", "com.apple.usernotificationcenter", "com.apple.localauthentication", "com.apple.accessibility.universalaccessauthwarn", "com.apple.tccd", "com.apple.loginwindow", "local.vesper."]
let offNames: Set<String> = ["system settings", "system preferences", "keychain access", "passwords", "1password", "1password 7", "bitwarden", "lastpass", "dashlane", "terminal", "iterm", "iterm2", "warp", "ghostty", "claude", "securityagent", "coreservicesuiagent", "usernotificationcenter"]
/* Password managers are not looked at either. */
let vaults = ["com.apple.keychainaccess", "com.apple.passwords", "com.1password", "com.agilebits", "com.bitwarden", "com.lastpass", "com.dashlane", "com.apple.securityagent"]
func blocked(_ id: String, _ name: String) -> Bool { let i = id.lowercased(); return offLimits.contains { i.hasPrefix($0) } || offNames.contains(name.lowercased()) }
func vault(_ id: String, _ name: String) -> Bool { let i = id.lowercased(); return vaults.contains { i.hasPrefix($0) } || ["passwords", "keychain access", "1password", "bitwarden", "lastpass", "dashlane"].contains(name.lowercased()) }
/* A field that holds a secret even when it is being shown as plain text. */
let secret = try! NSRegularExpression(pattern: "\\b(password|passcode|passphrase|cvv|cvc|security code|card number|credit card|social security|ssn|verification code|one.time code|routing number|account number)\\b", options: .caseInsensitive)
func isSecret(_ s: String) -> Bool { secret.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) != nil }

struct Target { var pid: pid_t, app: String, bundle: String
  init(_ a: NSRunningApplication) { pid = a.processIdentifier; app = a.localizedName ?? ""; bundle = a.bundleIdentifier ?? "" } }
struct Item { let el: AXUIElement, role: String, label: String, secure: Bool }

// Small helpers around the accessibility tree.
func ax(_ e: AXUIElement, _ a: String) -> AnyObject? { var v: AnyObject?; return AXUIElementCopyAttributeValue(e, a as CFString, &v) == .success ? v : nil }
func axEl(_ e: AXUIElement, _ a: String) -> AXUIElement? { guard let v = ax(e, a), CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }; return (v as! AXUIElement) }
func str(_ v: Any?) -> String { ((v as? String) ?? (v as? NSAttributedString)?.string ?? (v as? NSNumber)?.stringValue ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }
func settable(_ e: AXUIElement, _ a: String) -> Bool { var b: DarwinBoolean = false; return AXUIElementIsAttributeSettable(e, a as CFString, &b) == .success && b.boolValue }
func pid(_ e: AXUIElement) -> pid_t { var p: pid_t = 0; AXUIElementGetPid(e, &p); return p }
let wanted = ["AXRole", "AXSubrole", "AXTitle", "AXDescription", "AXValue", "AXPosition", "AXSize", "AXEnabled", "AXChildren", "AXPlaceholderValue", "AXHidden", "AXHelp"]
struct Facts {
  var role = "", sub = "", title = "", desc = "", value: AnyObject?, frame: CGRect?, enabled = true, kids: [AXUIElement] = [], hint = "", hidden = false, help = ""
  init(_ e: AXUIElement) {
    var got: CFArray?; guard AXUIElementCopyMultipleAttributeValues(e, wanted as CFArray, AXCopyMultipleAttributeOptions(), &got) == .success, let v = got as? [AnyObject], v.count == wanted.count else { return }
    func s(_ i: Int) -> String { v[i] is String || v[i] is NSAttributedString ? str(v[i]) : "" }
    role = s(0); sub = s(1); title = s(2); desc = s(3); hint = s(9); help = s(11)
    if CFGetTypeID(v[4]) != AXValueGetTypeID() || AXValueGetType(v[4] as! AXValue) != .axError { value = v[4] is NSNull ? nil : v[4] }
    var p = CGPoint.zero, z = CGSize.zero
    if CFGetTypeID(v[5]) == AXValueGetTypeID(), CFGetTypeID(v[6]) == AXValueGetTypeID(), AXValueGetValue(v[5] as! AXValue, .cgPoint, &p), AXValueGetValue(v[6] as! AXValue, .cgSize, &z) { frame = CGRect(origin: p, size: z) }
    enabled = (v[7] as? NSNumber)?.boolValue ?? true; kids = (v[8] as? [AXUIElement]) ?? []; hidden = (v[10] as? NSNumber)?.boolValue ?? false
  }
  var types: Bool { ["AXTextField", "AXTextArea", "AXComboBox", "AXSearchField"].contains(role) }
  var secure: Bool { sub == "AXSecureTextField" || role == "AXSecureTextField" || (types && isSecret([title, desc, hint].joined(separator: " "))) }
  /* The words on it: its own, or those of what is inside it. A field's contents are never used as its name. */
  func label(_ e: AXUIElement) -> String {
    for s in [title, desc, hint] where !s.isEmpty { return String(s.prefix(160)) }
    if let t = axEl(e, "AXTitleUIElement") { let s = str(ax(t, "AXValue")).isEmpty ? str(ax(t, "AXTitle")) : str(ax(t, "AXValue")); if !s.isEmpty { return String(s.prefix(160)) } }
    if types { return String(help.prefix(160)) }
    var out: [String] = []; func dig(_ k: [AXUIElement], _ d: Int) { for c in k.prefix(8) where out.joined().count < 120 { let f = Facts(c), s = f.role == "AXStaticText" ? str(f.value) : f.title.isEmpty ? f.desc : f.title; if !s.isEmpty { out.append(s) } else if d > 0 && !f.types { dig(f.kids, d - 1) } } }
    dig(kids, 3); return String((out.isEmpty ? help : out.joined(separator: " ")).prefix(160))
  }
}
let presses: Set<String> = ["AXButton", "AXLink", "AXCheckBox", "AXRadioButton", "AXPopUpButton", "AXMenuButton", "AXComboBox", "AXTextField", "AXTextArea", "AXSearchField", "AXSlider", "AXDisclosureTriangle", "AXIncrementor", "AXTab", "AXSwitch", "AXMenuItem", "AXColorWell", "AXSegmentedControl", "AXDateField"]

final class Hands {
  let queue = DispatchQueue(label: "hands", qos: .userInitiated), lock = NSLock()
  private var halted = false, aim: Target?, table: [Int: Item] = [:], gen = 0, woken: Set<pid_t> = [], acted = Date.distantPast
  var willAct: () -> Void = {}
  var stopped: Bool { get { lock.withLock { halted } } set { lock.withLock { halted = newValue } } }
  var target: Target? { get { lock.withLock { aim } } set { lock.withLock { aim = newValue } } }

  init() {
    // If something Jarvis pressed brings another app forward, that is the one he carries on in. If you switch yourself, he stays where he was.
    NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { [weak self] n in
      guard let s = self, let a = n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication, a.processIdentifier != getpid(), s.lock.withLock({ Date().timeIntervalSince(s.acted) < 2.5 }) else { return }; s.target = Target(a) }
  }
  static func front() -> Target? { NSWorkspace.shared.frontmostApplication.flatMap { $0.processIdentifier == getpid() ? nil : Target($0) } }
  func current() throws -> Target { if let t = target, NSRunningApplication(processIdentifier: t.pid)?.isTerminated == false { return t }; guard let f = Hands.front() else { throw Oops("no-app") }; target = f; return f }
  var access: Bool { AXIsProcessTrusted() }
  var screen: Bool { CGPreflightScreenCaptureAccess() }

  func root(_ t: Target, wait: Float = 1) -> AXUIElement { let a = AXUIElementCreateApplication(t.pid); AXUIElementSetMessagingTimeout(a, wait); return a }
  func window(_ a: AXUIElement) -> AXUIElement? { axEl(a, "AXFocusedWindow") ?? axEl(a, "AXMainWindow") ?? (ax(a, "AXWindows") as? [AXUIElement])?.first }
  func title(_ t: Target) -> String {
    if access, let w = window(root(t, wait: 0.3)) { let s = str(ax(w, "AXTitle")); if !s.isEmpty { return s } }
    return (sheet(t)?[kCGWindowName as String] as? String) ?? ""
  }
  /* The app's frontmost ordinary window, according to the window server. */
  func sheet(_ t: Target) -> [String: Any]? {
    (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]])?.first { w in
      guard (w[kCGWindowOwnerPID as String] as? pid_t) == t.pid, (w[kCGWindowLayer as String] as? Int) == 0, (w[kCGWindowAlpha as String] as? Double ?? 1) > 0.05, let b = w[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b) else { return false }; return r.width >= 120 && r.height >= 90 }
  }
  func link(_ s: String) -> String? { let l = s.lowercased(); return l.hasPrefix("http://") || l.hasPrefix("https://") ? s : nil }
  func address(_ e: AXUIElement) -> String? { if let u = ax(e, "AXURL") as? URL, let s = link(u.absoluteString) { return s }; return link(str(ax(e, "AXDocument"))) }
  func url(_ t: Target) -> String? {
    guard access, let w = window(root(t, wait: 0.5)) else { return nil }; if let u = address(w) { return u }
    var line = [w], seen = 0; let end = Date().addingTimeInterval(0.6)
    while !line.isEmpty, seen < 500, Date() < end { let e = line.removeFirst(); seen += 1; if str(ax(e, "AXRole")) == "AXWebArea" { if let u = address(e) { return u } }; line += (ax(e, "AXChildren") as? [AXUIElement]) ?? [] }
    return nil
  }
  func about(_ t: Target) -> [String: Any] { var r: [String: Any] = ["app": t.app, "bundle": t.bundle, "pid": Int(t.pid), "title": title(t)]; if let u = url(t) { r["url"] = u }; return r }

  // Looking.
  func picture() async throws -> [String: Any] {
    guard screen else { throw Oops("need-screen") } // asking without it would put up the system's prompt
    let t = try current(); if vault(t.bundle, t.app) { throw Oops("blocked") }
    guard let s = sheet(t), let id = s[kCGWindowNumber as String] as? CGWindowID else { throw Oops("no-window") }
    let all = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true); guard let w = all.windows.first(where: { $0.windowID == id }) else { throw Oops("no-window") }
    let f = SCContentFilter(desktopIndependentWindow: w), c = SCStreamConfiguration(), px = CGFloat(f.pointPixelScale), k = min(px, 1400 / max(w.frame.width, w.frame.height))
    c.width = max(1, Int((w.frame.width * k).rounded(.down))); c.height = max(1, Int((w.frame.height * k).rounded(.down))); c.showsCursor = false; c.ignoreShadowsSingleWindow = true; c.captureResolution = .best
    let img = try await SCScreenshotManager.captureImage(contentFilter: f, configuration: c)
    guard let j = NSBitmapImageRep(cgImage: img).representation(using: .jpeg, properties: [.compressionFactor: 0.7]) else { throw Oops("no-picture") }
    return ["jpeg": j.base64EncodedString(), "width": img.width, "height": img.height, "app": t.app, "title": title(t), "frame": box(w.frame)]
  }
  func box(_ r: CGRect) -> [String: Int] { ["x": Int(r.minX.isFinite ? r.minX : 0), "y": Int(r.minY.isFinite ? r.minY : 0), "w": Int(min(99999, r.width)), "h": Int(min(99999, r.height))] }

  /* Chrome and apps built on it only describe their pages once they are asked to. */
  func wake(_ t: Target, _ a: AXUIElement) {
    guard !woken.contains(t.pid) else { return }; woken.insert(t.pid)
    let b = t.bundle.lowercased(), chrome = ["com.google.chrome", "org.chromium", "com.microsoft.edgemac", "com.brave.", "company.thebrowser.", "com.vivaldi", "com.operasoftware", "ai.perplexity.comet", "com.openai.atlas"].contains { b.hasPrefix($0) }
    let electron = AXUIElementSetAttributeValue(a, "AXManualAccessibility" as CFString, kCFBooleanTrue) == .success; if chrome { AXUIElementSetAttributeValue(a, "AXEnhancedUserInterface" as CFString, kCFBooleanTrue) }
    guard chrome || electron else { return }; let end = Date().addingTimeInterval(2.2); var last = -1
    while Date() < end { // until the page is there and has stopped growing
      Thread.sleep(forTimeInterval: 0.25); guard let w = window(a) else { continue }; var line = [w], n = 0, web = false
      while !line.isEmpty, n < 260, Date() < end { let e = line.removeFirst(); n += 1; if str(ax(e, "AXRole")) == "AXWebArea" { web = true }; line += (ax(e, "AXChildren") as? [AXUIElement]) ?? [] }
      if web && n == last && n > 12 { return }; last = n
    }
  }
  func read(_ most: Int) throws -> [String: Any] {
    guard access else { throw Oops("need-access") }
    let t = try current(); if vault(t.bundle, t.app) { throw Oops("blocked") }
    let a = root(t); wake(t, a); guard let w = window(a) else { throw Oops("no-window") }
    let end = Date().addingTimeInterval(4), whole = Facts(w).frame ?? CGRect(x: -1e5, y: -1e5, width: 2e5, height: 2e5), cap = min(12000, max(200, most)); var page: String?, area: CGFloat = 0
    var text = "", more = "", prev = CGRect.null, items: [[String: Any]] = [], found: [Int: Item] = [:], later: [(AXUIElement, Facts)] = [], nodes = 0
    func add(_ s: String, _ f: CGRect?, _ into: inout String) {
      guard !s.isEmpty, into.count < cap else { return }; let r = f ?? .null
      if !into.isEmpty { into += !prev.isNull && !r.isNull && r.minX >= prev.maxX - 2 && abs(r.midY - prev.midY) < max(4, min(r.height, prev.height) * 0.6) ? " " : "\n" }; into += s; prev = r
    }
    func visit(_ e: AXUIElement, _ f: Facts, _ view: CGRect, _ deep: Int, _ off: Bool, _ web: Bool = false) {
      nodes += 1; guard nodes < 9000, deep < 70, Date() < end, !f.hidden, f.role != "AXMenuBar" else { return }; var view = view
      if let r = f.frame, r.width > 1, r.height > 1 {
        if !off && !r.intersects(view) { if later.count < 400 { later.append((e, f)) }; return }
        if ["AXScrollArea", "AXWebArea"].contains(f.role) && !off { view = view.intersection(r) }
        if f.role == "AXWebArea", !off { let z = r.intersection(whole); if z.width * z.height > area { area = z.width * z.height; page = address(e) ?? page } }
      }
      let secure = f.secure
      if !off, let r = f.frame, r.width > 3, r.height > 3, items.count < 250, presses.contains(f.role) || (["AXGroup", "AXImage", "AXCell", "AXRow"].contains(f.role) && !(f.title + f.desc).isEmpty && can(e)) {
        let n = items.count + 1, label = f.label(e), hide = secure || (f.types && isSecret(label)), z = box(r); var i: [String: Any] = ["n": n, "role": String(f.role.dropFirst(2)).lowercased(), "label": label, "enabled": f.enabled, "x": z["x"]!, "y": z["y"]!, "w": z["w"]!, "h": z["h"]!]
        if hide { i["secure"] = true } else if f.role != "AXButton" && f.role != "AXLink" { let v = str(f.value); if !v.isEmpty { i["value"] = String(v.prefix(300)) } }
        items.append(i); found[n] = Item(el: e, role: f.role, label: label, secure: hide); if hide { return }
      }
      if secure { return } // nothing inside a secret field is looked at
      switch f.role {
      case "AXStaticText": if off { add(str(f.value).isEmpty ? f.title : str(f.value), f.frame, &more) } else { add(str(f.value).isEmpty ? f.title : str(f.value), f.frame, &text) }; return
      case "AXTextArea", "AXTextField", "AXComboBox": var s = str(f.value)
        if s.count > 3000, !off, let v = ax(e, "AXVisibleCharacterRange"), CFGetTypeID(v) == AXValueGetTypeID() { var r = CFRange(); if AXValueGetValue(v as! AXValue, .cfRange, &r), r.length > 0 { let whole = str(f.value) as NSString, from = max(0, min(r.location, whole.length)); s = whole.substring(with: NSRange(location: from, length: min(r.length, whole.length - from))); add(whole.substring(from: min(whole.length, from + r.length)), nil, &more); prev = .null } }
        if off { add(s, f.frame, &more) } else { add(s, f.frame, &text) }; if !s.isEmpty { return }
      case "AXImage": if f.desc.count > 2 { if off { add("[image: \(f.desc)]", f.frame, &more) } else { add("[image: \(f.desc)]", f.frame, &text) } }
      default: break }
      var kids = f.kids.map { ($0, Facts($0)) }; let web = web || f.role == "AXWebArea"
      if !web && kids.count > 1 && kids.count < 60 { kids = kids.enumerated().sorted { a, b in let p = a.element.1.frame ?? view, q = b.element.1.frame ?? view, u = (p.minY / 10).rounded(), v = (q.minY / 10).rounded(); return u != v ? u < v : p.minX != q.minX ? p.minX < q.minX : a.offset < b.offset }.map(\.element) } // native windows list their parts in any order; web pages are already in reading order
      for (k, g) in kids { visit(k, g, view, deep + 1, off, web) }
    }
    visit(w, Facts(w), whole, 0, false); prev = .null; for (e, f) in later where more.count < cap { visit(e, f, whole, 1, true) }
    let g: Int = lock.withLock { gen += 1; table = found; return gen }
    var r: [String: Any] = ["app": t.app, "bundle": t.bundle, "title": str(ax(w, "AXTitle")), "url": page ?? address(w) ?? "", "text": String(text.prefix(cap)), "items": items, "gen": g, "frame": box(whole)]; if !more.isEmpty { r["more"] = String(more.prefix(cap)) }; return r
  }
  func can(_ e: AXUIElement) -> Bool { var n: CFArray?; return AXUIElementCopyActionNames(e, &n) == .success && ((n as? [String])?.contains("AXPress") ?? false) }

  // Acting. `go` is the gate every press, key and scroll passes through, more than once.
  func go() throws { if stopped { throw Oops("stopped") } }
  @discardableResult func gate() throws -> Target {
    try go(); guard access else { throw Oops("need-access") }; let t = try current(); if blocked(t.bundle, t.app) || t.pid == getpid() { throw Oops("blocked") }
    if let f = Hands.front(), blocked(f.bundle, f.app), f.bundle.lowercased().contains("agent") || f.bundle.lowercased().contains("usernotificationcenter") { throw Oops("blocked") } // a system dialog is up
    willAct(); try go(); lock.withLock { acted = Date() }; return t
  }
  func item(_ n: Int, _ g: Int, _ t: Target) throws -> Item {
    let i: Item? = try lock.withLock { guard g == gen else { throw Oops("stale") }; return table[n] }; guard let i else { throw Oops("no-item") }; let f = Facts(i.el)
    guard !f.role.isEmpty, f.role == i.role, f.label(i.el) == i.label else { throw Oops("changed") }; guard f.enabled else { throw Oops("disabled") }
    let p = pid(i.el); if p == getpid() { throw Oops("blocked") }; if let a = NSRunningApplication(processIdentifier: p), blocked(a.bundleIdentifier ?? "", a.localizedName ?? "") { throw Oops("blocked") }; return i
  }
  func press(_ n: Int, _ g: Int) throws -> [String: Any] {
    let t = try gate(), i = try item(n, g, t); try go()
    if can(i.el) { let r = AXUIElementPerformAction(i.el, "AXPress" as CFString); if r != .actionUnsupported { if r == .success || r == .cannotComplete { return ["how": "press"] }; if r == .failure { return ["how": "press", "sure": false] }; throw Oops("press-failed") } } // cannotComplete: it worked, but opened a menu or dialog and did not answer in time. failure: some apps say this even when it worked, so never press twice
    AXUIElementPerformAction(i.el, "AXScrollToVisible" as CFString); try forward(t); guard let r = Facts(i.el).frame, r.width > 0 else { throw Oops("no-place") }; let p = CGPoint(x: r.midX, y: r.midY); try clear(p, t, i.el)
    let was = CGEvent(source: nil)?.location; for k in [CGEventType.leftMouseDown, .leftMouseUp] { if k == .leftMouseDown { try go() }; CGEvent(mouseEventSource: nil, mouseType: k, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap); Thread.sleep(forTimeInterval: 0.04) }
    if let was { CGWarpMouseCursorPosition(was) }; return ["how": "click"]
  }
  /* A click lands on whatever is on top, so make sure that is the right app and not a dialog or this tab. */
  func clear(_ p: CGPoint, _ t: Target, _ e: AXUIElement?) throws {
    var hit: AXUIElement?; guard AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(p.x), Float(p.y), &hit) == .success, let hit else { throw Oops("covered") }
    let h = pid(hit); if h != t.pid && (e == nil || h != pid(e!)) && NSRunningApplication(processIdentifier: h)?.bundleIdentifier?.hasPrefix("com.apple.WebKit") != true { throw Oops("covered") }
  }
  func forward(_ t: Target) throws {
    if NSWorkspace.shared.frontmostApplication?.processIdentifier == t.pid { return }; let a = root(t); AXUIElementSetAttributeValue(a, "AXFrontmost" as CFString, kCFBooleanTrue)
    for _ in 0..<15 { Thread.sleep(forTimeInterval: 0.05); try go(); if (ax(a, "AXFrontmost") as? Bool) == true { return } }; throw Oops("not-front")
  }
  func focus(_ t: Target) -> AXUIElement? { axEl(root(t), "AXFocusedUIElement") }
  func guarded(_ t: Target) throws { if IsSecureEventInputEnabled() { throw Oops("secure") }; if let f = focus(t) { let q = Facts(f); if q.secure || (q.types && isSecret(q.label(f))) { throw Oops("secure") } } }
  /* Keys go straight to the one app, so they cannot end up somewhere else or set off this tab's own shortcut. */
  static let mine: Int64 = 0x4A525653 // marks his own keys, so his Escape never counts as yours
  func tap(_ code: Int, _ flags: CGEventFlags, _ t: Target, _ chars: [UniChar]? = nil) { for d in [true, false] { guard let e = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(code), keyDown: d) else { continue }; e.flags = flags; e.setIntegerValueField(.eventSourceUserData, value: Hands.mine); if let chars { e.keyboardSetUnicodeString(stringLength: chars.count, unicodeString: chars) }; e.postToPid(t.pid) } }
  func type(_ n: Int?, _ g: Int, _ raw: String, _ replace: Bool) throws -> [String: Any] {
    let t = try gate(); if IsSecureEventInputEnabled() { throw Oops("secure") }; guard raw.count <= 20000 else { throw Oops("too-long") }
    let el: AXUIElement
    if let n { let i = try item(n, g, t); if i.secure || Facts(i.el).secure { throw Oops("secure") }; el = i.el; try go(); if !same(focus(t), el) { AXUIElementSetAttributeValue(el, "AXFocused" as CFString, kCFBooleanTrue); Thread.sleep(forTimeInterval: 0.12) } }
    else { guard let f = focus(t) else { throw Oops("no-field") }; el = f }
    try guarded(t); let role = str(ax(el, "AXRole")), one = role == "AXTextField" || role == "AXComboBox" || role == "AXSearchField", before = str(ax(el, "AXValue")), old = (ax(el, "AXValue") as? String) ?? ""
    var text = raw.replacingOccurrences(of: "\r\n", with: "\n"); while text.hasSuffix("\n") { text.removeLast() }; if one { text = text.replacingOccurrences(of: "\n", with: " ") }
    func put() throws -> Bool { try go(); try guarded(t); return settable(el, "AXValue") && AXUIElementSetAttributeValue(el, "AXValue" as CFString, (replace ? text : old + text) as CFString) == .success }
    let focused = same(focus(t), el) || n == nil
    if !focused || text.contains("\n") { if try put() { Thread.sleep(forTimeInterval: 0.1); if str(ax(el, "AXValue")) != before || text.isEmpty { return ["how": "value"] } }; if !focused { throw Oops("no-focus") } }
    try forward(t); try guarded(t); try go()
    if replace { tap(kVK_ANSI_A, .maskCommand, t); Thread.sleep(forTimeInterval: 0.05); if text.isEmpty { tap(kVK_Delete, [], t) } }
    else if settable(el, "AXSelectedTextRange") { var end = CFRange(location: old.utf16.count, length: 0); if let v = AXValueCreate(.cfRange, &end) { AXUIElementSetAttributeValue(el, "AXSelectedTextRange" as CFString, v) } }
    for (k, line) in text.components(separatedBy: "\n").enumerated() {
      if k > 0 { try go(); tap(kVK_Return, .maskShift, t) } // shift, so a chat box starts a new line instead of sending
      var part: [UniChar] = []; for ch in line { part += Array(String(ch).utf16); if part.count >= 12 { try send(part, t); part = [] } }; if !part.isEmpty { try send(part, t) }
    }
    if !text.isEmpty, settable(el, "AXValue") { Thread.sleep(forTimeInterval: 0.25); if str(ax(el, "AXValue")) == before, before != text { if try put() { return ["how": "value"] } } }
    return ["how": "keys"]
  }
  func send(_ p: [UniChar], _ t: Target) throws { try go(); if IsSecureEventInputEnabled() { throw Oops("secure") }; tap(0, [], t, p); Thread.sleep(forTimeInterval: 0.012) }
  func same(_ a: AXUIElement?, _ b: AXUIElement) -> Bool { a.map { CFEqual($0, b) } ?? false }
  func key(_ k: String, _ mods: [String]) throws {
    let plain = ["return": kVK_Return, "enter": kVK_Return, "tab": kVK_Tab, "escape": kVK_Escape, "up": kVK_UpArrow, "down": kVK_DownArrow, "left": kVK_LeftArrow, "right": kVK_RightArrow, "page_up": kVK_PageUp, "page_down": kVK_PageDown], cmd = ["f": kVK_ANSI_F, "l": kVK_ANSI_L, "t": kVK_ANSI_T, "a": kVK_ANSI_A, "c": kVK_ANSI_C], k = k.lowercased(), m = Set(mods.map { $0.lowercased() })
    let code: Int, flags: CGEventFlags; if m.isEmpty, let c = plain[k] { code = c; flags = [] } else if m == ["cmd"], let c = cmd[k] { code = c; flags = .maskCommand } else { throw Oops("not-allowed") }
    let t = try gate(); if code == kVK_Return || flags == .maskCommand { try guarded(t) }; try forward(t); try go(); tap(code, flags, t)
  }
  func scroll(_ dir: String, _ amount: Double) throws {
    guard let d = ["up": (0, 1), "down": (0, -1), "left": (1, 0), "right": (-1, 0)][dir] else { throw Oops("bad-direction") }; let t = try gate(); try forward(t)
    guard let s = sheet(t), let b = s[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b) else { throw Oops("no-window") }; let p = CGPoint(x: r.midX, y: r.midY); try clear(p, t, nil)
    for _ in 0..<Int(min(20, max(1, amount))) { try go(); let e = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 2, wheel1: Int32(d.1 * 100), wheel2: Int32(d.0 * 100), wheel3: 0); e?.location = p; e?.post(tap: .cghidEventTap); Thread.sleep(forTimeInterval: 0.03) }
  }

  // Opening things, through the system and never a shell.
  static func find(_ name: String) -> URL? {
    let want = name.lowercased().replacingOccurrences(of: ".app", with: "").trimmingCharacters(in: .whitespaces); guard !want.isEmpty, !want.contains("/") else { return nil }
    if want.contains("."), let u = NSWorkspace.shared.urlForApplication(withBundleIdentifier: name) { return u }
    let home = NSHomeDirectory(), fm = FileManager.default; var all: [URL] = []
    for d in ["/Applications", "/System/Applications", "/System/Applications/Utilities", "/Applications/Utilities", home + "/Applications", "/System/Library/CoreServices", "/System/Cryptexes/App/System/Applications"] { for f in (try? fm.contentsOfDirectory(atPath: d)) ?? [] { let u = URL(fileURLWithPath: d + "/" + f); if f.hasSuffix(".app") { all.append(u) } else if d.hasSuffix("/Applications"), !f.contains(".") { all += ((try? fm.contentsOfDirectory(atPath: u.path)) ?? []).filter { $0.hasSuffix(".app") }.map { u.appendingPathComponent($0) } } } }
    func n(_ u: URL) -> String { u.deletingPathExtension().lastPathComponent.lowercased() }
    let words = { (s: String) in Set(s.split(separator: " ").map(String.init)) }
    return all.first { n($0) == want } ?? all.first { fm.displayName(atPath: $0.path).lowercased().replacingOccurrences(of: ".app", with: "") == want } ?? all.filter { words(n($0)).isSuperset(of: words(want)) }.min { n($0).count < n($1).count }
  }
  func open(app name: String) async throws -> [String: Any] {
    guard let u = Hands.find(name) else { throw Oops("not-found") }; let c = NSWorkspace.OpenConfiguration(); c.activates = true
    let a = try await NSWorkspace.shared.openApplication(at: u, configuration: c); target = Target(a); return ["bundle": a.bundleIdentifier ?? "", "app": a.localizedName ?? "", "pid": Int(a.processIdentifier)]
  }
  func open(url s: String, app: String?) async throws -> [String: Any] {
    guard let u = URL(string: s), ["http", "https"].contains(u.scheme?.lowercased() ?? ""), u.host?.isEmpty == false else { throw Oops("bad-url") }; let c = NSWorkspace.OpenConfiguration(); c.activates = true
    let a: NSRunningApplication; if let app, !app.isEmpty { guard let w = Hands.find(app) else { throw Oops("not-found") }; a = try await NSWorkspace.shared.open([u], withApplicationAt: w, configuration: c) } else { a = try await NSWorkspace.shared.open(u, configuration: c) }
    target = Target(a); return ["bundle": a.bundleIdentifier ?? "", "app": a.localizedName ?? "", "pid": Int(a.processIdentifier)]
  }
}
