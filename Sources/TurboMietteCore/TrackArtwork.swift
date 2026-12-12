public extension BreakfastTrack {
    /// Special stages reuse a scene, but their gates and finish lines move.
    var artworkID: String { specialStageID ?? id }

    /// French source text shared by the Apple and web translation catalogues.
    var artworkDescription: String {
        switch artworkID {
        case "unicorn-bedroom":
            "Après la rampe arc-en-ciel, les portes 1 et 2 encadrent la maison de poupées. La porte 3 précède la remontée vers le damier sur le lit."
        case "garage-workshop":
            "La porte 1 suit la tache d’huile, la 2 vient après l’établi et la 3 marque le virage avant le damier d’arrivée."
        case "sandbox-square":
            "Dans le bac à sable, les portes 1 et 2 précèdent la traversée de la planche. La porte 3 ramène au damier d’arrivée."
        case "forest-picnic":
            "La porte 1 longe une pomme de pin, la 2 précède la racine et la 3 mène au damier sur la nappe à carreaux."
        case "christmas-garden":
            "Dans la neige, les portes 1 et 2 encadrent le virage du sapin. La porte 3 longe les cadeaux avant le damier d’arrivée."
        case "seau-express":
            "Dans le sable, la porte 1 longe le moule. Les portes 2 et 3 encadrent le virage du râteau, puis la planche mène au damier d’arrivée."
        case "grand-detour":
            "Les portes 1 et 2 bordent la clairière. La porte 3 se trouve sur la nappe, près du panier, avant le retour au damier d’arrivée."
        case "etoile-polaire":
            "Le tracé passe sur la glace avant la porte 1, longe les cadeaux aux portes 2 et 3, puis rejoint le damier d’arrivée."
        default:
            "Sur la table, la porte 1 se dresse près de l’assiette, la 2 après la seconde règle et la 3 avant le damier d’arrivée."
        }
    }
}
