// Jarvis Tab: press the shortcut and a small black tab drops from the top of the screen to show Jarvis is listening.
// It shows what he is doing, and it is how he sees and uses the app in front. All of it talks only to the Jarvis server on this Mac.
import AppKit
import Carbon.HIToolbox

let args = CommandLine.arguments, prefs = UserDefaults.standard
let codes: [String: Int] = ["space": kVK_Space, "return": kVK_Return, "tab": kVK_Tab, "up": kVK_UpArrow, "down": kVK_DownArrow, "left": kVK_LeftArrow, "right": kVK_RightArrow, "`": kVK_ANSI_Grave, "-": kVK_ANSI_Minus, "=": kVK_ANSI_Equal, "[": kVK_ANSI_LeftBracket, "]": kVK_ANSI_RightBracket, "\\": kVK_ANSI_Backslash, ";": kVK_ANSI_Semicolon, "'": kVK_ANSI_Quote, ",": kVK_ANSI_Comma, ".": kVK_ANSI_Period, "/": kVK_ANSI_Slash,
  "a": kVK_ANSI_A, "b": kVK_ANSI_B, "c": kVK_ANSI_C, "d": kVK_ANSI_D, "e": kVK_ANSI_E, "f": kVK_ANSI_F, "g": kVK_ANSI_G, "h": kVK_ANSI_H, "i": kVK_ANSI_I, "j": kVK_ANSI_J, "k": kVK_ANSI_K, "l": kVK_ANSI_L, "m": kVK_ANSI_M, "n": kVK_ANSI_N, "o": kVK_ANSI_O, "p": kVK_ANSI_P, "q": kVK_ANSI_Q, "r": kVK_ANSI_R, "s": kVK_ANSI_S, "t": kVK_ANSI_T, "u": kVK_ANSI_U, "v": kVK_ANSI_V, "w": kVK_ANSI_W, "x": kVK_ANSI_X, "y": kVK_ANSI_Y, "z": kVK_ANSI_Z,
  "0": kVK_ANSI_0, "1": kVK_ANSI_1, "2": kVK_ANSI_2, "3": kVK_ANSI_3, "4": kVK_ANSI_4, "5": kVK_ANSI_5, "6": kVK_ANSI_6, "7": kVK_ANSI_7, "8": kVK_ANSI_8, "9": kVK_ANSI_9,
  "f1": kVK_F1, "f2": kVK_F2, "f3": kVK_F3, "f4": kVK_F4, "f5": kVK_F5, "f6": kVK_F6, "f7": kVK_F7, "f8": kVK_F8, "f9": kVK_F9, "f10": kVK_F10, "f11": kVK_F11, "f12": kVK_F12, "f13": kVK_F13, "f14": kVK_F14, "f15": kVK_F15, "f16": kVK_F16, "f17": kVK_F17, "f18": kVK_F18, "f19": kVK_F19]

final class App: NSObject, NSApplicationDelegate {
  let link: Link, hands = Hands(), tab = TabView(); var hot: EventHotKeyRef?, esc: EventHotKeyRef?, pilotKey: EventHotKeyRef?, chosen = "", deaf = Date.distantPast, known: [String: Bool] = [:], watch: Timer?, stamp = 0, lastEsc = Date.distantPast
  init(_ l: Link) { link = l }

  func applicationDidFinishLaunching(_ n: Notification) {
    var kind = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
    InstallEventHandler(GetEventDispatcherTarget(), { _, e, _ in var id = EventHotKeyID(); GetEventParameter(e, EventParamName(kEventParamDirectObject), EventParamType(typeEventHotKeyID), nil, MemoryLayout<EventHotKeyID>.size, nil, &id); let n = id.id; DispatchQueue.main.async { n == 2 ? me.escape() : me.toggle(pilot: n == 3) }; return noErr }, 1, &kind, nil, nil)
    look(prefs.dictionary(forKey: "look") ?? [:]); if hot == nil { _ = shortcut("space", ["cmd", "shift"]) }
    RegisterEventHotKey(UInt32(kVK_Return), UInt32(cmdKey | shiftKey), EventHotKeyID(signature: 0x4A525653, id: 3), GetEventDispatcherTarget(), 0, &pilotKey) // ⌘⇧Return: straight into pilot mode
    tab.onStop = { [unowned self] in stop() }; tab.onClose = { [unowned self] in close() }
    tab.onAnswer = { [unowned self] y in link.event("answer", ["value": y ? "yes" : "no"]); put(.think, "") }
    hands.willAct = { [unowned self] in DispatchQueue.main.async { if !self.tab.open && !self.hands.stopped { self.put(.work, "") } } } // never act unseen: there must always be a Stop button
    link.onCommand = { [unowned self] m in take(m) }
    link.onUp = { [unowned self] on in if on { known = perms(); link.event("perms", known) } else { later(3) { if !self.link.up && self.tab.open && self.tab.state != .note { self.hands.stopped = true; self.lost() } } } }
    // Escape twice, anywhere: listen-only, so the key still reaches the app in front. While the tab is open its own Escape hotkey takes the key instead, and escape() counts it.
    NSEvent.addGlobalMonitorForEvents(matching: .keyDown) { [unowned self] e in if esc == nil, e.keyCode == UInt16(kVK_Escape), !e.isARepeat, e.cgEvent?.getIntegerValueField(.eventSourceUserData) != Hands.mine { if twice() { panic() } } }
    link.start()
  }

