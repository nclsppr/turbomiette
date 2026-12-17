#if os(WASI)
import WASILibc
#else
import Foundation
#endif

/// Visual size of the contact plane in world units. A jump spreads the
/// shadow around the wheels. A rescue only fades it during the return.
public struct TireContactAppearance: Sendable {
    public let scale: SIMD3<Float>
    public let opacity: Float

    public init(jumpHeight: Double = 0, rescueLift: Double = 0) {
        // Use the footprint at rest, independent of the last rendered pose.
        let spread = 1 + Float(jumpHeight) * 0.38
        scale = [0.72 * spread, 1, 0.52 * spread]
        opacity = 1 - min(1, max(Float(jumpHeight), Float(rescueLift))) * 0.83
    }
}

extension BreakfastTrack {
    /// Height at the displayed position. The physics surface was sampled
    /// before the last displacement and can still describe the previous tile.
    public func renderedFloorHeight(at point: TMVector) -> Double {
        let surface = surface(at: point)
        let contact = surface == .ruler ? KitchenLayout.rulerContactHeight :
            surface == .toast ? KitchenLayout.toastContactHeight : 0
        return elevation(at: point) / HouseholdScale.coreUnitsPerWorldUnit + HouseholdScale.world(meters: contact)
    }

    /// Smooth the body over crests using the same span for live and replay
    /// cars. A step of 60 units or more is a drop, not a drivable gradient.
    public func chassisPitch(at point: TMVector, forward: TMVector) -> Double {
        let ahead = forward * 12
        let front = point + ahead, rear = point - ahead
        let frontZone = elevationZones.reversed().first { $0.contains(front) }
        let rearZone = elevationZones.reversed().first { $0.contains(rear) }
        // A probe over the side of a plank sees the ground below. Use the
        // supporting plane at the centre instead of pitching across that step.
        // Keep both samples at ramp ends and joins, including the bed ramps.
        if let zone = frontZone ?? rearZone, frontZone == nil || rearZone == nil {
            let ground = frontZone == nil ? front : rear
            let across = (ground - zone.center).rotated(by: -zone.rotation).y
            if abs(across) > zone.size.y / 2 {
                return tirePlane(at: point, forward: forward).pitch
            }
        }
        let rise = (frontZone?.elevation(at: front) ?? 0) - (rearZone?.elevation(at: rear) ?? 0)
        return abs(rise) < 60 ? atan2(rise, 24) : 0
    }

    /// The toast launches a car off a raised deck. Fade its support before
    /// the apex so crossing the far edge in flight cannot drop the chassis.
    /// Ease into the crust over a wheelbase, also for slow, grazing passes.
    /// Live cars, the driver's eye and interpolated ghosts share this curve.
    func toastSupport(at point: TMVector, jumpHeight: Double) -> (floor: Double, body: Double)? {
        guard id == "breakfast", let toast = hazards.first(where: { $0.kind == .toast }) else { return nil }
        let delta = point - toast.center
        let wheelbase = 31.0
        guard delta.length < toast.size.length / 2 + wheelbase else { return nil }
        let local = delta.rotated(by: -toast.rotation)
        let dx = abs(local.x) - toast.size.x / 2, dy = abs(local.y) - toast.size.y / 2
        let outside = hypot(max(0, dx), max(0, dy))
        guard outside < wheelbase else { return nil }
        let deck = HouseholdScale.world(meters: KitchenLayout.toastContactHeight)
        func support(_ t: Double) -> Double { 1 - t * t * (3 - 2 * t) }
        let body = deck * support(outside / wheelbase) * support(min(1, jumpHeight / 0.55))
        return (dx < 0 && dy < 0 ? deck : 0, body)
    }

    /// The square's plank has a vertical side. Ease the body across it over
    /// roughly one wheelbase, leaving the floor, shadow and physics untouched.
    /// Lift is relative to the centre sample and expressed in scene units.
    public func chassisPose(at point: TMVector, forward: TMVector, plane: (pitch: Double, bank: Double),
                            jumpHeight: Double = 0)
        -> (lift: Double, pitch: Double, bank: Double) {
        let pitch = chassisPitch(at: point, forward: forward)
        if let toast = toastSupport(at: point, jumpHeight: jumpHeight) {
            return (toast.body - toast.floor, pitch, plane.bank)
        }
        for zone in elevationZones where zone.id.hasPrefix("plank-") {
            // The two plank halves run east-west, including on Seau express.
            let local = point - zone.center
            let inset = zone.size.y / 2 - abs(local.y)
            guard abs(local.x) <= zone.size.x / 2, inset > -40, inset < 16 else { continue }
            let t = (inset + 40) / 56
            let weight = t * t * (3 - 2 * t)
            let height = zone.elevation(at: point)
            let lift = height * (weight - (inset >= 0 ? 1 : 0))
            // Tilt towards the higher wheels. Bound the sideways grade by
            // the space under the lower tyre and the remaining step.
            let span = hypot(15.5, 14.8)
            let slope = min(0.32, min(weight, 1 - weight) * height / span)
            let inward = local.y < 0 ? slope : -slope
            let onDeck = TMVector(x: point.x, y: zone.center.y)
            let along = chassisPitch(at: onDeck, forward: forward)
            let grade = (zone.endHeight - zone.startHeight) / zone.size.x
            let body = atan(weight * tan(along) + inward * forward.y)
            let bank = atan((inward * forward.x - weight * grade * forward.y) * cos(body))
            return (lift / HouseholdScale.coreUnitsPerWorldUnit, body, bank)
        }
        return (0, pitch, plane.bank)
    }

    /// Exact tangent for a contact patch. Forward is the unit heading in race
    /// coordinates. The model uses yaw, then pitch around +Z, then bank around
    /// +X. Project the gradient onto the left axis after correcting for pitch.
    public func tirePlane(at point: TMVector, forward: TMVector) -> (pitch: Double, bank: Double) {
        guard let zone = elevationZones.reversed().first(where: { $0.contains(point) }),
              zone.startHeight != zone.endHeight else { return (0, 0) }
        let grade = (zone.endHeight - zone.startHeight) / zone.size.x
        let along = forward.rotated(by: -zone.rotation)
        let pitch = atan(grade * along.x)
        return (pitch, atan(-grade * along.y * cos(pitch)))
    }

    /// Visual debris only. The engine and the tire sound still use the car's
    /// centre. All eight wheel meshes share the pivots in addDieCastWheels.
    public func rearTireSurfaces(at position: TMVector, forward: TMVector)
        -> (left: SurfaceKind?, right: SurfaceKind?) {
        let units = HouseholdScale.coreUnitsPerWorldUnit
        let axle = position - forward * (0.155 * units)
        let left = TMVector(x: -forward.y, y: forward.x) * (0.148 * units)
        return (debrisSurface(at: axle + left), debrisSurface(at: axle - left))
    }

    private func debrisSurface(at point: TMVector) -> SurfaceKind? {
        // A wheel can overhang the table even when the car is supported.
        // The safety margins for the car centre don't apply to a single tire.
        guard point.x >= 0, point.y >= 0, point.x <= size.x, point.y <= size.y else { return nil }
        let material = surface(at: point)
        if material != .ruler && gaps.contains(where: { $0.contains(point) }) { return nil }
        if material == .table && id == "unicorn-bedroom" {
            return UnicornBedroomLayout.bed.contains(point) ? .cloth : .wood
        }
        return material
    }
}
