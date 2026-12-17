/// The chapter opponent occupies the second grid slot, even when the
/// featured driver is already at the player's wheel and a teammate fills in.
public struct RivalFinish: Encodable, Sendable {
    public let driverID: String
    public let won: Bool
    public let margin: Double?
    public let quote: String

    init(player: RaceResult, rival: RaceResult, playerLed: Bool? = nil) {
        driverID = rival.driver.id
        won = rival.isDNF || (player.rank ?? .max) < (rival.rank ?? .max)
        if let a = player.finishTime, let b = rival.finishTime {
            margin = abs(a - b)
        } else {
            margin = nil
        }
        if let playerLed, playerLed != won, margin != nil {
            quote = won ? "J’étais devant à la porte 1 ! Tu as pris quel chemin ?" :
                          "Tu menais à la porte 1. Tu regardais dans ton rétro ?"
            return
        }
        quote = switch driverID {
        case "rita": won ? "Le grille-pain a sonné trop tôt !" : "Je t’ai gardé une tartine."
        case "papi": won ? "Je te laissais passer. Par politesse." : "Et sans mes lunettes !"
        case "gigi": won ? "Tu n’aurais pas vu ma roue ?" : "Et il me reste trois vis !"
        case "malia": won ? "Pampy, tu devais surveiller le rétro !" : "Tope là, Pampy !"
        case "prune": won ? "Qui t’a montré mon raccourci ?" : "Tu as vu par où je suis passée ?"
        case "baron": won ? "Je réclame la photo d’arrivée !" : "Une couronne à ma taille, enfin."
        case "bob": won ? "J’ai fermé les yeux une seconde…" : "J’ai même eu le temps de bâiller."
        case "lola": won ? "Mon mégaphone t’a donné de l’élan !" : "Vous m’entendez, au fond ?"
        default: rival.driver.quote
        }
    }
}
