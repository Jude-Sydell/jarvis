// Runs quietly from login. Opens Jarvis when you log in or unlock the Mac and it is not already open; if it is, the app sees the unlock itself.
import AppKit

let id = "local.vesper.app", app = URL(fileURLWithPath: CommandLine.arguments[0]).resolvingSymlinksInPath().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
func show() {
  if let on = UserDefaults(suiteName: id)?.object(forKey: "open") as? Bool, !on { return }
  if !NSRunningApplication.runningApplications(withBundleIdentifier: id).isEmpty { return }
  let c = NSWorkspace.OpenConfiguration(); c.arguments = ["--signin"]; c.activates = true
  NSWorkspace.shared.openApplication(at: app, configuration: c) { _, e in if let e { NSLog("Jarvis did not open: %@", "\(e)") } }
}
// Logging in is not an unlock. A new login has a new session number; a restart of this helper does not.
var a = auditinfo_addr(), boot = timeval(), n = MemoryLayout<timeval>.size; getaudit_addr(&a, Int32(MemoryLayout<auditinfo_addr>.size)); sysctlbyname("kern.boottime", &boot, &n, nil, 0)
let mine = UserDefaults(suiteName: "local.vesper.signin")!, key = "\(a.ai_asid)-\(boot.tv_sec / 600)"
if mine.string(forKey: "session") != key { mine.set(key, forKey: "session"); show() }
DistributedNotificationCenter.default().addObserver(forName: .init("com.apple.screenIsUnlocked"), object: nil, queue: .main) { _ in show() }
RunLoop.main.run()
