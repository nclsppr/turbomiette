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

## Reproduire les prises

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
