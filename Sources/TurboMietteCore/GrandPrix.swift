public struct GrandPrixObjective: Codable, Equatable, Identifiable, Sendable {
    public let id: String
    public let title: String
}

public struct GrandPrixChapter: Codable, Equatable, Identifiable, Sendable {
    public var id: String { trackID }
    public let trackID: String
    public let title: String
    public let rivalID: String
    public let brief: String
    public let objectives: [GrandPrixObjective]

    private init(_ track: BreakfastTrack, _ title: String, _ rival: String, _ brief: String,
                 _ goals: [(String, String)]) {
        self.trackID = track.id
        self.title = title
        self.rivalID = rival
        self.brief = brief
        self.objectives = goals.map { GrandPrixObjective(id: track.id + "." + $0.0, title: $0.1) }
    }

    public static let all: [GrandPrixChapter] = [
        .init(.standard, "Le minuteur de Rita", "rita",
              "Rita part à fond. Lola te montre quand relancer sur la table.",
              [("bridge", "Franchis la fente sur les règles."),
               ("gate", "Passe la porte 1 dans le bon sens."),
               ("launch", "Déclenche le turbo en ligne droite dans les 2 s après le pont aller.")]),
        .init(.unicornBedroom, "La descente de Papi", "papi",
              "Vise le milieu de la rampe arc-en-ciel avant de quitter la couette.",
              [("descent", "Descends la rampe arc-en-ciel jusqu’au sol."),
               ("house", "Passe sous le toit de la maison de poupées."),
               ("clean", "Boucle un tour sans chute.")]),
        .init(.garageWorkshop, "Le pari de Gigi", "gigi",
              "À droite ou à gauche de l’huile, Gigi te laisse choisir ta ligne.",
              [("bridge", "Monte sur le tablier du pont de la rallonge."),
               ("bench", "Roule sous l’établi."),
               ("dry", "Rejoins la porte 1 sans toucher l’huile ni tomber depuis la ligne.")]),
        .init(.sandboxSquare, "Le slalom de Pampy", "malia",
              "Malia et Pampy misent sur un petit coup de frein pour tourner court.",
              [("brake", "Entre les portes 1 et 2, freine sur le sable pendant 0,1 à 0,6 s."),
               ("slalom", "Braque dans les deux sens sur le sable pendant le même tour."),
               ("plank", "Passe sur le sommet de la planche.")]),
        .init(.forestPicnic, "Le raccourci de Prune", "prune",
              "Prune coupe les virages. Entre deux portes, cherche la ligne la plus courte.",
              [("blanket", "Roule sur la nappe à plus de 25 cm/s."),
               ("root", "Passe sur le sommet de la racine."),
               ("sector", "Passe de la porte 1 à la porte 2 en moins de 7 s.")]),
        .init(.christmasGarden, "L’épingle du Baron", "baron",
              "Le Baron garde du turbo pour la sortie de l’épingle du sapin.",
              [("reserve", "Sors de la glace avec au moins 25 % de turbo."),
               ("drift", "Charge un dérapage au frein sur la neige."),
               ("launch", "Déclenche le turbo dans les 3 s après la porte 2.")])
    ]
}

public struct GrandPrixStatus: Codable, Equatable, Sendable {
    public let trackID: String
    /// IDs from this attempt only, ordered as in the chapter. Bank on the final podium.
    public let earned: [String]
    public let hint: String
}

/// This state belongs to a single run. Progress lives in the simulation so frame
/// skips, input devices and dropped presentation events cannot lose an objective.
struct GrandPrixRun {
    let chapter: GrandPrixChapter
    private var earned = Set<String>()
    private var previousSurface: SurfaceKind?
    private(set) var playerLedAtFirstGate: Bool?
    private var previousGates = 0
    private var lap = 0
    private var falls = 0
    private var clean = true
    private var dry = true
    private var left = false
    private var right = false
    private var brakeTime = 0.0
    private var boosting = false
    private var bridgeDirection = 0
    private var rampEntered = false
    private var passedBridgeAt: Double?
    private var passedGateAt: Double?
    private var hint: String

    init(chapter: GrandPrixChapter) {
        self.chapter = chapter
        hint = chapter.trackID == "breakfast" ? "Lola · Ça accélère tout seul ! Aligne-toi sur les règles." : chapter.brief
    }

    var status: GrandPrixStatus {
        GrandPrixStatus(trackID: chapter.trackID,
                        earned: chapter.objectives.map(\.id).filter { earned.contains($0) },
                        hint: hint)
    }

    private mutating func award(_ index: Int) {
        earned.insert(chapter.objectives[index].id)
    }

