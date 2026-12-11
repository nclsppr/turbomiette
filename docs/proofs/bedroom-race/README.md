# Papi devant Lola sur le lit

En Coupe de la maison, graine 3, Lola rejoint la chambre après la cuisine avec Papi, Malia et Prune. Sur la partie plate, Lola freine de 21,0 à 25,7 s pour laisser passer Papi. Depuis son cockpit, la camionnette orange franchit la ligne du premier tour à 26,467 s. Lola la suit à 26,683 s. Papi reste devant elle sur les 28 états consécutifs enregistrés au voisinage de la ligne, à 60 mesures par seconde. Les deux véhicules sont à la même hauteur et leur distance minimale entre centres est de 0,763 unité de scène.

| Avant le passage de Papi | Après le passage de Lola |
| --- | --- |
| [![Papi devant Lola à l’approche du portique](line-before.webp)](line-before.webp) | [![Papi toujours devant Lola après le portique](line-after.webp)](line-after.webp) |

La comparaison avec deux images de contrôle où seule la camionnette est masquée mesure sa présence effective dans le rendu. Le passage de Papi modifie 72 176 pixels sur la première image et 42 088 sur la seconde, y compris les ombres qu’il projette.

La même Coupe avec le pilote de démonstration aux commandes du début à la fin donne une arrivée aux quatre voitures. Papi termine en 74,542 s. Sur 8 946 positions relevées à 120 Hz, son plus grand déplacement entre deux pas de physique est de 5,772 unités du moteur (0,058 unité de scène).

## Une sortie réelle par le bord du lit

En contre-la-montre, difficulté « Café serré », Lola braque pendant 0,1 s au départ puis roule droit. Elle sort du lit à 1,70 s. Le cercle jaune signale la chute puis la zone où les roues vont se poser. À 3,57 s, Lola a retrouvé sa taille de course et le cercle s’est éteint. [Voir la chute et la reprise à vitesse réelle (MP4)](bed-recovery.mp4)

| Chute au bord du lit | Retour sur la piste | Reprise |
| --- | --- | --- |
| [![Lola bascule au bord du lit](bed-fall.webp)](bed-fall.webp) | [![Lola au-dessus de son point de retour](bed-return.webp)](bed-return.webp) | [![Lola roule à nouveau](bed-resumed.webp)](bed-resumed.webp) |

Les images utilisent les maillages, caméras, éclairages et animations du jeu web. Les positions et les changements de tour proviennent du moteur Swift compilé en WebAssembly. Le [rapport brut](bedroom-visibility.json) contient les entrées, les chronos, les états enregistrés aux prises, ainsi que les empreintes du moteur et du GLB de la chambre.

## Duel local Apple sur le lit

Lola et Papi prennent le départ sur Dodo Rodéo avec la caméra aérienne partagée. Papi roule droit et tombe au bord du lit à 1,767 s. Lola avance de 418,51 unités de course pendant que Papi récupère. Il retrouve la piste à 2,967 s. À 3,633 s, sa camionnette roule à sa taille normale et le cercle a disparu.

| Au bord du lit · 1,967 s | Remise en piste · 3,083 s | Reprise · 3,633 s |
| --- | --- | --- |
| [![Papi tombe, Lola continue sur la rampe](apple-duel-fall.webp)](apple-duel-fall.webp) | [![Le cercle de retour se dessine autour de la camionnette](apple-duel-return.webp)](apple-duel-return.webp) | [![Les deux voitures poursuivent le duel](apple-duel-resumed.webp)](apple-duel-resumed.webp) |

Ces images proviennent de RealityKit sur Mac M1 Pro, avec la géométrie, l’éclairage, la caméra et les entrées du jeu natif. À chaque prise, un second rendu masque successivement chaque véhicule, puis le cercle lorsqu’il est présent. La comparaison vérifie que chaque élément contribue réellement à l’image au voisinage de sa position. Le [relevé du duel](apple-duel-recovery.json) précise les horodatages, les commandes, les positions et les pixels mesurés. Cet essai utilise le rendu hors écran et ne mesure aucune cadence sur iPad.

Sur un Mac avec Xcode et Pillow pour Python, reproduire le duel et ses images de contrôle depuis la racine du dépôt.

```sh
bash scripts/render-art-pass.sh candidate "$PWD/.build/duel-recovery" duel-recovery-proof
```

## Réduction des animations dans le navigateur

Sur le site public, Chrome 158 a piloté Lola au clavier dans la chambre, avec la préférence « Réduire les animations » activée avant de charger le garage. Lola quitte le lit à 1,692 s. Sur les 214 images de simulation observées, la taille du bolide reste à 100 %, son roulis et son soulèvement de reprise à zéro. Le cercle reste fixe au bord sur 29 images, puis à l’emplacement de retour sur 39 images. Les textes « Chute ! » et « Retour en piste » figurent à l’écran et dans l’arbre d’accessibilité de Chrome. Le clavier permet aussi de mettre la course en pause et de repartir.

[Chute au bord du lit](web-reduced-fall.webp) · [Retour sur la couette](web-reduced-return.webp) · [Mesures du site public et version testée](web-reduced-motion.json)

Après `npm ci --prefix web`, reproduire avec Chrome installé sur la machine.

```sh
node scripts/qualify-web-reduced-motion.mjs 'https://nclsppr.github.io/turbomiette/?quality=low' .build/web-reduced-motion
```

## Reproduire les prises web

Depuis la racine du dépôt, avec Chrome, ffmpeg et le SDK WebAssembly du projet installés, lancer le serveur dans un terminal.

```sh
npm ci --prefix web
npm --prefix web run build:wasm
npm --prefix web run dev -- --port 4217 --strictPort
```

Dans un second terminal, lancer le rejeu. Il s'arrête si Papi sort du champ pendant le passage comparé ou si la chute et le retour attendus ne se produisent pas.

```sh
node web/scripts/qualify-bedroom-visibility.mjs http://127.0.0.1:4217/ .build/bedroom-race
```
