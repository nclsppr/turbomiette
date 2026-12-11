# Portraits des bolides

Huit illustrations de concept générées avec l’outil intégré `image_gen` le 8 septembre 2026. Les six premières prennent `Resources/AppIcon-master.png` comme référence de matières et d’échelle miniature. La Popcornette de Lola reprend le roadster cyan, rose et jaune du nouveau logo approuvé `Resources/Art/Title/turbo-miette-title-approved.png` ; Rita et Baron servent de références de cadrage et de matière. L’icône originale n’a pas été modifiée.

Chaque PNG mesure **1448 × 1086 px (4:3)** et montre un véhicule entier, en trois-quarts avant, sur fond cobalt. Les images sont prévues pour le garage et la présentation du casting. Ce sont des illustrations ; elles ne constituent pas des captures du moteur de jeu ni la preuve d’un modèle 3D jouable.

| Pilote | PNG source | Imageset Xcode | Description |
| --- | --- | --- | --- |
| Rita Piment | `rita-vehicle.png` | `VehicleRita` | Hotrod rouge piment, gros moteur chromé et échappements latéraux. |
| Bob Myrtille | `bob-vehicle.png` | `VehicleBob` | Micro-hatch cyan arrondie, cabine bulle et large pare-brise noir. |
| Papi Biscotte | `papi-vehicle.png` | `VehiclePapi` | Van vintage tangerine, toit haut crème et pare-chocs chromé. |
| Gigi Boulon | `gigi-vehicle.png` | `VehicleGigi` | Buggy lime ouvert, grosses roues crantées et suspensions visibles. |
| Prune Panique | `prune-vehicle.png` | `VehiclePrune` | Coupé magenta en coin, nez bas et aileron démesuré. |
| Baron Beurre | `baron-vehicle.png` | `VehicleBaron` | Coupé jaune dodu, ailes bombées et roues surdimensionnées. |
| Lola Pop | `lola-vehicle.png` | `VehicleLola` | Roadster ouvert cyan, bandes rose et jaune, arceau jaune et mégaphone arrière. |
| Malia Doux et Pampy | `malia-vehicle.png` | `VehicleMalia` | La Bricabrac, buggy ouvert en briques emboîtables violet iris, menthe et abricot, avec ses deux occupants. |

Les prompts des six premières vues se trouvent dans `prompts.json`. Deux retouches ciblées ont retiré des pseudo-badges du capot de Gigi et du nez de Baron ; leurs instructions sont conservées dans `corrections.json`. Le format PNG, le ratio 4:3, les dimensions, la concordance des fichiers d’imagesets et les sommes SHA-256 de ce lot sont consignés dans `manifest.json`. La provenance de Lola est détaillée dans [LOLA.md](LOLA.md), avec son [prompt](lola-vehicle-prompt.json) et son [manifeste](lola-generation-manifest.json) propres. Chacune des huit vues a été inspectée visuellement en entier.

Les copies des imagesets sont identiques aux sources. Aucun recadrage, dessin de remplacement ou retouche algorithmique n’a été appliqué. Les vérifications de leur rendu dans l’interface sont consignées dans [QA.md](../../../docs/QA.md).

La Bricabrac dispose de sa [fiche de création](MALIA.md), de son [prompt](malia-vehicle-prompt.json) et de son [manifeste](malia-generation-manifest.json).
