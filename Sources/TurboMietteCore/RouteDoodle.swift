extension BreakfastTrack {
    /// A little drawing beside the start, made with the same finger or
    /// chalk as the borders. The drawing belongs to the scenery only.
    func forEachDoodle(_ emit: (RouteBorderPoint, RouteBorderPoint) -> Void) {
        let origin: TMVector
        let paths: [[(Double, Double)]]
        switch borderStyle {
        case .snow:
            origin = specialStageID == nil ? TMVector(x: 1040, y: 633) : TMVector(x: 1200, y: 1640)
            paths = [[(-2, 28), (-19, 51), (-40, 56), (-56, 44), (-61, 25), (-55, 7),
                      (-41, -11), (-12, -38), (8, -61), (25, -33), (47, -8), (57, 14),
                      (56, 32), (45, 44), (28, 47), (14, 42), (5, 32)]]
        case .sand:
            origin = specialStageID == nil ? TMVector(x: 990, y: 596) : TMVector(x: 443, y: 1830)
            paths = [[(-6, 57), (-29, 53), (-47, 42), (-58, 25), (-61, 4), (-57, -17),
                      (-45, -35), (-26, -48), (-6, -55), (14, -54), (33, -47), (49, -32),
                      (59, -9), (57, 17), (47, 38), (31, 51), (10, 58)],
                     [(-20, 23), (-21, 10)], [(18, 19), (17, 7)],
                     [(-33, -7), (-21, -19), (-6, -25), (12, -25), (26, -18), (34, -9)]]
        case .chalk:
            origin = TMVector(x: 1840, y: 401)
            paths = [[(-20, 16), (-12, 39), (1, 64), (21, 21), (65, 16), (34, -12),
                      (38, -57), (0, -34), (-41, -54), (-32, -11), (-65, 14), (-31, 15)]]
        default: return
        }
        for (index, path) in paths.enumerated() {
            let points = path.map { origin + TMVector(x: $0.0, y: $0.1) }
            let end = points.count - 1
            var previous: RouteBorderPoint?
            for i in points.indices {
                let incoming = (points[i] - points[max(i - 1, 0)]).normalized
                let outgoing = (points[min(i + 1, end)] - points[i]).normalized
                let along = (incoming + outgoing).normalized
                let cut = RouteBorderPoint(center: points[i], across: TMVector(x: -along.y, y: along.x),
                                           halfWidth: i == 0 || i == end ? 3.2 : 5,
                                           piece: 1000 + index, startsPiece: i == 0, endsPiece: i == end)
                if let previous { emit(previous, cut) }
                previous = cut
            }
        }
    }
}
