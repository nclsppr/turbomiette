#if os(WASI)
import WASILibc
#else
import Foundation
#endif

/// Real household dimensions, shared by the collision course and its native art.
/// Coordinates are metres converted through HouseholdScale; the 7–8 cm cars
/// remain toys while the bed is a complete, usable 90 × 200 cm child's bed.
public enum UnicornBedroomLayout {
    public static let roomSize = HouseholdScale.point(x: 3.4, y: 3.8)
    public static let rug = TrackHazard(id: "woven-rug", kind: .cloth,
        center: HouseholdScale.point(x: 1.7625, y: 1.125), size: HouseholdScale.point(x: 1.50, y: 1.20),
        footprint: .ellipse)
    public static let wallHeight = HouseholdScale.core(meters: 2.4)
    public static let mattressThickness = HouseholdScale.core(meters: 0.14)
    public static let bedFrameBottom = HouseholdScale.core(meters: 0.28)
    public static let bedFrameTop = HouseholdScale.core(meters: 0.36)
    public static let bed = TrackElevationZone(id: "unicorn-bed", center: HouseholdScale.point(x: 0.65, y: 2.65),
        size: HouseholdScale.point(x: 0.90, y: 2.00),
        startHeight: HouseholdScale.core(meters: 0.50), endHeight: HouseholdScale.core(meters: 0.50))
    public static let pillowCenter = HouseholdScale.point(x: 0.65, y: 3.34)
    public static let pillowSize = HouseholdScale.point(x: 0.60, y: 0.40)
    public static let downhill = TrackElevationZone(id: "rainbow-descent", center: HouseholdScale.point(x: 1.75, y: 1.90),
        size: HouseholdScale.point(x: 1.30, y: 0.18),
        startHeight: bed.startHeight, endHeight: 0)
    public static let uphill = TrackElevationZone(id: "return-ramp", center: HouseholdScale.point(x: 0.40, y: 1.00),
        size: HouseholdScale.point(x: 1.30, y: 0.18), rotation: -.pi / 2,
        startHeight: bed.startHeight, endHeight: 0)
    public static let houseCenter = HouseholdScale.point(x: 2.50, y: 2.70)
    public static let houseSize = HouseholdScale.point(x: 0.60, y: 0.36)
    public static let passageWidth = HouseholdScale.core(meters: 0.14)
    public static let passageHeight = HouseholdScale.core(meters: 0.18)
    public static let houseEaveHeight = HouseholdScale.core(meters: 0.44)
    public static let roofHeight = HouseholdScale.core(meters: 0.60)
    public static let roofOverhang = HouseholdScale.core(meters: 0.025)
    public static let wardrobeCenter = HouseholdScale.point(x: 1.68, y: 3.51)
    public static let wardrobeSize = HouseholdScale.point(x: 0.80, y: 0.48)
    public static let wardrobeHeight = HouseholdScale.core(meters: 1.80)
    public static let bookSize = HouseholdScale.point(x: 0.22, y: 0.18)

    public static func isInsideHouse(_ position: TMVector) -> Bool {
        abs(position.x - houseCenter.x) < passageWidth / 2 &&
        abs(position.y - houseCenter.y) < houseSize.y / 2
    }

    /// Conservative coverage of the opaque canopy in the 75° gameplay camera.
    /// A mark stays above a car until it emerges beyond the projected roof,
    /// including the small physical eaves, rather than vanishing at the doorway.
    public static func isUnderProjectedRoof(_ position: TMVector) -> Bool {
        let carMargin = HouseholdScale.core(meters: 0.035)
        let projectedRise = roofHeight * tan(Double.pi / 12)
        return abs(position.x - houseCenter.x) < passageWidth / 2 + carMargin &&
            position.y > houseCenter.y - houseSize.y / 2 - roofOverhang - carMargin &&
            position.y < houseCenter.y + houseSize.y / 2 + roofOverhang + projectedRise + carMargin
    }

