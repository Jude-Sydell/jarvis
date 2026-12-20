// Jarvis's Mac side: the calendar, the microphone and the on-device language model.
// It talks only to the local server that started it, and quits when that server does.
import AppKit
import AVFoundation
import CoreImage
import EventKit
import FoundationModels
import Network
import Speech

typealias Obj = [String: Any]
struct Oops: LocalizedError { let errorDescription: String?; init(_ s: String) { errorDescription = s } }

final class Link {
  let c: NWConnection; var buf = Data(); var onLine: ((Obj) -> Void)?
  init(port: UInt16, hello: String) {
    c = NWConnection(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: port)!, using: .tcp)
    c.stateUpdateHandler = { s in switch s { case .failed, .cancelled: exit(0); default: break } }
    c.start(queue: .main); send(["hello": hello]); read()
  }
  func send(_ o: Obj) { guard var d = try? JSONSerialization.data(withJSONObject: o) else { return }; d.append(10); c.send(content: d, completion: .contentProcessed { _ in }) }
  func read() {
    c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { d, _, done, err in
      if let d { self.buf.append(d) }
      while let i = self.buf.firstIndex(of: 10) { let l = self.buf[self.buf.startIndex..<i]; self.buf = Data(self.buf[self.buf.index(after: i)...]); if let o = (try? JSONSerialization.jsonObject(with: l)) as? Obj { self.onLine?(o) } }
      if done || err != nil { exit(0) }; self.read()
    }
  }
}

// MARK: calendar
let store = EKEventStore()
var calendarOn: Bool { EKEventStore.authorizationStatus(for: .event) == .fullAccess }
func date(_ v: Any?) throws -> Date { guard let n = v as? Double else { throw Oops("Missing date") }; return Date(timeIntervalSince1970: n / 1000) }
func ms(_ d: Date) -> Double { (d.timeIntervalSince1970 * 1000).rounded() }
func json(_ e: EKEvent) -> Obj { ["eid": e.eventIdentifier ?? "", "title": e.title ?? "Untitled", "at": ms(e.startDate), "end": ms(e.endDate), "allDay": e.isAllDay, "where": e.location ?? "", "detail": String((e.notes ?? "").prefix(600)), "calendar": e.calendar.title, "locked": !e.calendar.allowsContentModifications, "repeats": e.hasRecurrenceRules] }
func find(_ o: Obj) throws -> EKEvent {
  let s = try date(o["at"]), p = store.predicateForEvents(withStart: s.addingTimeInterval(-86400), end: s.addingTimeInterval(86400), calendars: nil)
  guard let e = store.events(matching: p).first(where: { $0.eventIdentifier == o["eid"] as? String && abs($0.startDate.timeIntervalSince(s)) < 1 }) else { throw Oops("That event is no longer on your calendar.") }
  guard e.calendar.allowsContentModifications else { throw Oops("“\(e.calendar.title)” can only be read, so I can't change it.") }
  return e
}

