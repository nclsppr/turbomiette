# Médailles de circuit

En duel dans la cuisine sur iPhone 18 Pro simulé (iOS 27.0, Xcode 27.2), Lola décroche l’or en 35,61 s, Bob l’argent en 36,18 s et Prune le bronze en 36,97 s. Malia termine quatrième en 37,59 s. Le test vérifie les quatre lignes de l’arbre d’accessibilité, leurs médailles, puis le passage au circuit suivant et les commandes de J2. [Parcours XCUITest](../../../Tests/TurboMietteUITests/TurboMietteUITests.swift)

![Duel en cuisine sur iPhone avec les médailles individuelles et les points de la Coupe](duel-iphone-cuisine.webp)

Sur la version web locale, en Tours libres sur Dodo Rodéo, Malia décroche l’or du lit en 1 min 14,74 s, devant Lola et Rita. Chrome 158 sur Mac M1 Pro a affiché les trois médailles à l’issue des trois tours, puis relancé la manche à la touche Entrée. Les actions de course restent accessibles en orientation portrait et paysage. [Mesures et chronos](tours-libres-web.json) · [Portrait](chambre-portrait.webp) · [Paysage](chambre-paysage.webp)

![Podium de Dodo Rodéo en Tours libres dans le navigateur](chambre.webp)

Un rejeu de la Coupe de la maison illustre deux récompenses différentes. Rita gagne la dernière manche dans le garage en 1 min 25,40 s et reçoit l’or de l’établi. Lola termine troisième de cette manche, reçoit le bronze, puis remporte la Coupe avec 10 points au total, devant Rita (9). Le module Swift WebAssembly utilise la graine 42, les commandes de démonstration et quatre secondes de freinage par Lola dans le garage. [Résultats et entrées des trois manches](coupe-de-la-maison.json)

Les tests du moteur couvrent chaque circuit, les trois modes compétitifs, la quatrième place, l’abandon et le contre-la-montre. Le contrôle navigateur décode aussi les images du podium avant de valider la manche. [Tests des médailles](../../../Tests/TurboMietteCoreTests/PodiumMedalTests.swift) · [Course navigateur](../../../web/scripts/qualify-browser.mjs)
