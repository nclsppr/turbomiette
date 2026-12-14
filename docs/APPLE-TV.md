# Prototype Apple TV

**Cible de développement** — Apple TV 4K sous tvOS 26 ou ultérieur. Le schéma partagé `TurboMietteTV` utilise le même moteur Swift, les mêmes circuits RealityKit et les mêmes boucles AAC que les autres clients Apple. Sous tvOS 26, l’éclairage conserve les ombres fixes. Les cascades d’ombres, le réglage de la courbe de rendu et le halo sélectif sont réservés à tvOS 27 et aux versions ultérieures. Les essais physiques détermineront les générations de boîtiers à prendre en charge.

## Saison et collection

La [phase 6 Studio](PHASE-6.md) ajoute au garage une leçon, la Coupe des flocons et ses trois spéciales, les carrosseries Raid et Sprint et huit succès. Les profils du boîtier restent locaux. Dans **Réglages**, on peut choisir la langue, ajuster la zone neutre et la sensibilité et intervertir le frein et le turbo séparément sur manette et sur Siri Remote. La confirmation du pilote sur la grille reste le bouton ✕ ou le clic central.

Avant diffusion, tester la leçon et les trois podiums de saison à la télécommande, puis avec chaque manette PlayStation. Vérifier le retour du focus au garage, l’inversion des commandes et une coupure Bluetooth en cours de manche. Les tests de logique sous Linux ne couvrent pas les entrées physiques du boîtier.

## Essayer la cuisine

Dans Xcode, ouvrir `TurboMiette.xcodeproj`, sélectionner **TurboMietteTV** et choisir une Apple TV. Sur matériel, renseigner l’équipe de signature et jumeler l’appareil. Les commandes suivantes préparent des builds Debug sans signature et un essai sur simulateur.

```sh
bash scripts/build.sh tvos
bash scripts/build.sh tvos-device
bash scripts/check-tv-simulator.sh
```

Le dernier script choisit la sortie 1080p si disponible. Avant chaque lancement, il vérifie que le simulateur peut produire une capture temporaire. Pour chaque caméra, il attend le relevé de démarrage et deux fenêtres complètes de course, vérifie le début et la fin du PNG et exige que le jeu soit toujours actif après la capture. Les durées de démarrage et de capture figurent dans le profil ou dans le diagnostic de chaque vue.

Si la vue aérienne échoue, le script conserve ses preuves et vérifie le cockpit sur un simulateur neuf. Le succès du cockpit ne valide jamais la vue aérienne. Si une seule des deux vues est interrompue par une [rupture confirmée du pilote Metal du simulateur](proofs/VALIDATION.md), les captures initiales sont conservées dans `.build/tv-proof/initial` et les deux vues sont rejouées une seule fois sur un nouveau simulateur. Les autres échecs restent bloquants.

Sur les simulateurs iOS et tvOS, la scène de course utilise un quart de la résolution par axe, des contacts au sol et des matériaux opaques sans éclairage dynamique. L’interface reste à pleine résolution. Sur appareil, le rendu complet est conservé. Ce réglage a été introduit après une interruption sur le simulateur 4K et des pertes du service Metal 102 sur des iPhone simulés. Journaux et captures sont dans `.build/tv-proof`. Un avertissement et `unavailable.txt` signalent un essai non exécuté si le runtime manque. Une capture demande une vérification visuelle. Les arguments de lancement `--race --demo --endurance --overview` et `--race --demo --endurance --cockpit` permettent de répéter les mesures. Retirer ces arguments pour jouer.

## Jouer depuis le canapé

Le garage permet de choisir pilote, épreuve, circuit, difficulté, caméra et son. Les entrées Grand Prix, profils et réglages donnent accès aux chapitres, aux coupes enregistrées, aux niveaux du mix, à la sensibilité et à l’inversion des commandes de la télécommande. Un clic confirme la sélection. Choisir **Prendre le départ**, puis relâcher la touche et appuyer à nouveau pour rejoindre la grille. En duel, J2 rejoint avec une commande distincte. Sélectionner **Au départ** pour lancer le décompte. Le duel utilise une vue partagée et le contre-la-montre se joue en solo.

