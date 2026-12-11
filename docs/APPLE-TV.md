# Étude de portage Apple TV

Étude du 8 septembre 2026, sur le code local de Turbo Miette, Xcode 26.6 et son SDK **tvOS 26.5**, avec une cible de compilation expérimentale `arm64-apple-tvos26`. Aucune cible tvOS n’a été ajoutée au projet ; aucune application Apple TV n’a été exécutée, archivée ou publiée.

Mise à jour documentaire du 4 octobre 2026 : le jeu compte **huit pilotes et trois circuits**, les boutons iOS utilisent maintenant UIKit et un mode **Vue pilote** solo est préparé sur iOS/Mac. Les résultats de compilation ci-dessous restent ceux des probes de septembre ; ils n’ont pas été rejoués sur la révision actuelle. Le bilan courant est suivi dans [DEVELOPMENT-STATUS.md](DEVELOPMENT-STATUS.md).

**Un portage natif vers tvOS 26 est réaliste en conservant SwiftUI, RealityKit et le moteur de course.** Deux incompatibilités précises ont été reproduites par le compilateur : `realityViewCameraControls` et `DragGesture` ne sont pas disponibles sur tvOS. Le reste du travail concerne surtout le focus, les commandes de salon, les assets système et la validation sur matériel.

## Ce qui est réutilisable

| Partie actuelle | Constat vérifié | Travail de portage |
| --- | --- | --- |
| `TurboMietteCore` | Le module compile pour tvOS 26. Il dépend de Foundation et porte la physique, les circuits, les tours, les chronos et le championnat. | Déclarer explicitement la plateforme tvOS dans le package lors du portage et réutiliser les tests de simulation. |
| `RaceWorld` / RealityView | `RealityView`, sa caméra virtuelle, `OrthographicCameraComponent`, les entités, les matériaux simples, les options de rendu et `SceneEvents.Update` passaient le probe tvOS de septembre. | Omettre ou conditionner `.realityViewCameraControls(.none)` sur tvOS. La caméra du jeu est calculée par son propre code. Recompiler les scènes actuelles et leur caméra perspective avant de conclure sur le nouveau mode. |
| Couleurs / dessin | Le probe accepte UIKit/`UIColor`, les modèles RealityKit et les vues SwiftUI. Le code choisit déjà AppKit sur Mac et UIKit ailleurs. | Vérifier les scènes complètes et les matériaux sur Apple TV physique. |
| Son original | `AVAudioEngine`, `AVAudioPlayerNode`, `AVAudioUnitVarispeed` et la session `.ambient` compilent pour tvOS. | Dans `ArcadeAudio`, le bloc de configuration `AVAudioSession` est actuellement protégé par `#if os(iOS)` : inclure tvOS dans la future variante et vérifier interruptions, veille et routes audio. |
| Manettes | `GameSession` lit déjà deux `extendedGamepad`, leurs sticks, A/B et Menu. Les API employées, y compris `GCKeyboard`, passent le probe tvOS. | Ajouter un parcours d’association J1/J2, une pause à la déconnexion et une reprise explicite. |
| Résultats | Le panneau, le classement, le défilement et les animations SwiftUI passent le probe ciblé après retrait de la seule commande tactile incompatible. | Prévoir le focus initial des actions, le défilement à la télécommande et la lisibilité à distance. |

