# Les circuits illustrés de TurboMiette

Deux illustrations originales générées le 8 septembre 2026 avec l’outil intégré `image_gen`, à partir de **vrais rendus des scènes de production**. Les références natives sont conservées dans [References](References/README.md) ; le logo approuvé et l’illustration de La Bricabrac servent uniquement de références de finition, de lumière et de couleur.

| Circuit | Illustration | Accroche | Asset Xcode |
| --- | --- | --- | --- |
| **Tartines en cavale** | [tartines-en-cavale.png](tartines-en-cavale.png) | Ne débarrasse surtout pas. | `TrackTartinesEnCavale` |
| **Dodo Rodéo** | [dodo-rodeo.png](dodo-rodeo.png) | Les licornes n’ont pas le permis. | `TrackDodoRodeo` |

Les deux sources sont des **PNG RGB opaques de 1586 × 992 pixels**, soit un ratio proche de 16:10. Les copies dans les imagesets Xcode sont identiques, sans retouche ni recadrage. Les [prompts complets](prompts.json) précisent le rôle de chaque référence. Le [manifeste de génération](generation-manifest.json) conserve les fichiers de sortie, les dimensions, les empreintes des illustrations et celles de leurs références natives.

## Fidélité au jeu

**Tartines en cavale** conserve la table complète, l’assiette centrale, les deux tasses, le café renversé, la confiture reliée au pot, les sucres, le beurre, la tartine, les céréales et la cuillère. La règle franchit le trou du bord avant ; le départ est à gauche. Le frigo, le buffet et les cinq chaises gardent leurs positions. Le bois, la porcelaine, les reflets et les aliments reçoivent davantage de détail.

**Dodo Rodéo** conserve le lit surélevé à gauche, ses pieds, le coussin nuage et la licorne, les deux rampes distinctes, le tapis, le coffre, les livres, les cubes, la seconde licorne, les deux poupées et la maison à droite avec son passage central. La couette, les tissus et les jouets reçoivent davantage de relief et de texture. Quatre petites voitures restent distribuées dans chaque scène.

Les images ont été inspectées en entier : principaux repères présents, véhicules à l’échelle miniature, perspective cohérente et lieux reconnaissables. Elles restent des illustrations, avec des différences de finition et de proportions locales par rapport aux maillages du jeu. Les noms sont rendus en texte natif dans l’interface, pas dans les PNG.

## Intégration

`TrackSelectionArtwork.swift` affiche la carte entière avec `scaledToFit`, en vignette dans chaque bouton de circuit et en grand pour le choix actif. Chaque grande image possède un libellé accessible décrivant ses principaux repères. `BreakfastTrack.name` alimente les boutons, le titre, le HUD et les annonces : les noms restent identiques du menu à la course.

Le parcours et ses règles conservent leur rendu et leur fonctionnement RealityKit. Les vues natives en cuisine et dans la chambre qui ont guidé ces premières illustrations sont archivées avec leur script de capture. [Références du diorama](References/README.md)
