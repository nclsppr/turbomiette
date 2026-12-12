import TurboMietteCore

/// Selection copy stays with each circuit rather than with a menu index.
extension BreakfastTrack {
    var artworkName: String {
        switch artworkID {
        case "seau-express": "TrackSeauExpress"
        case "grand-detour": "TrackGrandDetour"
        case "etoile-polaire": "TrackEtoilePolaire"
        case "sandbox-square": "TrackPellePosition"
        case "forest-picnic": "TrackMiettesEnSousBois"
        case "christmas-garden": "TrackMonBeauDerapage"
        case "unicorn-bedroom": "TrackDodoRodeo"
        case "garage-workshop": "TrackBoucanAuGarage"
        default: "TrackTartinesEnCavale"
        }
    }
    var roomLabel: String {
        switch id {
        case "sandbox-square": "LE SQUARE"
        case "forest-picnic": "LA FORÊT"
        case "christmas-garden": "LE JARDIN"
        case "unicorn-bedroom": "LA CHAMBRE"
        case "garage-workshop": "LE GARAGE"
        default: "LA CUISINE"
        }
    }
    var selectionTagline: String {
        switch id {
        case "sandbox-square": "Le seau a pris la corde."
        case "forest-picnic": "Qui a secoué la nappe ?"
        case "christmas-garden": "Les boules tiennent dans les virages."
        case "unicorn-bedroom": "Les licornes n’ont pas le permis."
        case "garage-workshop": "Papa avait pourtant tout rangé."
        default: "Ne débarrasse surtout pas."
        }
    }
    var selectionEyebrow: String {
        switch id {
        case "sandbox-square": "LE GRAND PRIX DU BAC À SABLE"
        case "forest-picnic": "LE RALLYE DU PIQUE-NIQUE"
        case "christmas-garden": "LE GRAND PRIX DE NOËL"
        case "unicorn-bedroom": "LE GRAND PRIX DES PAILLETTES"
        case "garage-workshop": "LE CHAMPIONNAT DU BRICOLAGE"
        default: "LE CHAMPIONNAT DU PETIT-DÉJ’"
        }
    }
    var selectionSummary: String {
        switch id {
        case "sandbox-square": "Le sable colle aux pneus. La pelle prend les paris."
        case "forest-picnic": "Le panier sert les virages. Les miettes restent pour les oiseaux."
        case "christmas-garden": "La guirlande indique le chemin. Les pneus cherchent l’adhérence."
        case "unicorn-bedroom": "Départ au pied du lit. Arrivée décoiffée.\nLa licorne décline toute responsabilité."
        case "garage-workshop": "Quatre bolides. Zéro clé de douze.\nEt personne pour ranger derrière."
        default: "Une table. Quatre bolides.\nBeaucoup trop de café."
        }
    }
    var selectionDetails: String {
        switch id {
        case "sandbox-square": "Slalome entre le seau et le râteau, puis remonte sur la planche pour traverser le bac."
        case "forest-picnic": "Prends la courbe sur la nappe à carreaux, passe entre les pommes de pin et franchis la racine."
        case "christmas-garden": "Suis les lanternes vers le sapin. Prends l’épingle dans la neige ou tente la corde sur la glace."
        case "unicorn-bedroom": "Dévale la rampe jusqu’au tapis, traverse la maison de poupées et remonte sur la couette. Ici, même les peluches jugent tes trajectoires."
        case "garage-workshop": "Faufile-toi sous l’établi, franchis la rallonge et surveille la tache d’huile. La roue de secours ne compte pas comme raccourci."
        default: "La confiture colle, le café dérape et les règles font les ponts. Le petit-déjeuner est servi. Les excuses aussi."
        }
    }
    var selectionTraits: [(symbol: String, label: String)] {
        switch id {
        case "sandbox-square": [("sun.max", "SABLE"), ("arrow.up.forward", "PLANCHE")]
        case "forest-picnic": [("basket", "PIQUE-NIQUE"), ("tree", "RACINE")]
        case "christmas-garden": [("snowflake", "GLACE"), ("sparkles", "SAPIN")]
        case "unicorn-bedroom": [("bed.double.fill", "ÇA MONTE"), ("arrow.down.right", "ÇA DÉVALE"), ("house.fill", "ÇA DISPARAÎT")]
        case "garage-workshop": [("wrench.fill", "ÇA BRICOLE"), ("arrow.up.forward", "ÇA FRANCHIT"), ("drop.fill", "ÇA DÉRAPE")]
        default: [("drop.fill", "ÇA COLLE"), ("ruler.fill", "ÇA FRANCHIT"), ("cup.and.saucer.fill", "ÇA GLISSE")]
        }
    }
}
