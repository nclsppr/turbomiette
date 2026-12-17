import SwiftUI

/// Shared 512 × 384 artwork. Compile each stencil once, including holes in
/// the pilots' emblems. A layer without its own stencil uses the pilot's mark.
private struct GarageArtwork: Decodable {
    struct Stencil: Decodable {
        let path: Path

        init(from decoder: Decoder) throws {
            let values = try decoder.singleValueContainer()
            var shape = Path()
            for ring in try values.decode([[CGFloat]].self) {
                guard ring.count >= 6, ring.count.isMultiple(of: 2) else {
                    throw DecodingError.dataCorruptedError(in: values, debugDescription: "Invalid garage polygon")
                }
                shape.move(to: CGPoint(x: ring[0], y: ring[1]))
                for i in stride(from: 2, to: ring.count, by: 2) {
                    shape.addLine(to: CGPoint(x: ring[i], y: ring[i + 1]))
                }
                shape.closeSubpath()
            }
            path = shape
        }
    }

    struct Card: Decodable {
        let halo: [String]
        let accent, foil: String
        let mark: Stencil
    }

    struct Layer: Decodable {
        let ink: String
        let alpha: Double
        let paths: Stencil?
    }

    let drivers: [String: Card]
    let layers: [Layer]
}

/// No turntable state here. A change of pose leaves the printed card still.
struct GarageBackdrop: View, Equatable {
    let driverID: String

    private struct Print {
        let halo: [UInt32]
        var layers: [(path: Path, ink: Color)] = []
    }

    private static let prints: [String: Print] = {
        #if RACE_RENDER_CAPTURE
        let file = URL(fileURLWithPath: "Sources/TurboMiette/GarageBackdrop.json")
        #else
        guard let file = Bundle.main.url(forResource: "GarageBackdrop", withExtension: "json") else { return [:] }
        #endif
        guard let data = try? Data(contentsOf: file),
              let art = try? JSONDecoder().decode(GarageArtwork.self, from: data) else { return [:] }
        func rgb(_ code: String) -> UInt32? {
            code.count == 6 ? UInt32(code, radix: 16) : nil
        }
        return art.drivers.compactMapValues { card in
            let halo = card.halo.compactMap(rgb)
            guard card.halo.count == 3, halo.count == 3 else { return nil }
            var result = Print(halo: halo)
            let palette = ["accent": card.accent, "foil": card.foil]
            for layer in art.layers {
                guard let hex = rgb(palette[layer.ink] ?? layer.ink),
                      (0...1).contains(layer.alpha) else { return nil }
                result.layers.append(((layer.paths ?? card.mark).path, Color(hex: hex).opacity(layer.alpha)))
            }
            return result
        }
    }()

    var body: some View {
        let card = Self.prints[driverID]
        return Canvas { context, size in
            // Keep the halo across the full width of wide collection cards.
            // The artwork and pedestal scale with the orthographic camera.
            let unit = size.height / 384
            let center = CGPoint(x: size.width / 2 - 11 * unit, y: 180 * unit)
            let halo = card?.halo ?? [0x699FEA, 0x354A9C, 0x0C163E]
            let sky = Gradient(stops: [
                .init(color: Color(hex: halo[0]), location: 0),
                .init(color: Color(hex: halo[1]), location: 0.54),
                .init(color: Color(hex: halo[2]), location: 1)
            ])
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .radialGradient(
                sky, center: center, startRadius: 10 * unit, endRadius: 312 * unit))
            context.translateBy(x: size.width / 2 - 256 * unit, y: 0)
            context.scaleBy(x: unit, y: unit)
            if let card {
                for layer in card.layers {
                    context.fill(layer.path, with: .color(layer.ink), style: FillStyle(eoFill: true))
                }
            }
            let ink = Color(hex: 0x020525)
            let shadow = Gradient(stops: [
                .init(color: ink.opacity(0.94), location: 0),
                .init(color: ink.opacity(0.66), location: 0.6),
                .init(color: ink.opacity(0), location: 1)
            ])
            context.translateBy(x: 256, y: 283)
            context.scaleBy(x: 1, y: 0.42)
            let ellipse = Path(ellipseIn: CGRect(x: -242, y: -242, width: 484, height: 484))
            context.fill(ellipse, with: .radialGradient(shadow, center: .zero, startRadius: 126, endRadius: 242))
        }
    }
}
