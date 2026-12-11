import Foundation

/// Physical measurements in metres. The tabletop origin is its front-left
/// corner; +y points towards the fitted units at the back of the kitchen.
/// Every rendered dimension below uses HouseholdScale, including floor height.
public enum KitchenLayout {
    public static let tableLength = 2.40
    public static let tableDepth = 1.10
    public static let tableHeight = 0.75
    public static let tableThickness = 0.035
    public static let tableLegWidth = 0.070
    public static let tableLegInset = 0.11
    public static let tableSize = HouseholdScale.point(x: tableLength, y: tableDepth)
    public static let floorHeight = -HouseholdScale.core(meters: tableHeight)
    public static let roomMinX = -1.20
    public static let roomMaxX = 3.60
    public static let roomMinY = -1.15
    public static let backWallY = 3.20
    public static let roomHeight = 2.50
    public static let floorTileSize = 0.30
    public static let chairSeatWidth = 0.44
    public static let chairSeatDepth = 0.43
    public static let chairSeatHeight = 0.46
    public static let chairBackHeight = 0.85
    public static let chairCenters: [TMVector] = [
        HouseholdScale.point(x: 0.56, y: -0.36),
        HouseholdScale.point(x: 1.83, y: -0.36),
        HouseholdScale.point(x: 0.56, y: 1.46),
        HouseholdScale.point(x: 1.83, y: 1.46),
        HouseholdScale.point(x: -0.37, y: 0.55),
        HouseholdScale.point(x: 2.77, y: 0.55)
    ]
    public static let chairAngles: [Double] = [0, 0, .pi, .pi, -.pi / 2, .pi / 2]
    public static let cabinetHeight = 0.90
    public static let cabinetDepth = 0.65
    public static let cabinetWidth = 3.30
    public static let cabinetCenter = HouseholdScale.point(x: 1.25, y: backWallY - cabinetDepth / 2)
    public static let fridgeWidth = 0.60
    public static let fridgeDepth = 0.65
    public static let fridgeHeight = 1.86
    public static let fridgeCenter = HouseholdScale.point(x: -0.75, y: backWallY - fridgeDepth / 2)
    /// Clear space behind the rear chair back and in front of the counter.
    public static let rearAisleWidth = (backWallY - cabinetDepth) - (1.46 + chairSeatDepth / 2 + 0.05)
    public static let leafGap = TrackGap(id: "table-seam", center: HouseholdScale.point(x: 1.42, y: tableDepth / 2),
                                         size: HouseholdScale.point(x: 0.10, y: tableDepth))
    public static let rulerLength = 0.30
    public static let rulerWidth = 0.04
    public static let bridgeWidth = rulerWidth * 2
    /// Contact height above the tabletop, matching the visible meshes.
    public static let rulerContactHeight = 0.0048
    public static let toastContactHeight = 0.01375
}

extension BreakfastTrack {
    public static let standard: BreakfastTrack = {
        func p(_ x: Double, _ y: Double) -> TMVector { HouseholdScale.point(x: x, y: y) }
        func object(_ id: String, _ kind: ObstacleKind, _ x: Double, _ y: Double,
                    _ width: Double, _ depth: Double, _ rotation: Double = 0) -> TrackObstacle {
            TrackObstacle(id: id, kind: kind, center: p(x, y), size: p(width, depth), rotation: rotation)
        }
        func hazard(_ id: String, _ kind: HazardKind, _ x: Double, _ y: Double,
                    _ width: Double, _ depth: Double, _ rotation: Double = 0) -> TrackHazard {
            TrackHazard(id: id, kind: kind, center: p(x, y), size: p(width, depth), rotation: rotation)
        }
        return BreakfastTrack(
            id: "breakfast", name: "Tartines en cavale", subtitle: "La table de la cuisine", size: KitchenLayout.tableSize,
            route: [(0.42, 0.21), (0.82, 0.21), (1.18, 0.21), (1.42, 0.21), (1.64, 0.21), (1.90, 0.21),
                    (2.10, 0.28), (2.22, 0.43), (2.22, 0.66), (2.10, 0.82), (1.88, 0.89),
                    (1.60, 0.89), (1.42, 0.89), (1.20, 0.89), (0.91, 0.89), (0.61, 0.85),
                    (0.34, 0.72), (0.19, 0.55), (0.22, 0.37)].map { p($0.0, $0.1) },
            roadWidth: HouseholdScale.core(meters: 0.18),
            obstacles: [
                object("big-plate", .plate, 0.63, 0.46, 0.26, 0.26),
                object("second-plate", .plate, 1.98, 0.53, 0.26, 0.26),
                object("coffee-cup", .cup, 1.77, 0.64, 0.13, 0.10, -0.22),
                object("tea-cup", .cup, 1.05, 0.44, 0.13, 0.10, 0.20),
                object("spoon", .spoon, 1.01, 0.66, 0.17, 0.034, -0.32),
                object("butter", .butter, 0.38, 0.45, 0.11, 0.075, 0.12),
                object("sugar", .sugar, 1.12, 0.60, 0.022, 0.022, 0.16),
                object("sugar-two", .sugar, 1.16, 0.63, 0.022, 0.022, -0.13),
                object("cereal-one", .cereal, 0.77, 0.27, 0.018, 0.018),
                object("cereal-two", .cereal, 0.81, 0.30, 0.018, 0.018),
                object("cereal-three", .cereal, 2.16, 0.60, 0.018, 0.018),
                object("cereal-four", .cereal, 0.27, 0.66, 0.018, 0.018),
                object("napkin", .napkin, 0.76, 0.65, 0.22, 0.15, -0.10)
            ],
            hazards: [
                hazard("jam", .jam, 0.70, 0.85, 0.19, 0.12, 0.15),
                hazard("coffee", .coffee, 2.15, 0.76, 0.19, 0.15, -0.50),
                hazard("toast", .toast, 2.15, 0.31, 0.12, 0.10, 1.07),
                hazard("ruler", .ruler, 1.42, 0.21, KitchenLayout.rulerLength, KitchenLayout.bridgeWidth),
                hazard("return-ruler", .ruler, 1.42, 0.89, KitchenLayout.rulerLength, KitchenLayout.bridgeWidth)
            ], gaps: [KitchenLayout.leafGap], lapsToFinish: 3,
            checkpoints: [
                CheckpointGate(center: p(2.25, 0.55), forward: TMVector(x: 0, y: 1),
                               width: HouseholdScale.core(meters: 0.22)),
                CheckpointGate(center: p(1.20, 0.89), forward: TMVector(x: -1, y: 0),
                               width: HouseholdScale.core(meters: 0.24)),
                CheckpointGate(center: p(0.23, 0.55), forward: TMVector(x: 0, y: -1),
                               width: HouseholdScale.core(meters: 0.20))
            ],
            finishLine: CheckpointGate(center: p(0.42, 0.21), forward: TMVector(x: 1, y: 0),
                                       width: HouseholdScale.core(meters: 0.28)))
    }()
}
