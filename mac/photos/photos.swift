// Jarvis's way into the Photos library. It looks, saves copies to a folder, and deletes only through macOS's own confirmation.
// What is in each picture is worked out on this Mac. Only a place name you ask for is looked up with Apple.
import AppKit
import CoreLocation
import Network
import Photos
import Vision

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

var allowed: Bool { [.authorized, .limited].contains(PHPhotoLibrary.authorizationStatus(for: .readWrite)) }
func all(_ p: [NSPredicate], in album: PHAssetCollection? = nil) -> PHFetchResult<PHAsset> {
  let o = PHFetchOptions(); o.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: false)]; if !p.isEmpty { o.predicate = NSCompoundPredicate(andPredicateWithSubpredicates: p) }
  return album.map { PHAsset.fetchAssets(in: $0, options: o) } ?? PHAsset.fetchAssets(with: o)
}
func picture(_ a: PHAsset, _ side: CGFloat, web: Bool, sharp: Bool = false) async -> CGImage? {
  await withCheckedContinuation { k in
    let o = PHImageRequestOptions(); o.deliveryMode = web || sharp ? .highQualityFormat : .fastFormat; o.resizeMode = .fast; o.isNetworkAccessAllowed = web; var once = false
    PHImageManager.default().requestImage(for: a, targetSize: CGSize(width: side, height: side), contentMode: .aspectFit, options: o) { i, _ in if once { return }; once = true; k.resume(returning: i?.cgImage(forProposedRect: nil, context: nil, hints: nil)) }
  }
}

// MARK: what is in each picture, worked out once and kept on this Mac
actor Seen { // each label is kept with how sure the Mac is of it, 30 to 90
  var tags: [String: [String: Int]] = [:], file: URL?, busy = false, total = 0
  func start(_ path: String) {
    if file == nil { file = URL(fileURLWithPath: path); if let d = try? Data(contentsOf: file!), let o = try? JSONDecoder().decode([String: [String: Int]].self, from: d) { tags = o } }
    guard !busy, allowed else { return }; busy = true; Task(priority: .utility) { await self.run() }
  }
  func run() async {
    let r = all([NSPredicate(format: "mediaType == %d", PHAssetMediaType.image.rawValue)]); total = r.count; var ids = Set<String>(), n = 0
    for i in 0..<r.count {
      let a = r.object(at: i), id = a.localIdentifier; ids.insert(id); if tags[id] != nil { continue }
      var g = await picture(a, 400, web: false, sharp: true); if g == nil { g = await picture(a, 400, web: false) }; guard let g else { continue }
      tags[id] = Self.look(g); n += 1; if n % 200 == 0 { save() }
    }
    for id in tags.keys where !ids.contains(id) { tags[id] = nil }; save(); busy = false
  }
  static func look(_ g: CGImage) -> [String: Int] { let q = VNClassifyImageRequest(); try? VNImageRequestHandler(cgImage: g).perform([q]); var l: [String: Int] = [:]
    for r in q.results ?? [] where r.confidence > 0.02 { if let p = [90, 80, 70, 60, 50, 40, 30].first(where: { r.hasMinimumRecall(0.01, forPrecision: Float($0) / 100) }) { l[r.identifier] = p } }; return l }
  func save() { guard let file, let d = try? JSONEncoder().encode(tags) else { return }; try? d.write(to: file, options: .atomic); try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path) }
  func with(_ want: Set<String>, _ sure: Int) -> Set<String> { Set(tags.filter { $0.value.contains { $0.value >= sure && want.contains($0.key) } }.keys) }
  var state: Obj { ["seen": tags.count, "total": total, "looking": busy] }
}
let seen = Seen()
let labels = (try? VNClassifyImageRequest().supportedIdentifiers()) ?? []
func albums() -> [PHAssetCollection] { var l: [PHAssetCollection] = []; PHAssetCollection.fetchAssetCollections(with: .album, subtype: .any, options: nil).enumerateObjects { a, _, _ in if a.localizedTitle?.isEmpty == false { l.append(a) } }; return l }
let geo = CLGeocoder()

