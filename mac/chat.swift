// Small talk. Apple's on-device model answering in plain words, with no actions and no access to anything.
// Kept apart from Jarvis.app so that rebuilding it never disturbs the microphone and calendar permissions.
import Foundation
import FoundationModels
let o = (try? JSONSerialization.jsonObject(with: FileHandle.standardInput.readDataToEndOfFile())) as? [String: Any] ?? [:]
guard case .available = SystemLanguageModel.default.availability else { exit(2) }
var past: [Transcript.Entry] = [.instructions(.init(segments: [.text(.init(content: o["instructions"] as? String ?? ""))], toolDefinitions: []))]
for t in o["past"] as? [[String: String]] ?? [] {
  let s: [Transcript.Segment] = [.text(.init(content: t["text"] ?? ""))]
  past.append(t["who"] == "Jarvis" ? .response(.init(assetIDs: [], segments: s)) : .prompt(.init(segments: s)))
}
let s = LanguageModelSession(transcript: Transcript(entries: past))
do {
  let r = try await s.respond(to: o["text"] as? String ?? "", options: o["sure"] as? Bool == true ? GenerationOptions(sampling: .greedy, maximumResponseTokens: 140) : GenerationOptions(sampling: .random(top: 30), temperature: 0.7, maximumResponseTokens: 120))
  print(r.content)
} catch { FileHandle.standardError.write(Data("\(error)".utf8)); exit(1) }
