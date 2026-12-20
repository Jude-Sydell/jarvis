// The moving part of the tab: springs, and the five ways Jarvis can show that he is listening or thinking.
import AppKit

/* A spring you can redirect at any moment: it keeps its speed and simply heads for the new target.
   `response` is roughly how quickly it gets there in seconds; `damping` 1 never overshoots. */
struct Spring {
  var x: CGFloat, target: CGFloat, v: CGFloat = 0, response: CGFloat = 0.38, damping: CGFloat = 1
  init(_ x: CGFloat, response: CGFloat = 0.38, damping: CGFloat = 1) { self.x = x; target = x; self.response = response; self.damping = damping }
  var still: Bool { abs(x - target) < 0.05 && abs(v) < 0.5 }
  mutating func jump(_ to: CGFloat) { x = to; target = to; v = 0 }
  mutating func step(_ dt: CGFloat) {
    if still { x = target; v = 0; return }
    let w = 2 * .pi / response; var left = dt
    while left > 0 { let h = min(left, 1 / 480); v += (w * w * (target - x) - 2 * damping * w * v) * h; x += v * h; left -= h }
  }
}

enum Style: String, CaseIterable { case wave, dots, pulse, bars, orbit
  /* Round ones need more height than the ones that spread sideways. */
  var tall: CGFloat { self == .pulse || self == .orbit ? 78 : 46 }
}

/* What the meter knows between frames. `level` comes from the microphone by way of the server, a few times a second, so it is smoothed here. */
struct Voice {
  var heard: CGFloat = 0, e: CGFloat = 0, t: CGFloat = 0, busy = Spring(0, response: 0.5), past = [CGFloat](repeating: 0, count: 48), due: CGFloat = 0, rings: [CGFloat] = [], next: CGFloat = 0, calm = false
  mutating func step(_ dt: CGFloat) {
    e += (pow(heard, 0.75) - e) * (1 - exp(-dt * (heard > e * e ? 22 : 7))); busy.step(dt)
    if calm { past = past.map { _ in e }; return }
    t += dt * (1 + 1.6 * e)
    due += dt; while due > 1 / 45 { due -= 1 / 45; past.removeLast(); past.insert(e, at: 0) }
    rings = rings.map { $0 + dt * 0.62 }.filter { $0 < 1 }; next -= dt * (0.8 + 2.2 * e); if next <= 0 { rings.append(0); next = 0.8 }
  }
}

func smooth(_ x: CGFloat) -> CGFloat { let c = min(1, max(0, x)); return c * c * (3 - 2 * c) }
func mix(_ a: CGFloat, _ b: CGFloat, _ k: CGFloat) -> CGFloat { a + (b - a) * k }