| Action | DualSense et DualShock 4 | Siri Remote |
| --- | --- | --- |
| Naviguer, confirmer | Stick ou croix directionnelle, puis ✕ | Surface ou anneau, puis clic central |
| Rejoindre la grille | ✕ | Clic central |
| Tourner | Stick gauche ou croix directionnelle | Axe horizontal ou gauche/droite de l’anneau selon le profil |
| Freiner | ○ ou L2 | Clic central maintenu |
| Turbo | ✕ | Lecture/Pause |
| Pause | Options | Retour |
| Vue solo | △ ou menu Pause | Menu Pause |

Les commandes passent par Game Controller. Le jeu détecte les capacités du périphérique, sans dépendance au gyroscope. La zone neutre initiale du stick est de 12 %. Le turbo épuisé exige de relâcher la touche et de dépasser 20 % de charge. La perte d’un contrôleur actif suspend la course. Une confirmation réattribue la place réservée, puis **On reprend** relance la simulation. Les commandes de menu ne doivent ni freiner ni dépenser du turbo.

## Recette sur Apple TV physique

1. Refaire le trajet garage → cuisine → pause → cockpit → vue aérienne → podium → revanche → garage avec la Siri Remote seule, puis avec chaque manette. Vérifier la lisibilité à trois mètres, le focus et le retour depuis le Top 10.
2. Essayer le mode tactile et le mode clic seul. Tenir gauche ou droite pendant le freinage puis le turbo. Vérifier que Lecture/Pause et Retour ne déclenchent qu’une action.
3. En duel, éteindre J1 en virage puis J2 au podium. Vérifier l’absence de permutation et exiger une nouvelle validation sur la grille. Répéter après veille et déconnexion Bluetooth.
4. Essayer les deux coupes, les tours libres et le chrono. Couper le réseau, puis purger le cache entre deux lancements. Les fantômes tvOS sont récupérables par le système en cas de manque d’espace. Un fantôme absent doit permettre de repartir.
5. Contrôler les douze boucles de circuit sur HDMI et casque Bluetooth, avec et sans son. Tester une interruption au décompte, en course et au podium.
6. Relever modèle, tvOS, SHA, écran, mode Jeu, périphérique et profil de rendu. Filmer 50 changements de direction par périphérique. Objectifs à confirmer sur matériel, médiane sous 80 ms et p95 sous 120 ms.

La cible embarque [le catalogue en couches et les deux formats Top Shelf](../Resources/README.md). Vérifier sur boîtier les effets de focus et le cadrage. La signature, l’archive et la validation Apple restent des étapes de [préparation de la bêta](TESTFLIGHT.md).

---

## Historique de l’étude de septembre 2026

Les constats ci-dessous décrivent la révision expérimentale de septembre et sa mise à jour documentaire d’octobre. Les limites de cette étude ne décrivent pas la cible actuelle.

Étude du 8 septembre 2026, sur le code local de Turbo Miette, Xcode 26.6 et son SDK **tvOS 26.5**, avec une cible de compilation expérimentale `arm64-apple-tvos26`. Aucune cible tvOS n’a été ajoutée au projet ; aucune application Apple TV n’a été exécutée, archivée ou publiée.

Mise à jour documentaire du 4 octobre 2026 : le jeu compte **huit pilotes et trois circuits**, les boutons iOS utilisent maintenant UIKit et un mode **Vue pilote** solo est préparé sur iOS/Mac. Les résultats de compilation ci-dessous restent ceux des probes de septembre ; ils n’ont pas été rejoués sur la révision actuelle. Le bilan courant est suivi dans [DEVELOPMENT-STATUS.md](DEVELOPMENT-STATUS.md).

**Un portage natif vers tvOS 26 est réaliste en conservant SwiftUI, RealityKit et le moteur de course.** Deux incompatibilités précises ont été reproduites par le compilateur : `realityViewCameraControls` et `DragGesture` ne sont pas disponibles sur tvOS. Le reste du travail concerne surtout le focus, les commandes de salon, les assets système et la validation sur matériel.

