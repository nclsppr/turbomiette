# TurboMiette — icône native Icon Composer 2

Projet final : **`TurboMiette.icon`**. Créé, importé, enregistré puis rouvert dans **Icon Composer 2.0 (125)** le 8 septembre 2026. Le paquet final a deux calques répartis dans deux groupes, avec un fond natif. Ce n’est pas un PNG simplement renommé.

## Direction artistique

Lola et sa voiture cyan, rose et jaune bondissent d’une tartine beurrée. Le casque étoilé, le mégaphone et le numéro 1 reprennent le logo d’écran titre approuvé. Le fond cobalt et les rubans de vitesse font ressortir la silhouette ; le nom complet reste sur l’écran titre pour préserver la lisibilité de l’icône.

- Fond : dégradé natif à partir de `#0D1894`, adaptation sombre du système.
- Plan arrière : `01-turbo-ribbons.svg`, trois rubans vectoriels ; reflets et relief natifs, translucidité 12 %, ombre 25 %.
- Premier plan : `02-lola-toast.png`, image RGBA sur canevas 1024 × 1024. Artwork ajusté dans un carré de 900 px pour conserver les marges. Effets de verre désactivés sur ce calque pour préserver son rendu illustré ; la profondeur de groupe reste native.
- Aucun effet réservé à la génération 27, aucune police embarquée, aucun masque de coins dessiné dans les calques.

## Vérification

Le projet a été rouvert et inspecté visuellement dans Icon Composer 2, avec les deux groupes visibles. Les exports du binaire officiel `ictool` 2.0 (125) sont dans `previews/` :

| Export | Vérification |
| --- | --- |
| `ios-default-27.png` | Couleurs, marges et contours à 1024 px |
| `ios-default-26.png` | Rendu Liquid Glass génération 26 |
| `ios-dark-27.png` | Sujet coloré sur fond sombre natif |
| `ios-tinted-27.png` | Variante teintée fournie par le système |
| `macos-default-26.png` | Export macOS |
| `ios-default-64.png`, `ios-dark-64.png` | Voiture, casque et tartine reconnaissables en petit |
| `xcode26-fallback-render.png` | Même paquet lu et exporté par l’`ictool` de Xcode 26.6 / Icon Composer 1.6 |

Le premier plan possède un véritable canal alpha : 696 953 pixels entièrement transparents et 5 603 pixels partiellement transparents dans le détouré source de 1254 px. Le fond, les trous de l’arceau et l’espace sous la voiture sont transparents. Les damiers des essais de génération ne sont pas importés. Les contours ont été inspectés sur bleu et noir. La lisibilité 64 px repose sur la silhouette et les trois couleurs ; les miettes restent un détail secondaire.

Ces exports prouvent le fichier et ses rendus. L’audit des bundles intégrés est consigné ci-dessous ; il ne remplace pas une vérification visuelle sur chaque version ancienne du système.

## Intégration

1. Copier le paquet complet dans `Sources/TurboMiette/TurboMiette.icon` ; le groupe Xcode synchronisé l’inclut dans la cible.
2. Régler `ASSETCATALOG_COMPILER_APPICON_NAME = TurboMiette` pour la cible TurboMiette.
3. Conserver l’AppIcon historique et `Resources/AppIcon-master.png` comme sources de retour arrière. Ne pas remplacer les PNG d’asset catalog par les exports masqués ci-dessus.
4. Compiler les cibles iOS/macOS avec leurs minimums existants iOS 18/macOS 15. Xcode génère les images destinées aux anciens systèmes depuis le `.icon` ; il ne conserve pas simultanément l’ancienne apparence historique pour ces systèmes.

Apple indique qu’un Icon Composer sélectionné remplace l’asset catalog d’icône, et que Xcode génère automatiquement les représentations des versions antérieures. Les cibles tvOS et visionOS conservent une organisation différente dans leurs asset catalogs. [Documentation officielle Apple](https://developer.apple.com/documentation/xcode/creating-your-app-icon-using-icon-composer).

## Provenance et préparation

Référence visuelle obligatoire : `../Title/turbo-miette-title-approved.png` (inchangée). `Resources/AppIcon-master.png` a également été inspecté et conservé.

`generation-manifest.json` garde les prompts et les chemins des générations originales. Mode : outil intégré imagegen. Les deux premiers essais ont produit un damier peint sans alpha. Le troisième a produit le même sujet sur une clé verte uniforme ; `lola-toast-chroma-original.png` conserve ce résultat brut.

`prepare-alpha.swift` utilise CoreGraphics/ImageIO pour exporter techniquement cette clé en RGBA, sans redessiner le sujet. `02-lola-toast.png` est le détouré pleine définition. `prepare-canvas.swift` place ce détouré avec marges dans le canevas de 1024 px importé dans le paquet. Les rubans sont un SVG original, composé et importé séparément dans Icon Composer.

Le projet et les imports ont été créés dans l’application. Les paramètres de couleur/translucidité ont été affinés dans le document natif, puis le paquet a été rouvert et vérifié dans l’application. Les aperçus sont rendus par les outils Apple, sans retouche.

## État de l’intégration

Le paquet final a été copié à l’identique dans **`Sources/TurboMiette/TurboMiette.icon`** et le nom d’icône de la cible a été réglé sur `TurboMiette` en Debug et Release. Les sources graphiques éditables restent dans ce dossier.

Vérification des bundles Release du 8 septembre 2026, compilés avec le SDK 27 :

| Bundle inspecté | Référence active et compatibilité |
| --- | --- |
| `.build/xcode-release/Build/Products/Release/TurboMiette.app` | `CFBundleIconName = TurboMiette`, `CFBundleIconFile = TurboMiette`, `LSMinimumSystemVersion = 15.0`. `Contents/Resources/TurboMiette.icns` présent et décodé : nouvelle voiture Lola, fond bleu et tartine confirmés. |
| `.build/render-upgrade-ipad-device/Build/Products/Release-iphoneos/TurboMiette.app` | `CFBundlePrimaryIcon.CFBundleIconName = TurboMiette` dans les dictionnaires iPhone et iPad ; `MinimumOSVersion = 18.0`. Les noms `TurboMiette60x60` et `TurboMiette76x76` pointent vers les PNG effectivement embarqués. Le PNG iPad 152 × 152 a été décodé et inspecté : nouvelle icône confirmée. |

Dans les deux `Assets.car`, l’outil Apple `assetutil --info` confirme `TurboMiette.iconstack` avec **trois plans** (fond + deux groupes), les apparences claire/sombre/teintée, le vecteur `TurboMiette_Assets/01-turbo-ribbons` et l’image RGBA `TurboMiette_Assets/02-lola-toast` de 1024 px. Des rendus bitmap de compatibilité nommés `TurboMiette` sont également présents. `assetutil --validate-file` réussit sur les deux catalogues : blocs d’images et classes de tailles valides.

L’ancien `AppIcon.icns` et certains PNG `AppIcon…` restent dans les produits issus du build incrémental, mais aucun champ d’icône primaire des deux `Info.plist` ne les référence. La nouvelle icône native et ses fallbacks sont donc bien ceux sélectionnés. Aucune source, aucun bundle et aucun réglage de build n’ont été modifiés pendant cet audit.
