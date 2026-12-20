// Jarvis Ears: listens for "Hey Jarvis" with on-device speech recognition and tells the Jarvis server when it hears it.
// Its own small app, so its microphone permission is separate. Nothing is recorded or sent anywhere but this Mac's Jarvis.
import AppKit
import Foundation
import AVFoundation
import Speech

let args = CommandLine.arguments
guard args.count >= 3, let PORT = Int(args[1]), let KEY = try? String(contentsOfFile: args[2], encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines) else { exit(2) }
let NAME = try! NSRegularExpression(pattern: "\\b(jarvis|jarvas|jervis|jarvi[sz]e?|javis|jarves)\\b", options: [.caseInsensitive])

final class Ears {
  var engine = AVAudioEngine(), lastSound = Date()
  let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))!
  let port: Int, key: String, name: NSRegularExpression
  init(port: Int, key: String, name: NSRegularExpression) { self.port = port; self.key = key; self.name = name }
  var request: SFSpeechAudioBufferRecognitionRequest?, task: SFSpeechRecognitionTask?, started = Date(), quietUntil = Date.distantPast, gen = 0

  // The microphone goes quiet without a word when headphones change or the Mac sleeps. So the last sound is timed, and if none arrives the whole thing starts again.
  func start() {
    open()
    NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: .main) { [weak self] n in if n.object as? AVAudioEngine === self?.engine { self?.reopen(0.4) } }
    NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { [weak self] _ in self?.reopen(1.5) }
    Timer.scheduledTimer(withTimeInterval: 3, repeats: true) { [weak self] _ in guard let s = self else { return }
      if Date().timeIntervalSince(s.lastSound) > 5 { s.open() } else if Date().timeIntervalSince(s.started) > 50 { s.fresh() } } // recognition sessions are kept short
  }
  func reopen(_ after: Double) { DispatchQueue.main.asyncAfter(deadline: .now() + after) { self.open() } }
  func open() {
    engine.inputNode.removeTap(onBus: 0); engine.stop(); engine = AVAudioEngine(); lastSound = Date()
    let input = engine.inputNode, format = input.outputFormat(forBus: 0); guard format.sampleRate > 0, format.channelCount > 0 else { return } // no microphone yet; tried again shortly
    input.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buf, _ in self?.request?.append(buf); DispatchQueue.main.async { self?.lastSound = Date() } }
    engine.prepare(); do { try engine.start(); fresh() } catch { NSLog("ears: %@", error.localizedDescription) }
  }
  func fresh() {
    gen += 1; let mine = gen
    task?.cancel(); request?.endAudio()
    let r = SFSpeechAudioBufferRecognitionRequest(); r.shouldReportPartialResults = true; r.contextualStrings = ["Jarvis", "Hey Jarvis"]
    if recognizer.supportsOnDeviceRecognition { r.requiresOnDeviceRecognition = true }
    request = r; started = Date()
    task = recognizer.recognitionTask(with: r) { [weak self] res, err in
      guard let s = self, mine == s.gen else { return }
      if let t = res?.bestTranscription.formattedString, Date() > s.quietUntil, s.name.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)) != nil { s.heard(); return }
      if err != nil || res?.isFinal == true { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { if mine == s.gen { s.fresh() } } }
    }
  }
  func heard() {
    quietUntil = Date().addingTimeInterval(6)
    var q = URLRequest(url: URL(string: "http://127.0.0.1:\(port)/api/wake")!); q.httpMethod = "POST"
    q.setValue("application/json", forHTTPHeaderField: "content-type"); q.setValue("http://localhost:\(port)", forHTTPHeaderField: "origin"); q.httpBody = try? JSONSerialization.data(withJSONObject: ["key": key])
    URLSession.shared.dataTask(with: q).resume()
    DispatchQueue.main.async { self.fresh() } // start a clean transcript, so the same words don't fire twice
  }
}

let ears = Ears(port: PORT, key: KEY, name: NAME)
SFSpeechRecognizer.requestAuthorization { st in
  guard st == .authorized else { exit(4) }
  AVCaptureDevice.requestAccess(for: .audio) { ok in guard ok else { exit(5) }; DispatchQueue.main.async { ears.start() } }
}
RunLoop.main.run()
