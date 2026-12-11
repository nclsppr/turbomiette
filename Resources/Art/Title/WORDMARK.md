# Mot-symbole vectoriel compact — archive

Cette exploration `TURBO / MIETTE` a été retirée de l’interface à la demande de l’utilisateur le 8 septembre 2026. Tous les emplacements de marque emploient désormais son emblème illustré `turbo-miette-title-approved.png`, conservé intact. Les fichiers ci-dessous documentent uniquement l’ancienne exploration.

## Fichiers archivés

- `turbo-miette-wordmark.svg` : deux lignes, TURBO jaune `#FFE43B`, MIETTE blanc, contour cobalt `#185BFF`, extrusion navy `#071236`. SVG autonome de 9,4 Ko, sans image ni police incorporée.
- `turbo-miette-wordmark-monochrome.svg` : les mêmes faces de lettres, sans extrusion, en une seule couleur héritée de `currentColor` (noir par défaut). SVG autonome de 3,4 Ko.
- `Sources/TurboMiette/BrandWordmark.swift` : vue native `TurboWordmark()`, sans argument. SwiftUI Canvas dessine des `Path` immuables pré-calculés, sans résolution de police à l’exécution. Ratio naturel : **1000:470**. Label d’accessibilité : **Turbo Miette**, avec trait image.

Ancien exemple d’intégration, conservé pour reproduire les aperçus historiques :

```swift
TurboWordmark()
    .frame(width: 96)
```

Le dessin garde son ratio et se centre aussi dans une frame contrainte en largeur et hauteur. Préférer au moins 96 points de large dans un en-tête. Aucun élément de l’interface principale n’est modifié par cette livraison.

## Géométrie et provenance

`wordmark-paths.json` contient les 173 commandes de tracé qui décrivent les deux mots. Les glyphes d’Arial Black disponibles localement ont été convertis une fois par CoreText, puis étirés selon les deux lignes et inclinés vers l’avant avec un cisaillement de 0,25. Les contours, couleurs et couches d’extrusion sont définis par le projet. Aucun fichier de police n’est distribué et le rendu ne dépend pas de la disponibilité de cette police sur l’appareil.

`assemble-wordmark.py` produit le SVG couleur, le SVG monochrome et le SwiftUI à partir du même JSON. Les caractères restent de vrais tracés vectoriels à toutes les tailles ; il n’y a ni `<text>`, ni bitmap, ni référence extérieure dans les SVG.

## Aperçus et vérification

- `turbo-miette-wordmark-native.png` : **2000 × 940**, rendu réel de `TurboWordmark` par SwiftUI `ImageRenderer`.
- `turbo-miette-wordmark-header.png` : **192 × 91**, rendu de la vue à **96 points @2x**, pour vérifier la lecture en en-tête.
- `turbo-miette-wordmark-preview.png` et `turbo-miette-wordmark-small.png` : rendus CoreGraphics depuis les contours sources, respectivement 2000 × 940 et 260 × 122.
- `turbo-miette-wordmark-mono-light.png` et `turbo-miette-wordmark-mono-dark.png` : contrôles monochromes sur fond clair et sombre, 1000 × 470.

Les aperçus couleur natifs ont une véritable couche alpha (valeurs de 0 à 255) ; les contours restent à l’intérieur de l’image. Le rendu natif a été inspecté à grande taille et à 96 points. Les SVG passent la lecture XML et ne contiennent que des tracés et leurs références locales. Le fichier Swift passe le typecheck Swift 6 sur macOS 15 et iOS 18 Simulator. Aucun build complet de l’app ni simulateur n’a été utilisé pour cette livraison.

## Reproduction

Depuis la racine du dépôt, avec Xcode disponible dans `/Applications/Xcode.app` :

```sh
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer swift Resources/Art/Title/export-wordmark.swift Arial-Black Resources/Art/Title
python3 Resources/Art/Title/assemble-wordmark.py
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer swiftc -swift-version 6 -target arm64-apple-macos15.0 -sdk /Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk Sources/TurboMiette/BrandWordmark.swift Resources/Art/Title/render-wordmark-preview.swift -o .build/wordmark-preview-renderer
.build/wordmark-preview-renderer Resources/Art/Title
```

La première étape nécessite Arial Black sur le Mac de création. Les exports finaux, la vue native et leurs usages n’en ont pas besoin.
