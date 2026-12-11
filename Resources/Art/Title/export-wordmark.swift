import AppKit
import CoreText
import ImageIO
import UniformTypeIdentifiers

// Run from the repository root. Typography is converted to outlines once here;
// the SVGs and application artwork never require the source font at runtime.
let fontName = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "Arial-Black"
let output = URL(fileURLWithPath: CommandLine.arguments.count > 2 ? CommandLine.arguments[2] : "Resources/Art/Title")
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
let font = CTFontCreateWithName(fontName as CFString, 200, nil)
precondition(CTFontCopyPostScriptName(font) as String == fontName, "Requested font is unavailable")
let canvas = CGSize(width: 1000, height: 470)

func outlinedWord(_ text: String, x: CGFloat, y: CGFloat, width: CGFloat, height: CGFloat) -> CGPath {
    let attributed = NSAttributedString(string: text, attributes: [.font: font])
    let line = CTLineCreateWithAttributedString(attributed)
    let result = CGMutablePath()
    for run in CTLineGetGlyphRuns(line) as! [CTRun] {
        let count = CTRunGetGlyphCount(run)
        var glyphs = [CGGlyph](repeating: 0, count: count)
        var positions = [CGPoint](repeating: .zero, count: count)
        CTRunGetGlyphs(run, CFRange(location: 0, length: 0), &glyphs)
        CTRunGetPositions(run, CFRange(location: 0, length: 0), &positions)
        for index in 0..<count {
            if let path = CTFontCreatePathForGlyph(font, glyphs[index], nil) {
                result.addPath(path, transform: CGAffineTransform(translationX: positions[index].x, y: positions[index].y))
            }
        }
    }
    let bounds = result.boundingBoxOfPath
    let sx = width / bounds.width
    let sy = height / bounds.height
    let lean: CGFloat = 0.25
    var transform = CGAffineTransform(a: sx, b: 0, c: lean * sy, d: -sy,
                                     tx: x - bounds.minX * sx - lean * sy * bounds.minY,
                                     ty: y + height + bounds.minY * sy)
    return result.copy(using: &transform)!
}

let turbo = outlinedWord("TURBO", x: 66, y: 35, width: 845, height: 175)
let miette = outlinedWord("MIETTE", x: 32, y: 231, width: 883, height: 175)
let combined = CGMutablePath()
combined.addPath(turbo)
combined.addPath(miette)

func serialized(_ path: CGPath) -> [[Double]] {
    var commands: [[Double]] = []
    func rounded(_ value: CGFloat) -> Double { (Double(value) * 100).rounded() / 100 }
    path.applyWithBlock { element in
        let e = element.pointee
        let count: Int
        let code: Double
        switch e.type {
        case .moveToPoint: code = 0; count = 1
        case .addLineToPoint: code = 1; count = 1
        case .addQuadCurveToPoint: code = 2; count = 2
        case .addCurveToPoint: code = 3; count = 3
        case .closeSubpath: code = 4; count = 0
        @unknown default: fatalError("Unknown path operation")
        }
        var values = [code]
        for index in 0..<count {
            values += [rounded(e.points[index].x), rounded(e.points[index].y)]
        }
        commands.append(values)
    }
    return commands
}

let geometry: [String: Any] = [
    "sourceFont": fontName,
    "width": canvas.width,
    "height": canvas.height,
    "lean": 0.25,
    "turbo": serialized(turbo),
    "miette": serialized(miette)
]
let json = try JSONSerialization.data(withJSONObject: geometry, options: [.prettyPrinted, .sortedKeys])
try json.write(to: output.appendingPathComponent("wordmark-paths.json"))

func color(_ hex: UInt32) -> CGColor {
    CGColor(srgbRed: CGFloat((hex >> 16) & 255) / 255,
            green: CGFloat((hex >> 8) & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: 1)
}

func render(_ destination: String, width: Int) throws {
    let scale = CGFloat(width) / canvas.width
    let height = Int((canvas.height * scale).rounded())
    let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                            bytesPerRow: width * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    context.translateBy(x: 0, y: CGFloat(height))
    context.scaleBy(x: scale, y: -scale)
    context.setLineJoin(.round)
    context.setLineCap(.round)
    func draw(_ path: CGPath, fill: UInt32, stroke: CGFloat = 0, x: CGFloat = 0, y: CGFloat = 0) {
        context.saveGState()
        context.translateBy(x: x, y: y)
        context.setFillColor(color(fill))
        context.setStrokeColor(color(fill))
        context.setLineWidth(stroke)
        context.addPath(path)
        context.drawPath(using: stroke > 0 ? .eoFillStroke : .eoFill)
        context.restoreGState()
    }
    for step in stride(from: 24, through: 0, by: -2) {
        draw(combined, fill: 0x185BFF, stroke: 32, x: -CGFloat(step) * 0.34, y: CGFloat(step))
    }
    for step in stride(from: 24, through: 0, by: -2) {
        draw(combined, fill: 0x071236, stroke: 19, x: -CGFloat(step) * 0.34, y: CGFloat(step))
    }
    draw(turbo, fill: 0xD79A0C, y: 3)
    draw(miette, fill: 0xBED4F2, y: 3)
    draw(turbo, fill: 0xFFE43B)
    draw(miette, fill: 0xFFFFFF)
    let image = context.makeImage()!
    let target = CGImageDestinationCreateWithURL(output.appendingPathComponent(destination) as CFURL,
                                                UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(target, image, nil)
    precondition(CGImageDestinationFinalize(target))
}

try render("turbo-miette-wordmark-preview.png", width: 2000)
try render("turbo-miette-wordmark-small.png", width: 260)

for (name, ink, background): (String, UInt32, UInt32) in [
    ("turbo-miette-wordmark-mono-light.png", 0x000000, 0xFFFFFF),
    ("turbo-miette-wordmark-mono-dark.png", 0xFFFFFF, 0x071236)
] {
    let context = CGContext(data: nil, width: 1000, height: 470, bitsPerComponent: 8,
                            bytesPerRow: 4000, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    context.setFillColor(color(background))
    context.fill(CGRect(origin: .zero, size: canvas))
    context.translateBy(x: 0, y: 470)
    context.scaleBy(x: 1, y: -1)
    context.setFillColor(color(ink))
    context.addPath(combined)
    context.drawPath(using: .eoFill)
    let target = CGImageDestinationCreateWithURL(output.appendingPathComponent(name) as CFURL,
                                                UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(target, context.makeImage()!, nil)
    precondition(CGImageDestinationFinalize(target))
}
print("Outlined \(fontName): \(serialized(turbo).count + serialized(miette).count) commands, 1000 × 470 viewBox.")
