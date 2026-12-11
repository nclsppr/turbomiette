# Portraits des pilotes

Huit portraits originaux créés le 8 septembre 2026 avec l’outil intégré `image_gen` de Codex. Les six premiers prennent la direction artistique de `Resources/AppIcon-master.png` comme référence de matière et d’éclairage : matières glossy de jouet, lumière studio, couleurs acidulées et fond cobalt. Lola reprend le casque étoilé du nouveau logo approuvé `Resources/Art/Title/turbo-miette-title-approved.png`, avec Gigi comme référence de cadrage et de famille. Malia Doux et Pampy prennent la photo fournie comme inspiration visuelle, et Gigi comme référence de cadrage. Les personnages ont été générés séparément.

Les prompts des six premiers portraits sont conservés dans [prompts.json](prompts.json). [generation-manifest.json](generation-manifest.json) conserve les chemins des sorties originales, les chemins des imagesets et les empreintes SHA-256 de ce lot. La provenance de Lola est détaillée dans [LOLA.md](LOLA.md), avec son [prompt](driver-lola-prompt.json) et son [manifeste](lola-generation-manifest.json) propres.

| Pilote | Source PNG | Nom de l’imageset |
| --- | --- | --- |
| Rita Piment | `driver-rita.png` | `DriverRita` |
| Bob Myrtille | `driver-bob.png` | `DriverBob` |
| Papi Biscotte | `driver-papi.png` | `DriverPapi` |
| Gigi Boulon | `driver-gigi.png` | `DriverGigi` |
| Prune Panique | `driver-prune.png` | `DriverPrune` |
| Baron Beurre | `driver-baron.png` | `DriverBaron` |
| Lola Pop | `driver-lola.png` | `DriverLola` |
| Malia Doux et Pampy | `driver-malia.png` | `DriverMalia` |

Les fichiers ont tous une définition de **1254 × 1254 pixels**, au format PNG RGB, sans couche alpha. Chaque imageset contient une copie identique de sa source, sans recadrage ni transformation. Les bustes sortent volontairement au bas du cadre ; les casques, couronne, moustaches et crête restent dans l’image. Pour les portraits du garage, conserver le cadrage carré entier afin de garder les accessoires reconnaissables.

Contrôle visuel individuel effectué sur les huit sorties : visages et yeux dégagés, anatomie cohérente, caractères distincts, surfaces nettes, aucun texte de nom ni élément d’interface ajouté. Rita a son casque-piment et son sourire de défi ; Bob ses lunettes relevées et son air détendu ; Papi sa grande moustache blanche ; Gigi sa clé et ses lunettes rondes ; Prune sa crête et son rire ; Baron sa petite couronne et sa moue suffisante ; Lola son casque jaune, rose et cyan à grande étoile rose et son expression enthousiaste ; Malia ses grandes lunettes translucides, son carré blond et son fidèle Golden Retriever orange.

Le fond demandé est `#1028A8`. Les sorties ont un fond cobalt visuellement uni avec de légères variations de couleur et de texture issues du rendu génératif ; ce ne sont pas des aplats garantis au pixel près. Aucune transparence, aucun détourage et aucun remplacement déterministe de fond n’ont été appliqués.

L’intégration SwiftUI et les vérifications de cadrage sont consignées dans [QA.md](../../../docs/QA.md). Aucun code Swift, build Xcode ou simulateur n’a été utilisé pour produire ces portraits.

Le duo Malia/Pampy dispose de sa [fiche de création](MALIA.md), de son [prompt](driver-malia-prompt.json) et de son [manifeste](malia-generation-manifest.json).
