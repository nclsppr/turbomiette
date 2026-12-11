# Vérification de Turbo Miette — deux circuits

Vérifications locales du 8 septembre 2026, avec Xcode 26.6 (17F113) sur un Mac Apple M1 Pro. Cette révision ajoute la chambre des licornes, le suivi des joueurs humains, quatre tours par manche et une arrivée chronométrée attendue pour tous les joueurs locaux. Le [manifeste des sources](qa/two-maps-iphone/source-manifest-before-malia.json) identifie les fichiers livrés. La validation antérieure à ces changements est conservée dans [first-playable/QA.md](qa/first-playable/QA.md).

## Moteur et compilation

`./scripts/check.sh` a terminé avec le code 0. Le journal local `.build-two-maps-check.log` contient **39 tests réussis**, sans échec, à 02:52:10, puis les compilations Debug macOS et iOS/iPadOS pour simulateur réussies à 02:52:20 et 02:52:28.

Les 34 tests du moteur et les cinq tests de projection couvrent notamment :

- L’attente de J2 au-delà de 90 secondes sur chacun des deux circuits ; aucun résultat final avant son arrivée.
- Quatre tours réels, validation dans le bon sens et franchissement du plan de la ligne ; temps individuel conservé après l’arrivée.
- Grâce de cinq secondes pour les IA, DNF sans chrono inventé, classement et championnat à trois points.
- Décélération de 2,5 secondes avant publication, pause pendant cette phase, reprise et nouvelle manche.
- Caméra centrée sur les humains, indépendance du leader IA, cadrage des deux extrêmes du circuit et prise en compte des hauteurs du lit et du sol.
- Remises en piste, chutes, collisions, café/confiture, pont, sauts et continuité des rampes.

Les [mesures et scripts reproductibles](qa/racing-revision/README.md) conservent 48 simulations initiales et 96 simulations actuelles. Avec des commandes précises simulées, Lola termine la cuisine en médiane à 59,88 s et la chambre à 65,95 s. Avec les commandes « novice », ces médianes sont 62,92 s et 73,13 s. Ce ne sont pas des mesures de joueurs humains. Sans direction, aucun tour ni aucune arrivée en 120 s sur les deux circuits.

Le diagnostic caméra reproduit une voiture humaine hors cadre dans la version initiale. À physique identique, changer seulement les sujets et le suivi de caméra supprime cette sortie ; le protocole distingue ce cas du signalement d’un joueur en avance.

## Parcours iPhone

La suite de cinq parcours XCUITest a terminé avec le code 0 à 03:00:32 sur **iPhone 17 Pro / iOS 26.5 Simulator** : [résumé structuré](qa/two-maps-iphone/test-summary.json), résultat local `.build/ui-two-maps-iphone.xcresult`, journal `.build-ui-two-maps-iphone.log`.

| Parcours | Résultat |
| --- | --- |
| Chambre : sélection, départ, pause, retour | Réussi ; sélection conservée au retour. |
| Championnat cuisine puis revanche | Réussi en 282 s ; quatre manches réellement conduites, coupe de Lola et retour au garage. |
| Choix de Gigi, course, deux pauses et retour | Réussi. |
| Sept pilotes | Chaque pilote sélectionnable ; un seul choix actif pour J1. |
| Duel Gigi/Baron | Les deux pilotes et huit commandes accessibles ; direction/turbo J2, pause. |

Les [captures et la vidéo d’arrivée](qa/two-maps-iphone/README.md) sont archivées avec leur provenance. Le classement final observé affiche Lola 01:00,24, Prune 01:01,35, Gigi 01:01,78 et Rita 01:01,90. La capture immédiate de sélection de la chambre conserve l’aperçu avant son chargement ; elle ne prouve pas son rendu final. Le départ sur le lit montre bien la scène native et ses quatre voitures. Une reprise manuelle avec CUA confirme ensuite l’aperçu chargé et la chambre cochée : [capture directe](qa/two-maps-iphone/14-Chambre-apercu-charge.png). La page de sélection est défilante sur cet iPhone en paysage ; ses actions restent fixes.

Le test complémentaire **chambre en duel** passe à 03:06:39 en 87,181 s : [résumé](qa/two-maps-iphone/duel-test-summary.json), résultat `.build/ui-bedroom-duel-semantic-iphone.xcresult`. Il observe Lola arrivée pendant que Bob continue, vérifie les quatre lignes et l’identité des deux chronos entre HUD et podium, puis relance la manche. Une première version du test échouait sur la recherche des lignes par identifiant ; la version finale attend leurs libellés accessibles. Aucun code de jeu n’a été changé pour ce correctif du test. Les six parcours ont donc réussi, en deux exécutions.

