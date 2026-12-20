// Jarvis's mouth. Plays one sound file straight to the Mac's output, so his voice never depends on a web page.
//   mouth list            every output, as JSON
//   mouth play <wav> <floor 0-1> [device uid]
// If that output is turned down below the floor it is raised while he talks and put back afterwards. A muted Mac stays muted, and says so.
import AVFoundation
import CoreAudio
import Foundation

func addr(_ s: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal, _ el: UInt32 = 0) -> AudioObjectPropertyAddress { .init(mSelector: s, mScope: scope, mElement: el) }
let OUT = kAudioObjectPropertyScopeOutput
func get<T>(_ id: AudioObjectID, _ a: AudioObjectPropertyAddress, _ v: T) -> T? { var a = a, v = v, n = UInt32(MemoryLayout<T>.size); return AudioObjectHasProperty(id, &a) && AudioObjectGetPropertyData(id, &a, 0, nil, &n, &v) == noErr ? v : nil }
func word(_ id: AudioObjectID, _ s: AudioObjectPropertySelector) -> String { var a = addr(s), n = UInt32(MemoryLayout<CFString?>.size), v: Unmanaged<CFString>?; return AudioObjectGetPropertyData(id, &a, 0, nil, &n, &v) == noErr ? (v?.takeRetainedValue() as String? ?? "") : "" }
func outputs() -> [AudioObjectID] {
  var a = addr(kAudioHardwarePropertyDevices), n: UInt32 = 0; AudioObjectGetPropertyDataSize(1, &a, 0, nil, &n); var ids = [AudioObjectID](repeating: 0, count: Int(n) / 4); AudioObjectGetPropertyData(1, &a, 0, nil, &n, &ids)
  return ids.filter { var s = addr(kAudioDevicePropertyStreams, OUT), n: UInt32 = 0; return AudioObjectGetPropertyDataSize($0, &s, 0, nil, &n) == noErr && n > 0 }
}
let usual = get(1, addr(kAudioHardwarePropertyDefaultOutputDevice), AudioObjectID(0)) ?? 0
let MAIN = AudioObjectPropertySelector(0x766d7663) // 'vmvc', the same volume the keyboard changes
func volume(_ d: AudioObjectID) -> Float? { get(d, addr(MAIN, OUT), Float(0)) }
func set(_ d: AudioObjectID, _ v: Float) { var a = addr(MAIN, OUT), v = v; AudioObjectSetPropertyData(d, &a, 0, nil, 4, &v) }
func muted(_ d: AudioObjectID) -> Bool { get(d, addr(kAudioDevicePropertyMute, OUT), UInt32(0)) == 1 }
func tell(_ o: [String: Any]) { FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: o) + [10]) }
func about(_ d: AudioObjectID) -> [String: Any] { var o: [String: Any] = ["uid": word(d, kAudioDevicePropertyDeviceUID), "name": word(d, kAudioObjectPropertyName), "usual": d == usual, "muted": muted(d)]; if let v = volume(d) { o["volume"] = Double(v) }; return o }

let args = CommandLine.arguments
if args.count > 1, args[1] == "list" { tell(["outputs": outputs().map(about)]); exit(0) }
guard args.count > 3, args[1] == "play", let file = try? AVAudioFile(forReading: URL(fileURLWithPath: args[2])), let floor = Float(args[3]) else { tell(["error": "usage"]); exit(2) }
let want = args.count > 4 ? args[4] : "", dev = outputs().first { !want.isEmpty && word($0, kAudioDevicePropertyDeviceUID) == want } ?? usual
guard dev != 0 else { tell(["error": "no output"]); exit(3) }

let engine = AVAudioEngine(), player = AVAudioPlayerNode(); engine.attach(player)
if dev != usual { var d = dev; AudioUnitSetProperty(engine.outputNode.audioUnit!, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, 0, &d, 4) }
engine.connect(player, to: engine.mainMixerNode, format: file.processingFormat)
var before: Float?, raised: Float = 0
if let v = volume(dev), v < floor, !muted(dev) { before = v; set(dev, floor); raised = volume(dev) ?? floor }
func finish(_ code: Int32) -> Never { if let b = before, let now = volume(dev), abs(now - raised) < 0.02 { set(dev, b) }; exit(code) } // left alone if you changed it meanwhile
signal(SIGTERM, SIG_IGN); let stop = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main); stop.setEventHandler { player.stop(); finish(0) }; stop.resume()
do { try engine.start() } catch { tell(["error": error.localizedDescription]); finish(4) }
var o = about(dev); o["playing"] = true; tell(o)
// Headphones pulled out or plugged in halfway: carry on through whatever is there now.
NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { _ in tell(["error": "output changed"]); finish(5) }
player.scheduleFile(file, at: nil, completionCallbackType: .dataPlayedBack) { _ in DispatchQueue.main.async { finish(0) } }
player.play()
DispatchQueue.main.asyncAfter(deadline: .now() + Double(file.length) / file.processingFormat.sampleRate + 4) { tell(["error": "stalled"]); finish(6) }
RunLoop.main.run()
