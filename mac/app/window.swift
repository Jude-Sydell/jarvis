// Jarvis as a Mac app: one black window around the page this Mac already serves. It notices when you sign back in,
// comes forward and has the page play its opening and speak. When the Mac locks, it goes quiet.
import AppKit
import WebKit

let home = URL(string: ProcessInfo.processInfo.environment["JARVIS_URL"] ?? "http://localhost:4477/")!
let prefs = UserDefaults.standard

/* A window that is allowed to cover the menu bar and still take the keyboard without a title bar. */
final class Window: NSWindow {
  var free = false
  override var canBecomeKey: Bool { true }
  override var canBecomeMain: Bool { true }
  override func constrainFrameRect(_ f: NSRect, to s: NSScreen?) -> NSRect { free ? f : super.constrainFrameRect(f, to: s) }
}

/* The page fills the whole window, so this clear strip along the top is what you take hold of to move it. The right end is left to the page's close button. */
final class Grip: NSView {
  override var mouseDownCanMoveWindow: Bool { true }
  override func acceptsFirstMouse(for e: NSEvent?) -> Bool { true }
  override func hitTest(_ p: NSPoint) -> NSView? { isHidden || !frame.contains(p) ? nil : self }
  var pull: ((NSEvent) -> Bool)?
  override func mouseDown(with e: NSEvent) { if pull?(e) == true { return }; if e.clickCount == 2 { window?.performZoom(nil) } else { window?.performDrag(with: e) } }
}
/* The Mac's own display, or whichever there is when the lid is shut. */
func ownScreen() -> NSScreen? { NSScreen.screens.first { s in (s.deviceDescription[.init("NSScreenNumber")] as? CGDirectDisplayID).map { CGDisplayIsBuiltin($0) != 0 } ?? false } ?? NSScreen.main }

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate, NSMenuItemValidation {
  var window: Window!, web: WKWebView!, ready = false, tries = 0, last = Date.distantPast
  let grip = Grip(); var covered = false, calm = Date.distantFuture, leaving = false, before: NSRunningApplication?
  let style: NSWindow.StyleMask = [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView]

  func applicationDidFinishLaunching(_ n: Notification) {
    prefs.register(defaults: ["open": true, "speak": true])
    let signin = CommandLine.arguments.contains("--signin"); if signin { last = Date() }
    let c = WKWebViewConfiguration(); c.mediaTypesRequiringUserActionForPlayback = []; c.userContentController.add(self, name: "jarvis")
    web = WKWebView(frame: .zero, configuration: c); web.navigationDelegate = self; web.uiDelegate = self
    web.underPageBackgroundColor = .black; web.setValue(false, forKey: "drawsBackground"); web.allowsMagnification = false
    note(signin && prefs.bool(forKey: "speak") ? "hello" : "intro")
    let area = ownScreen()?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 800)
    window = Window(contentRect: area, styleMask: style, backing: .buffered, defer: false)
    window.isReleasedWhenClosed = false; dress()
    window.backgroundColor = .black; window.appearance = NSAppearance(named: .darkAqua); window.minSize = NSSize(width: 420, height: 600)
    window.delegate = self
    let box = NSView(frame: NSRect(origin: .zero, size: area.size)); window.contentView = box
    web.frame = box.bounds; web.autoresizingMask = [.width, .height]; box.addSubview(web)
    grip.frame = NSRect(x: 0, y: box.bounds.height - 34, width: box.bounds.width - 72, height: 34); grip.autoresizingMask = [.width, .minYMargin]; box.addSubview(grip); grip.pull = { [unowned self] e in covered ? pulled(e) : false }
    place()
    menu(); if signin && prefs.bool(forKey: "speak") { cover() }; forward(); load()
    let d = DistributedNotificationCenter.default()
    d.addObserver(self, selector: #selector(unlocked), name: .init("com.apple.screenIsUnlocked"), object: nil, suspensionBehavior: .deliverImmediately)
    d.addObserver(self, selector: #selector(locked), name: .init("com.apple.screenIsLocked"), object: nil, suspensionBehavior: .deliverImmediately)
  }

  /* Where you last put the window. macOS sometimes opens it on another screen; those moves are put back, not remembered. */
  var spot: NSRect {
    if let s = prefs.string(forKey: "spot") { let r = NSRectFromString(s); if r.width > 300, NSScreen.screens.contains(where: { $0.frame.contains(NSPoint(x: r.midX, y: r.midY)) }) { return r } }
    return ownScreen()?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 800)
  }
  func place() { calm = Date().addingTimeInterval(1.5); window.setFrame(spot, display: true) }
  func keepSpot() { if window != nil, !covered, !leaving, Date() > calm, !window.isMiniaturized, window.isVisible, !window.styleMask.contains(.fullScreen) { prefs.set(NSStringFromRect(window.frame), forKey: "spot") } }
  func windowDidMove(_ n: Notification) { keepSpot() }
  func windowDidResize(_ n: Notification) { keepSpot() }
  func windowWillEnterFullScreen(_ n: Notification) { calm = .distantFuture }
  func dress() { window.title = "Jarvis"; window.titleVisibility = .hidden; window.titlebarAppearsTransparent = true; window.collectionBehavior = [.fullScreenPrimary] }
  /* For the rundown Jarvis takes the whole screen, over the menu bar and the Dock. Afterwards the window goes back to how it was. */
  func cover() {
    leaving = false; window.alphaValue = 1; guard !covered, !window.styleMask.contains(.fullScreen), let at = Optional(spot), let s = NSScreen.screens.first(where: { $0.frame.contains(NSPoint(x: at.midX, y: at.midY)) }) ?? ownScreen() else { return }
    covered = true; window.free = true
    window.styleMask = [.borderless]; window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]; window.hasShadow = false
    NSApp.presentationOptions = [.hideDock, .hideMenuBar]; window.setFrame(s.frame, display: true); window.makeFirstResponder(web)
  }
  /* A window in the Dock has to come out of it, unseen, before it can fill the screen. */
  func appear(_ full: Bool, _ then: @escaping () -> Void, _ tries: Int = 30) {
    leaving = false; if window.isMiniaturized, tries > 0 {
      if tries == 30 { window.alphaValue = full ? 0 : 1; window.deminiaturize(nil) }
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { self.appear(full, then, tries - 1) }; return
    }
    if full { cover() }; window.alphaValue = 1; forward(); then()
  }
  func uncover() {
    guard covered else { return }; covered = false; NSApp.presentationOptions = []
    window.styleMask = style; dress(); window.hasShadow = true; place(); window.free = false; window.makeFirstResponder(web)
  }
  /* Taking hold of the top while Jarvis fills the screen turns him back into a window under the pointer, which then follows it. */
  func pulled(_ e: NSEvent) -> Bool {
    let from = window.convertPoint(toScreen: e.locationInWindow); var off: NSPoint?
    while let n = window.nextEvent(matching: [.leftMouseDragged, .leftMouseUp]) {
      if n.type == .leftMouseUp { break }; let p = NSEvent.mouseLocation
      if off == nil {
        guard hypot(p.x - from.x, p.y - from.y) > 8 else { continue }
        let s = window.frame, w = s.width * 0.75, h = s.height * 0.78, x = p.x - (p.x - s.minX) / s.width * w; uncover(); leaving = false
        window.setFrame(NSRect(x: x, y: p.y + 14 - h, width: w, height: h), display: true); off = NSPoint(x: p.x - x, y: p.y - window.frame.minY)
      }
      calm = .distantPast; window.setFrameOrigin(NSPoint(x: p.x - off!.x, y: p.y - off!.y))
    }
    if off != nil { calm = .distantPast; keepSpot() }; return true
  }
  /* Fades out, then sits in the Dock, and whatever you were using is in front again. */
  func away() {
    if window.styleMask.contains(.fullScreen) { leaving = true; window.toggleFullScreen(nil); return }
    leaving = true
    NSAnimationContext.runAnimationGroup({ $0.duration = 0.45; window.animator().alphaValue = 0 }) { [self] in
      guard leaving else { window.alphaValue = 1; return }; uncover(); window.miniaturize(nil)
      if let b = before, !b.isTerminated, b.bundleIdentifier != Bundle.main.bundleIdentifier { b.activate() }; before = nil
      DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.leaving = false; self.window.alphaValue = 1 }
    }
  }
  func windowDidExitFullScreen(_ n: Notification) { calm = Date().addingTimeInterval(1.5); if leaving { away() } }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
    switch m.body as? String { case "minimize": away(); case "settle": uncover(); default: break }
  }

  /* What the page should do once it has loaded, left where it can find it. */
  func note(_ s: String) {
    let u = web.configuration.userContentController; u.removeAllUserScripts()
    u.addUserScript(WKUserScript(source: "window.jarvisNote='\(s)'", injectionTime: .atDocumentStart, forMainFrameOnly: true))
  }
  func load() { web.load(URLRequest(url: home, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)) }
  func forward() { if window.isMiniaturized { window.deminiaturize(nil) }; window.makeKeyAndOrderFront(nil); window.orderFrontRegardless(); NSApp.activate(ignoringOtherApps: true)
    if window.styleMask.contains(.fullScreen) { return }; calm = Date().addingTimeInterval(1.5)
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [self] in guard !window.isMiniaturized, !leaving else { return }; if covered { if let s = NSScreen.screens.first(where: { $0.frame.contains(NSPoint(x: spot.midX, y: spot.midY)) }), window.frame != s.frame { window.setFrame(s.frame, display: true) } } else if window.frame != spot { place() } } }
  func run(_ js: String) { web.evaluateJavaScript("window.jarvis && (\(js), 0)") { _, e in if let e { NSLog("page: %@", "\(e)") } } }

  @objc func unlocked() {
    guard prefs.bool(forKey: "open"), Date().timeIntervalSince(last) > 6 else { return }; last = Date()
    let speak = prefs.bool(forKey: "speak"), f = NSWorkspace.shared.frontmostApplication; if f?.bundleIdentifier != "com.apple.loginwindow" { before = f }
    appear(speak) { [self] in if ready { run(speak ? "jarvis.hello()" : "jarvis.intro()") } else { note(speak ? "hello" : "intro"); load() } }
  }
  @objc func locked() { if ready { run("jarvis.lock()") } }

  // The page. Jarvis can still be starting up right after the Mac has, so keep asking.
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { guard w.url?.host == home.host, w.url?.scheme == "http" else { return }; ready = true; tries = 0; note("intro"); window.makeFirstResponder(web) }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) {
    if (e as NSError).code == NSURLErrorCancelled { return }; ready = false; tries += 1
    if tries == 8 { uncover(); w.loadHTMLString("<body style='background:#000;color:#a3a3a3;font:16px system-ui;display:grid;place-items:center;height:95vh;margin:0'>Waiting for Jarvis to start", baseURL: nil) }
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { if !self.ready { self.load() } }
  }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { ready = false; uncover(); load() }
  // Links to anywhere else belong in the browser.
  func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler d: @escaping (WKNavigationActionPolicy) -> Void) {
    guard let u = a.request.url, a.targetFrame?.isMainFrame ?? true, u.scheme != "about", !(u.host == home.host && u.port == home.port) else { return d(.allow) }
    outside(u); d(.cancel)
  }
  func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? { if let u = a.request.url { outside(u) }; return nil }
  func outside(_ u: URL) { if ["http", "https", "mailto"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) } }

  func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows v: Bool) -> Bool { forward(); return false }

  func menu() {
    let bar = NSMenu()
    func add(_ title: String, _ items: [NSMenuItem]) { let i = NSMenuItem(), m = NSMenu(title: title); items.forEach(m.addItem); i.submenu = m; bar.addItem(i) }
    func it(_ t: String, _ a: Selector, _ k: String = "", _ own: Bool = false) -> NSMenuItem { let i = NSMenuItem(title: t, action: a, keyEquivalent: k); if own { i.target = self }; return i }
    add("Jarvis", [it("Give Me the Rundown", #selector(brief), "b", true), it("Play the Opening", #selector(opening), "", true), .separator(), it("Open When I Sign In", #selector(flipOpen), "", true), it("Speak When I Sign In", #selector(flipSpeak), "", true), .separator(), it("Hide Jarvis", #selector(NSApplication.hide(_:)), "h"), it("Quit Jarvis", #selector(NSApplication.terminate(_:)), "q")])
    add("Edit", [it("Undo", Selector(("undo:")), "z"), it("Cut", #selector(NSText.cut(_:)), "x"), it("Copy", #selector(NSText.copy(_:)), "c"), it("Paste", #selector(NSText.paste(_:)), "v"), it("Select All", #selector(NSText.selectAll(_:)), "a")])
    let full = it("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f"); full.keyEquivalentModifierMask = [.command, .control]
    add("Window", [it("Reload", #selector(again), "r", true), full, it("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), it("Close", #selector(NSWindow.performClose(_:)), "w")])
    NSApp.mainMenu = bar; NSApp.windowsMenu = bar.items.last?.submenu // macOS adds its own tiling and "Move to" screen choices here
  }
  func validateMenuItem(_ i: NSMenuItem) -> Bool {
    if i.action == #selector(flipOpen) { i.state = prefs.bool(forKey: "open") ? .on : .off }
    if i.action == #selector(flipSpeak) { i.state = prefs.bool(forKey: "speak") ? .on : .off; return prefs.bool(forKey: "open") }
    return true
  }
  @objc func brief() { appear(true) { self.run("jarvis.hello({full:true})") } }
  @objc func opening() { run("jarvis.intro()") }
  @objc func again() { load() }
  @objc func flipOpen() { prefs.set(!prefs.bool(forKey: "open"), forKey: "open") }
  @objc func flipSpeak() { prefs.set(!prefs.bool(forKey: "speak"), forKey: "speak") }
}
let app = NSApplication.shared, me = App(); app.delegate = me; app.setActivationPolicy(.regular); app.run()
