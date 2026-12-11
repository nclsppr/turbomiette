# Références natives à échelle humaine

Trois vues RealityRenderer de 1600 × 1000 pixels, produites le 8 septembre 2026 depuis les scènes de production, sans génération IA ni retouche.

| Vue | Repères physiques |
| --- | --- |
| [Cuisine](kitchen-native-reference.png) | Table 240 × 110 cm à 75 cm, six chaises adultes, cuisine équipée, frigo 186 cm, deux passages de règles de 30 cm. |
| [Chambre](bedroom-native-reference.png) | Lit 90 × 200 cm, matelas à 50 cm, deux rampes de 130 cm, armoire adulte et maison de poupées de 60 cm. |
| [Garage](garage-native-reference.png) | Établi 220 × 70 cm à 90 cm, vélo adulte à roues de 68 cm, pneu de 62 cm et passerelle basse sur une rallonge. |

Les voitures mesurent réellement 6,1 à 7,35 cm dans le repère physique partagé. Le [manifeste de sources](source-manifest.json) relie les vues aux fichiers compilés. Les [mesures natives et quatre cadrages par map](../../../../docs/qa/human-scale/native/) conservent les dimensions des maillages, les réglages des caméras, les empreintes des PNG et les nombres de matériaux texturés.

Reproduction à la racine du projet : `bash scripts/render-human-scale.sh`. Le runner construit les sources Core et artistiques, attend huit images GPU, exporte directement les pixels Metal et vérifie que les sources n'ont pas changé pendant le rendu. La vue d'ensemble reprend le cadrage de présentation ; les voitures y sont disposées à quatre endroits du parcours. Ce placement contrôlé ne représente pas une course enregistrée.

Les anciens rendus aux proportions de diorama restent dans [Archive](../Archive/2026-09-08-diorama/References/README.md). Ils ne décrivent plus les circuits actuels.