  // The shortcut, and Escape, which is only taken while the tab is open.
  func shortcut(_ key: String, _ mods: [String]) -> Bool {
    let bits = ["cmd": cmdKey, "command": cmdKey, "shift": shiftKey, "opt": optionKey, "option": optionKey, "alt": optionKey, "ctrl": controlKey, "control": controlKey], k = key == " " ? "space" : key.lowercased(), m = mods.reduce(0) { $0 | (bits[$1.lowercased()] ?? 0) }, name = "\(k)+\(m)"
    if name == chosen { return true }; guard let code = codes[k], m & (cmdKey | optionKey | controlKey) != 0 || k.count > 1 && k.hasPrefix("f") else { return false } // a bare letter would take it away from typing
    var r: EventHotKeyRef?; guard RegisterEventHotKey(UInt32(code), UInt32(m), EventHotKeyID(signature: 0x4A525653, id: 1), GetEventDispatcherTarget(), 0, &r) == noErr else { return false }
    if let hot { UnregisterEventHotKey(hot) }; hot = r; chosen = name; return true
  }
  func escapes(_ on: Bool) { if on, esc == nil { RegisterEventHotKey(UInt32(kVK_Escape), 0, EventHotKeyID(signature: 0x4A525653, id: 2), GetEventDispatcherTarget(), 0, &esc) } else if !on, let e = esc { UnregisterEventHotKey(e); esc = nil } }
  func later(_ s: Double, _ f: @escaping () -> Void) { DispatchQueue.main.asyncAfter(deadline: .now() + s, execute: f) }

  func put(_ s: State, _ text: String?, yes: String? = nil, no: String? = nil, ended: Bool = false) { stamp += 1; tab.show(s, text: text, yes: yes, no: no, ended: ended); escapes(true) }
  func away() { stamp += 1; tab.hide(); escapes(false) }
  func brief(_ text: String, _ s: Double) { put(.work, text, ended: true); let mine = stamp; later(s) { if self.stamp == mine { self.away() } } }
  func lost() { brief("Jarvis isn’t answering. He may still be starting up, so try again in a moment.", 3.5) }

  func toggle(pilot: Bool = false) {
    if tab.open { return close() }; deaf = .distantPast; let f = Hands.front(); hands.target = f
    guard link.up else { return lost() }; put(.listen, "")
    DispatchQueue.global(qos: .userInteractive).async { [self] in link.event("open", (f.map { ["app": $0.app, "bundle": $0.bundle, "pid": Int($0.pid), "title": hands.title($0)] } ?? [:]).merging(["pilot": pilot]) { $1 }) }
  }
  /* True on the second Escape within half a second, from either the hotkey or the global monitor. A third press starts over. Under 50 ms is one press seen twice, not two. */
  func twice() -> Bool { let gap = Date().timeIntervalSince(lastEsc); if gap < 0.05 { return false }; let hit = gap < 0.5; lastEsc = hit ? .distantPast : Date(); return hit }
  func escape() { if twice() { return panic() }; if tab.state == .work && !tab.ended || tab.state == .think { stop() } else { close() } }
  /* Both of these halt his hands here first, before the server has even heard about it. */
  func stop() { hands.stopped = true; deaf = Date().addingTimeInterval(1.2); link.event("stop"); brief("Stopped", 1.3) }
  func panic() { hands.stopped = true; deaf = Date().addingTimeInterval(1.2); link.event("panic"); brief("Stopped", 1.3) }
  func close() { hands.stopped = true; let busy = tab.state == .work && !tab.ended || tab.state == .think; deaf = Date().addingTimeInterval(1.2); away(); if busy { link.event("stop") }; link.event("close") }

