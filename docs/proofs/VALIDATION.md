# Courses de référence

## Simulation

Le même conducteur prend des décisions à 60 Hz pour les deux versions de la simulation à 120 Hz. Le test rejoue les trois circuits avec Lola, la graine 42 et trois adversaires. Il compare les positions au début de la course, chaque changement de porte et de tour pour les quatre voitures, leur ordre d’arrivée et leurs temps à une image de 60 Hz près. Il recommence avec quatre affichages par seconde pour vérifier que les décisions du conducteur restent identiques. La Coupe de la maison et les records du contre-la-montre ont leurs propres replays. [Test reproductible](../../web/scripts/test-engine.mjs)

## Mac M1 Pro

Sur macOS 27.3, l’application Release a enchaîné les trois pièces en vue aérienne pendant 905,78 s. Le premier rappel de la scène est arrivé 3,74 s après le lancement du processus. La mémoire physique de l’application a culminé à 778 Mio. Les 89 relevés thermiques étaient nominaux. Cet essai précède la surpiqûre finale du lit et la synchronisation du pilote de démonstration. Le rapport identifie l’exécutable mesuré par son empreinte. [Relevé de la vue aérienne](mac-m1-pro.json)

Le HUD Metal fournit 68 861 intervalles de présentation sur 886,23 s observées, soit 77,7 images/s en moyenne et 16,67 ms au 95ᵉ percentile. Les changements de pièce recréent la vue et réinitialisent son compteur. Sur les séquences où la continuité du compteur a pu être vérifiée, 26 120 intervalles donnent 76,4 images/s et le même 95ᵉ percentile. [Collecteur](../../scripts/profile-release.py) · [Calcul des intervalles](../../scripts/summarize-endurance.py)

## Commandes et reprise

Dans Chrome 158 sur Mac, Malia a pris le départ en contre-la-montre dans la chambre, commandes de démonstration désactivées. Le banc tactile utilise un écran émulé de 844 × 390. Un deuxième essai avec deux vrais onglets Chrome a vérifié la mise en pause automatique. L’horloge indiquait 0:00.9 au départ et au retour de l’onglet. Après reprise, le turbo s’est rechargé alors que la touche Espace pressée avant le changement d’onglet n’avait pas encore été relâchée. [Test tactile et clavier](../../web/scripts/qualify-input.mjs) · [Test de changement d’onglet](../../web/scripts/qualify-tabs.py)

## Appareils iOS et iPadOS

Sur iPhone 17 Pro simulé avec iOS 27.0, les deux parcours XCUITest du 11 décembre 2026 passent. Le premier termine la cuisine en duel, actionne « Circuit suivant » et retrouve les équipages dans la chambre. Le second choisit le contre-la-montre dans le garage, tourne, met la course en pause et reprend. [Résultat Xcode](ios-simulator/race-modes.json) · [Classement dans la cuisine](ios-simulator/coupe-classement.webp) · [Départ dans la chambre](ios-simulator/coupe-chambre-duel.webp)

L’installation sur l’iPad Pro M4 jumelé demande son code de déverrouillage. La cadence, la mémoire et l’état thermique sur cet appareil restent à mesurer.
