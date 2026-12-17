public struct Driver: Identifiable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let title: String
    public let quote: String
    /// Garage copy; vehicle names do not select physics or rendering behaviour.
    public let vehicleName: String
    public let personalityTag: String
    /// Fictional character story for the garage and casting presentation.
    public let bio: String
    public let colorHex: UInt32
    /// Top-speed multiplier. Grip is steering precision, where 1 is neutral.
    public let speed: Double
    public let grip: Double
    public let portraitIndex: Int

    /// Notes de garage sur 100, sur les mêmes échelles fixes que studio.js.
    /// Elles comparent les bolides de série avant les ajustements de saison.
    public var speedRating: Int { Self.rating(speed, in: 0.82...1.11) }
    public var gripRating: Int { Self.rating(grip, in: 0.67...1.18) }

    private static func rating(_ value: Double, in scale: ClosedRange<Double>) -> Int {
        let relative = (value - scale.lowerBound) / (scale.upperBound - scale.lowerBound)
        return Int((min(1, max(0, relative)) * 100).rounded())
    }

    public static let roster: [Driver] = [
        Driver(id: "rita", name: "Rita Piment", title: "Freiner ? Mauvaise habitude.",
               quote: "Si ça brûle, c’est que je suis devant.", vehicleName: "Piment GT", personalityTag: "Mauvaise foi. Plein gaz.",
               bio: "Rita mesure le temps de cuisson des tartines en tours de circuit. Elle s’entraîne à doubler le minuteur et accuse le grille-pain de partir avant le feu vert. Son armoire contient onze trophées, dont trois coquetiers remportés toute seule. Elle a peint une ligne d’arrivée devant le frigo : désormais, aller chercher du lait compte comme une victoire.",
               colorHex: 0xFF4438, speed: 1.08, grip: 0.89, portraitIndex: 0),
        Driver(id: "bob", name: "Bob Myrtille", title: "Pressé de ne rien faire.",
               quote: "Je te double après ma sieste.", vehicleName: "Bulle Express", personalityTag: "Sang froid. Clim à fond.",
               bio: "Bob a installé un hamac entre les rétroviseurs de la Bulle Express. Il prépare ses courses en choisissant une serviette assez moelleuse pour l’arrivée. Son record personnel : trois départs et une sieste sans ouvrir les deux yeux. Il dépasse parfois un rival pour profiter de son ombre, puis regrette immédiatement l’effort.",
               colorHex: 0x00BFEA, speed: 0.99, grip: 1.08, portraitIndex: 1),
        Driver(id: "papi", name: "Papi Biscotte", title: "N’a jamais perdu. Selon lui.",
               quote: "À mon époque, les virages étaient droits.", vehicleName: "Biscotte Bus", personalityTag: "Quarante ans d’excuses.",
               bio: "Le règlement officiel tient sur une tartine. Celui de Papi occupe trente-deux serviettes, classées par type de confiture. Il transporte un sifflet dans chaque poche et un arbitre en sucre dans la boîte à gants. Toute manœuvre qui le dépasse est « provisoirement interdite ». Il réclame encore un faux départ survenu pendant un petit-déjeuner de 1987.",
               colorHex: 0xFF942E, speed: 0.95, grip: 1.18, portraitIndex: 2),
        Driver(id: "gigi", name: "Gigi Boulon", title: "Garantie : un demi-tour.",
               quote: "Cette vis ? C’était du poids en trop.", vehicleName: "Boulon Buggy", personalityTag: "Bricolage. Zéro garantie.",
               bio: "Le Boulon Buggy a été assemblé derrière la cafetière avec deux pinces à linge, un fouet et quelque chose qui appartenait au mixeur. Gigi garde les pièces en trop dans une boîte marquée « options ». Elle refuse de réparer le klaxon : il pond un raisin sec à chaque virage, et c’est devenu sa principale fierté.",
               colorHex: 0xB8ED27, speed: 1.02, grip: 1.02, portraitIndex: 3),
        Driver(id: "prune", name: "Prune Panique", title: "Tout est calculé. À peu près.",
               quote: "C’était un raccourci. La table a bougé.", vehicleName: "Panique RS", personalityTag: "Grand talent. Petit plan.",
               bio: "Prune dessine ses plans de course au dos des boîtes de céréales. Les flèches prennent toute la place ; l’arrivée se trouve généralement sur le rabat. Elle possède un parachute en filtre à café et un certificat de « chute volontaire » signé par elle-même. Son dernier raccourci a traversé le déjeuner du lendemain. Elle le considère toujours comme prometteur.",
               colorHex: 0xD64AF4, speed: 1.11, grip: 0.83, portraitIndex: 4),
        Driver(id: "baron", name: "Baron Beurre", title: "Le beurre et l’argent du beurre.",
               quote: "Deuxième ? Je demande un recomptage des miettes.", vehicleName: "Motte GT", personalityTag: "Sa Majesté conteste.",
               bio: "Baron Beurre exige qu’on repasse sa serviette de podium avant chaque départ. Il possède une place réservée dans l’assiette, un majordome en biscuit et un certificat de noblesse tamponné avec une pomme de terre. Son bolide ne tombe jamais sous la table : il descend inspecter ses terres. Pour lui, une pénalité est simplement une taxe sur l’élégance.",
               colorHex: 0xFFE43B, speed: 0.98, grip: 1.12, portraitIndex: 5),
        Driver(id: "lola", name: "Lola Pop", title: "Applaudissements obligatoires.",
               quote: "On recommence. Vous n’avez pas assez applaudi.", vehicleName: "La Popcornette", personalityTag: "Fanfare. Zéro discrétion.",
               bio: "Lola Pop a organisé sa première parade dans un bol de céréales vide. Depuis, elle annonce ses dépassements au mégaphone trois virages à l’avance et célèbre la victoire pendant le compte à rebours. Son casque étoilé sert de boule à facettes miniature. Elle transporte un public de pop-corn dans la Popcornette ; quand personne n’applaudit, elle exige un rappel.",
               colorHex: 0xFF2FA8, speed: 1.04, grip: 1.0, portraitIndex: 6),
        Driver(id: "malia", name: "Malia Doux", title: "Notice perdue. Copilote poilu.",
               quote: "Pampy, le turbo ! Pas le goûter !", vehicleName: "La Bricabrac", personalityTag: "Petites briques. Grandes idées.",
               bio: "Malia a construit la Bricabrac sans lire la notice : elle servait de couverture à Pampy. Son fidèle Golden Retriever orange est copilote, chef des encouragements et contrôleur officiel des goûters. Au moindre choc, elle annonce une nouvelle version ; Pampy approuve avec sa queue et égare trois pièces. Elle rêve d’un garage assez grand pour une voiture, un panier et toutes les briques « qui vont forcément servir ».",
               colorHex: 0x8254DE, speed: 0.97, grip: 1.16, portraitIndex: 7)
    ]
}

