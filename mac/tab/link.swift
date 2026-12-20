// The line to the Jarvis server on this Mac: it sends commands down a stream that stays open, and gets answers and events back.
import Foundation

final class Link: NSObject, URLSessionDataDelegate {
  let port: Int, keyfile: String; var key = "", task: URLSessionDataTask?, buf = Data(), wait = 0.5, up = false, good = false
  var onCommand: ([String: Any]) -> Void = { _ in }, onUp: (Bool) -> Void = { _ in }
  lazy var stream: URLSession = { let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 60; c.timeoutIntervalForResource = 60 * 60 * 24 * 365; c.connectionProxyDictionary = [:]; return URLSession(configuration: c, delegate: self, delegateQueue: .main) }()
  let posts: URLSession = { let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 15; c.connectionProxyDictionary = [:]; return URLSession(configuration: c) }()
  init(port: Int, keyfile: String) { self.port = port; self.keyfile = keyfile }
  static func read(_ f: String) -> String? { let k = (try? String(contentsOfFile: f, encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines); return k?.isEmpty == false ? k : nil }

  func start() {
    key = Link.read(keyfile) ?? key; buf = Data(); good = false
    var q = URLRequest(url: URL(string: "http://127.0.0.1:\(port)/api/tab")!); q.setValue(key, forHTTPHeaderField: "x-jarvis-key"); q.setValue("text/event-stream", forHTTPHeaderField: "accept"); q.setValue("http://localhost:\(port)", forHTTPHeaderField: "origin"); q.cachePolicy = .reloadIgnoringLocalCacheData
    task = stream.dataTask(with: q); task!.resume()
  }
  func urlSession(_ s: URLSession, dataTask t: URLSessionDataTask, didReceive r: URLResponse, completionHandler d: @escaping (URLSession.ResponseDisposition) -> Void) {
    good = (r as? HTTPURLResponse)?.statusCode == 200; d(good ? .allow : .cancel); if good { wait = 0.5; up = true; onUp(true) }
  }
  /* The key must not follow the request anywhere else. */
  func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest q: URLRequest, completionHandler d: @escaping (URLRequest?) -> Void) { d(nil) }
  func urlSession(_ s: URLSession, dataTask t: URLSessionDataTask, didReceive d: Data) {
    buf.append(d)
    while let i = buf.firstIndex(of: 10) { let line = buf[buf.startIndex..<i]; buf = Data(buf[(i + 1)...])
      guard line.starts(with: Data("data:".utf8)), let m = try? JSONSerialization.jsonObject(with: line.dropFirst(5)) as? [String: Any] else { continue }; onCommand(m) }
    if buf.count > 4_000_000 { buf = Data() }
  }
  func urlSession(_ s: URLSession, task t: URLSessionTask, didCompleteWithError e: Error?) {
    if up { up = false; onUp(false) }; DispatchQueue.main.asyncAfter(deadline: .now() + wait) { self.start() }; wait = min(wait * 1.7, 10)
  }
  func post(_ path: String, _ body: [String: Any]) {
    var q = URLRequest(url: URL(string: "http://127.0.0.1:\(port)/api/tab/\(path)")!), b = body; b["key"] = key; q.httpMethod = "POST"
    q.setValue("application/json", forHTTPHeaderField: "content-type"); q.setValue("http://localhost:\(port)", forHTTPHeaderField: "origin")
    guard JSONSerialization.isValidJSONObject(b) else { return }; q.httpBody = try? JSONSerialization.data(withJSONObject: b); posts.dataTask(with: q).resume()
  }
  func event(_ type: String, _ more: [String: Any] = [:]) { post("event", more.merging(["type": type]) { $1 }) }
  func reply(_ id: Any, _ r: Result<[String: Any], Error>) {
    switch r { case .success(let v): post("reply", v.merging(["id": id, "ok": true]) { $1 }); case .failure(let e): post("reply", ["id": id, "ok": false, "error": (e as? Oops)?.why ?? e.localizedDescription]) }
  }
}
struct Oops: Error { let why: String; init(_ w: String) { why = w } }
