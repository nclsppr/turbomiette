/// A cross-section swept along one verge. X is a fraction of the local
/// half-width (positive to the driver's left). Y is a scene-unit offset
/// from decorationVertex. Colours are sRGB, interpolated between rows.
public struct RouteBorderVertex: Codable, Sendable {
    public let x, y: Float
    public let color, alternateColor: UInt32

    fileprivate init(_ x: Float, _ y: Float, _ color: UInt32, _ alternate: UInt32? = nil) {
        self.x = x
        self.y = y
        self.color = color
        alternateColor = alternate ?? color
    }
}

public struct RouteBorderProfile: Codable, Sendable {
    public let roughness: Float
    public let rows: [RouteBorderVertex]
}

public extension RouteBorderStyle {
    /// Alternate the supplies between pieces, never between the samples
    /// of a continuous stroke. Both renderers use the same section and inks.
    var profile: RouteBorderProfile {
        switch self {
        case .straw:
            // Hollow 7 mm drinking straws with a thin cream stripe. Begin
            // and end under the tube, leaving both cut ends open.
            RouteBorderProfile(roughness: 0.33, rows: [
                .init(0, -0.016, 0x9E1856, 0xC27019),
                .init(-0.71, -0.008, 0xD91F6B, 0xF39E18),
                .init(-1, 0.012, 0xF32980, 0xFFBE14),
                .init(-0.71, 0.032, 0xFF348B, 0xFFCF19),
                .init(-0.25, 0.039, 0xFF348B, 0xFFCF19),
                .init(-0.15, 0.040, 0xFFF9E8),
                .init(0.15, 0.040, 0xFFF9E8),
                .init(0.25, 0.039, 0xFF348B, 0xFFCF19),
                .init(0.71, 0.032, 0xFF348B, 0xFFCF19),
                .init(1, 0.012, 0xF32980, 0xFFBE14),
                .init(0.71, -0.008, 0xD91F6B, 0xF39E18),
                .init(0, -0.016, 0x9E1856, 0xC27019)
            ])
        case .yarn:
            // A soft cord flattens where it rests on the floor or quilt.
            RouteBorderProfile(roughness: 0.94, rows: [
                .init(0, -0.040, 0x8B255E, 0x235594),
                .init(-0.74, -0.035, 0xBF2372, 0x167FBE),
                .init(-1, -0.010, 0xF72C9B, 0x0BBAD4),
                .init(-0.72, 0.017, 0xFF62B7, 0x23DEEC),
                .init(-0.12, 0.026, 0xEB298D, 0x0DB4D5),
                .init(0.42, 0.023, 0xFF7FBD, 0x6BEDF7),
                .init(0.87, 0.009, 0xFA419C, 0x26C3ED),
                .init(1, -0.010, 0xF72C9B, 0x0BBAD4),
                .init(0.74, -0.035, 0xBF2372, 0x167FBE),
                .init(0, -0.040, 0x8B255E, 0x235594)
            ])
        case .chalk:
            // Uneven pressure and a dry streak through the chalk dust.
            RouteBorderProfile(roughness: 1, rows: [
                .init(-1, -0.004, 0xAAA47A, 0xA3B5BF),
                .init(-0.72, 0, 0xFFE557, 0xFFF8DC),
                .init(-0.12, 0, 0xFFEB78, 0xFFFFF1),
                .init(0.06, 0, 0xC1AF62, 0xB5C4C8),
                .init(0.19, 0, 0xFFE75F, 0xFFFCE6),
                .init(0.67, 0, 0xFFE657, 0xFFFBE4),
                .init(1, -0.004, 0xB7AD78, 0xA8B9C2)
            ])
        case .sand:
            Self.furrow(edge: 0xEDCB97, lip: 0xFFE6B3, shadow: 0xBF8141, bed: 0xBF844D, height: 0.005)
        case .earth:
            // A twig exposes lighter dry soil between two dark banks.
            Self.furrow(edge: 0xA47252, lip: 0xD59660, shadow: 0x895032, bed: 0xEFBE79, height: 0.003)
        case .snow:
            Self.furrow(edge: 0xE0EFFB, lip: 0xFFFFFF, shadow: 0xA7CAE8, bed: 0x8AB1D4, height: 0.006)
        }
    }

    /// The fingertip displaces material into two soft, unequal banks.
    /// Keep the bed clear of the actual ground even at the deepest point.
    private static func furrow(edge: UInt32, lip: UInt32, shadow: UInt32, bed: UInt32,
                               height: Float) -> RouteBorderProfile {
        RouteBorderProfile(roughness: 0.95, rows: [
            .init(-1, -0.003, edge),
            .init(-0.75, height * 0.85, lip),
            .init(-0.58, height, lip),
            .init(-0.39, 0, shadow),
            .init(-0.21, -0.003, bed),
            .init(0.26, -0.003, bed),
            .init(0.42, 0, shadow),
            .init(0.63, height * 0.85, lip),
            .init(0.78, height * 0.63, lip),
            .init(1, -0.003, edge)
        ])
    }
}
