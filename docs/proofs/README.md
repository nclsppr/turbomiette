# Turbo Miette en course

Les comparaisons utilisent la géométrie, les matériaux et les caméras de la course Apple. Le pilote de démonstration conduit Lola avec la graine 42. Chaque prise native est rendue à 1600 × 1000 pixels par RealityKit sur Mac. Les images de la première passe sont réduites à 1000 × 625 pour leur diffusion.

| Circuit et cadrage | Référence | Nouvelle version |
| --- | --- | --- |
| Départ en cuisine, vue aérienne | [Avant](before/kitchen-overhead-start.webp) | [Après](after/kitchen-overhead-start.webp) |
| Traversée de la table, vue pilote | [Avant](before/kitchen-cockpit-passage.webp) | [Après](after/kitchen-cockpit-passage.webp) |
| Départ sur le lit, vue aérienne | [Avant](before/bedroom-overhead-start.webp) | [Après](after/bedroom-overhead-start.webp) |
| Descente vers la maison de poupées, vue pilote | [Avant](before/bedroom-cockpit-ramp.webp) | [Après](after/bedroom-cockpit-ramp.webp) |
| Passage sous l’établi, vue aérienne | [Avant](before/garage-overhead-passage.webp) | [Après](after/garage-overhead-passage.webp) |
| Passage sous l’établi, vue pilote | [Avant](before/garage-cockpit-passage.webp) | [Après](after/garage-cockpit-passage.webp) |
| Lola et La Popcornette | [Avant](before/car-lola-front-three-quarter.webp) | [Après](after/car-lola-front-three-quarter.webp) |
| Malia, Pampy et La Bricabrac | [Avant](before/car-malia-front-three-quarter.webp) | [Après](after/car-malia-front-three-quarter.webp) |
| Les huit équipages | [Avant](before/eight-drivers.webp) | [Après](after/eight-drivers.webp) |

## En mouvement

Les deux clips suivent quatre secondes de conduite en vue pilote, de l’approche du passage en cuisine jusqu’à la première porte. Le moteur avance à 120 Hz et le conducteur prend ses décisions à 60 Hz. Une image sur trois est rendue pour la vidéo, soit 80 images à 20 Hz. Les positions et les portes franchies sont comparées à chaque image. [Clip de référence](before/driving.mp4) · [Nouveau clip](after/driving.mp4) · [Mesures et empreintes des images source](visual-comparison.json)

## Le matelassage de Dodo Rodéo

| Cadrage au départ | Couette précédente | Couette rembourrée |
| --- | --- | --- |
| Vue aérienne de course | [Avant](quilt/overhead-before.webp) | [Après](quilt/overhead-after.webp) |
| Vue pilote de Lola | [Avant](quilt/cockpit-before.webp) | [Après](quilt/cockpit-after.webp) |
| Détail depuis le pied du lit | [Avant](quilt/hem-before.webp) | [Après](quilt/hem-after.webp) |

Les 40 panneaux se resserrent au passage de la couture et se replient au pied du lit. Les creux descendent de 16 mm sous le plan de roulement et le sommet du rembourrage le dépasse de moins de 3 mm. Le ruban suit les triangles du tissu jusque dans chaque creux. Les deux séries utilisent le même moteur de course, la même position de Lola et les mêmes caméras. [Cadrages, état de la course et empreintes des fichiers](quilt/captures.json)

```sh
export TM_REFERENCE_COMMIT=ac061d1
./scripts/render-art-pass.sh reference .build/quilt-before quilt-proof
./scripts/render-art-pass.sh candidate .build/quilt-after quilt-proof
python3 scripts/publish-art-proofs.py .build/quilt-before .build/quilt-after docs/proofs/quilt --quilt-reference "$TM_REFERENCE_COMMIT"
```

## Export des décors web

Les trois fichiers GLB des pistes représentent 2,39 Mio. Les peintures, normales et rugosités utilisent des textures partagées chargées par circuit. Le bois de la cuisine, la maille du lit et les paillettes de la résine bleue gardent leurs propres textures. Les 720 points de surpiqûre en relief de la couette utilisent un seul maillage. Les voitures conservent leurs quatre pivots de roues, ainsi que les feux et les points d’articulation nécessaires au mouvement.

| Pièce | Maillages placés dans la scène native exportée¹ | Maillages à soumettre après regroupement | Taille du GLB |
| --- | ---: | ---: | ---: |
| Cuisine | 915 | 304 | 1 610 424 octets |
| Chambre | 815 | 329 | 494 040 octets |
| Garage | 676 | 247 | 397 480 octets |

La géométrie du lit ajoute 60 828 octets au GLB de la chambre. Sa nouvelle carte de teinture pèse 42 549 octets et remplace une carte de 299 538 octets. Ensemble, ces deux ressources occupent 196 161 octets de moins qu’avant.

¹ Décompte dans le GLB avant et après regroupement des instances d’un même maillage, sur la pièce entière. L’enceinte de la vue pilote peut être masquée et le navigateur élimine les zones hors du champ. L’éclairage et les ombres peuvent ajouter des passes. La cadence sur une machine se mesure pendant une course.

## Reproduire les prises

Sur un Mac compatible avec le projet, installer Xcode, ffmpeg et Pillow. Les deux commandes de rendu s’exécutent successivement. La référence par défaut est la première révision publique du jeu, `a155597`. Le pilote, les cadrages, les scènes, les contrôles d’arrivée et le script de capture sont communs aux deux exécutions.

```sh
./scripts/render-art-pass.sh reference .build/proofs-reference driving-proof
./scripts/render-art-pass.sh candidate .build/proofs-candidate driving-proof
python3 scripts/publish-art-proofs.py .build/proofs-reference .build/proofs-candidate docs/proofs
```

Le rendu hors écran qualifie les images, les positions et la continuité du clip. Les essais de présentation et de mémoire dans l’application et les navigateurs disposent de leur propre protocole. [Qualification Apple et web](../APPLE-WEB.md)
