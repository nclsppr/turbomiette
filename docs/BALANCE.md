# Équilibrage des départs

Sur 96 séries à grille constante, **le rang du pilote testé change dans 46 séries** quand on fait tourner la grille. Dans 37 séries, le pilote gagne au moins une fois et perd au moins une fois. Le départ en première ligne donne 157 victoires sur 192 courses (81,8 %), contre 112 sur 192 en seconde ligne (58,3 %).

| Place de J1 | Victoires sur 96 | Temps moyen | Positions gagnées en piste¹ | Positions perdues¹ | Rivaux hors délai |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 79 | 59,651 s | 47 | 49 | 8 |
| 2 | 78 | 59,618 s | 42 | 41 | 8 |
| 3 | 55 | 60,372 s | 147 | 28 | 4 |
| 4 | 57 | 60,464 s | 169 | 40 | 3 |

L’écart entre le meilleur et le moins bon temps sur les quatre départs atteint **0,727 s en médiane**. Le maximum de 4,734 s revient à Papi Biscotte dans Dodo Rodéo en Café serré. Les 480 courses ont abouti avant la limite de la sonde. J1 ne chute jamais dans cet échantillon. 23 adversaires dépassent le délai de cinq secondes après l’arrivée de J1.

| Groupe | Pilote | Chrono moyen sans rival² | Victoires sur 48 en peloton |
| --- | --- | ---: | ---: |
| A | Rita Piment | 57,243 s | 45 |
| A | Bob Myrtille | 61,748 s | 34 |
| A | Papi Biscotte | 64,144 s | 21 |
| A | Gigi Boulon | 60,099 s | 41 |
| B | Prune Panique | 56,057 s | 46 |
| B | Baron Beurre | 62,296 s | 25 |
| B | Lola Pop | 59,056 s | 43 |
| B | Malia Doux | 62,804 s | 14 |

Cet avantage de la première ligne a motivé une règle spécifique au duel local. J1 et J2 partent côte à côte, avec rotation des couloirs et des rangées entre les manches. La sonde conserve un seul joueur face à trois rivaux pour comparer les quatre places.

## Reproduire la mesure

Avec Swift dans le PATH, depuis la racine du dépôt, exécuter `scripts/measure-balance.swift /tmp/gp-balance.csv`. Le script compile temporairement une sonde optimisée avec `BALANCE_BENCHMARK`. Les binaires distribués excluent cette option. Aucune publication en ligne.

Chaque combinaison de 8 pilotes, 6 circuits et 2 difficultés donne un contre-la-montre puis 4 premières manches de championnat. Le pilote de démonstration conduit J1 à 60 Hz. La physique tourne à 120 Hz, avec la graine 42 et une limite de 240 s incluant le départ et le podium. La colonne `grid` donne les pilotes par place de départ. Le champ `slot` vaut 0 en solo, puis 1 à 4. Dans chaque série, seules les places tournent. Les trois adversaires, les décalages de trajectoire et l’ordre de calcul restent fixes.

¹ Les dépassements sont estimés par l’inversion de la progression relative au-delà de 20 unités de part et d’autre, après la première seconde et hors chutes ou arrivées. Une trajectoire coupant un virage peut influencer cette estimation.

² Moyenne des douze chronos en millisecondes arrondies, convertie en secondes. Les deux groupes affrontent des adversaires différents. Les statistiques concernent le championnat classique et le contre-la-montre avec conduite simulée. La campagne utilise ses propres styles de rivaux. Avant de modifier la vitesse ou l’adhérence, répéter sur plusieurs graines, croiser les groupes et comparer avec des duels humains.