/// The enamel on the toy can differ from its driver's colours on the scoreboard.
extension Driver {
    public var factoryPaint: UInt32 {
        switch id {
        case "lola": 0x19D9F4
        case "malia": 0x824DEB
        default: colorHex
        }
    }
}

/// Optional cosmetic finish shared by the Apple workshop and the web catalog.
public enum ToyPaint: UInt32, CaseIterable, Codable, Sendable {
    case stock = 0, raspberry = 0xFD2466, mint = 0x0CD399, blueberry = 0x3856FF, vanilla = 0xFFF2C9

    public var name: String {
        switch self {
        case .stock: "Série"
        case .raspberry: "Framboise"
        case .mint: "Menthe"
        case .blueberry: "Myrtille"
        case .vanilla: "Vanille"
        }
    }

    public var tint: UInt32? { self == .stock ? nil : rawValue }
}

public enum RaceDifficulty: String, CaseIterable, Identifiable, Sendable {
    case picnic, spicy
    public var id: String { rawValue }
    public var title: String { self == .picnic ? "Tartine tranquille" : "Café serré" }
    public var detail: String {
        self == .picnic ? "Virages assistés, rivaux tranquilles, plus de temps pour revenir." : "Pilotage libre, rivaux mordants. Garde une miette d’avance."
    }
}