// MARK: listening (audio stays on this Mac)
final class Ear {
  let engine = AVAudioEngine(); var req: SFSpeechAudioBufferRecognitionRequest?, task: SFSpeechRecognitionTask?, text = "", on = false, run = 0
  func allow() async -> Bool {
    let mic = await AVCaptureDevice.requestAccess(for: .audio)
    let sp = await withCheckedContinuation { k in SFSpeechRecognizer.requestAuthorization { k.resume(returning: $0 == .authorized) } }
    return mic && sp
  }
  func start(_ say: @escaping (Obj) -> Void) throws {
    if on { stop(say) }
    guard let r = SFSpeechRecognizer(locale: Locale(identifier: "en-US")), r.supportsOnDeviceRecognition else { throw Oops("Speech recognition is not available on this Mac.") }
    run += 1; let mine = run; text = ""; let q = SFSpeechAudioBufferRecognitionRequest(); q.requiresOnDeviceRecognition = true; q.shouldReportPartialResults = true; req = q
    let node = engine.inputNode, f = node.outputFormat(forBus: 0); guard f.sampleRate > 0 else { throw Oops("No microphone was found.") }
    node.installTap(onBus: 0, bufferSize: 1024, format: f) { b, _ in
      q.append(b); guard let d = b.floatChannelData?[0] else { return }; var sum: Float = 0; for i in 0..<Int(b.frameLength) { sum += d[i] * d[i] }
      let level = min(1, sqrt(sum / Float(max(1, b.frameLength))) * 9); DispatchQueue.main.async { if self.run == mine && self.on { say(["event": "level", "level": Double(level)]) } }
    }
    task = r.recognitionTask(with: q) { res, err in DispatchQueue.main.async {
      guard self.run == mine else { return }
      if let res { let t = res.bestTranscription.formattedString; if !t.isEmpty { self.text = t }; if self.on { say(["event": "heard", "text": self.text]) } else if res.isFinal { self.finish(mine, say) } }
      if err != nil && !self.on { self.finish(mine, say) }
    } }
    engine.prepare(); try engine.start(); on = true
    DispatchQueue.main.asyncAfter(deadline: .now() + 60) { if self.run == mine && self.on { self.stop(say) } }
  }
  func stop(_ say: @escaping (Obj) -> Void) {
    guard on else { return }; on = false; let mine = run; engine.inputNode.removeTap(onBus: 0); engine.stop(); req?.endAudio()
    DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { self.finish(mine, say) }
  }
  func finish(_ mine: Int, _ say: (Obj) -> Void) { guard run == mine, task != nil else { return }; task?.cancel(); task = nil; req = nil; say(["event": "final", "text": text]) }
}
let ear = Ear()
// A recording from a paired phone, turned to text on this Mac.
func hear(_ file: String) async throws -> Obj {
  guard let loc = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: "en-US")) else { throw Oops("Speech recognition is not available on this Mac.") }
  let t = SpeechTranscriber(locale: loc, preset: .transcription)
  if let get = try await AssetInventory.assetInstallationRequest(supporting: [t]) { try await get.downloadAndInstall() } // Apple's own speech files, only if this Mac lacks them
  let a = SpeechAnalyzer(modules: [t]), f = try AVAudioFile(forReading: URL(fileURLWithPath: file))
  async let words: String = { var s = ""; for try await r in t.results { s += String(r.text.characters) }; return s }()
  if let end = try await a.analyzeSequence(from: f) { try await a.finalizeAndFinish(through: end) } else { await a.cancelAndFinishNow() }
  return ["text": try await words.trimmingCharacters(in: .whitespacesAndNewlines)]
}
// The phone address as a square code, sent as rows of 1 and 0.
func qr(_ text: String) throws -> [String] {
  guard let f = CIFilter(name: "CIQRCodeGenerator", parameters: ["inputMessage": Data(text.utf8), "inputCorrectionLevel": "M"]), let i = f.outputImage else { throw Oops("No code") }
  let w = Int(i.extent.width), h = Int(i.extent.height); var px = [UInt8](repeating: 0, count: w * h * 4)
  CIContext().render(i, toBitmap: &px, rowBytes: w * 4, bounds: i.extent, format: .RGBA8, colorSpace: nil)
  return (0..<h).map { y in (0..<w).map { px[(y * w + $0) * 4] < 128 ? "1" : "0" }.joined() }
}

// MARK: speaking
final class Voice: NSObject, AVSpeechSynthesizerDelegate {
  let synth = AVSpeechSynthesizer(); var now: AVSpeechUtterance?
  override init() { super.init(); synth.delegate = self }
  // A calm British voice. The best one installed wins, so a better download in System Settings is picked up by itself.
  var best: AVSpeechSynthesisVoice? {
    let all = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("en") && !$0.voiceTraits.contains(.isNoveltyVoice) && !$0.voiceTraits.contains(.isPersonalVoice) && !$0.identifier.contains("eloquence") }, like = ["Jamie", "Oliver", "Daniel", "Arthur"]
    func rank(_ v: AVSpeechSynthesisVoice) -> Int { (v.language == "en-GB" ? 1000 : 0) + (like.firstIndex { v.name.hasPrefix($0) }.map { 500 - $0 } ?? 0) + v.quality.rawValue * 20 }
    return all.max { rank($0) < rank($1) }
  }
  func say(_ t: String) { synth.stopSpeaking(at: .immediate); let u = AVSpeechUtterance(string: t); u.voice = best; u.rate = AVSpeechUtteranceDefaultSpeechRate * 1.02; u.pitchMultiplier = 0.94; now = u; synth.speak(u) }
  func stop() { now = nil; synth.stopSpeaking(at: .immediate) }
  func done(_ u: AVSpeechUtterance) { DispatchQueue.main.async { if u === self.now { self.now = nil; link.send(["event": "spoken"]) } } }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { done(u) }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, willSpeakRangeOfSpeechString r: NSRange, utterance u: AVSpeechUtterance) { DispatchQueue.main.async { link.send(["event": "word"]) } }
}
let voice = Voice()

