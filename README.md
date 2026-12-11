# TURBO MIETTE

**Petites voitures. Grand bazar.**

Un jeu de course arcade natif pour iPhone, iPad et Mac. Trois circuits accueillent le championnat : **Tartines en cavale**, sur la table du petit-déjeuner ; **Dodo Rodéo**, du pied d’un lit d’enfant à la maison de poupées ; et **Boucan au garage**, entre les outils, les chaussures et les pieds de l’établi. Les voitures ont la taille de miniatures de poche dans des pièces aux proportions humaines. Quatre voitures courent ensemble, parmi huit pilotes au choix. Le premier pilote à trois manches gagnées remporte la coupe.

- **Tartines en cavale** : « Ne débarrasse surtout pas. »
- **Dodo Rodéo** : « Les licornes n’ont pas le permis. »
- **Boucan au garage** : « Papa avait pourtant tout rangé. »

## Jouer

Ouvrir `TurboMiette.xcodeproj`, choisir le schéma **TurboMiette**, puis une destination Mac, iPhone ou iPad. Appuyer sur Run. Le projet nécessite Xcode 27 ou plus récent ; le jeu cible iOS/iPadOS 18 et macOS 15 ou versions ultérieures. Pour un appareil physique, sélectionner son équipe de signature dans Xcode.

Depuis le Terminal :

```sh
./scripts/build.sh macos
open .build/xcode-macos/Build/Products/Debug/TurboMiette.app
```

La voiture accélère automatiquement. Tourner avec **← →**, **Q/D** ou **A/D** ; **Maj** freine, **Espace** déclenche le turbo, **P** ou **Échap** met en pause. Sur l’écran tactile, maintenir les boutons correspondants. Une manette utilise le stick gauche, **A** pour le turbo, **B** pour le frein et **Menu** pour la pause.

En solo, choisir **Vue pilote** dans le sélecteur de circuit pour jouer à la première personne sur les trois maps. La caméra perspective est au ras des roues : capot PBR, volant animé, compteur et voyants de turbo en véritable 3D. Une mini-carte indique le parcours et les voitures ; la flèche de prochaine porte suit la direction du pilote. Le bouton caméra en course, l’action du menu Pause, **C** au clavier ou **Y** à la manette changent la vue ; la préférence est enregistrée. Le duel local garde sa caméra aérienne partagée.

L’horizon reste stable pendant les dérives et les chutes, avec une inclinaison douce dans les pentes et un champ de vision légèrement élargi sous turbo. **Réduire les animations** désactive ces variations et les animations secondaires du cockpit. Les murs complémentaires et les panneaux de portes face au pilote rendent les pièces lisibles depuis le siège. Voir [les captures et validations du mode](docs/qa/first-person/README.md) et [le point de développement et les priorités](docs/DEVELOPMENT-STATUS.md).

Le **duel local** permet à deux personnes de jouer sur le même écran face à deux IA. J2 utilise **J/L**, **M** pour le frein, **N** pour le turbo, les commandes tactiles de droite ou une seconde manette. Le solo oppose un joueur à trois IA. Les huit personnages restent disponibles dès le premier lancement. **Lola Pop et La Popcornette** sont sélectionnées par défaut ; le garage présente la biographie de chaque pilote. **Malia Doux** rejoint le casting avec **La Bricabrac**, une voiture en briques de construction sans marque, et **Pampy**, son Golden Retriever orange copilote et contrôleur des goûters. Leurs histoires sont réunies dans [CHARACTERS.md](docs/CHARACTERS.md).

Le mode **Tartine tranquille** stabilise les petites dérives ; le joueur doit choisir ses virages. **Café serré** laisse toute la direction au joueur et accélère les rivaux.

Chaque manche se joue sur trois tours. Passe les portes numérotées 1 → 2 → 3, dans leur sens, puis l’arrivée : entre elles, les raccourcis sont libres. Le HUD indique la prochaine porte et signale un passage oublié ; une remise en piste conserve les portes et tours gagnés. En solo, la caméra suit la voiture du joueur ; en duel, elle dézoome pour garder les deux pilotes locaux visibles. La course attend leur arrivée à tous les deux, puis laisse les voitures ralentir avant un fondu vers le classement et les temps individuels. Les incidents ramènent les pilotes en piste.