    public static let obstacles: [TrackObstacle] = {
        func object(_ id: String, _ kind: ObstacleKind, _ x: Double, _ y: Double,
                    _ width: Double, _ depth: Double, rotation: Double = 0) -> TrackObstacle {
            TrackObstacle(id: id, kind: kind, center: HouseholdScale.point(x: x, y: y),
                          size: HouseholdScale.point(x: width, y: depth), rotation: rotation)
        }
        let sideRoomWidth = (houseSize.x - passageWidth) / 2
        let roomOffset = (passageWidth + sideRoomWidth) / 2
        return [
            // The broad mattress remains available for sleeping. The route uses
            // only its foot; the pillow and plush are well beyond the circuit.
            TrackObstacle(id: "cloud-pillow", kind: .pillow, center: pillowCenter, size: pillowSize),
            object("bed-unicorn", .plush, 0.85, 3.02, 0.28, 0.24, rotation: 0.12),
            object("bed-left-rail", .bedRail, 0.205, 2.65, 0.01, 1.99),
            object("bed-head-rail", .bedRail, 0.65, 3.645, 0.89, 0.01),
            object("bed-right-head-rail", .bedRail, 1.095, 2.87, 0.01, 1.55),
            object("bed-right-foot-rail", .bedRail, 1.095, 1.725, 0.01, 0.15),
            object("bed-foot-left-rail", .bedRail, 0.25, 1.655, 0.09, 0.01),
            object("bed-foot-right-rail", .bedRail, 0.80, 1.655, 0.59, 0.01),
            object("descent-north-rail", .bedRail, 1.75, 1.802, 1.30, 0.008),
            object("descent-south-rail", .bedRail, 1.75, 1.998, 1.30, 0.008),
            object("return-west-rail", .bedRail, 0.302, 1.00, 0.008, 1.30),
            object("return-east-rail", .bedRail, 0.498, 1.00, 0.008, 1.30),
            TrackObstacle(id: "dollhouse-left-rooms", kind: .dollHouseWall,
                center: houseCenter + TMVector(x: -roomOffset, y: 0),
                size: TMVector(x: sideRoomWidth, y: houseSize.y)),
            TrackObstacle(id: "dollhouse-right-rooms", kind: .dollHouseWall,
                center: houseCenter + TMVector(x: roomOffset, y: 0),
                size: TMVector(x: sideRoomWidth, y: houseSize.y)),
            TrackObstacle(id: "bedroom-wardrobe", kind: .toyChest, center: wardrobeCenter, size: wardrobeSize),
            object("rainbow-toy-chest", .toyChest, 1.62, 2.75, 0.55, 0.36, rotation: -0.06),
            object("bedtime-books", .bookStack, 1.87, 1.13, 0.22, 0.18, rotation: 0.14),
            object("floor-unicorn", .plush, 1.30, 0.87, 0.30, 0.25, rotation: -0.20),
            object("cyan-building-block", .toyBlock, 2.68, 1.35, 0.045, 0.045, rotation: 0.25),
            object("pink-building-block", .toyBlock, 2.58, 1.31, 0.04, 0.04, rotation: -0.20),
            object("yellow-building-block", .toyBlock, 2.13, 0.96, 0.05, 0.05, rotation: 0.08),
            object("violet-building-block", .toyBlock, 0.89, 0.80, 0.04, 0.04, rotation: 0.08),
            object("mint-building-block", .toyBlock, 0.95, 0.88, 0.045, 0.045, rotation: -0.14),
            object("corner-books", .bookStack, 2.32, 3.47, 0.22, 0.18, rotation: -0.09)
        ]
    }()
}

extension BreakfastTrack {
    public static let unicornBedroom = BreakfastTrack(
        id: "unicorn-bedroom", name: "Dodo Rodéo", subtitle: "Au pied du lit, les jouets font la loi",
        size: UnicornBedroomLayout.roomSize,
        route: [(0.60, 1.96), (0.85, 1.98), (1.10, 1.90), (1.75, 1.90),
                (2.40, 1.90), (2.50, 2.12), (2.50, 2.43), (2.50, 2.70), (2.50, 3.02),
                (2.73, 3.24), (3.02, 3.15), (3.15, 2.83), (3.15, 2.12), (3.03, 1.39),
                (2.65, 0.94), (2.05, 0.59), (1.45, 0.31), (0.92, 0.16), (0.64, 0.10), (0.43, 0.17),
                (0.40, 0.35), (0.40, 1.00), (0.40, 1.65), (0.43, 1.84)].map { HouseholdScale.point(x: $0.0, y: $0.1) },
        roadWidth: HouseholdScale.core(meters: 0.18),
        obstacles: UnicornBedroomLayout.obstacles, hazards: [UnicornBedroomLayout.rug], gaps: [], lapsToFinish: 3,
        elevationZones: [UnicornBedroomLayout.bed, UnicornBedroomLayout.downhill, UnicornBedroomLayout.uphill],
        checkpoints: [
            CheckpointGate(center: HouseholdScale.point(x: 2.50, y: 2.25), forward: TMVector(x: 0, y: 1),
                           width: HouseholdScale.core(meters: 0.40)),
            CheckpointGate(center: HouseholdScale.point(x: 2.86, y: 3.20), forward: TMVector(x: 0.29, y: -0.09).normalized,
                           width: HouseholdScale.core(meters: 0.44)),
            CheckpointGate(center: HouseholdScale.point(x: 1.45, y: 0.31), forward: TMVector(x: -1, y: 0),
                           width: HouseholdScale.core(meters: 0.40))
        ],
        finishLine: CheckpointGate(center: HouseholdScale.point(x: 0.60, y: 1.96),
                                   forward: TMVector(x: 0.25, y: 0.02).normalized,
                                   width: HouseholdScale.core(meters: 0.32))
    )
}