    mutating func observe(_ car: RacerState, input: RaceInput, time: Double, dt: Double, recoveries: Int, rival: RacerState? = nil) {
        let finishedLap = car.completedLaps > lap
        let gate = car.passedCheckpoints > previousGates ? car.passedCheckpoints : 0
        // If both cross in one tick, avoid claiming a lead we couldn't see.
        if lap == 0, previousGates == 0, playerLedAtFirstGate == nil, let rival {
            let passed = rival.completedLaps > 0 || rival.passedCheckpoints > 0
            if (gate > 0) != passed { playerLedAtFirstGate = gate > 0 }
        }
        let startedBoost = car.isBoosting && !boosting
        defer {
            previousGates = car.passedCheckpoints
            previousSurface = car.isFalling ? nil : car.surface
            boosting = car.isBoosting
            if finishedLap {
                lap = car.completedLaps
                clean = true
                dry = true
                left = false
                right = false
                brakeTime = 0
                passedGateAt = nil
                passedBridgeAt = nil
            }
        }
        if recoveries != falls {
            falls = recoveries
            clean = false
            brakeTime = 0
            rampEntered = false
            bridgeDirection = 0
            passedBridgeAt = nil
            passedGateAt = nil
        }
        guard !car.isFalling else {
            hint = "Lola · Garde le cap au retour. La prochaine porte t’attend !"
            return
        }
        hint = car.missedCheckpoint ? "Lola · Porte manquée ! Suis la flèche et franchis-la de face." : chapter.brief
        switch chapter.trackID {
        case "breakfast":
            let gap = KitchenLayout.leafGap
            let x = car.position.x - gap.center.x
            if car.surface == .ruler {
                // Passing the far edge while still on the rulers proves a crossing.
                if Double(bridgeDirection) * x > gap.size.x / 2 {
                    award(0)
                    if bridgeDirection == 1 && car.passedCheckpoints == 0 && car.position.y < gap.center.y {
                        passedBridgeAt = time
                    }
                    bridgeDirection = 0
                }
                if x < -gap.size.x / 2 { bridgeDirection = 1 }
                if x > gap.size.x / 2 { bridgeDirection = -1 }
            } else { bridgeDirection = 0 }
            if gate == 1 { award(1) }
            let launchWindow = passedBridgeAt.map { time - $0 <= 2 } ?? false
            if launchWindow && startedBoost && car.velocity.normalized.x > 0.90 && abs(input.steering) < 0.25 { award(2) }
            if !car.missedCheckpoint {
                if launchWindow && !earned.contains(chapter.objectives[2].id) && car.passedCheckpoints == 0 {
                    hint = "Lola · Tout droit, turbo maintenant !"
                } else if car.completedLaps > 0 { hint = "Lola · Freine en braquant, puis redresse pour recharger le turbo." }
                else if car.passedCheckpoints == 0 {
                    hint = x > gap.size.x / 2 ? "Lola · Freine et tourne à gauche vers la porte 1."
                        : "Lola · Ça accélère tout seul ! Aligne-toi sur les règles."
                } else if car.passedCheckpoints == 1 { hint = "Lola · Vise les règles du retour, puis la porte 2." }
                else if car.passedCheckpoints == 2 { hint = "Lola · Évite la confiture et vise la porte 3." }
                else { hint = "Lola · À gauche pour la ligne ! Encore deux tours." }
            }
        case "unicorn-bedroom":
            let ramp = UnicornBedroomLayout.downhill
            if ramp.contains(car.position) {
                let height = ramp.elevation(at: car.position)
                if height > ramp.startHeight * 0.85 { rampEntered = true }
                if rampEntered && height < ramp.startHeight * 0.02 { award(0) }
            } else { rampEntered = false }
            if UnicornBedroomLayout.isUnderProjectedRoof(car.position) { award(1) }
            if finishedLap && clean { award(2) }
        case "garage-workshop":
            if GarageLayout.bridgeDeck.contains(car.position) { award(0) }
            if GarageLayout.isUnderBench(car.position) { award(1) }
            if car.surface == .oil { dry = false }
            if gate == 1 && dry && clean { award(2) }
        case "sandbox-square":
            if car.surface == .sand && car.speed > 72 {
                if input.steering > 0.35 { left = true }
                if input.steering < -0.35 { right = true }
                if left && right { award(1) }
                if car.passedCheckpoints == 1 {
                    if input.brake { brakeTime += dt }
                    else {
                        if brakeTime >= 0.1 - 1e-8 && brakeTime <= 0.6 + 1e-8 { award(0) }
                        brakeTime = 0
                    }
                } else { brakeTime = 0 }
            } else { brakeTime = 0 }
            if car.surface == .wood && BreakfastTrack.sandboxSquare.elevation(at: car.position) >= HouseholdScale.core(meters: 0.04) { award(2) }
        case "forest-picnic":
            if car.surface == .cloth && car.velocity.length > HouseholdScale.core(meters: 0.25) { award(0) }
            if car.surface == .wood && BreakfastTrack.forestPicnic.elevation(at: car.position) >= HouseholdScale.core(meters: 0.03) { award(1) }
            if gate == 1 { passedGateAt = time }
            if gate == 2, let start = passedGateAt, time - start < 7 { award(2) }
        case "christmas-garden":
            if previousSurface == .ice && car.surface == .snow && car.boostCharge >= 0.25 { award(0) }
            if car.surface == .snow && car.driftChargeReady { award(1) }
            if gate == 2 { passedGateAt = time }
            if startedBoost, let start = passedGateAt, time - start <= 3 { award(2) }
        default: break
        }
        if car.isFinished { hint = "Lola · À toi de voir les médailles !" }
        else if !car.missedCheckpoint && chapter.trackID != "breakfast" {
            if let next = chapter.objectives.first(where: { !earned.contains($0.id) }) {
                hint = next.title
            } else { hint = "Les trois médailles sont à toi. Franchis la ligne !" }
        }
    }
}

/// Every chapter includes an early sprinter, a corner defender and a shortcut
/// specialist. Substitutes take the same role when a player picks the rival.
enum GrandPrixStyle: CaseIterable {
    case sprint, defend, cut

    init(driverID: String) {
        switch driverID {
        case "rita", "bob", "lola": self = .sprint
        case "papi", "malia", "baron": self = .defend
        default: self = .cut
        }
    }

    static func rivals(for chapter: GrandPrixChapter, excluding player: Driver) -> [Driver] {
        let options = Driver.roster.filter { $0.id != player.id }
        let featured = Self(driverID: chapter.rivalID)
        return ([featured] + allCases.filter { $0 != featured }).compactMap { role in
            let candidates = options.filter { Self(driverID: $0.id) == role }
            let lead = role == .sprint ? "rita" : (role == .defend ? "papi" : "prune")
            return candidates.first { $0.id == chapter.rivalID } ?? candidates.first { $0.id == lead } ?? candidates.first
        }
    }
}