Apple déclare `RealityView` disponible à partir de **tvOS 26**. Le SDK local donne la même disponibilité pour la caméra orthographique ; il contient aussi un modèle de projet « Game / RealityKit » pour tvOS. Ce n’est donc pas un besoin de réécrire le rendu en SceneKit ou en WebView. Sources : [RealityView](https://developer.apple.com/documentation/realitykit/realityview), [notes de tvOS 26](https://developer.apple.com/documentation/tvos-release-notes/tvos-26-release-notes) et interfaces locales du SDK détaillées plus bas.

## Commandes et focus

Lors du probe de septembre, les commandes `HoldButton` utilisaient `DragGesture(minimumDistance: 0)`, indisponible sur tvOS. Depuis, leur branche iOS utilise [DrivingTouchButton](../Sources/TurboMiette/DrivingTouchButton.swift), un `UIControl` UIKit activé dès `beginTracking` ; le fallback hors iOS de [GameSession.swift](../Sources/TurboMiette/GameSession.swift) contient encore le geste SwiftUI. Le diagnostic de compilation historique reste pertinent pour ce fallback, mais n’est pas un nouveau test du code actuel. La variante télévision devrait retirer les boutons de conduite tactiles et présenter une légende de manette, en conservant des boutons natifs pour les menus, la pause et la revanche.

Le garage ne dispose pas encore d’une gestion explicite du focus : un pilote sélectionné et un pilote simplement survolé par le focus devront être distingués. Il faudra définir les déplacements entre les huit portraits, J1/J2, les trois circuits, la difficulté, la vue solo et l’action principale, puis restituer le bon focus en revenant de la course. Apple distingue justement focus et sélection, et recommande des dispositions permettant des déplacements directionnels prévisibles. Sources : [éléments pouvant recevoir le focus](https://developer.apple.com/documentation/uikit/adding-user-focusable-elements-to-a-tvos-app), [SwiftUI sur tvOS](https://developer.apple.com/videos/play/wwdc2020/10042/).

Le bouton Retour de la télécommande doit ouvrir la pause ou remonter dans le menu selon l’écran ; Lecture/Pause doit suivre le même état de pause que la manette. SwiftUI expose les commandes nécessaires, notamment `onExitCommand`, `onPlayPauseCommand` et `onMoveCommand`. Source : [commandes directionnelles SwiftUI et méthodes associées](https://developer.apple.com/documentation/swiftui/view/onmovecommand(perform:)).

**Choix recommandé pour un premier portage : télécommande pour les menus, manettes pour la course.** Le code actuel filtre uniquement les `extendedGamepad` ; il ne pilote donc pas la voiture avec les profils `microGamepad` ou `GCDirectionalGamepad` du Siri Remote. Un pilotage à la télécommande reste possible, mais demande un mapping et des essais propres, notamment pour tourner tout en freinant ou en utilisant le turbo. Apple documente ce support séparément et demande de déclarer les profils correspondants. Sources : [Siri Remote comme contrôleur de jeu](https://developer.apple.com/documentation/gamecontroller/letting-players-use-their-second-generation-siri-remote-as-a-game-controller), [configuration des manettes](https://developer.apple.com/documentation/xcode/configuring-game-controllers).

Le projet reste un jeu à **deux humains locaux**, même si Apple TV peut connecter davantage de manettes : les deux emplacements de `GameSession` et les deux entrées de `RaceEngine.update` fixent ce périmètre. Apple indique jusqu’à quatre manettes Bluetooth simultanées, ou une seule si l’Apple TV utilise aussi un accessoire audio Bluetooth ; le duo devra être testé avec une sortie TV/HDMI et avec les configurations audio réellement annoncées. Source : [connexion des manettes, assistance Apple](https://support.apple.com/en-la/111099).

## Projet, assets et rendu de salon

Le projet actuel annonce seulement `iphoneos iphonesimulator macosx`, les familles d’appareils `1,2` et des minimums iOS 18/macOS 15. Le package ne déclare que ces deux plateformes. Une future cible Apple TV devra disposer de ses réglages `appletvos/appletvsimulator`, d’un minimum tvOS 26, de sa famille d’appareil TV, de sa configuration de signature et de sa sélection d’assets. Sources locales : [project.pbxproj](../TurboMiette.xcodeproj/project.pbxproj), [Package.swift](../Package.swift), [Info.plist](../Resources/Info.plist).

L’étude d’origine utilisait un `AppIcon.appiconset` iOS/Mac. La livraison de septembre a ensuite intégré une [icône native Icon Composer 2](../Resources/Art/IconComposer/README.md). Les éléments TV restent à produire et vérifier dans une cible dédiée : icône d’accueil en couches, icône App Store et image Top Shelf. Le logo officiel, les portraits et les véhicules fournissent une matière cohérente, mais les compositions et zones sûres devront être adaptées aux emplacements tvOS. Une image Top Shelf statique suffit pour une première version ; une extension dynamique serait un chantier distinct. Sources : [configuration des icônes](https://developer.apple.com/documentation/xcode/configuring-your-app-icon), [format Brand Assets](https://developer.apple.com/library/archive/documentation/Xcode/Reference/xcode_ref-Asset_Catalog_Format/BrandAssetsType.html), [Top Shelf](https://developer.apple.com/design/human-interface-guidelines/top-shelf).

La version télévision devrait garder le circuit plein écran, agrandir les textes utiles depuis un canapé et éviter de reproduire les huit boutons tactiles. Les trois circuits, la caméra solo/duo, les ombres, les matériaux, la pluie de confettis et les transitions doivent être mesurés sur un Apple TV 4K réel. La vue pilote solo ajoute la validation de la caméra perspective, du cockpit, de la mini-carte, des panneaux et du confort à distance ; **Y** change déjà la vue avec une manette sur les plateformes livrées. Une compilation pour le SDK ne prouve ni la cadence à l’écran ni la latence des manettes. Références de travail : [PerspectiveCameraComponent](https://developer.apple.com/documentation/realitykit/perspectivecameracomponent) et [performance d’une application RealityKit](https://developer.apple.com/documentation/realitykit/improving-the-performance-of-a-realitykit-app) ; aucun gain mesuré tvOS n’en est déduit.

Les notes de tvOS 26 signalent des limites de certains nœuds ShaderGraph selon la famille GPU et un problème de `entity(at:in:)`. Le rendu actuel emploie des matériaux natifs et place les commandes dans SwiftUI ; il n’utilise pas cette sélection d’entité pour conduire. Ces points ne constituent donc pas un blocage identifié dans ce code, mais justifient de vérifier les générations matérielles que le portage choisira de prendre en charge. Source : [section RealityKit des notes de tvOS 26](https://developer.apple.com/documentation/tvos-release-notes/tvos-26-release-notes).

## Preuves de compilation ciblées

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

## Recommandation et étapes nécessaires

1. **Prototype natif tvOS 26** : créer une cible lors d’un chantier de portage autorisé, partager le Core et les scènes, conditionner les deux API incompatibles, configurer l’audio et les profils de manettes. Ne pas changer le comportement des cibles Mac/iOS.
2. **Parcours de salon complet** : focus des huit pilotes et des trois circuits, association de deux manettes, retour/pause, déconnexion/reconnexion, choix et changement de vue solo, fin des deux pilotes, classement et revanche. Vérifier aussi le son coupé, la reprise après mise en veille et Réduire les animations.
3. **Preuve matérielle** : exécuter les trois circuits sur les Apple TV visés, mesurer la fluidité et la latence, contrôler les cadrages solo/duo, la vue pilote et la lisibilité. La télécommande seule doit au minimum permettre tous les menus prévus.
4. **Livraison propre à tvOS** : fournir les assets Brand/Top Shelf, les tests de focus et de commandes, puis valider une archive signée et la distribution de test avant toute publication.

Le portage natif paraît donc faisable avec une part importante du code existant. L’adaptation des entrées et de l’interface TV est un travail produit nécessaire, pas une simple case de plateforme à cocher. À ce stade, il s’agit d’une étude et de probes locaux : **aucune version Apple TV n’est livrée ou publiée**.
