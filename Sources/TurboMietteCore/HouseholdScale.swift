import Foundation

/// One coordinate contract for every room, object and vehicle.
/// Existing car meshes are authored around 0.55–0.65 world units long:
/// at 12.5 cm/world unit they are roughly 7–8 cm die-cast toys.
public enum HouseholdScale {
    public static let metersPerWorldUnit = 0.125
    public static let coreUnitsPerWorldUnit = 100.0
    public static let coreUnitsPerMeter = coreUnitsPerWorldUnit / metersPerWorldUnit

    public static func core(meters: Double) -> Double { meters * coreUnitsPerMeter }
    public static func world(meters: Double) -> Double { meters / metersPerWorldUnit }
    public static func meters(core: Double) -> Double { core / coreUnitsPerMeter }
    public static func meters(world: Double) -> Double { world * metersPerWorldUnit }
    public static func point(x: Double, y: Double) -> TMVector {
        TMVector(x: core(meters: x), y: core(meters: y))
    }
}