public struct RaceInput: Equatable, Sendable {
    /// Positive steering turns counterclockwise in world coordinates (towards world +y).
    public var steering: Double
    public var throttle: Double
    public var brake: Bool
    public var boost: Bool
    public init(steering: Double = 0, throttle: Double = 1, brake: Bool = false, boost: Bool = false) {
        self.steering = steering; self.throttle = throttle; self.brake = brake; self.boost = boost
    }
}

/// The charge is independent of whether the current controls can engage the turbo.
public enum TurboState: Int, Sendable {
    case charging, ready, active, release, unavailable

    public var label: String {
        switch self {
        case .charging: return "Recharge"
        case .ready: return "Prêt"
        case .active: return "Actif"
        case .release: return "Relâcher"
        case .unavailable: return "En attente"
        }
    }
}

public enum RacePhase: String, Sendable { case countdown, racing, finishing, roundOver, finished }

public enum RaceMedal: String, Codable, Sendable {
    case breakfastGold = "breakfast-gold"
    case bedroomGold = "unicorn-bedroom-gold"
    case garageGold = "garage-workshop-gold"
    case squareGold = "sandbox-square-gold"
    case forestGold = "forest-picnic-gold"
    case christmasGold = "christmas-garden-gold"
    case silver, bronze

    public var name: String {
        switch self {
        case .breakfastGold, .bedroomGold, .garageGold, .squareGold, .forestGold, .christmasGold: "Médaille d’or"
        case .silver: "Médaille d’argent"
        case .bronze: "Médaille de bronze"
        }
    }
}

public struct RaceResult: Identifiable, Equatable, Sendable {
    public var id: String { racerID }
    public let racerID: String
    public let driver: Driver
    /// Finish order, or nil for a driver who did not finish within the AI grace period.
    public let rank: Int?
    /// Actual simulation time from GO to the finish line, never an estimated DNF time.
    public let finishTime: Double?
    public let isDNF: Bool
    public init(racerID: String, driver: Driver, rank: Int?, finishTime: Double?, isDNF: Bool) {
        self.racerID = racerID; self.driver = driver; self.rank = rank
        self.finishTime = finishTime; self.isDNF = isDNF
    }

    /// A medal belongs to this finish line, even when someone else leads the cup.
    public func medal(on trackID: String, mode: RaceMode) -> RaceMedal? {
        guard !isDNF, finishTime != nil, mode != .timeTrial, mode != .sprint else { return nil }
        switch rank {
        case 1:
            return RaceMedal(rawValue: trackID + "-gold")
        case 2: return .silver
        case 3: return .bronze
        default: return nil
        }
    }
}
public struct RaceEvent: Sendable {
    public enum Kind: String, Sendable { case collision, boost, driftReward, fall, eliminated, jump, raceStarted, finishedRacer, roundWon }
    public let kind: Kind
    public let racerID: String?
    public let intensity: Double
}

/// Raw values travel with the Web race frame.
public enum RechargeBonus: Int, Sendable { case none, drafting, bridge, jump }

public struct RacerState: Identifiable, Sendable {
    public let id: String
    public let driver: Driver
    public let playerIndex: Int?
    public var isPlayer: Bool { playerIndex == 0 }
    public var isHuman: Bool { playerIndex != nil }
    public internal(set) var position: TMVector
    public internal(set) var heading: Double
    public internal(set) var speed: Double = 0
    public internal(set) var velocity: TMVector = .zero
    public internal(set) var isEliminated = false
    public internal(set) var isFalling = false
    public internal(set) var fallOriginElevation: Double = 0
    public internal(set) var isFinished = false
    public internal(set) var finishTime: Double?
    public internal(set) var boostCharge: Double = 1
    public internal(set) var isBoosting = false
    public private(set) var rechargeBonus: RechargeBonus = .none
    public static let boostStartCharge = 0.20
    private static let boostCutoff = 0.005
    private static let rechargeRate = 0.105
    private(set) var boostNeedsRelease = false
    private(set) var boostBraking = false

    public func turboState(during phase: RacePhase) -> TurboState {
        guard phase == .racing, !isFalling, !isEliminated, !isFinished else { return .unavailable }
        if isBoosting { return .active }
        if boostNeedsRelease { return .release }
        if boostCharge <= Self.boostStartCharge { return .charging }
        return boostBraking ? .unavailable : .ready
    }

