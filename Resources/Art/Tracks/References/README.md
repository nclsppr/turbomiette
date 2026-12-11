# Références natives avec portes de contrôle

Trois vues RealityRenderer de 1600 × 1000 pixels, produites le 8 septembre 2026 depuis les scènes de production après intégration des trois portes obligatoires et de la ligne d’arrivée, sans génération IA ni retouche.

| Vue | Repères physiques |
| --- | --- |
| [Cuisine](kitchen-native-reference.png) | Table 240 × 110 cm à 75 cm, six chaises adultes, cuisine équipée, frigo 186 cm, deux passages de règles de 30 cm. |
| [Chambre](bedroom-native-reference.png) | Lit 90 × 200 cm, matelas à 50 cm, deux rampes de 130 cm, armoire adulte et maison de poupées de 60 cm. |
| [Garage](garage-native-reference.png) | Établi 220 × 70 cm à 90 cm, vélo adulte à roues de 68 cm, pneu de 62 cm et passerelle basse sur une rallonge. |

Les voitures mesurent réellement 6,1 à 7,35 cm dans le repère physique partagé. Les arches mesurent 10 cm de haut et reprennent les largeurs réellement validées par le moteur. Les badges indiquent **1** en jaune, **2** en cyan, **3** en rose et **FIN** en jaune. Le badge 2 de la chambre se trouve du côté dégagé de la maison de poupées.

Le [manifeste de sources](source-manifest.json) relie les vues aux fichiers compilés. Les [mesures natives et sept cadrages par map](../../../../docs/qa/checkpoints/native/) conservent les dimensions des maillages, les réglages des caméras, les empreintes des PNG et les nombres de matériaux texturés : vue générale, départ, échelle des voitures, trois portes en caméra de course et passage sous un décor.

Reproduction à la racine du projet : `bash scripts/render-human-scale.sh docs/qa/checkpoints/native all`. Le runner construit les sources Core et artistiques, attend huit images GPU, exporte directement les pixels Metal et vérifie que les sources n'ont pas changé pendant le rendu. La vue d'ensemble reprend le cadrage de présentation ; les voitures y sont disposées à quatre endroits du parcours. Ce placement contrôlé ne représente pas une course enregistrée.

Les rendus précédant les portes restent dans [Archive/2026-09-08-pre-checkpoints](../Archive/2026-09-08-pre-checkpoints/References/README.md). Les anciens rendus aux proportions de diorama restent également [archivés](../Archive/2026-09-08-diorama/References/README.md). Ils ne décrivent plus les circuits actuels.
