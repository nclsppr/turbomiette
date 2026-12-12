# Vérification de TurboMiette — circuits illustrés

## Décembre 2026 · Six circuits et trois spéciales

Consulter les [neuf cartes et la procédure de génération](../Resources/Art/Tracks/README.md). Comparer chaque tracé à la scène du jeu. Vérifier les passages sous l’établi et dans la maison, les deux franchissements de la table, la racine, la planche et la glace. Chaque porte doit rester visible et le damier doit traverser le trajet.

- Après la compilation WebAssembly, `node web/scripts/check-track-art.mjs` contrôle le rattachement des spéciales, les coordonnées, les empreintes et les fichiers intégrés. Le test est aussi exécuté pendant la compilation web.
- Dans le navigateur, `web/scripts/qualify-collection.mjs` parcourt les six circuits et les trois spéciales, contrôle la sélection et le changement de mode, puis vérifie les cadrages de 320 à 1 366 pixels dans les deux langues. Essayer aussi la loupe, le détail d’un passage et le retour à la sélection.
- Sur Apple, vérifier sur appareil le grand aperçu et les spéciales, les descriptions VoiceOver, la lisibilité depuis le canapé et le retour de la télécommande. Les tests du moteur seuls ne valident pas la présentation native.

## Archives de septembre

Révision locale du 8 septembre 2026 : **Tartines en cavale** et **Dodo Rodéo** possèdent chacun une illustration dans le sélecteur et le grand aperçu. Les noms sont partagés par le menu et le HUD. Les [preuves et captures](qa/track-selection/README.md) correspondent au [manifeste des sources livrées](qa/source-manifest.json).

## Visuels et interface

Les deux PNG de 1586 × 992 pixels ont été générés à partir de [rendus des scènes natives](../Resources/Art/Tracks/References/README.md), avec le logo approuvé et La Bricabrac comme références de finition. Les [prompts, références et empreintes](../Resources/Art/Tracks/Archive/2026-09-08-diorama/README.md) sont conservés ; les copies Xcode sont identiques aux sources. Une inspection visuelle confirme les principaux repères, les deux rampes du lit, le passage de la maison et la règle-pont. Les images restent des illustrations plus détaillées que le rendu de course.

Le parcours XCUITest final passe sur **iPhone 17 Pro / iOS 26.5 Simulator** : noms des deux boutons, changement d’illustration, images entièrement visibles, départ dans la cuisine, nom dans le HUD, pause et retour avec la sélection conservée. Les deux captures finales ont été inspectées. Le parcours de conduite dans la chambre a également réussi avant le dernier déplacement d’un identifiant d’accessibilité ; cette preuve est distinguée dans l’archive.

Les [deux compositions SwiftUI Mac](qa/track-selection/mac/README.md) ont été rendues et inspectées hors écran à 1180 × 780 points. Les visuels, noms, réglages et bouton de départ sont visibles. Ces rendus ne prouvent pas les interactions dans une fenêtre Mac.

## Vérifications et livraison

- `./scripts/check.sh` : **40 tests réussis**, compilations Debug macOS et iOS réussies (`.build-track-art-check.log`). Aucun changement de moteur après ce passage.
- Les derniers ajustements SwiftUI sont recompilés par le XCUITest iPhone final et le paquet Release Mac universel.
- `./scripts/package-mac.sh` : réussite, architectures `x86_64 arm64`, signature ad hoc vérifiée. [Empreinte et taille du paquet](qa/track-selection/package.json).

Le paquet est local, sans notarisation, TestFlight ni publication App Store. Cette révision ne constitue pas une nouvelle preuve sur appareil physique ni sur iPad. Les validations précédentes restent dans [QA-MALIA.md](QA-MALIA.md) et [QA-TWO-MAPS.md](QA-TWO-MAPS.md). L’[étude Apple TV](APPLE-TV.md) est inchangée.