    mutating func updateBoost(_ input: RaceInput, dt: Double) {
        if !input.boost { boostNeedsRelease = false }
        boostBraking = input.brake
        let threshold = isBoosting ? Self.boostCutoff : Self.boostStartCharge
        isBoosting = input.boost && !input.brake && !boostNeedsRelease && boostCharge > threshold
        if isBoosting {
            boostCharge = max(0, boostCharge - dt * 0.48)
            if boostCharge <= Self.boostCutoff {
                boostCharge = 0
                isBoosting = false
                boostNeedsRelease = true
            }
        } else {
            if input.boost && !input.brake && boostCharge <= Self.boostStartCharge { boostNeedsRelease = true }
            boostCharge = min(1, boostCharge + dt * Self.rechargeRate)
        }
    }

    private var runningAtSpeed: Bool {
        !isFalling && !isEliminated && !isFinished && collisionCooldown == 0 && velocity.lengthSquared >= 150 * 150
    }

    /// One reason to double the normal charge, even if a convoy crosses a bridge.
    mutating func updateRechargeBonus(among racers: [RacerState], on track: BreakfastTrack, dt: Double) {
        rechargeBonus = .none
        guard boostCharge < 1, !isBoosting, !boostNeedsRelease, !boostBraking,
              driftLockout == 0, runningAtSpeed else { return }
        if jumpTime > 0 || jumpHeight > 0 {
            if jumpTime > 0 && drift < 0.12 { rechargeBonus = .jump }
        } else if drift < 0.12 && followsBridge(on: track) {
            rechargeBonus = .bridge
        } else if racers.contains(where: { follows($0, on: track) }) {
            rechargeBonus = .drafting
        }
        if rechargeBonus != .none { boostCharge = min(1, boostCharge + dt * Self.rechargeRate) }
    }

    private func followsBridge(on track: BreakfastTrack) -> Bool {
        if surface == .ruler { return abs(velocity.normalized.x) > 0.97 }
        guard let zone = track.elevationZones.first(where: { $0.contains(position) }),
              zone.startHeight != zone.endHeight || zone.id == GarageLayout.bridgeDeck.id else { return false }
        return abs(velocity.normalized.rotated(by: -zone.rotation).x) > 0.97
    }

    private func follows(_ other: RacerState, on track: BreakfastTrack) -> Bool {
        guard other.progress > progress, other.runningAtSpeed, other.jumpTime == 0, other.jumpHeight == 0 else { return false }
        let offset = other.position - position
        let forward = other.velocity.normalized
        let side = TMVector(x: -forward.y, y: forward.x)
        // Cars are about 60 units long and 36 wide. Stay one to three lengths behind.
        return (60...180).contains(offset.dot(forward)) && abs(offset.dot(side)) < 30 &&
            velocity.normalized.dot(forward) > 0.90 &&
            abs(track.elevation(at: position) - track.elevation(at: other.position)) < 45
    }

    public internal(set) var jumpHeight: Double = 0
    public internal(set) var progress: Double = 0
    public var completedLaps: Int { lapProgress.completedLaps }
    public var passedCheckpoints: Int { lapProgress.passedCheckpoints }
    public var missedCheckpoint: Bool { lapProgress.missedCheckpoint }
    var lapProgress = LapProgress()
    public internal(set) var surface: SurfaceKind = .table
    public internal(set) var drift: Double = 0
    var checkpoint: Int = 1
    var checkpointDistance: Double = 0
    /// Dense guide progress is only used by AI steering, never by lap validation.
    var navigationProgress: Double = 0
    var lastSegmentFraction: Double = 0
    var jumpTime: Double = 0
    var jumpCooldown: Double = 0
    var collisionCooldown: Double = 0
    var driftChargeTime: Double = 0
    public var driftChargeReady: Bool { driftChargeTime >= 0.18 }
    var driftExitTime: Double = 0
    var driftDirection: Double = 0
    var driftLockout: Double = 0
    var aiOffset: Double = 0
    var aiRecovery: Double = 0
    var reentryMark: RaceReentryMark?
    public internal(set) var fallTime: Double = 0
}
