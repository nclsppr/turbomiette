#if os(WASI)
import WASILibc
#else
import Foundation
#endif

/// Projection dimensions shared by the renderer and its regression tests.
/// Values use race coordinates (100 units = one rendered unit = 12.5 cm).
public enum RaceCameraFraming {
    public static let groundProjection = cos(Double.pi / 12)
    public static let horizontalSafeFraction = 0.76
    public static let verticalSafeFraction = 0.66

    /// Height also moves a car vertically in the tilted orthographic projection.
    public static func projectedPosition(_ position: TMVector, elevation: Double, cameraElevation: Double) -> TMVector {
        TMVector(x: position.x, y: position.y + (elevation - cameraElevation) * tan(Double.pi / 12))
    }

    /// Solo stays close; local duel expands enough to keep both cars clear of the HUD.
    /// No rival AI can force the camera to pull away from a living human player.
    public static func requiredHeight(subjects: [TMVector], center: TMVector, aspectRatio: Double, baseHeight: Double = 840) -> Double {
        guard subjects.count > 1 else { return baseHeight }
        let aspect = aspectRatio.isFinite && aspectRatio > 0 ? aspectRatio : 1.65
        var required = baseHeight
        for position in subjects where position.x.isFinite && position.y.isFinite {
            let horizontal = (abs(position.x - center.x) + 40) * 2 / (aspect * horizontalSafeFraction)
            let vertical = (abs(position.y - center.y) + 40) * 2 * groundProjection / verticalSafeFraction
            required = max(required, horizontal, vertical)
        }
        return required
    }

    /// Expand immediately when needed for visibility. Ease back in after a reunion.
    public static func advance(current: Double, target: Double, dt: Double, reduceMotion: Bool) -> Double {
        guard current.isFinite, current > 0 else { return target }
        if target >= current || reduceMotion { return target }
        guard dt.isFinite, dt > 0 else { return current }
        return current + (target - current) * (1 - exp(-min(dt, 0.25) * 1.8))
    }

    public static func viewport(height: Double, aspectRatio: Double) -> TMVector {
        TMVector(x: height * aspectRatio, y: height / groundProjection)
    }
}