### Ce qui est réutilisable

| Partie actuelle | Constat vérifié | Travail de portage |
| --- | --- | --- |
| `TurboMietteCore` | Le module compile pour tvOS 26. Il dépend de Foundation et porte la physique, les circuits, les tours, les chronos et le championnat. | Déclarer explicitement la plateforme tvOS dans le package lors du portage et réutiliser les tests de simulation. |
| `RaceWorld` / RealityView | `RealityView`, sa caméra virtuelle, `OrthographicCameraComponent`, les entités, les matériaux simples, les options de rendu et `SceneEvents.Update` passaient le probe tvOS de septembre. | Omettre ou conditionner `.realityViewCameraControls(.none)` sur tvOS. La caméra du jeu est calculée par son propre code. Recompiler les scènes actuelles et leur caméra perspective avant de conclure sur le nouveau mode. |
| Couleurs / dessin | Le probe accepte UIKit/`UIColor`, les modèles RealityKit et les vues SwiftUI. Le code choisit déjà AppKit sur Mac et UIKit ailleurs. | Vérifier les scènes complètes et les matériaux sur Apple TV physique. |
| Son original | `AVAudioEngine`, `AVAudioPlayerNode`, `AVAudioUnitVarispeed` et la session `.ambient` compilent pour tvOS. | Dans `ArcadeAudio`, le bloc de configuration `AVAudioSession` est actuellement protégé par `#if os(iOS)` : inclure tvOS dans la future variante et vérifier interruptions, veille et routes audio. |
| Manettes | `GameSession` lit déjà deux `extendedGamepad`, leurs sticks, A/B et Menu. Les API employées, y compris `GCKeyboard`, passent le probe tvOS. | Ajouter un parcours d’association J1/J2, une pause à la déconnexion et une reprise explicite. |
| Résultats | Le panneau, le classement, le défilement et les animations SwiftUI passent le probe ciblé après retrait de la seule commande tactile incompatible. | Prévoir le focus initial des actions, le défilement à la télécommande et la lisibilité à distance. |

