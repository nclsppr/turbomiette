import SwiftUI
import ImageIO
import UniformTypeIdentifiers

// Compile together with Sources/TurboMiette/BrandWordmark.swift.
@main
struct WordmarkPreview {
    @MainActor
    static func main() throws {
        let output = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "Resources/Art/Title")
        for (name, width, scale) in [("turbo-miette-wordmark-native.png", 1000.0, 2.0),
                                    ("turbo-miette-wordmark-header.png", 96.0, 2.0)] {
            let renderer = ImageRenderer(content: TurboWordmark().frame(width: width, height: width * 0.47))
            renderer.scale = scale
            renderer.isOpaque = false
            guard let image = renderer.cgImage else { fatalError("Native SwiftUI rendering failed") }
            let target = CGImageDestinationCreateWithURL(output.appendingPathComponent(name) as CFURL,
                                                        UTType.png.identifier as CFString, 1, nil)!
            CGImageDestinationAddImage(target, image, nil)
            precondition(CGImageDestinationFinalize(target))
            print("Rendered \(name): \(image.width) × \(image.height)")
        }
    }
}
