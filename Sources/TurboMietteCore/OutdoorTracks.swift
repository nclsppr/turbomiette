/// The three outdoor stages use the same metre-to-world conversion as the house.
extension BreakfastTrack {
    public static let houseCircuits = [standard, unicornBedroom, garageWorkshop]
    public static let outdoorCircuits = [sandboxSquare, forestPicnic, christmasGarden]
    public static let allCircuits = houseCircuits + outdoorCircuits

    public static let sandboxSquare = outdoor(
        id: "sandbox-square", name: "Pelle Position", subtitle: "Le square · sable et bois",
        dimensions: (3.2, 2.4), ground: .sand,
        route: [(0.80, 0.42), (1.45, 0.42), (2.25, 0.44), (2.63, 0.55), (2.78, 0.83),
                (2.63, 1.03), (2.12, 1.17), (1.89, 1.42), (2.04, 1.60), (2.47, 1.72),
                (2.47, 1.92), (2.05, 1.99), (1.55, 1.99), (1.04, 1.99), (0.59, 1.92),
                (0.39, 1.64), (0.41, 1.07), (0.39, 0.68), (0.52, 0.45)],
        gateSegments: [3, 8, 15],
        props: [prop("sand-bucket", .outdoorRound, 1.45, 1.30, 0.30, 0.30),
                prop("hand-rake", .outdoorBox, 2.12, 0.84, 0.40, 0.095),
                prop("castle-mould", .outdoorBox, 0.88, 1.49, 0.16, 0.18)],
        surfaces: [patch("plank", .wood, 1.55, 1.99, 0.84, 0.36)],
        elevations: hump("plank", x: 1.55, y: 1.99, length: 0.84, width: 0.36, height: 0.045))

    public static let forestPicnic = outdoor(
        id: "forest-picnic", name: "Miettes en sous-bois", subtitle: "Le pique-nique · terre et coton",
        dimensions: (3.7, 2.7), ground: .earth,
        route: [(0.82, 0.51), (1.56, 0.51), (2.14, 0.60), (2.48, 0.83), (2.68, 1.05),
                (3.00, 1.12), (3.24, 1.38), (3.22, 1.76), (2.95, 2.09), (2.54, 2.18),
                (2.05, 2.18), (1.50, 2.18), (1.19, 1.95), (1.30, 1.60), (1.28, 1.28),
                (1.06, 1.11), (0.75, 1.21), (0.52, 1.43), (0.34, 1.37), (0.31, 0.95),
                (0.38, 0.66), (0.58, 0.52)],
        gateSegments: [4, 9, 17],
        props: [prop("picnic-basket", .outdoorBox, 1.80, 1.35, 0.53, 0.37),
                prop("pinecone-east", .outdoorRound, 2.78, 1.40, 0.15, 0.15),
                prop("pinecone-west", .outdoorRound, 1.03, 1.43, 0.15, 0.15)],
        surfaces: [patch("picnic-blanket", .cloth, 1.08, 0.60, 1.65, 0.80),
                   patch("crossing-root", .wood, 2.05, 2.18, 0.44, 0.38)],
        elevations: hump("root", x: 2.05, y: 2.18, length: 0.44, width: 0.38, height: 0.035))

    public static let christmasGarden = outdoor(
        id: "christmas-garden", name: "Mon beau dérapage", subtitle: "Le jardin de Noël · neige et glace",
        dimensions: (3.5, 2.8), ground: .snow,
        route: [(0.84, 0.48), (1.51, 0.48), (2.24, 0.48), (2.70, 0.61), (3.03, 0.92),
                (3.12, 1.31), (3.10, 1.64), (2.98, 1.89), (2.73, 2.02), (2.48, 1.98),
                (2.30, 1.77), (2.17, 1.59), (1.95, 1.68), (1.81, 2.02), (1.55, 2.26),
                (1.15, 2.33), (0.68, 2.22), (0.43, 1.90), (0.37, 1.34), (0.40, 0.84),
                (0.53, 0.58), (0.66, 0.49)],
        gateSegments: [4, 11, 17],
        props: [prop("christmas-fir", .outdoorRound, 2.65, 1.56, 0.23, 0.23),
                prop("ribbon-parcel", .outdoorBox, 1.44, 1.39, 0.34, 0.25),
                prop("square-parcel", .outdoorBox, 0.74, 1.26, 0.21, 0.22)],
        surfaces: [patch("tree-ice", .ice, 2.89, 1.79, 0.30, 0.20)], elevations: [])

    private static func prop(_ id: String, _ kind: ObstacleKind, _ x: Double, _ y: Double,
                             _ width: Double, _ depth: Double) -> TrackObstacle {
        TrackObstacle(id: id, kind: kind, center: HouseholdScale.point(x: x, y: y),
                      size: HouseholdScale.point(x: width, y: depth))
    }

    private static func patch(_ id: String, _ kind: HazardKind, _ x: Double, _ y: Double,
                              _ width: Double, _ depth: Double) -> TrackHazard {
        TrackHazard(id: id, kind: kind, center: HouseholdScale.point(x: x, y: y),
                    size: HouseholdScale.point(x: width, y: depth))
    }

    private static func hump(_ id: String, x: Double, y: Double, length: Double,
                             width: Double, height: Double) -> [TrackElevationZone] {
        [-1.0, 1.0].map { side in
            TrackElevationZone(id: id + (side < 0 ? "-ascent" : "-descent"),
                center: HouseholdScale.point(x: x + side * length / 4, y: y),
                size: HouseholdScale.point(x: length / 2, y: width), rotation: 0,
                startHeight: HouseholdScale.core(meters: side < 0 ? 0 : height),
                endHeight: HouseholdScale.core(meters: side < 0 ? height : 0))
        }
    }

    private static func outdoor(id: String, name: String, subtitle: String, dimensions: (Double, Double),
                                ground: SurfaceKind, route: [(Double, Double)], gateSegments: [Int],
                                props: [TrackObstacle], surfaces: [TrackHazard],
                                elevations: [TrackElevationZone]) -> BreakfastTrack {
        let path = route.map { HouseholdScale.point(x: $0.0, y: $0.1) }
        let gates = gateSegments.map { i in
            CheckpointGate(center: (path[i] + path[i + 1]) / 2, forward: path[i + 1] - path[i],
                           width: HouseholdScale.core(meters: 0.46))
        }
        return BreakfastTrack(id: id, name: name, subtitle: subtitle,
            size: HouseholdScale.point(x: dimensions.0, y: dimensions.1), route: path,
            roadWidth: HouseholdScale.core(meters: 0.32), obstacles: props, hazards: surfaces, gaps: [],
            elevationZones: elevations, checkpoints: gates,
            finishLine: CheckpointGate(center: path[0], forward: path[1] - path[0], width: HouseholdScale.core(meters: 0.48)),
            ground: ground, boundary: .lowBarrier)
    }
}