Apple déclare `RealityView` disponible à partir de **tvOS 26**. Le SDK local donne la même disponibilité pour la caméra orthographique ; il contient aussi un modèle de projet « Game / RealityKit » pour tvOS. Ce n’est donc pas un besoin de réécrire le rendu en SceneKit ou en WebView. Sources : [RealityView](https://developer.apple.com/documentation/realitykit/realityview), [notes de tvOS 26](https://developer.apple.com/documentation/tvos-release-notes/tvos-26-release-notes) et interfaces locales du SDK détaillées plus bas.

### Commandes et focus

Lors du probe de septembre, les commandes `HoldButton` utilisaient `DragGesture(minimumDistance: 0)`, indisponible sur tvOS. Depuis, leur branche iOS utilise [DrivingTouchButton](../Sources/TurboMiette/DrivingTouchButton.swift), un `UIControl` UIKit activé dès `beginTracking` ; le fallback hors iOS de [GameSession.swift](../Sources/TurboMiette/GameSession.swift) contient encore le geste SwiftUI. Le diagnostic de compilation historique reste pertinent pour ce fallback, mais n’est pas un nouveau test du code actuel. La variante télévision devrait retirer les boutons de conduite tactiles et présenter une légende de manette, en conservant des boutons natifs pour les menus, la pause et la revanche.

Le garage ne dispose pas encore d’une gestion explicite du focus : un pilote sélectionné et un pilote simplement survolé par le focus devront être distingués. Il faudra définir les déplacements entre les huit portraits, J1/J2, les trois circuits, la difficulté, la vue solo et l’action principale, puis restituer le bon focus en revenant de la course. Apple distingue justement focus et sélection, et recommande des dispositions permettant des déplacements directionnels prévisibles. Sources : [éléments pouvant recevoir le focus](https://developer.apple.com/documentation/uikit/adding-user-focusable-elements-to-a-tvos-app), [SwiftUI sur tvOS](https://developer.apple.com/videos/play/wwdc2020/10042/).

Le bouton Retour de la télécommande doit ouvrir la pause ou remonter dans le menu selon l’écran ; Lecture/Pause doit suivre le même état de pause que la manette. SwiftUI expose les commandes nécessaires, notamment `onExitCommand`, `onPlayPauseCommand` et `onMoveCommand`. Source : [commandes directionnelles SwiftUI et méthodes associées](https://developer.apple.com/documentation/swiftui/view/onmovecommand(perform:)).

**Choix recommandé pour un premier portage : télécommande pour les menus, manettes pour la course.** Le code actuel filtre uniquement les `extendedGamepad` ; il ne pilote donc pas la voiture avec les profils `microGamepad` ou `GCDirectionalGamepad` du Siri Remote. Un pilotage à la télécommande reste possible, mais demande un mapping et des essais propres, notamment pour tourner tout en freinant ou en utilisant le turbo. Apple documente ce support séparément et demande de déclarer les profils correspondants. Sources : [Siri Remote comme contrôleur de jeu](https://developer.apple.com/documentation/gamecontroller/letting-players-use-their-second-generation-siri-remote-as-a-game-controller), [configuration des manettes](https://developer.apple.com/documentation/xcode/configuring-game-controllers).

Le projet reste un jeu à **deux humains locaux**, même si Apple TV peut connecter davantage de manettes : les deux emplacements de `GameSession` et les deux entrées de `RaceEngine.update` fixent ce périmètre. Apple indique jusqu’à quatre manettes Bluetooth simultanées, ou une seule si l’Apple TV utilise aussi un accessoire audio Bluetooth ; le duo devra être testé avec une sortie TV/HDMI et avec les configurations audio réellement annoncées. Source : [connexion des manettes, assistance Apple](https://support.apple.com/en-la/111099).

### Projet, assets et rendu de salon

Le projet actuel annonce seulement `iphoneos iphonesimulator macosx`, les familles d’appareils `1,2` et des minimums iOS 18/macOS 15. Le package ne déclare que ces deux plateformes. Une future cible Apple TV devra disposer de ses réglages `appletvos/appletvsimulator`, d’un minimum tvOS 26, de sa famille d’appareil TV, de sa configuration de signature et de sa sélection d’assets. Sources locales : [project.pbxproj](../TurboMiette.xcodeproj/project.pbxproj), [Package.swift](../Package.swift), [Info.plist](../Resources/Info.plist).

L’étude d’origine utilisait un `AppIcon.appiconset` iOS/Mac. La livraison de septembre a ensuite intégré une [icône native Icon Composer 2](../Resources/Art/IconComposer/README.md). Les éléments TV restent à produire et vérifier dans une cible dédiée : icône d’accueil en couches, icône App Store et image Top Shelf. Le logo officiel, les portraits et les véhicules fournissent une matière cohérente, mais les compositions et zones sûres devront être adaptées aux emplacements tvOS. Une image Top Shelf statique suffit pour une première version ; une extension dynamique serait un chantier distinct. Sources : [configuration des icônes](https://developer.apple.com/documentation/xcode/configuring-your-app-icon), [format Brand Assets](https://developer.apple.com/library/archive/documentation/Xcode/Reference/xcode_ref-Asset_Catalog_Format/BrandAssetsType.html), [Top Shelf](https://developer.apple.com/design/human-interface-guidelines/top-shelf).

La version télévision devrait garder le circuit plein écran, agrandir les textes utiles depuis un canapé et éviter de reproduire les huit boutons tactiles. Les trois circuits, la caméra solo/duo, les ombres, les matériaux, la pluie de confettis et les transitions doivent être mesurés sur un Apple TV 4K réel. La vue pilote solo ajoute la validation de la caméra perspective, du cockpit, de la mini-carte, des panneaux et du confort à distance ; **Y** change déjà la vue avec une manette sur les plateformes livrées. Une compilation pour le SDK ne prouve ni la cadence à l’écran ni la latence des manettes. Références de travail : [PerspectiveCameraComponent](https://developer.apple.com/documentation/realitykit/perspectivecameracomponent) et [performance d’une application RealityKit](https://developer.apple.com/documentation/realitykit/improving-the-performance-of-a-realitykit-app) ; aucun gain mesuré tvOS n’en est déduit.

Les notes de tvOS 26 signalent des limites de certains nœuds ShaderGraph selon la famille GPU et un problème de `entity(at:in:)`. Le rendu actuel emploie des matériaux natifs et place les commandes dans SwiftUI ; il n’utilise pas cette sélection d’entité pour conduire. Ces points ne constituent donc pas un blocage identifié dans ce code, mais justifient de vérifier les générations matérielles que le portage choisira de prendre en charge. Source : [section RealityKit des notes de tvOS 26](https://developer.apple.com/documentation/tvos-release-notes/tvos-26-release-notes).

### Preuves de compilation ciblées

Les expériences restent dans `.build/tvos-study`, hors du projet livré. `results.json`, `adapted-result.json` et `adapted-controls-result.json` conservent les commandes et codes de sortie.

| Probe | Résultat |
| --- | --- |
| Module Core, cible `arm64-apple-tvos26` | Code 0 |
| RealityView + caméra + effets + audio + entrées avec le modificateur actuel | Code 1 : `realityViewCameraControls` indisponible |
| Même probe, en omettant uniquement ce modificateur dans une copie | Code 0 |
| GameSession + Celebration + ArcadeAudio, interfaces de scène neutralisées | Code 1 : `DragGesture` indisponible |
| Même probe, en retirant uniquement le geste tactile dans une copie | Code 0 |

Les copies ne modifiaient pas les fichiers de l’application. Ces probes historiques contrôlent les API et le typage ; ils ne constituent pas une compilation complète, un rendu RealityKit Apple TV, une preuve de focus ou un test de manette. Le code actuel avec contrôle tactile UIKit et caméra pilote n’a pas reçu de nouveau probe tvOS pendant le chantier du 4 octobre.

Références locales exactes sous `/Applications/Xcode.app/Contents/Developer/Platforms/AppleTVOS.platform/Developer/SDKs/AppleTVOS.sdk/System/Library/Frameworks/` :

- `_RealityKit_SwiftUI.framework/Modules/_RealityKit_SwiftUI.swiftmodule/arm64-apple-tvos.swiftinterface` : disponibilité de RealityView/RealityViewCameraContent ; exclusion tvOS de `realityViewCameraControls`.
- `RealityFoundation.framework/Modules/RealityFoundation.swiftmodule/arm64-apple-tvos.swiftinterface` : `OrthographicCameraComponent`, disponible tvOS 26.
- `GameController.framework/Headers/GCKeyboard.h` : API clavier disponible tvOS 14 et suivants.

### Recommandation et étapes nécessaires

1. **Prototype natif tvOS 26** : créer une cible lors d’un chantier de portage autorisé, partager le Core et les scènes, conditionner les deux API incompatibles, configurer l’audio et les profils de manettes. Ne pas changer le comportement des cibles Mac/iOS.
2. **Parcours de salon complet** : focus des huit pilotes et des trois circuits, association de deux manettes, retour/pause, déconnexion/reconnexion, choix et changement de vue solo, fin des deux pilotes, classement et revanche. Vérifier aussi le son coupé, la reprise après mise en veille et Réduire les animations.
3. **Preuve matérielle** : exécuter les trois circuits sur les Apple TV visés, mesurer la fluidité et la latence, contrôler les cadrages solo/duo, la vue pilote et la lisibilité. La télécommande seule doit au minimum permettre tous les menus prévus.
4. **Livraison propre à tvOS** : fournir les assets Brand/Top Shelf, les tests de focus et de commandes, puis valider une archive signée et la distribution de test avant toute publication.

Le portage natif paraît donc faisable avec une part importante du code existant. L’adaptation des entrées et de l’interface TV est un travail produit nécessaire, pas une simple case de plateforme à cocher. À ce stade, il s’agit d’une étude et de probes locaux : **aucune version Apple TV n’est livrée ou publiée**.