Voir [les règles détaillées](docs/GAMEPLAY.md).

Pour fabriquer l’application Mac universelle (Apple Silicon et Intel) et son archive locale :

```sh
./scripts/package-mac.sh
open dist/TurboMiette.app
```

Cette archive porte une signature locale ad hoc, sans notarisation ni publication.

## Direction artistique

La direction actuelle associe des jouets miniatures aux carrosseries bombées, des couleurs acidulées et un fond cobalt. Elle accueille les enfants et garde un second degré pour les ados : les pilotes prennent leur championnat de table beaucoup trop au sérieux et ont toujours une bonne excuse pour leur dernier virage. Malia possède une palette propre : violet iris dominant `#8254DE`, vert menthe `#A7E4BC` et abricot `#FFAA64`, avec Pampy orange. Le master de la voiture jaune sur une tartine reste conservé comme source historique ; l’[icône native active](Resources/Art/IconComposer/README.md) représente Lola et sa voiture cyan, rose et jaune.

Le **titre officiel fourni par l’utilisateur**, [turbo-miette-title-approved.png](Resources/Art/Title/turbo-miette-title-approved.png), est la référence du casting : bolide cyan, rose et jaune, casque étoilé et mégaphone de Lola Pop. L’asset `TitleEmblem` est utilisé à l’accueil, dans les en-têtes du garage et du circuit, ainsi que dans l’aide. Ce PNG RGBA conserve sa transparence et ses pixels d’origine. L’ancien titre au bolide rouge et le précédent mot-symbole restent archivés ; ils ne sont plus affichés dans l’application.

Les huit pilotes possèdent chacun un avatar généré et une illustration de bolide pour le garage, produits séparément avec `image_gen`, dont `DriverLola` et `VehicleLola`. Les PNG, prompts et informations de provenance sont conservés dans [Art/Avatars](Resources/Art/Avatars/README.md) et [Art/Vehicles](Resources/Art/Vehicles/README.md). Les illustrations de Malia et Pampy sont [driver-malia.png](Resources/Art/Avatars/driver-malia.png) et [malia-vehicle.png](Resources/Art/Vehicles/malia-vehicle.png). Ces portraits et illustrations constituent les visuels de présentation du casting.

En course, **RealityKit** construit huit véritables silhouettes 3D : le hotrod Piment GT, la micro-hatch Bulle Express, le van Biscotte Bus, le Boulon Buggy, la Panique RS en coin, le coupé dodu Motte GT, le roadster ouvert La Popcornette, cyan avec des accents roses et jaunes et un mégaphone, et La Bricabrac avec ses briques, Malia au volant et Pampy à ses côtés. Leur géométrie, leurs roues et leurs matières sont définies dans [WorldArt.swift](Sources/TurboMiette/WorldArt.swift) et [MaliaCarArt.swift](Sources/TurboMiette/MaliaCarArt.swift) ; les illustrations du garage sont des images distinctes, pas des captures de ces modèles en jeu. La vue aérienne utilise une caméra orthographique haute et légèrement inclinée ; la vue pilote solo utilise une caméra perspective et [un cockpit 3D](Sources/TurboMiette/CockpitArt.swift). L’interface utilise **SwiftUI** ; la musique chiptune, le moteur et les effets sont synthétisés localement avec **AVAudioEngine**. Aucun service distant n’est nécessaire au lancement.

Les trois décors partagent une échelle physique : une unité de rendu représente 12,5 cm. La cuisine possède une table de 2,40 × 1,10 m à 75 cm de haut, la chambre un vrai matelas de 90 × 200 cm, et le garage un établi adulte à 90 cm. Des textures procédurales partagées donnent leur matière aux objets. La [passe de textures du 6 octobre](docs/TEXTURE-REVIEW.md) ajoute des scans PBR CC0 de bois, coton et enduit aux grandes surfaces proches du pilote, avec une répétition métrique et des ressources embarquées. Les [règles d’échelle et leurs sources](docs/HUMAN-SCALE.md) servent de référence aux futures pièces.

