# Phase 1 · Fiabilité et Apple TV

Base de l’audit du 11 décembre 2026, `3827205`. Les corrections ont été intégrées par la PR 6. Voir le [bilan des phases suivantes](PHASES-2-5.md). Le jalon reste ouvert jusqu’au passage sur boîtier physique.

| Lot du plan | Comportement attendu | Vérification |
| --- | --- | --- |
| 01 · Arrivée | Le HUD conserve la place et le temps du joueur pendant l’attente des adversaires. | `qualify-finishes.mjs` compare 960 configurations à 60 et 4 relevés/s. `qualify-resilience.mjs` vérifie le texte au troisième tour et au podium, graine 42. |
| 02 · Caméra | Une panne du cockpit préserve la vue aérienne. Réessayer reste possible. Une réponse d’une ancienne course est ignorée. | Retarder une requête GLB, simuler une 404, réessayer puis reproduire en quittant la course. |
| 03 · Fantômes | Le moteur Swift détermine si la trace précédente peut bloquer l’écriture. IndexedDB arbitre dans une transaction. | Trace à horodatage dupliqué, temps égal, quota saturé, deux onglets, redémarrage et relecture. |
| 04 et 09 · Photo-finish | Le passage le plus précoce dans un même pas gagne. En cas d’égalité exacte, l’identifiant stable départage les pilotes. Le chrono solo conserve ses pas complets. | `PhotoFinishTests` vérifie le changement de voie, l’ordre inversé et les égalités. |
| 05 · Apple TV | La cible et le schéma `TurboMietteTV` exposent garage, grille, course, pause, podium et revanche. | [Compilation et protocole Siri Remote, DualSense, DualShock 4](APPLE-TV.md). |
| 08 et 15 · Chronos | Garage V3 séparé du garage V2, cinq autres circuits en V2. Une publication distingue amélioration, égalité, record antérieur et place dans les dix premiers. | `worker/test-scores.mjs` exerce le Worker, la base D1 locale et le client web. `worker/check-apple-scores.sh` ajoute le client Apple sous Xcode. |
| 10 et 11 · Interruptions | Perdre la commande active ou masquer l’onglet pendant un chargement suspend le jeu. Une confirmation est requise. | Tests Swift d’association et scénario navigateur entre cuisine et chambre. Tester les périphériques physiques et la veille sur chaque OS. |
| 13 · Livraison | Les tests web rejouent les incidents. Les livraisons sur main ne s’interrompent plus mutuellement en cours de vérification. La CI Apple couvre aussi les changements AAC. | Les contrôles de publication utilisent des simulations de bascule et de retour arrière. |
| 14 · Garage et aide | Empreintes rondes du pneu couché et des pots. Les roues du vélo gardent leur profil vertical. L’aide explique l’absence de correction en Tours libres. | Tests de géométrie, collision et remise en piste. |

## Reproduire sur un poste de développement

Prérequis de la [version web](APPLE-WEB.md), Chrome installé et Node 24. Pour Chromium, définir `CHROME_BIN` avec le chemin vers l’exécutable. Lancer le serveur de fichiers depuis un terminal distinct.

```sh
swift test
npm ci --prefix web
npm --prefix web run build:wasm
npm --prefix web test
node web/scripts/qualify-finishes.mjs finishes.json
npm --prefix web run build
GHOST_WASM=web/dist/runtime/race.wasm node scripts/check-web-ghosts.mjs
node worker/test-release.mjs
SCORES_GAME_DIST=web/dist node worker/test-scores.mjs
python3 -m http.server 8080 --directory web/dist
```

```sh
node web/scripts/qualify-resilience.mjs 'http://localhost:8080/?renderer=webgl2'
```

Sous Linux sans GPU, `BROWSER_QA_SOFTWARE=1` active SwiftShader pour ce dernier test. Pour isoler la perte de manette au podium, répéter le test avec `DISCONNECT_AT_PODIUM=1`. Dans cette variante, le départ de la manche suivante reste suspendu sur 3 jusqu’au choix explicite du clavier ou du tactile pour J1. Les deux échecs de chargement volontaire du cockpit sont attendus. La cadence de rendu logiciel ne permet pas de conclure sur la fluidité sur appareil.

## Décisions de sortie

- **Compilation et salon.** Exiger les deux builds Xcode, puis une partie de cuisine à deux vues, son actif, avec chacune des trois commandes physiques. Valider aussi les deux ordres d’association en duel.
- **Distribution, lot 06.** Confirmer les appareils, l’accès App Store Connect, les profils et le numéro libre du prochain build. Voir [TestFlight](TESTFLIGHT.md). Cette branche n’effectue aucune publication.
- **Références matérielles, lot 07.** Conserver le SHA, le modèle, la version d’OS, le mode de rendu, la résolution et les mesures brutes. Distinguer cache froid et revanche à chaud. Mesurer clic → grille puis clic → commande à 25 Mbit/s et 50 ms de latence. Objectifs proposés pour la grille, p95 ≤ 8 s à froid et ≤ 2 s à chaud. Mesurer les intervalles d’affichage, la mémoire et la chauffe sur 30 minutes. Objectifs p95 ≤ 18 ms à 60 Hz ou ≤ 35 ms avec le profil 30 Hz.
- **Classement.** Vérifier les lectures V2 et V3 en préproduction avant diffusion. Aucun changement de schéma D1 requis. Les temps V2 du garage restent dans leur catégorie d’origine.
