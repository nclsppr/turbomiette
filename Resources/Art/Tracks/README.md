# Les circuits illustrés de TurboMiette

Trois illustrations originales mises à jour le 8 septembre 2026 avec l’outil intégré `image_gen`, après l’ajout des portes obligatoires. Les images précédentes servent de cibles d’édition ; les [rendus natifs avec portes](References/README.md) donnent la position, l’axe et la couleur des nouvelles arches. La finition 3D acidulée héritée du logo approuvé est conservée.

| Circuit | Illustration | Accroche | Asset Xcode |
| --- | --- | --- | --- |
| **Tartines en cavale** | [tartines-en-cavale.png](tartines-en-cavale.png) | Ne débarrasse surtout pas. | `TrackTartinesEnCavale` |
| **Dodo Rodéo** | [dodo-rodeo.png](dodo-rodeo.png) | Les licornes n’ont pas le permis. | `TrackDodoRodeo` |
| **Boucan au garage** | [boucan-au-garage.png](boucan-au-garage.png) | Papa avait pourtant tout rangé. | `TrackBoucanAuGarage` |

Les PNG opaques mesurent **1586 × 992 pixels** pour la cuisine et le garage, **1585 × 992 pixels** pour la chambre. Leurs copies Xcode sont identiques aux sources, sans recadrage, redimensionnement ni retouche manuelle. Les [prompts complets](prompts.json), [empreintes et références](generation-manifest.json) sont conservés. Huit appels intégrés ont produit trois premières éditions et cinq corrections ciblées des axes et badges ; les brouillons sont conservés dans le [dossier de génération](../../../docs/qa/checkpoints/artwork/README.md).

La cuisine garde sa table de 240 × 110 cm, ses six chaises adultes, son frigo à côté des meubles de cuisine, ses deux assiettes et les deux franchissements de la fente. La chambre conserve le lit complet de 90 × 200 cm, la course au pied du lit, les deux rampes, l’armoire, le tapis et le tunnel de la maison de poupées. Le garage conserve l’établi de 220 cm, le vélo adulte, le pneu, l’huile et la passerelle sur la rallonge. Les voitures restent minuscules dans chaque illustration.

Chaque image montre les quatre repères : porte **1 jaune**, **2 cyan**, **3 rose**, puis **FIN jaune**. Les arches sont des accessoires miniatures posés sur la table, le sol ou le matelas. Les portes ne transforment pas les pointillés en route obligatoire : les trajectoires restent libres entre les franchissements.

L’inspection compare les principaux repères, les quatre badges et les rapports d’échelle. La finition est plus riche que celle des maillages en course : façades moulurées, tissus plus détaillés, reflets et lumière travaillés. Les règles de cuisine restent réinterprétées en planchettes jointes. Les positions précises des pieds d’arche, angles, largeurs et bandes au sol gardent une approximation artistique ; ces images de sélection ne sont pas des plans de collision. Les maillages natifs reprennent exactement les plans de franchissement Core et font référence en course.

`TrackSelectionArtwork.swift` affiche chaque image entière avec `scaledToFit`, en vignette et dans le grand aperçu actif. Les noms, descriptions et accroches restent du texte SwiftUI. `TrackPresentation.swift` associe les trois images à leurs circuits ; `BreakfastTrack.name` alimente aussi le HUD.

Le [dossier de génération](../../../docs/qa/checkpoints/artwork/README.md) distingue rendu natif et illustration. Le manifeste original de la capture est conservé : deux changements ultérieurs de logique de tours, sans changement visuel, sont [documentés séparément](References/post-capture-logic-changes.json). Les illustrations précédant les portes sont dans [Archive/2026-09-08-pre-checkpoints](Archive/2026-09-08-pre-checkpoints/README.md) ; les anciens visuels aux proportions de diorama restent également [archivés](Archive/2026-09-08-diorama/README.md).