## Preuves graphiques natives

| Élément | Preuve et périmètre |
| --- | --- |
| Cuisine et ambiance | [Huit rendus RealityRenderer](qa/kitchen/README.md) depuis les modèles de production : cinq chaises, frigo, buffet, pot et traînée de confiture. Cinq vues utilisent le cadrage de course. Assertions de pause et Réduire les animations pour le ventilateur, la minuterie et les gouttes. |
| Chambre et relief | [Huit rendus RealityRenderer](qa/bedroom/README.md) : lit, descente, passage masqué sous le toit, sortie, remontée et deux voitures à des niveaux différents dans le cadre du duo. |
| Classement et célébration | [Rendus SwiftUI](qa/celebration/README.md) à 667 × 320 points et sur Mac, avec quatre lignes et actions accessibles ; GIF de l’animation native. Les chronos de ces aperçus sont des fixtures de composition explicites. |
| Casting | [Sept modèles natifs](qa/diecast/README.md), [sept portraits](../Resources/Art/Avatars/README.md) et [illustrations des véhicules](../Resources/Art/Vehicles/README.md). Les illustrations de garage sont distinctes des modèles 3D jouables. |
| Logo officiel | `TitleEmblem` reprend le PNG RGBA fourni, sans modification : accueil, garage, circuit et aide. L’ancienne variante est archivée. |

Ces exports contrôlent les scènes, leurs matières, leurs ombres et leur composition ; ils ne remplacent pas les parcours dans l’application ni une mesure de cadence.

## Parcours Mac de la version livrée

Après packaging, l’ancienne instance a été fermée par le menu natif et `dist/TurboMiette.app` relancée. La revue CUA confirme le titre officiel, le logo complet dans le garage, les sept portraits et la biographie de Lola, puis les aperçus chargés des deux circuits et leurs sélections distinctes. La course de la chambre affiche le lit, la rampe, le relief et Lola suivie par la caméra ; les IA passent au deuxième tour alors qu’elle reste au premier sans lui voler le cadre. P ouvre la pause ; le retour au garage conserve Lola et la chambre. L’app est laissée sur le choix de la chambre, prête à démarrer. Les captures de fenêtre et arbres d’accessibilité sont conservés dans la conversation.

## Paquet Mac

`./scripts/package-mac.sh` a terminé avec le code 0 (`.build-package-two-maps.log`). `lipo -archs` confirme **x86_64 et arm64**, et `codesign --verify --deep --strict` passe. L’archive `dist/TurboMiette-macOS.zip` pèse environ 27 Mio ; son SHA-256 est `e1bc9fc3bcb39df1ab2058ea958b85430352274e24f2b9b5273fb714fc64432a`.

## Apple TV

L’[étude de portage](APPLE-TV.md) conserve les sources Apple et les probes du SDK tvOS 26.5 ciblant tvOS 26. Le moteur compile ; RealityView, la caméra, l’audio et les entrées testées compilent dans un probe adapté. Deux API nécessitent une variante TV : `realityViewCameraControls` et le geste tactile `DragGesture`. Aucune cible Apple TV, aucun rendu TV et aucune publication ne sont livrés.

## Reproduire

```sh
./scripts/check.sh
./scripts/test-ui.sh 'platform=iOS Simulator,name=iPhone 17 Pro' .build/ui-iphone-final.xcresult
./scripts/package-mac.sh
```

Choisir un nouveau chemin de résultat si le `.xcresult` existe déjà. Les tests ordinaires utilisent le parcours de sélection normal. Seul le test de championnat lance `--demo` : ce drapeau fournit des commandes de pilotage au moteur réel, sans raccourci de tours, de chronos ou de résultats. Le contrôle d’image rejette une zone de course blanche au centre des captures.

## Limites

Les tests du moteur et le simulateur ne mesurent pas les performances, la chauffe, la consommation ou la latence sur iPhone/iPad physique. Le toucher simultané à deux personnes, les manettes réelles et l’écoute du mixage restent à vérifier sur matériel. Les tests UI coupent le son.

Le paquet Mac porte une signature locale ad hoc ; il n’est ni notarisé ni publié. Aucun paquet n’a été envoyé à TestFlight ou à l’App Store. Les deux circuits se jouent localement, sans mode réseau.