/* Draws one frame into `r`. The same drawing works wide (listening) and as a small square mark (next to a step). `think` goes 0 to 1 as listening turns into thinking. */
func drawMeter(_ c: CGContext, _ r: CGRect, _ style: Style, _ s: Voice, _ color: NSColor) {
  let think = min(1, max(0, s.busy.x)), e = s.e, t = s.t, small = r.width < 60, mid = CGPoint(x: r.midX, y: r.midY)
  func ink(_ a: CGFloat) -> CGColor { color.withAlphaComponent(min(1, max(0, a))).cgColor }
  func dot(_ x: CGFloat, _ y: CGFloat, _ rad: CGFloat, _ a: CGFloat) { c.setFillColor(ink(a)); c.fillEllipse(in: CGRect(x: x - rad, y: y - rad, width: rad * 2, height: rad * 2)) }
  let sweep = 0.5 + 0.5 * sin(t * 2.5) // where the thinking bump is, 0 to 1
  func bump(_ u: CGFloat, _ wide: CGFloat) -> CGFloat { s.calm ? 0.45 : exp(-pow((u - sweep) / wide, 2)) }
  c.saveGState(); defer { c.restoreGState() }; c.setLineCap(.round); c.setLineJoin(.round)
  switch style {
  case .wave:
    let cyc: [CGFloat] = small ? [1, 1.4, 1.8] : [2.1, 3.1, 4.3], speed: [CGFloat] = [5.2, -3.7, 6.8], size: [CGFloat] = [1, 0.66, 0.4], lines: [CGFloat] = small ? [2, 1.2, 0] : [2.4, 1.6, 1.2]
    if !small { c.clip(to: r); c.beginTransparencyLayer(auxiliaryInfo: nil) }
    for k in (0..<3).reversed() where lines[k] > 0 {
      let p = CGMutablePath(); var u: CGFloat = 0
      while u <= 1 {
        let hear = pow(sin(.pi * u), 2) * (0.07 + 0.93 * e), ponder = bump(u, small ? 0.5 : 0.17) * 0.62 * sin(.pi * u)
        let y = mid.y + sin(u * cyc[k] * 2 * .pi * mix(1, small ? 1 : 1.6, think) + t * speed[k]) * mix(hear, ponder, think) * size[k] * (r.height / 2 - 2), x = r.minX + u * r.width
        if u == 0 { p.move(to: CGPoint(x: x, y: y)) } else { p.addLine(to: CGPoint(x: x, y: y)) }
        u += small ? 0.04 : 0.008
      }
      c.setStrokeColor(ink([1, 0.5, 0.28][k])); c.setLineWidth(lines[k]); c.addPath(p); c.strokePath()
    }
    if !small, let g = CGGradient(colorsSpace: nil, colors: [NSColor.clear.cgColor, NSColor.black.cgColor, NSColor.black.cgColor, NSColor.clear.cgColor] as CFArray, locations: [0, 0.22, 0.78, 1]) { c.setBlendMode(.destinationIn); c.drawLinearGradient(g, start: CGPoint(x: r.minX, y: 0), end: CGPoint(x: r.maxX, y: 0), options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]) }
    if !small { c.endTransparencyLayer() }
  case .bars:
    let wide: CGFloat = small ? 3 : 4, n = small ? 4 : Int(r.width / 9.5), gap = (r.width - wide * CGFloat(n)) / CGFloat(n - 1), m = CGFloat(n - 1) / 2
    for i in 0..<n {
      let d = abs(CGFloat(i) - m), u = CGFloat(i) / CGFloat(n - 1), edge = small ? 1 : 1 - 0.55 * pow(d / m, 2)
      let wob = 0.72 + 0.28 * sin(CGFloat(i) * 2.4 + t * 6), hear = s.past[min(47, Int(d * 1.2))] * edge * (s.calm ? 1 : wob), ponder = small ? 0.5 + 0.45 * sin(t * 5 - CGFloat(i) * 0.95) : bump(u, 0.14) * 0.72
      let h = max(wide, mix(hear, s.calm ? 0.45 : ponder, think) * r.height), x = r.minX + CGFloat(i) * (wide + gap)
      c.setFillColor(ink(mix(0.42, 1, smooth(h / r.height * 2.6)))); c.addPath(CGPath(roundedRect: CGRect(x: x, y: mid.y - h / 2, width: wide, height: h), cornerWidth: wide / 2, cornerHeight: wide / 2, transform: nil)); c.fillPath()
    }
  case .dots:
    let step: CGFloat = small ? 7 : 9, cols = small ? 4 : Int(r.width / step) | 1, rows = small ? 4 : 5, m = CGFloat(cols - 1) / 2, q = CGFloat(rows - 1) / 2
    for i in 0..<cols { let d = abs(CGFloat(i) - m), u = CGFloat(i) / CGFloat(cols - 1)
      let reach = s.past[min(47, Int(d * 1.1))] * (1 - 0.5 * pow(d / m, 2)) * (q + 0.9) * 1.15
      for j in 0..<rows { let w = abs(CGFloat(j) - q)
        let lit = smooth(reach - w + 0.35), run = s.calm ? 0.5 : small ? smooth(0.5 + 0.5 * sin(t * 4.4 - CGFloat(i + j) * 0.8)) : smooth(bump(u + (CGFloat(j) - q) * 0.018, 0.13) * 1.3), k = mix(lit, run, think)
        dot(mid.x + (CGFloat(i) - m) * step, mid.y + (CGFloat(j) - q) * step, mix(1.25, small ? 2.3 : 2.9, k), mix(0.24, 1, k))
      } }
  case .pulse:
    let R = r.height / 2 - 1
    for a in (s.calm ? [0.35, 0.7] : s.rings) { let out = 1 - pow(1 - a, 2); c.setStrokeColor(ink(pow(1 - a, 1.5) * mix(0.28 + 0.72 * e, 0.6, think))); c.setLineWidth(mix(small ? 1.8 : 2.4, 0.8, a)); let q = mix(R * 0.34, R, out); c.strokeEllipse(in: CGRect(x: mid.x - q, y: mid.y - q, width: q * 2, height: q * 2)) }
    dot(mid.x, mid.y, R * mix(0.24 + 0.36 * e, s.calm ? 0.34 : 0.3 + 0.07 * sin(t * 5), think), 1)
  case .orbit:
    let R = small ? r.width / 2 + 1 : min(r.width / 2, r.height * 0.86) - 3, flat: CGFloat = small ? 0.52 : 0.42, push = 1 + 0.12 * e
    c.translateBy(x: mid.x, y: mid.y); c.rotate(by: -0.3)
    for (k, q) in (small ? [1.0, 0.54] : [1.0, 0.7, 0.42]).enumerated() as EnumeratedSequence<[CGFloat]> {
      let a = R * q * (small ? 1 : push * 0.9), b = a * flat, at = t * [1.5, -2.3, 3.4][k] * mix(1, 1.5, think) + CGFloat(k) * 2.2, dir: CGFloat = k == 1 ? 1 : -1
      c.setStrokeColor(ink(0.2)); c.setLineWidth(1); c.strokeEllipse(in: CGRect(x: -a, y: -b, width: a * 2, height: b * 2))
      for i in 0..<26 { let w = at + dir * CGFloat(i) * 0.052, f = 1 - CGFloat(i) / 26; c.setStrokeColor(ink(f * f * (0.35 + 0.65 * max(e, think)))); c.setLineWidth(small ? 1.4 : 2); c.move(to: CGPoint(x: cos(w) * a, y: sin(w) * b)); c.addLine(to: CGPoint(x: cos(w + dir * 0.052) * a, y: sin(w + dir * 0.052) * b)); c.strokePath() }
      let near = 0.5 + 0.5 * sin(at); dot(cos(at) * a, sin(at) * b, (small ? 1.5 : 2.2) + (small ? 0.7 : 1.4) * near + e * 1.2, 0.7 + 0.3 * near)
    }
    dot(0, 0, small ? 2 : 3.4 + 6 * e, 1)
  }
}
