#if os(WASI)
import WASILibc
#else
import Foundation
#endif

/// Oriented bounds of the eight exported cars, including their wheels and drivers.
/// Measurements use race units from the model pivot (+X points toward the nose).
struct CarFootprint {
    let rear, front, halfWidth, height: Double

    init(_ driver: Driver, equalBumpers: Bool = false) {
        let bounds: (Double, Double, Double, Double)
        // The enclosing bounds fit all eight models. Use them for both
        // sprint cars so a longer nose cannot win the squeeze into gate 1.
        switch equalBumpers ? nil : driver.id {
        case "baron": bounds = (27.8, 29.1, 18.0, 30.2)
        case "bob":   bounds = (26.8, 26.5, 18.0, 37.2)
        case "gigi":  bounds = (25.0, 25.0, 18.5, 34.8)
        case "lola":  bounds = (27.3, 29.4, 18.0, 40.4)
        case "malia": bounds = (29.1, 27.8, 18.2, 38.7)
        case "papi":  bounds = (30.0, 28.9, 18.0, 35.7)
        case "prune": bounds = (30.1, 28.7, 18.0, 31.8)
        case "rita":  bounds = (28.4, 30.5, 18.0, 39.2)
        default:      bounds = (30.1, 30.5, 18.5, 40.4)
        }
        (rear, front, halfWidth, height) = bounds
    }
}

struct CarContact {
    let normal: TMVector
    let depth: Double

    /// A separating axis in the horizontal plane if both vertical intervals also intersect.
    static func between(_ first: RacerState, _ second: RacerState, on track: BreakfastTrack,
                        clearance: Double = 0, equalBumpers: Bool = false) -> Self? {
        // Every measured model fits inside a 36-unit radius around its pivot.
        let reach = 72 + clearance
        guard (second.position - first.position).lengthSquared < reach * reach else { return nil }
        let a = CarFootprint(first.driver, equalBumpers: equalBumpers)
        let b = CarFootprint(second.driver, equalBumpers: equalBumpers)
        let yA = floorHeight(first, track), yB = floorHeight(second, track)
        guard yA < yB + b.height, yB < yA + a.height else { return nil }
        let forwardA = TMVector(x: cos(first.heading), y: sin(first.heading))
        let forwardB = TMVector(x: cos(second.heading), y: sin(second.heading))
        let sideA = TMVector(x: -forwardA.y, y: forwardA.x)
        let sideB = TMVector(x: -forwardB.y, y: forwardB.x)
        let lengthA = (a.front + a.rear) / 2, lengthB = (b.front + b.rear) / 2
        let delta = second.position + forwardB * ((b.front - b.rear) / 2)
            - first.position - forwardA * ((a.front - a.rear) / 2)
        var nearest = Self(normal: .zero, depth: .infinity)
        for axis in [forwardA, sideA, forwardB, sideB] {
            let spanA = lengthA * abs(axis.dot(forwardA)) + a.halfWidth * abs(axis.dot(sideA))
            let spanB = lengthB * abs(axis.dot(forwardB)) + b.halfWidth * abs(axis.dot(sideB))
            let distance = delta.dot(axis)
            let overlap = spanA + spanB + clearance - abs(distance)
            guard overlap > 1e-8 else { return nil }
            if overlap < nearest.depth { nearest = Self(normal: distance >= 0 ? axis : -axis, depth: overlap) }
        }
        return nearest
    }

    private static func floorHeight(_ racer: RacerState, _ track: BreakfastTrack) -> Double {
        let contact: Double
        switch racer.surface {
        case .toast: contact = KitchenLayout.toastContactHeight
        case .ruler: contact = KitchenLayout.rulerContactHeight
        default: contact = 0
        }
        return track.elevation(at: racer.position) + racer.jumpHeight * 65 + HouseholdScale.core(meters: contact)
    }
}