Chaque pièce possède désormais son éclairage d’environnement HDR, complété par le soleil et ses ombres dynamiques. Les surfaces différencient veines du bois, trame du coton, pores du béton, céramique émaillée et métal brossé. Café, confiture et huile ont une surface courbée, un ménisque et des reflets PBR ; les passages des voitures déclenchent de petites ondes réutilisées. Fenêtres, dessins, accessoires de cuisine et objets d’atelier enrichissent le contexte. Les particules sont mises en réserve et les effets secondaires diminuent en cas de chauffe. Les [captures natives et mesures](docs/qa/render-upgrade/README.md) distinguent les rendus fixes, le banc hors écran et les mesures de la vraie application.

La **passe artistique des 5–6 octobre** renforce les couleurs des trois maps dans les deux vues, les reflets de peinture et les détails des huit voitures. Dérives, turbo et arrivées déclenchent des effets 3D colorés ; les feux d'artifice accompagnent aussi la coupe et le classement. Le bloom sélectif et les ombres améliorées utilisent les API disponibles sur iOS/macOS 27, avec maintien du rendu PBR sur les versions précédentes. Voir [les rendus comparés et la validation](docs/qa/art-pass/README.md).

Trois nouvelles illustrations de sélection sont intégrées : **Tartines en cavale**, **Dodo Rodéo** et **Boucan au garage**, chacune créée à partir du nouveau rendu natif de sa pièce aux proportions humaines. Les PNG de 1586 × 992 pixels, les références, les prompts et les empreintes sont conservés dans [Art/Tracks](Resources/Art/Tracks/README.md).

Voir [la direction artistique](docs/ART-DIRECTION.md) et [le brief de voix et de casting](docs/CREATIVE-BRIEF.md). Les preuves de compilation, de simulation et de parcours dans l’application sont détaillées, avec leur périmètre, dans [docs/QA.md](docs/QA.md).

Les trois circuits utilisent les mêmes modes solo et duel local, règles d’arrivée et récupérations. Le jardin, les autres pièces et les bateaux restent des extensions futures du concept. Une [étude de portage Apple TV](docs/APPLE-TV.md) identifie les adaptations nécessaires ; aucune version tvOS n’est livrée. Le jeu ne contient ni publicité, ni achat intégré, ni télémétrie, ni compte, ni accès réseau. Le son, la préférence de caméra et le nombre de coupes gagnées sont enregistrés localement.

## Vérifier

```sh
./scripts/check.sh
./scripts/test-ui.sh 'platform=iOS Simulator,name=iPhone 17 Pro' .build/ui-iphone.xcresult
```

Le script de vérification exécute les tests déterministes du moteur et compile les deux plateformes. Les tests d’interface suivent le parcours normal de sélection et de course, les trois circuits, la pause et le retour au garage, ainsi que le choix et le changement de vue solo. Des pilotes de démonstration parcourent aussi de vraies manches pour vérifier le championnat et les chronos du duel. La [validation première personne](docs/qa/first-person/README.md) porte sur la révision actuelle ; [docs/QA.md](docs/QA.md) conserve les livraisons précédentes et leur périmètre.

## Organisation

- `Sources/TurboMietteCore` : circuit, personnages et simulation en Swift pur, testable sans rendu.
- `Sources/TurboMiette` : interface, commandes, scène RealityKit, modèles 3D et audio.
- `Tests/TurboMietteCoreTests` : règles, physique, surfaces, relief, récupérations, cadrage, arrivées chronométrées et championnats.
- `Tests/TurboMietteUITests` : parcours de l’application avec XCUITest.
- `Resources` : configuration, icône préservée, titre officiel, avatars, illustrations de garage et leurs sources de création.

Le projet est local. Une compilation ou un lancement sur simulateur ne constitue ni une validation sur appareil physique, ni une publication sur l’App Store.
