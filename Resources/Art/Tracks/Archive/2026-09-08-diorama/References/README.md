# Références natives des circuits

Deux rendus **RealityRenderer du 8 septembre 2026**, produits sur Apple M1 Pro depuis les scènes de production actuelles. Ils servent de références factuelles pour les illustrations de sélection générées séparément. Ces deux fichiers ne contiennent aucune génération d'image par IA et n'ont subi aucune retouche.

| Référence | Éléments vérifiés |
| --- | --- |
| [kitchen-native-reference.png](kitchen-native-reference.png) | Table entière, vrai trou et pont-règle, confiture reliée à son pot renversé, tartine, beurre, tasses, assiette, cinq chaises, frigo et buffet. |
| [bedroom-native-reference.png](bedroom-native-reference.png) | Lit surélevé et pieds, deux rampes arc-en-ciel, maison de poupées au toit opaque, tapis, licornes, coussin nuage, coffre, cubes et livres. |

Les images mesurent **1600 × 1000 pixels** (16:10). Les modèles, matières et éclairage sont ceux de `WorldArt`, `KitchenArt`, `BedroomArt`, `MaliaCarArt` et `StudioLighting`. Les cadrages reprennent les fonctions de production `KitchenFraming.showcase(overview:true)` et `BedroomArt.framing`. Lola, Malia/Pampy, Rita et Baron sont placés à quatre points distincts de chaque tracé, à leur taille et hauteur réelles. Le placement est contrôlé pour cette vue de référence ; il ne représente pas une session de jeu enregistrée.

Le [manifeste](manifest.json) conserve les empreintes SHA-256 des PNG, les paramètres des caméras, les points de placement et les empreintes des sources compilées. Le [runner archivé](render-track-references.swift) attend huit images GPU, avec tone mapping et anticrénelage 4×, puis exporte directement la texture Metal sRGB par ImageIO. Les scènes, la géométrie, les noms, l'interface et les assets précédents n'ont pas été modifiés.

Reproduction depuis la racine du dépôt sur Mac Apple Silicon avec Xcode :

```sh
mkdir -p /tmp/turbomiette-track-references
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcrun swiftc \
  -emit-library -emit-module -module-name TurboMietteCore -swift-version 6 \
  -target arm64-apple-macosx15.0 Sources/TurboMietteCore/*.swift \
  -emit-module-path /tmp/turbomiette-track-references/TurboMietteCore.swiftmodule \
  -o /tmp/turbomiette-track-references/libTurboMietteCore.dylib
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcrun swiftc \
  -parse-as-library -swift-version 6 -target arm64-apple-macosx15.0 \
  -I /tmp/turbomiette-track-references -L /tmp/turbomiette-track-references -lTurboMietteCore \
  -Xlinker -rpath -Xlinker /tmp/turbomiette-track-references \
  Sources/TurboMiette/WorldArt.swift Sources/TurboMiette/MaliaCarArt.swift \
  Sources/TurboMiette/StudioLighting.swift Sources/TurboMiette/KitchenScene.swift \
  Sources/TurboMiette/BedroomArt.swift Resources/Art/Tracks/References/render-track-references.swift \
  -o /tmp/turbomiette-track-references/render-track-references
/tmp/turbomiette-track-references/render-track-references
```

Les sorties vont dans `/tmp/turbomiette-track-references/renders`, sans remplacer ces archives. Les futures illustrations peuvent traduire les matières et la mise en scène ; ces références documentent la disposition réelle et les niveaux à préserver. Elles ne constituent pas une mesure de fluidité ni une capture de l'interface.
