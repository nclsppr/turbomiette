#if os(WASI)
import WASILibc
#else
import Foundation
#endif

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