  func look(_ m: [String: Any]) -> Void { _ = dress(m) }
  func dress(_ m: [String: Any]) -> Bool {
    if let a = m["accent"] as? String, let c = NSColor(hex: a) { tab.accent = c.visible }; if let a = m["anim"] as? String, let s = Style(rawValue: a) { tab.restyle(s) }
    guard let h = m["hotkey"] as? [String: Any], let k = h["key"] as? String else { return true }; return shortcut(k, h["mods"] as? [String] ?? [])
  }
  func perms() -> [String: Bool] { ["screen": hands.screen, "access": hands.access] }
  /* After asking, keep an eye out for the switch being flipped, and tell the server when it is. */
  func follow() { watch?.invalidate(); let end = Date().addingTimeInterval(180); watch = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [unowned self] t in let p = perms(); if p != known { known = p; link.event("perms", p) }; if Date() > end { t.invalidate() } } }

  func take(_ m: [String: Any]) {
    guard let cmd = m["cmd"] as? String else { return }; let id = m["id"]
    func done(_ r: Result<[String: Any], Error>) { if let id { link.reply(id, r) } }
    func num(_ k: String) -> Int? { (m[k] as? NSNumber)?.intValue }
    func work(_ f: @escaping () throws -> [String: Any]) { hands.queue.async { done(Result { try f() }) } }
    func wait(_ f: @escaping () async throws -> [String: Any]) { Task { do { done(.success(try await f())) } catch { done(.failure(error)) } } }
    let h = hands
    switch cmd {
    case "show":
      guard let s = State(rawValue: m["state"] as? String ?? "") else { return done(.failure(Oops("bad-state"))) }
      if Date() < deaf, [.listen, .think, .work].contains(s) { return done(.failure(Oops("stopped"))) } // a late message from before you closed it
      if !tab.open, h.target == nil || s == .listen { h.target = Hands.front() ?? h.target }
      if let l = m["level"] as? NSNumber { tab.level = min(1, max(0, l.doubleValue)) }; put(s, m["text"] as? String, yes: m["yes"] as? String, no: m["no"] as? String); done(.success([:]))
    case "level": tab.level = min(1, max(0, (m["level"] as? NSNumber)?.doubleValue ?? 0)); done(.success([:]))
    case "hide": away(); done(.success([:]))
    case "look": let ok = dress(m); prefs.set((prefs.dictionary(forKey: "look") ?? [:]).merging(m.filter { ["accent", "anim"].contains($0.key) && $0.value is String || $0.key == "hotkey" && ok && $0.value is [String: Any] }) { $1 }, forKey: "look"); done(ok ? .success([:]) : .failure(Oops("bad-hotkey")))
    case "resume": h.stopped = false; done(.success([:]))
    case "perms":
      switch m["ask"] as? String { case "screen": if !h.screen { CGRequestScreenCaptureAccess() }; follow()
        case "access": if !h.access { AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary) }; follow(); default: break }
      known = perms(); done(.success(known))
    case "front": DispatchQueue.global(qos: .userInitiated).async { done(Result { guard let f = Hands.front() else { throw Oops("no-app") }; return h.about(f) }) }
    case "screen": wait { try await h.picture() }
    case "read": let most = num("max") ?? 12000; work { try h.read(most) }
    case "press": guard let n = num("n"), let g = num("gen") else { return done(.failure(Oops("bad-item"))) }; work { try h.press(n, g) }
    case "type": let t = m["text"] as? String ?? "", r = m["replace"] as? Bool ?? false, n = num("n"), g = num("gen") ?? -1; work { try h.type(n, g, t, r) }
    case "key": let k = m["key"] as? String ?? "", q = m["mods"] as? [String] ?? []; work { try h.key(k, q); return [:] }
    case "scroll": let d = m["dir"] as? String ?? "", a = (m["amount"] as? NSNumber)?.doubleValue ?? 3; work { try h.scroll(d, a); return [:] }
    case "openurl": let u = m["url"] as? String ?? "", a = m["app"] as? String; wait { try await h.open(url: u, app: a) }
    case "openapp": let n = m["name"] as? String ?? ""; wait { try await h.open(app: n) }
    default: done(.failure(Oops("unknown"))) }
  }
}

let app = NSApplication.shared; app.setActivationPolicy(.accessory)
if args.count >= 3, args[1] == "--preview" { preview(URL(fileURLWithPath: args[2])); exit(0) }
guard args.count >= 3, let PORT = Int(args[1]), Link.read(args[2]) != nil else { exit(2) }
if let b = Bundle.main.bundleIdentifier, NSRunningApplication.runningApplications(withBundleIdentifier: b).contains(where: { $0.processIdentifier != getpid() && !$0.isTerminated }) { exit(0) }
let me = App(Link(port: PORT, keyfile: args[2])); app.delegate = me; app.run()