func search(_ o: Obj) async throws -> Obj {
  guard allowed else { throw Oops("Photos access is off. Turn it on in System Settings, Privacy & Security, Photos, under Jarvis Photos.") }
  var p: [NSPredicate] = []; if let f = o["from"] as? Double { p.append(NSPredicate(format: "creationDate >= %@", Date(timeIntervalSince1970: f / 1000) as NSDate)) }; if let t = o["to"] as? Double { p.append(NSPredicate(format: "creationDate < %@", Date(timeIntervalSince1970: t / 1000) as NSDate)) }
  if o["fav"] as? Bool == true { p.append(NSPredicate(format: "isFavorite == YES")) }
  switch o["kind"] as? String { case "video": p.append(NSPredicate(format: "mediaType == %d", PHAssetMediaType.video.rawValue)); case "screenshot": p.append(NSPredicate(format: "(mediaSubtypes & %d) != 0", PHAssetMediaSubtype.photoScreenshot.rawValue)); case "photo": p.append(NSPredicate(format: "mediaType == %d", PHAssetMediaType.image.rawValue)); default: break }
  let limit = o["limit"] as? Int ?? 12; var by = "", hit: ((PHAsset) -> Bool)?, album: PHAssetCollection?
  if o["kind"] as? String == "selfie" { album = PHAssetCollection.fetchAssetCollections(with: .smartAlbum, subtype: .smartAlbumSelfPortraits, options: nil).firstObject; if album == nil { return ["photos": [Obj](), "total": 0, "by": ""] } }
  if let q = (o["what"] as? String)?.lowercased(), !q.isEmpty {
    let want = (o["tags"] as? [String]).map(Set.init) ?? []
    if let a = albums().first(where: { $0.localizedTitle!.lowercased() == q }) ?? (q.count > 3 && want.isEmpty ? albums().first { $0.localizedTitle!.lowercased().contains(q) } : nil) { album = a; by = "album" }
    else if !want.isEmpty { let ids = await seen.with(want, o["sure"] as? Int ?? 50); by = "subject"; hit = { ids.contains($0.localIdentifier) } }
    else if o["place"] as? Bool == true, let r = try? await geo.geocodeAddressString(q).first?.region as? CLCircularRegion { by = "place"; let c = CLLocation(latitude: r.center.latitude, longitude: r.center.longitude), far = max(r.radius, 1500); hit = { $0.location.map { $0.distance(from: c) <= far } ?? false } }
    else { return ["photos": [Obj](), "total": 0, "by": "nothing"] }
  }
  let r = all(p, in: album); var l: [Obj] = [], n = 0
  func json(_ a: PHAsset) -> Obj { ["id": a.localIdentifier, "at": ((a.creationDate?.timeIntervalSince1970 ?? 0) * 1000).rounded(), "video": a.mediaType == .video, "long": a.duration, "w": a.pixelWidth, "h": a.pixelHeight] }
  if let hit { for i in 0..<r.count { let a = r.object(at: i); if hit(a) { n += 1; if l.count < limit { l.append(json(a)) } } } } else { n = r.count; for i in 0..<min(limit, r.count) { l.append(json(r.object(at: i))) } }
  let s = await seen.state; return ["photos": l, "total": n, "by": by, "seen": s["seen"]!, "all": s["total"]!, "looking": s["looking"]!]
}

