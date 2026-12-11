import TurboMietteCore

/// Selection copy stays with each circuit rather than with a menu index.
extension BreakfastTrack {
    var artworkName: String {
        switch id {
        case "unicorn-bedroom": "TrackDodoRodeo"
        case "garage-workshop": "TrackBoucanAuGarage"
        default: "TrackTartinesEnCavale"
        }
    }
    var roomLabel: String {
        switch id {
        case "unicorn-bedroom": "LA CHAMBRE"
        case "garage-workshop": "LE GARAGE"
        default: "LA CUISINE"
        }
    }
    var selectionTagline: String {
        switch id {
        case "unicorn-bedroom": "Les licornes n’ont pas le permis."
        case "garage-workshop": "Papa avait pourtant tout rangé."
        default: "Ne débarrasse surtout pas."
        }
    }
    var selectionEyebrow: String {
        switch id {
        case "unicorn-bedroom": "LE GRAND PRIX DES PAILLETTES"
        case "garage-workshop": "LE CHAMPIONNAT DU BRICOLAGE"
        default: "LE CHAMPIONNAT DU PETIT-DÉJ’"
        }
    }
    var selectionSummary: String {
        switch id {
        case "unicorn-bedroom": "Départ au pied du lit. Arrivée décoiffée.\nLa licorne décline toute responsabilité."
        case "garage-workshop": "Quatre bolides. Zéro clé de douze.\nEt personne pour ranger derrière."
        default: "Une table. Quatre bolides.\nBeaucoup trop de café."
        }
    }
    var selectionDetails: String {
        switch id {
        case "unicorn-bedroom": "Dévale la rampe jusqu’au tapis, traverse la maison de poupées et remonte sur la couette. Ici, même les peluches jugent tes trajectoires."
        case "garage-workshop": "Faufile-toi sous l’établi, franchis la rallonge et surveille la tache d’huile. La roue de secours ne compte pas comme raccourci."
        default: "La confiture colle, le café dérape et les règles font les ponts. Le petit-déjeuner est servi. Les excuses aussi."
        }
    }
    var artworkDescription: String {
        switch id {
        case "unicorn-bedroom": "Dodo Rodéo : des voitures miniatures au pied d’un vrai lit d’enfant, deux rampes vers le sol et une maison de poupées à traverser."
        case "garage-workshop": "Boucan au garage : de minuscules voitures au sol sous un établi d’adulte, parmi un vélo, une roue de secours et des outils."
        default: "Tartines en cavale : de petites voitures sur une vraie table de cuisine, des règles-ponts, les tasses et la confiture, entourées de chaises et de meubles à taille humaine."
        }
    }
    var selectionTraits: [(symbol: String, label: String)] {
        switch id {
        case "unicorn-bedroom": [("bed.double.fill", "ÇA MONTE"), ("arrow.down.right", "ÇA DÉVALE"), ("house.fill", "ÇA DISPARAÎT")]
        case "garage-workshop": [("wrench.fill", "ÇA BRICOLE"), ("arrow.up.forward", "ÇA FRANCHIT"), ("drop.fill", "ÇA DÉRAPE")]
        default: [("drop.fill", "ÇA COLLE"), ("ruler.fill", "ÇA FRANCHIT"), ("cup.and.saucer.fill", "ÇA GLISSE")]
        }
    }
}
