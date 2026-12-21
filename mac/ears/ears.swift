// Jarvis Ears: listens for "Hey Jarvis" with on-device speech recognition and tells the Jarvis server when it hears it.
// Its own small app, so its microphone permission is separate. Only the last 3 seconds of sound are kept, in memory; when it hears "Jarvis"
// it sends 2.5 s of that to Jarvis with the wake call, so Jarvis can check it's your voice. Nothing is saved to disk or sent anywhere but this Mac's Jarvis.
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
  // Voice ID: the last 3 s of sound as 16 kHz mono. Only touched on audioQ (the tap runs on the audio thread, heard() on main).
  let audioQ = DispatchQueue(label: "ears.audio"), mono = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16000, channels: 1, interleaved: false)!
  var converter: AVAudioConverter?, recent: [Float] = []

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
    input.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buf, _ in self?.request?.append(buf); self?.keep(buf); DispatchQueue.main.async { self?.lastSound = Date() } }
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
  // Copies the tap's samples (the tap's buffer isn't kept after the tap returns), then converts and stores them on audioQ.
  func keep(_ buf: AVAudioPCMBuffer) {
    guard buf.frameLength > 0, let copy = AVAudioPCMBuffer(pcmFormat: buf.format, frameCapacity: buf.frameLength) else { return }
    copy.frameLength = buf.frameLength
    let src = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: buf.audioBufferList)), dst = UnsafeMutableAudioBufferListPointer(copy.mutableAudioBufferList)
    for i in 0..<min(src.count, dst.count) { if let s = src[i].mData, let d = dst[i].mData { memcpy(d, s, Int(min(src[i].mDataByteSize, dst[i].mDataByteSize))) } }
    audioQ.async { self.add(copy) }
  }
  func add(_ buf: AVAudioPCMBuffer) { // audioQ only
    if converter == nil || !converter!.inputFormat.isEqual(buf.format) { converter = AVAudioConverter(from: buf.format, to: mono); converter?.downmix = true } // new format, e.g. after reopen()
    guard let conv = converter, let out = AVAudioPCMBuffer(pcmFormat: mono, frameCapacity: AVAudioFrameCount(Double(buf.frameLength) * 16000 / buf.format.sampleRate) + 64) else { return }
    var fed = false, err: NSError?
    _ = conv.convert(to: out, error: &err) { _, status in
      if fed { status.pointee = .noDataNow; return nil }
      fed = true; status.pointee = .haveData; return buf
    }
    guard err == nil, let f = out.floatChannelData, out.frameLength > 0 else { return }
    recent.append(contentsOf: UnsafeBufferPointer(start: f[0], count: Int(out.frameLength)))
    if recent.count > 48000 { recent.removeFirst(recent.count - 48000) } // 3 s
  }
  func heard() {
    quietUntil = Date().addingTimeInterval(6)
    audioQ.asyncAfter(deadline: .now() + 0.6) { // let the end of "Jarvis" arrive, then send the last 2.5 s with the wake call
      var pcm = Data(capacity: min(self.recent.count, 40000) * 2)
      for x in self.recent.suffix(40000) { var v = Int16(max(-1, min(1, x)) * 32767).littleEndian; withUnsafeBytes(of: &v) { pcm.append(contentsOf: $0) } }
      var q = URLRequest(url: URL(string: "http://127.0.0.1:\(self.port)/api/wake")!); q.httpMethod = "POST"
      q.setValue("application/json", forHTTPHeaderField: "content-type"); q.setValue("http://localhost:\(self.port)", forHTTPHeaderField: "origin")
      q.httpBody = try? JSONSerialization.data(withJSONObject: ["key": self.key, "clip": pcm.base64EncodedString()])
      URLSession.shared.dataTask(with: q).resume()
    }
    DispatchQueue.main.async { self.fresh() } // start a clean transcript, so the same words don't fire twice
  }
}

let ears = Ears(port: PORT, key: KEY, name: NAME)
SFSpeechRecognizer.requestAuthorization { st in
  guard st == .authorized else { exit(4) }
  AVCaptureDevice.requestAccess(for: .audio) { ok in guard ok else { exit(5) }; DispatchQueue.main.async { ears.start() } }
}
RunLoop.main.run()