// MARK: copies and deleting
func these(_ o: Obj) throws -> PHFetchResult<PHAsset> {
  guard allowed else { throw Oops("Photos access is off. Turn it on in System Settings, Privacy & Security, Photos, under Jarvis Photos.") }
  let ids = o["ids"] as? [String] ?? []; guard !ids.isEmpty, ids.count <= 60 else { throw Oops("Pick up to 60 photos at a time.") }
  let r = PHAsset.fetchAssets(withLocalIdentifiers: ids, options: nil); guard r.count > 0 else { throw Oops("Those photos are not in your library any more.") }; return r
}
func saveCopies(_ o: Obj) async throws -> Obj {
  let r = try these(o), dir = URL(fileURLWithPath: o["folder"] as? String ?? ""), fm = FileManager.default; try fm.createDirectory(at: dir, withIntermediateDirectories: true); var out: [String] = [], missed = 0
  for i in 0..<r.count {
    let l = PHAssetResource.assetResources(for: r.object(at: i)), video = r.object(at: i).mediaType == .video
    guard let s = l.first(where: { $0.type == (video ? .fullSizeVideo : .fullSizePhoto) }) ?? l.first(where: { $0.type == (video ? .video : .photo) }) else { missed += 1; continue }
    let first = l.first { $0.type == (video ? .video : .photo) }?.originalFilename ?? s.originalFilename, base = ((first as NSString).lastPathComponent as NSString).deletingPathExtension, ext = (s.originalFilename as NSString).pathExtension
    var u = dir.appendingPathComponent("\(base).\(ext)"), n = 2; while fm.fileExists(atPath: u.path) { u = dir.appendingPathComponent("\(base) \(n).\(ext)"); n += 1 }
    let q = PHAssetResourceRequestOptions(); q.isNetworkAccessAllowed = true
    do { try await PHAssetResourceManager.default().writeData(for: s, toFile: u, options: q); out.append(u.path) } catch { try? fm.removeItem(at: u); missed += 1 }
  }
  return ["files": out, "missed": missed]
}
/* macOS always shows its own question first, and what is deleted waits in Recently Deleted. */
func delete(_ o: Obj) async throws -> Obj {
  let r = try these(o); var ids: [String] = []; r.enumerateObjects { a, _, _ in ids.append(a.localIdentifier) }
  await MainActor.run { NSApplication.shared.activate(ignoringOtherApps: true) }
  do { try await PHPhotoLibrary.shared().performChanges { PHAssetChangeRequest.deleteAssets(r) } }
  catch { if (error as? PHPhotosError)?.code == .userCancelled { return ["gone": [String]()] }; throw Oops("Photos would not delete that: \(error.localizedDescription)") }
  return ["gone": ids]
}

let args = CommandLine.arguments
if args.count == 2, args[1] == "--labels" { print(labels.joined(separator: " ")); exit(0) }
guard args.count > 2, let port = UInt16(args[1]), let key = try? String(contentsOfFile: args[2], encoding: .utf8) else { print("Jarvis Photos is started by the dashboard."); exit(1) }
let link = Link(port: port, hello: key)

func handle(_ o: Obj) async throws -> Any {
  switch o["cmd"] as? String {
  case "status": return ["on": allowed].merging(await seen.state) { a, _ in a }
  case "allow": let s = await PHPhotoLibrary.requestAuthorization(for: .readWrite); return ["on": [.authorized, .limited].contains(s), "some": s == .limited] as Obj
  case "look": await seen.start(o["file"] as? String ?? ""); return Obj()
  case "labels": return labels
  case "find": return try await search(o)
  case "save": return try await saveCopies(o)
  case "delete": return try await delete(o)
  case "picture":
    guard allowed, let a = PHAsset.fetchAssets(withLocalIdentifiers: [o["of"] as? String ?? ""], options: nil).firstObject else { throw Oops("That photo is not in your library any more.") }
    let side = CGFloat(min(max(o["size"] as? Int ?? 400, 100), 2200)); var g = await picture(a, side, web: true); if g == nil { g = await picture(a, side, web: false) }
    guard let g, let d = NSBitmapImageRep(cgImage: g).representation(using: .jpeg, properties: [.compressionFactor: 0.82]) else { throw Oops("That photo could not be opened.") }; return ["jpeg": d.base64EncodedString()]
  default: throw Oops("Unknown request") }
}
link.onLine = { o in Task { @MainActor in
  let id = o["id"] ?? 0
  do { link.send(["id": id, "ok": try await handle(o)]) } catch { link.send(["id": id, "error": error.localizedDescription]) }
} }
NSApplication.shared.setActivationPolicy(.accessory)
NSApplication.shared.run()
