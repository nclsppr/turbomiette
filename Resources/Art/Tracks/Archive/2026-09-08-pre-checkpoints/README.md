# Les circuits illustrés de TurboMiette

Trois illustrations originales générées le 8 septembre 2026 avec l’outil intégré `image_gen`, après la refonte des proportions humaines. Chacune part du [rendu natif actuel de sa map](References/README.md). Le logo approuvé sert uniquement de référence de couleur, de lumière et de finition 3D.

| Circuit | Illustration | Accroche | Asset Xcode |
| --- | --- | --- | --- |
| **Tartines en cavale** | [tartines-en-cavale.png](tartines-en-cavale.png) | Ne débarrasse surtout pas. | `TrackTartinesEnCavale` |
| **Dodo Rodéo** | [dodo-rodeo.png](dodo-rodeo.png) | Les licornes n’ont pas le permis. | `TrackDodoRodeo` |
| **Boucan au garage** | [boucan-au-garage.png](boucan-au-garage.png) | Papa avait pourtant tout rangé. | `TrackBoucanAuGarage` |

Les trois PNG opaques mesurent **1586 × 992 pixels**. Leurs copies Xcode sont identiques aux sources, sans recadrage ni retouche manuelle. Les [prompts complets](prompts.json), [empreintes et références](generation-manifest.json) sont conservés. Le vélo de la première génération garage a fait l’objet d’une correction ciblée avec le même outil ; ce brouillon est archivé.

La cuisine garde sa table de 240 × 110 cm, ses six chaises adultes, son frigo à côté des meubles de cuisine, ses deux assiettes et les deux franchissements de la fente. La chambre conserve le lit complet de 90 × 200 cm, la course au pied du lit, les deux rampes, l’armoire, le tapis et le tunnel de la maison de poupées. Le garage conserve l’établi de 220 cm, le vélo adulte, le pneu, l’huile et la passerelle sur la rallonge. Les quatre voitures restent minuscules dans chaque illustration.

L’inspection compare les principaux repères et rapports d’échelle, pas une identité au pixel près. La finition est plus riche que celle des maillages en course : façades moulurées, tissus plus détaillés, reflets et lumière travaillés. Les règles de cuisine sont légèrement réinterprétées en planchettes jointes. Les images restent des illustrations de sélection, distinctes du rendu jouable.

`TrackSelectionArtwork.swift` affiche chaque image entière avec `scaledToFit`, en vignette et dans le grand aperçu actif. Les noms, descriptions et accroches restent du texte SwiftUI. `TrackPresentation.swift` associe les trois images à leurs circuits ; `BreakfastTrack.name` alimente aussi le HUD.

Les [preuves actuelles](../../../docs/qa/human-scale/README.md) distinguent rendu natif, sélection SwiftUI, conduite et illustrations. Les anciens visuels aux proportions de diorama sont conservés dans [Archive](Archive/2026-09-08-diorama/README.md).
