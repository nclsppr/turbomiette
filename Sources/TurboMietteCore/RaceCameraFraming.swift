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

    /// After a duel finish the centre still tracks the old pair for a moment.
    /// Spectator fallbacks (AI or an already finished human) are not drivers.
    public static func followingLastDriver(_ subjects: [RacerState]) -> Bool {
        guard subjects.count == 1, let driver = subjects.first else { return false }
        return driver.isHuman && !driver.isFinished && !driver.isEliminated
    }

    /// Solo stays close; local duel expands enough to keep both cars clear of the HUD.
    /// No rival AI can force the camera to pull away from a living human player.
    public static func requiredHeight(subjects: [TMVector], center: TMVector, aspectRatio: Double,
                                      baseHeight: Double = 840, fitLastDriver: Bool = false) -> Double {
        guard subjects.count > 1 || fitLastDriver else { return baseHeight }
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

    /// The solo pointer is screen artwork, independent of the target gate.
    /// Use the Web marker's 30.2 to 38.6 unit rim and 53.2 unit nose. On
    /// compact phones, aim for a 16 pt radius without hiding nearby drivers.
    public struct SoloBadge {
        public let scale: Double
        public let angle: Double

        public init?(racer: RacerState, phase: RaceGateStep, pointsPerUnit: Double) {
            guard racer.isPlayer, phase == .route || phase == .missed,
                  pointsPerUnit > 0, pointsPerUnit.isFinite else { return nil }
            scale = max(pointsPerUnit, min(0.43, 1.4 * pointsPerUnit))
            angle = -racer.heading
        }
    }

    /// Badge dimensions are in screen points. The duel camera itself is unaffected.
    public struct DuelBadge {
        public let labelOffset: Double
        public let screenAngle: Double
        public let ringOpacity: Double

        public static func isVisible(_ racer: RacerState, at time: Double) -> Bool {
            racer.isHuman && !racer.isFalling && !racer.isFinished && !racer.isEliminated &&
                racer.recoveryVisual(at: time, reduceMotion: true).markerCenter == nil
        }

        public init(racer: RacerState, pointsPerUnit: Double, fontSize: Double,
                    toOpponent: TMVector?, toSafeCenterY: Double) {
            func fade(_ fraction: Double) -> Double {
                let t = clamped(fraction, 0, 1)
                return t * t * (3 - 2 * t)
            }
            // Same 0.634 renderer-unit footprint as the Web locator.
            let diameter = 63.4 * pointsPerUnit
            var opacity = fade((30 - diameter) / 10)
            let reach = max(23, diameter / 2)
            let labelHalfHeight = fontSize * 0.7 + 2
            let offset = max(2.3 * fontSize, reach + labelHalfHeight + 4)
            // Use the inside of the frame, away from timing and controls, whenever
            // the entire label fits between this car and the safe vertical centre.
            let extent = offset + labelHalfHeight
            var above = abs(toSafeCenterY) > extent ? toSafeCenterY < 0 : racer.isPlayer
            if let delta = toOpponent {
                // Fade away before two pointers could touch when the cars regroup.
                opacity *= fade((delta.length - 46) / 12)
                // Separate the names outwards on a vertical pass. Keep the usual
                // J1/J2 order through small side-by-side changes in elevation.
                let labelHalfWidth = fontSize * 0.85 + 8
                if abs(delta.x) < labelHalfWidth + max(labelHalfWidth, reach) + 4,
                   abs(delta.y) < 2 * extent + 4 {
                    above = abs(delta.y) > 3 ? delta.y > 0 : racer.isPlayer
                }
            }
            labelOffset = above ? -offset : offset
            ringOpacity = opacity
            // Project the car's actual nose under the camera's 15 degree tilt.
            screenAngle = opacity > 0 ? atan2(-sin(racer.heading) * groundProjection, cos(racer.heading)) : 0
        }
    }
}