// MARK: thinking (Apple's on-device model, answers forced into a fixed shape)
func think(_ o: Obj) async throws -> Obj {
  guard case .available = SystemLanguageModel.default.availability else { throw Oops("Turn on Apple Intelligence in System Settings so I can understand you.") }
  let actions = o["actions"] as? [String] ?? ["answer"], str = DynamicGenerationSchema(type: String.self)
  let root = DynamicGenerationSchema(name: "Reply", properties: [
    .init(name: "action", schema: DynamicGenerationSchema(name: "Action", anyOf: actions)),
    .init(name: "item", description: "The number of the listed item meant, or 0 for none", schema: DynamicGenerationSchema(type: Int.self)),
    .init(name: "symbol", description: "Stock ticker symbol, or empty", schema: str),
    .init(name: "say", description: "A short spoken reply", schema: str)])
  let s = LanguageModelSession(instructions: o["instructions"] as? String ?? "")
  let r = try await s.respond(to: o["prompt"] as? String ?? "", schema: GenerationSchema(root: root, dependencies: []), options: GenerationOptions(sampling: .greedy, maximumResponseTokens: 300))
  return (try JSONSerialization.jsonObject(with: Data(r.content.jsonString.utf8)) as? Obj) ?? [:]
}

let args = CommandLine.arguments
guard args.count > 2, let port = UInt16(args[1]), let key = try? String(contentsOfFile: args[2], encoding: .utf8) else { print("Jarvis is started by its dashboard."); exit(1) }
let link = Link(port: port, hello: key)
NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: store, queue: .main) { _ in link.send(["event": "calendar"]) }

func handle(_ o: Obj) async throws -> Any {
  switch o["cmd"] as? String {
  case "status": return ["calendar": calendarOn, "calendarAsked": EKEventStore.authorizationStatus(for: .event) != .notDetermined, "model": { if case .available = SystemLanguageModel.default.availability { true } else { false } }()] as Obj
  case "allowCalendar": return ["calendar": try await store.requestFullAccessToEvents()] as Obj
  case "events":
    guard calendarOn else { throw Oops("Calendar access is off. Turn it on in System Settings, Privacy & Security, Calendars.") }
    let cals = store.calendars(for: .event).filter { $0.type != .birthday && $0.type != .subscription }; if cals.isEmpty { return [Obj]() }
    return store.events(matching: store.predicateForEvents(withStart: try date(o["from"]), end: try date(o["to"]), calendars: cals)).map(json)
  case "add":
    guard let cal = store.defaultCalendarForNewEvents else { throw Oops("There is no calendar to add to.") }
    let e = EKEvent(eventStore: store); e.title = o["title"] as? String ?? "Untitled"; e.startDate = try date(o["at"]); e.endDate = try date(o["end"]); e.isAllDay = o["allDay"] as? Bool ?? false; e.calendar = cal; try store.save(e, span: .thisEvent); return json(e)
  case "remove": let e = try find(o); try store.remove(e, span: .thisEvent); return Obj()
  case "move": let e = try find(o), len = e.endDate.timeIntervalSince(e.startDate); e.startDate = try date(o["to"]); e.endDate = e.startDate.addingTimeInterval(len); if let a = o["allDay"] as? Bool { e.isAllDay = a }; try store.save(e, span: .thisEvent); return json(e)
  case "think": return try await think(o)
  case "speak": voice.say(o["text"] as? String ?? ""); return ["voice": voice.best?.name ?? ""] as Obj
  case "quiet": voice.stop(); return Obj()
  case "listen": voice.stop(); guard await ear.allow() else { throw Oops("I need the microphone. Allow Jarvis in System Settings, Privacy & Security, under Microphone and Speech Recognition.") }; try ear.start(link.send); return Obj()
  case "hear": return try await hear(o["file"] as? String ?? "")
  case "qr": return try qr(o["text"] as? String ?? "")
  case "hush": ear.stop(link.send); return Obj()
  default: throw Oops("Unknown request") }
}
link.onLine = { o in Task { @MainActor in
  let id = o["id"] ?? 0
  do { link.send(["id": id, "ok": try await handle(o)]) } catch { link.send(["id": id, "error": error.localizedDescription]) }
} }
NSApplication.shared.setActivationPolicy(.accessory)
NSApplication.shared.run()
