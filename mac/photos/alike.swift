// Compares small pictures handed to it. It has no access to the Photos library, the disk or the network.
// {"one": jpeg} gives a 16 by 16 gray sketch. {"a": jpeg, "b": jpeg} says how far apart two pictures are in their most different spot.
import CoreGraphics
import Foundation
import ImageIO

func gray(_ s: Any?, _ side: Int) -> [UInt8]? {
  guard let t = s as? String, let d = Data(base64Encoded: t), let src = CGImageSourceCreateWithData(d as CFData, nil), let g = CGImageSourceCreateImageAtIndex(src, 0, nil) else { return nil }
  var px = [UInt8](repeating: 0, count: side * side)
  let ok = px.withUnsafeMutableBytes { p -> Bool in
    guard let c = CGContext(data: p.baseAddress, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
    c.interpolationQuality = .high; c.draw(g, in: CGRect(x: 0, y: 0, width: side, height: side)); return true
  }
  return ok ? px : nil
}
while let line = readLine() {
  guard let o = (try? JSONSerialization.jsonObject(with: Data(line.utf8))) as? [String: Any] else { print("{}"); fflush(stdout); continue }
  if o["one"] != nil {
    print(gray(o["one"], 16).map { "{\"sketch\":\"\(Data($0).base64EncodedString())\"}" } ?? "{}")
  } else if o["close"] != nil { // a second, much closer look: small spots, and whether the fine detail lines up
    guard let a = gray(o["a"], 1024), let b = gray(o["b"], 1024) else { print("{}"); fflush(stdout); continue }
    var worst = 0, cov = 0.0, va = 0.0, vb = 0.0
    for ty in 0..<32 { for tx in 0..<32 { var s = 0; for y in 0..<32 { for x in 0..<32 { let i = (ty * 32 + y) * 1024 + tx * 32 + x; s += abs(Int(a[i]) - Int(b[i])) } }; worst = max(worst, s) } }
    for i in 1024..<a.count { let p = Double(2 * Int(a[i]) - Int(a[i - 1]) - Int(a[i - 1024])), q = Double(2 * Int(b[i]) - Int(b[i - 1]) - Int(b[i - 1024])); cov += p * q; va += p * p; vb += q * q }
    print("{\"worst\":\(Double(worst) / 1024),\"detail\":\(va > 0 && vb > 0 ? cov / (va * vb).squareRoot() : 0)}")
  } else if let a = gray(o["a"], 256), let b = gray(o["b"], 256) {
    var worst = 0.0, sum = 0, mean = 0
    for v in a { mean += Int(v) }; mean /= a.count
    var spread = 0; for v in a { spread += abs(Int(v) - mean) }
    for ty in 0..<16 { for tx in 0..<16 {
      var s = 0; for y in 0..<16 { for x in 0..<16 { let i = (ty * 16 + y) * 256 + tx * 16 + x; s += abs(Int(a[i]) - Int(b[i])) } }
      sum += s; worst = max(worst, Double(s) / 256)
    } }
    print("{\"worst\":\(worst),\"mean\":\(Double(sum) / 65536),\"spread\":\(Double(spread) / 65536)}")
  } else { print("{}") }
  fflush(stdout)
}
