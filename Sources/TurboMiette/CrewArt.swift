import RealityKit

/// Driver assets are Y-up, +X forward, with the origin at the seat and the
/// helmet one unit across. The shells share this frame so windshields, hands
/// and steering wheels stay aligned. See web/src/crew-art.js for the GLB mounts.
@MainActor
enum CrewArt: String {
    case rita, bob, papi, gigi, prune, baron, lola, malia

    private var mount: (seat: SIMD3<Float>, scale: Float) {
        switch self {
        case .rita:  ([-0.108, 0.202, 0], 0.116)
        case .bob:   ([-0.049, 0.196, -0.024], 0.102)
        case .papi:  ([0.148, 0.174, -0.038], 0.099)
        case .gigi:  ([-0.041, 0.188, 0], 0.110)
        case .prune: ([-0.067, 0.185, -0.024], 0.090)
        case .baron: ([-0.064, 0.196, -0.024], 0.094)
        case .lola:  ([-0.078, 0.200, 0], 0.132)
        case .malia: ([-0.054, 0.168, 0.067], 0.117)
        }
    }

    private var fallbackName: String {
        switch self {
        case .bob, .papi, .prune, .baron: "LegacyCabin"
        default: "LegacyDriver"
        }
    }

    // Only the two low coupés need extra headroom. The number remains a
    // separate part of the original livery, even when changing the roof.
    static func roofLift(on car: Entity, driverID: String) -> Float {
        switch driverID {
        case "prune" where car.findEntity(named: "Crew-prune") != nil: 0.070
        case "baron" where car.findEntity(named: "Crew-baron") != nil: 0.072
        default: 0
        }
    }

    /// Validate the animation pivots once, before the loader caches the
    /// template. Future clones inherit their names and independent transforms.
    func prepareTemplate(_ model: Entity) -> Bool {
        guard let head = model.findEntity(named: "Head") else { return false }
        if self == .malia {
            guard let dog = model.findEntity(named: "Pampy") else { return false }
            dog.name = "Pampy golden retriever passenger"
        }
        head.name = "Driver head"
        return true
    }

    func install(on car: Entity, fallback build: (Entity) -> Void) {
        #if !WEB_ASSET_EXPORT
        if let model = StudioAsset.instantiate(rawValue) {
            let frame = Entity()
            frame.name = "Crew-" + rawValue
            frame.position = mount.seat
            frame.scale = SIMD3(repeating: mount.scale)
            frame.addChild(model)
            car.addChild(frame)
            return
        }
        #endif

        // Offline fallback and base GLB export. Keep the complete old cockpit
        // in one removable group, separate from wheels, lamps and body kits.
        let original = Entity()
        original.name = fallbackName
        build(original)
        car.addChild(original)
    }
}
