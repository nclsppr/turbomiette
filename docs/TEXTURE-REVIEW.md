# Matières et textures — 6 octobre 2026

Une première sélection de textures photographiées est intégrée au rendu natif des trois circuits. Le gain recherché est une matière convaincante à hauteur des roues : grain continu sur la table, maille fine sur la couette, enduit sous la peinture du garage. La palette de jouets reste celle du jeu.

## Sélection et droits

| Ressource | Usage retenu | Pourquoi |
| --- | --- | --- |
| [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) | Plateau de cuisine et dessus de l’établi ; couleur, normale OpenGL et rugosité. | Un placage de meuble propre, sans les fissures et planches rustiques qui faisaient vieillir artificiellement la pièce. |
| [Cotton Jersey](https://polyhaven.com/a/cotton_jersey) | Fond, panneaux colorés et retombée de la couette ; couleur, normale et rugosité. | Une trame fine et neutre qui accepte la palette rose/cyan/violet sans imposer un motif imprimé supplémentaire. |
| [Plaster Grey 04](https://polyhaven.com/a/plaster_grey_04) | Murs et plafond du garage ; normale et rugosité sous la peinture claire existante. | Le relief et la réponse mate sont utiles ; la couleur photographiée était trop sombre et marbrée pour cette map. |

Ces ressources sont sous **CC0** : Poly Haven autorise l’usage commercial et la redistribution. La [licence officielle](https://polyhaven.com/license) et le [manifeste de provenance](TEXTURE-SOURCES.json) conservent sources, auteurs, dimensions, URL, tailles et empreintes. [ambientCG](https://docs.ambientcg.com/license/) constitue une autre bibliothèque CC0 utile pour une prochaine sélection ; aucune ressource ambientCG n’est intégrée dans ce lot.

Les **huit PNG actifs** sont les originaux du palier 1K, avec 16 bits par composante : 1024 × 1024 pour bois/enduit et 1024 × 1025 pour le coton. Ils représentent **34 417 261 octets, soit 32,82 Mio**, avant compilation du catalogue. Ils ne sont ni redimensionnés ni retouchés. La couleur d’enduit rejetée reste dans les téléchargements externes et n’est pas livrée dans l’application. Les sources sont embarquées : le jeu ne télécharge rien pendant une partie.

## Ce qui a changé

[SurfaceMaterials.swift](../Sources/TurboMiette/SurfaceMaterials.swift) charge les ressources depuis les data assets du catalogue Xcode. Couleur, normale et rugosité ont des sémantiques distinctes ; la rugosité du scan est utilisée avec un facteur de un. Ressources et matériaux sont partagés et mis en cache. Les mipmaps et l’anisotropie 4× limitent le scintillement des surfaces vues en biais. Un échec de chargement est journalisé et conserve une matière procédurale ; la qualification native exige, elle, le chargement des trois familles pour ne pas masquer une erreur de packaging.

[SurfaceTextureGeometry.swift](../Sources/TurboMiette/SurfaceTextureGeometry.swift) donne aux grandes surfaces planes des coordonnées UV métriques. Un motif couvre environ 1,83 m pour le bois, 26,38 cm pour le coton et 1,50 m pour l’enduit. Le bois garde son orientation sur la longueur de la table et la même phase entre les fragments, y compris de part et d’autre des vrais passages. Les anciennes bandes dessinées pour simuler le grain ont été retirées. Les boîtes concernées conservent leur encombrement ; leurs faces reçoivent un maillage plan avec normales et tangentes explicites. Les autres objets conservent leurs matières et géométries.

La première tentative d’enduit sur le sol du garage a été rejetée après comparaison : elle supprimait la personnalité du sol bleu satiné et surchargeait la pièce de taches. Le sol retrouve sa matière précédente ; seuls les murs et le plafond utilisent le relief photographié, sous leurs couleurs claires.

## Critique du résultat et prochaines priorités

| Priorité | Limite observée | Intervention utile |
| --- | --- | --- |
| P0 avant distribution | Les captures ne qualifient ni le chargement à froid ni la mémoire et la cadence sur iPhone/iPad. | Mesurer entrée de circuit, changements répétés et course prolongée sur appareil physique ; réduire ou compresser les cartes selon les résultats. |
| P1 artistique | La maille de la couette est plus crédible, mais ses panneaux restent trop plats et leurs jonctions évoquent des dalles. | Ajouter bombé, coutures, plis et raccords de géométrie ; conserver la largeur de course et les collisions Core. |
| P1 artistique | Certaines carrosseries produisent de grands reflets blancs ; vitrages et pneus restent simples. | Travailler courbure, verre, dessin du caoutchouc et lumière de présentation. Un scan de matière domestique sur une carrosserie propre ne corrigerait pas ces défauts. |
| P2 artistique | En vue pilote, de grandes surfaces et les angles de pièce restent très réguliers. | Choisir quelques détails proches du parcours : bords de meubles, joints, plinthes et microvariations contrôlées. Vérifier chaque ajout depuis le siège. |

Une résolution 4K généralisée ne résoudrait pas ces limites et augmenterait le coût mémoire. Pour une qualité de course comparable aux références arcade, le prochain gain vient surtout des silhouettes, des coutures, des contacts et de la lumière, avec des textures réservées aux surfaces où elles sont visibles.

## Preuves et reproduction

Les comparaisons utilisent la révision exacte précédant les textures, conservée hors dépôt, et le rendu natif final. Les mêmes scènes et poses sont capturées à **1600 × 1000**, en vue aérienne et pilote. Chaque lot contient **68 images**, ainsi que **80 images de mouvement** et un clip de quatre secondes. Le mode `captures-only` supprime les mesures de temps ; ces lots ne sont pas des benchmarks. Les sources, ressources et PNG sont associés à leurs SHA-256.

La [galerie avant/après](../turbomiette-artifacts/2026-10-06-material-pass/gallery.html) présente les différences et les défauts restant visibles. Les builds et le contrôle des huit ressources dans les catalogues compilés sont détaillés dans le [rapport de qualification](qa/material-pass/README.md).

```sh
./scripts/render-material-pass.sh before /chemin/vers/captures-avant captures-only
./scripts/render-material-pass.sh candidate /chemin/vers/captures-apres captures-only
```

Le premier script utilise le snapshot externe du 6 octobre ; `TM_MATERIAL_BASELINE_APP_ROOT` permet de préciser un autre snapshot antérieur au chargeur `SurfaceMaterials`, avec le même moteur Core. Ce runner de comparaison n’est pas prévu pour une référence possédant déjà des packs : il exporterait le dossier candidat sans l’associer au manifeste `before`. Pour ces références, utiliser les autres scripts de rendu adaptés, qui prennent les textures et la provenance dans leur propre snapshot. Dans le lot `before` qualifié ici, aucun chargeur de scans n’existe et aucune texture candidate n’est utilisée.
