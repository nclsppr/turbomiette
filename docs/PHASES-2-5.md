# Grand Prix des Miettes · bilan du 11 décembre 2026

Le point de départ est la [phase 1](PHASE-1.md), intégrée à `main` par la [PR 6](https://github.com/nclsppr/turbomiette/pull/6). Son [déploiement web](https://github.com/nclsppr/turbomiette/actions/runs/48892449318) a réussi. Le reste de cette page décrit le nouveau candidat. Les mesures locales portent sur Swift 6.4.3 sous Linux et Chromium avec WebGL 2 logiciel.

## Phase 2 · Contrôles et fiabilité

- Les deux joueurs gardent leurs propres entrées, même avec deux manettes du même modèle. La perte d'une commande active suspend la course. Le joueur doit confirmer la reprise. La [procédure Apple TV](APPLE-TV.md) couvre aussi la Siri Remote, les réglages du stick et les combinaisons de touches.
- La suite de régression couvre la caméra indisponible, la perte de manette, la mise en arrière-plan pendant un chargement et les arrivées à faible fréquence. Les 960 grilles de l'audit donnent les mêmes classements à 60 et à 4 Hz, du passage de la ligne au podium.
- Le serveur sépare les records du garage en V2 et en V3. Les cinq autres circuits gardent leurs règles V2. Dans deux navigateurs isolés, D1 conserve le meilleur temps et la position réelle au Top 10. Les essais incluent l'expiration après sept jours, le renvoi d'un ticket et le redémarrage hors ligne.

## Phase 3 · Jeu à deux et apprentissage

Le duel web fonctionne sur clavier, en tactile, à deux manettes ou en configuration mixte. Les deux voitures restent dans une vue commune. Le départ exige 560 × 320 pixels CSS en duel. Si la surface devient trop petite, la course se met en pause. Un seul circuit peut être choisi librement pour le championnat. Pour une soirée à trois manches, choisir la Coupe de la maison ou la Coupe en promenade. Les points et les trophées de chaque joueur sont séparés, même avec deux voitures identiques.

Dans le Grand Prix, Lola donne un conseil en fonction du passage. Les rivaux de la campagne adaptent leur prise de risque. Pour qualifier l’apprentissage, faire jouer dix personnes découvrant le jeu, sans donner de conseil oral. Compter les premiers tours terminés sans aide, demander comment reprendre le turbo et faire identifier deux conduites rivales à l’aveugle. L’objectif initial est de huit premiers tours réussis. Cette séance reste à organiser.

## Phase 4 · Progression, son et réalisation

Les six chapitres et leurs 18 conditions sont définis dans [GrandPrix.swift](../Sources/TurboMietteCore/GrandPrix.swift). Le même moteur produit les résultats sur Apple et dans le navigateur. Les profils J1 et J2 conservent leurs titres et leurs coupes dans le stockage local. Les clients ne synchronisent pas ces profils. Effacer les données du site ou de l’application peut effacer les deux copies. Les coupes se reprennent à la grille suivante. Le [contrôle de la sauvegarde](../Sources/TurboMietteCore/CupResume.swift) recalcule les points des manches et refuse un score incohérent.

- Les [480 courses contrôlées](BALANCE.md) ont motivé le départ côte à côte en duel. Les caractéristiques individuelles des pilotes restent à évaluer avec des joueurs avant toute retouche.
- Les joueurs disposent de repères J1/J2, de volumes indépendants pour musique et effets, du mode nuit, de la réduction des animations et de vibrations facultatives selon le matériel. L’arrivée se revoit à partir de positions mémorisées, sans recalcul du résultat.
- Sur le web, le podium peut préparer le prochain fichier de circuit lorsque la connexion le permet. Les essais vérifient 12 poses de caméra à qualité réduite, les deux voies du mix, les vibrations simulées et les 12 arrangements musicaux. Une capture ou une simulation ne mesure pas le confort sur téléviseur.
- Sur Apple, les relevés d’endurance incluent le 99e percentile des intervalles de mise à jour de la scène. Mesurer aussi la présentation effective des images avec le compteur Metal.

## Phase 5 · Qualification et boutiques

La suite locale compte 124 tests Swift et une vérification de persistance sur préférences isolées. Les trajets Swift natifs et WebAssembly concordent sur les six pistes. La vérification D1 rejoue 64 lectures locales par lots de huit, exporte le SQL dans un répertoire temporaire, restaure une seconde base et compare chaque ligne des records et des tickets. Le test de retour arrière simule un échec pendant la promotion et un changement concurrent. Aucun test de charge ni exercice de restauration n’a été exécuté sur la production.

Le précédent [simulateur Apple TV](https://github.com/nclsppr/turbomiette/actions/runs/48888971184/job/150350203763) n'a pas atteint la course dans le délai. Sur [iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/48888971184/job/150350203952), la Coupe en promenade s'est arrêtée dans Metal. Cette révision réduit les surfaces de rendu et les calculs des matériaux opaques en simulation. Les deux scénarios doivent repasser dans Xcode. Le rendu sur matériel garde sa résolution. Les contrôles de syntaxe Swift et les sept tests sur archives fictives laissent la compilation Apple et la signature à confirmer.

Avant la diffusion, suivre [TestFlight](TESTFLIGHT.md) et les [fiches des boutiques](APP-STORE.md). Confirmer l’équipe, les profils et le numéro libre de build, puis vérifier les trois archives et distribuer la bêta privée. Vérifier les 13 visuels tvOS, les droits sur les modèles, les captures finales, la fiche de confidentialité et l’aide. La saisie dans App Store Connect reste à effectuer.

| Matériel à qualifier | Parcours et mesures attendus |
| --- | --- |
| Apple TV 4K, Siri Remote, DualSense et DualShock 4 | Focus à trois mètres, choix des profils, six circuits, deux coupes, veille et reconnexion. Sur 50 entrées par périphérique, viser moins de 80 ms en médiane et 120 ms au 95e percentile. |
| iPhone, iPad, Mac | Contrôles tactiles simultanés, fenêtres, veille, reprise, audio, VoiceOver, grande taille de texte, contraste, mouvement réduit et jeu sans son. |
| Web sur Windows, Android, iOS et macOS | Essayer Edge, Chrome, Firefox et Safari selon l’appareil, WebGL 2 et WebGPU. Vérifier orientation, clavier, contrôleurs, mémoire et rechargement. |
| Endurance et livraison | Mesurer 30 minutes par profil, mémoire et chauffe comprises. Viser 60 i/s et p95 ≤ 18 ms, ou 30 i/s et p95 ≤ 35 ms en qualité allégée. Rejouer les incidents, contrôler la révision publiée, restaurer en préproduction, traiter tout incident bloquant avant la sortie. |

## Temps de chargement observés

Une ouverture à froid et une revanche par circuit sur Chromium, en WebGL 2 logiciel à 960 × 620, avec un débit simulé de 25 Mbit/s et 50 ms de latence. La mesure part du clic sur le bouton de départ dans le garage déjà chargé et s’arrête après les premières images du décompte. Le son est désactivé. Les six mesures ne suffisent pas à certifier les seuils p95 de 8 s à froid et 2 s à chaud.

| Circuit | Premier départ | Revanche |
| --- | ---: | ---: |
| Cuisine | 2,111 s | 1,987 s |
| Chambre | 1,607 s | 1,788 s |
| Garage | 1,698 s | 1,217 s |
| Square | 1,455 s | 0,999 s |
| Forêt | 1,455 s | 0,776 s |
| Jardin de Noël | 1,588 s | 0,783 s |

## Reproduire les essais

Exécuter la [préparation de la phase 1](PHASE-1.md#reproduire-sur-un-poste-de-développement), puis les commandes suivantes à la racine du dépôt. Les parcours Chromium utilisent le serveur de fichiers local sur le port 8080. En environnement sans GPU, définir `BROWSER_QA_SOFTWARE=1`. Une passe de mesure crée un relevé exploratoire par circuit. Répéter au minimum vingt fois sur les appareils cibles pour évaluer la distribution des délais.

```sh
node web/scripts/test-duel.mjs
node web/scripts/test-progression.mjs
scripts/measure-balance.swift /tmp/gp-balance.csv
python3 scripts/apple-release.py check
python3 scripts/test-apple-release.py
npm --prefix web run test:audio
node web/scripts/qualify-race-effects.mjs .build/poses
node web/scripts/qualify-grand-prix.mjs 'http://127.0.0.1:8080/?renderer=webgl2' .build/parcours
node web/scripts/qualify-duel.mjs 'http://127.0.0.1:8080/?renderer=webgl2' .build/parcours
node web/scripts/measure-grid.mjs 'http://127.0.0.1:8080/?renderer=webgl2&quality=low' .build/grilles.json 20
```

## Après la 1.0

Le prototype web de défi hebdomadaire impose un pilote et un circuit. Un lien volontaire contient les règles, le circuit, le pilote, la difficulté et le temps dans le fragment après le signe #. Il ne contient ni ticket, ni identifiant personnel, ni trajectoire. Le destinataire peut comparer son temps sans publier. Ces liens sont modifiables et ne donnent aucun droit au classement. Le partage de fantômes nécessitera un accord explicite, des limites de taille, une durée de conservation et une option de suppression.

La première distribution Android et Windows passe par le navigateur. Avant un portage natif, mesurer l’intérêt du jeu hors ligne, l’accès aux boutiques, la compatibilité des commandes, le coût des mises à jour et les performances sur appareils d’entrée de gamme. Pour PlayStation, Xbox et Switch, ouvrir séparément les dossiers d’accès constructeur, de kits, de moteur et de certification. Une manette PlayStation sur tvOS ne constitue pas un portage console. Le multijoueur temps réel nécessiterait un budget de serveurs, de synchronisation, de modération et de support.
