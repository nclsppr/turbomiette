#if os(WASI)
import WASILibc
#else
import Foundation
#endif

/// Physical dimensions are in metres. The room, obstacles, renderer and tests
/// all use this single layout; a 7–8 cm car never changes scale between rooms.
public enum GarageLayout {
    public static let roomWidth = 3.8
    public static let roomDepth = 4.6
    public static let benchWidth = 2.2
    public static let benchDepth = 0.70
    public static let benchHeight = 0.90
    public static let benchTopThickness = 0.045
    /// Authored workshop coordinates are rotated together with the route so
    /// the complete back wall sits behind the action in the fixed race camera.
    public static func scenePoint(x: Double, y: Double) -> TMVector {
        HouseholdScale.point(x: roomWidth - x, y: roomDepth - y)
    }
    public static let benchCenter = scenePoint(x: 1.5, y: 0.63)
    public static let tireDiameter = 0.62
    public static let bicycleWheelDiameter = 0.68
    public static let toolboxLength = 0.45
    public static let shoeLength = 0.28
    public static let paintCanDiameter = 0.16
    public static let cableBridgeHeight = 0.04
    public static let bridgeCenter = scenePoint(x: 3.005, y: 2.835)
    public static let bridgeHeading = atan2(-0.55, 0.37) + .pi

    private static func bridgeZone(_ id: String, offset: Double, length: Double, start: Double, end: Double) -> TrackElevationZone {
        let direction = TMVector(x: cos(bridgeHeading), y: sin(bridgeHeading))
        return TrackElevationZone(id: id,
            center: bridgeCenter + direction * HouseholdScale.core(meters: offset),
            size: HouseholdScale.point(x: length, y: 0.30), rotation: bridgeHeading,
            startHeight: HouseholdScale.core(meters: start), endHeight: HouseholdScale.core(meters: end))
    }
    public static let bridgeAscent = bridgeZone("cable-bridge-ascent", offset: -0.19, length: 0.26, start: 0, end: cableBridgeHeight)
    public static let bridgeDeck = bridgeZone("cable-bridge-deck", offset: 0, length: 0.12, start: cableBridgeHeight, end: cableBridgeHeight)
    public static let bridgeDescent = bridgeZone("cable-bridge-descent", offset: 0.19, length: 0.26, start: cableBridgeHeight, end: 0)

    public static func isUnderBench(_ position: TMVector) -> Bool {
        abs(position.x - benchCenter.x) < HouseholdScale.core(meters: benchWidth / 2) &&
        abs(position.y - benchCenter.y) < HouseholdScale.core(meters: benchDepth / 2)
    }

    public static let benchLegCenters = [
        scenePoint(x: 0.47, y: 0.34), scenePoint(x: 2.53, y: 0.34),
        scenePoint(x: 0.47, y: 0.92), scenePoint(x: 2.53, y: 0.92)
    ]
}

extension BreakfastTrack {
    public static let garageWorkshop: BreakfastTrack = {
        func obstacle(_ id: String, _ kind: ObstacleKind, _ x: Double, _ y: Double,
                      _ width: Double, _ depth: Double, rotation: Double = 0,
                      footprint: TrackObstacle.Footprint = .rectangle) -> TrackObstacle {
            TrackObstacle(id: id, kind: kind, center: GarageLayout.scenePoint(x: x, y: y),
                size: HouseholdScale.point(x: width, y: depth), rotation: rotation + .pi, footprint: footprint)
        }
        var obstacles = GarageLayout.benchLegCenters.enumerated().map { index, center in
            TrackObstacle(id: "workbench-leg-\(index)", kind: .workbenchLeg, center: center,
                size: HouseholdScale.point(x: 0.065, y: 0.065))
        }
        obstacles += [
            obstacle("spare-tire", .tire, 2.36, 2.04, GarageLayout.tireDiameter, GarageLayout.tireDiameter, footprint: .ellipse),
            obstacle("open-toolbox", .toolbox, 1.35, 1.57, GarageLayout.toolboxLength, 0.23, rotation: -0.12),
            obstacle("paint-tin", .paintCan, 1.91, 1.83, GarageLayout.paintCanDiameter, GarageLayout.paintCanDiameter, footprint: .ellipse),
            obstacle("paint-tin-two", .paintCan, 2.08, 1.60, 0.13, 0.13, footprint: .ellipse),
            obstacle("dad-left-shoe", .shoe, 0.43, 3.10, GarageLayout.shoeLength, 0.115, rotation: 0.34),
            obstacle("dad-right-shoe", .shoe, 0.53, 2.92, GarageLayout.shoeLength, 0.115, rotation: -0.16),
            obstacle("lost-screwdriver", .screwdriver, 1.93, 3.19, 0.24, 0.035, rotation: -0.54),
            obstacle("orange-cable-reel", .cableReel, 3.39, 3.47, 0.24, 0.23),
            // The adult bicycle leans on the left wall. Its actual two tyre
            // contact footprints keep a player from driving through the wheels.
            obstacle("bicycle-rear-wheel", .tire, 0.11, 0.40, 0.065, 0.68),
            obstacle("bicycle-front-wheel", .tire, 0.11, 1.50, 0.065, 0.68)
        ]
        return BreakfastTrack(id: "garage-workshop", name: "Boucan au garage",
            subtitle: "Sous l’établi, les boulons s’emballent", size: HouseholdScale.point(x: GarageLayout.roomWidth, y: GarageLayout.roomDepth),
            route: [(1.00, 3.78), (1.75, 3.78), (2.38, 3.56), (2.82, 3.11), (3.19, 2.56),
                    (3.18, 1.65), (3.12, 1.14), (2.79, 0.76), (2.40, 0.63), (1.90, 0.63),
                    (1.10, 0.63), (0.67, 0.63), (0.32, 0.63), (0.24, 0.83), (0.27, 1.14), (0.31, 1.83), (0.73, 2.21),
                    (1.31, 2.31), (1.71, 2.63), (1.50, 3.02), (0.87, 3.27), (0.72, 3.48)]
                .map { GarageLayout.scenePoint(x: $0.0, y: $0.1) },
            roadWidth: HouseholdScale.core(meters: 0.24), obstacles: obstacles,
            hazards: [TrackHazard(id: "oil-dribble", kind: .oil, center: GarageLayout.scenePoint(x: 3.18, y: 1.99),
                size: HouseholdScale.point(x: 0.32, y: 0.44), rotation: 0.04 + .pi)],
            gaps: [], lapsToFinish: 3,
            elevationZones: [GarageLayout.bridgeAscent, GarageLayout.bridgeDeck, GarageLayout.bridgeDescent],
            // Gate coordinates are already in the rotated scene, like route's result.
            checkpoints: [
                CheckpointGate(center: HouseholdScale.point(x: 0.62, y: 2.95), forward: TMVector(x: 0, y: 1),
                               width: HouseholdScale.core(meters: 0.50)),
                CheckpointGate(center: HouseholdScale.point(x: 3.30, y: 2.60),
                               forward: TMVector(x: -0.42, y: -0.38).normalized,
                               width: HouseholdScale.core(meters: 0.44)),
                CheckpointGate(center: HouseholdScale.point(x: 2.17, y: 1.82),
                               forward: TMVector(x: 0.21, y: -0.39).normalized,
                               width: HouseholdScale.core(meters: 0.44))
            ],
            finishLine: CheckpointGate(center: HouseholdScale.point(x: 2.80, y: 0.82), forward: TMVector(x: -1, y: 0),
                                       width: HouseholdScale.core(meters: 0.48)))
    }()
}
