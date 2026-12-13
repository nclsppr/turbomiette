extension BreakfastTrack {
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
