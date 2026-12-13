# Courses de référence

## Matières de la cuisine sur Safari

Sur les versions [1d5cfcf](https://github.com/nclsppr/turbomiette/actions/runs/48998043909) et [294cd58](https://github.com/nclsppr/turbomiette/actions/runs/49010359679), la course publique passe sur Mac. Pourtant, les quatre captures de la cuisine ne contiennent aucune zone de bois chaud sur 96. Le rose couvre seulement 0,2 % de la zone du tableau de bord de Lola. Les marquages colorés au sol suffisaient à faire réussir le contrôle de diversité des pixels.

En local, neutraliser le transfert WebGL des seuls `ImageBitmap` reproduit ces deux mesures sous WebKit Linux. Le chargement par images HTML du navigateur rétablit 35 zones chaudes et 21 % de rose dans le cockpit de cet essai. Cette simulation isole un mode de panne possible. Elle ne prouve pas la cause interne à Safari.

Le [test de course Chromium](../../web/scripts/qualify-studio.mjs) simule les transferts vides sur le chemin WebGL d’Apple et vérifie les images externes, les images intégrées et le passage tardif au cockpit. Sur le site déployé, le [contrôle Safari](../../scripts/qualify-safari-frames.py) vérifie dans `rendered-views.json` au moins huit zones chaudes par vue et 4 % de rose dans la bande du tableau de bord. Un avertissement et le champ `palettePass` distinguent cette mesure visuelle du résultat de la course. Ces seuils concernent uniquement le départ en cuisine avec Lola.

Sur le site publié en [3e28b0e](https://github.com/nclsppr/turbomiette/actions/runs/49022539351), les captures WebGL 2 de Safari 27.0.1 sur Mac passent toutes deux le contrôle. Elles comptent 69 zones chaudes sur 96 du dessus et 32 au volant. Le rose du tableau de bord occupe 21,29 % de la bande. Les [courses publiées dans Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49022539425) portent sur cette même révision. Ces contrôles ne couvrent ni iOS ni tvOS.

## Simulation

Le même conducteur prend des décisions à 60 Hz pour les deux versions de la simulation à 120 Hz. Le test rejoue les trois circuits avec Lola, la graine 42 et trois adversaires. Il compare les positions au début de la course, chaque changement de porte et de tour pour les quatre voitures, leur ordre d’arrivée et leurs temps à une image de 60 Hz près. Il recommence avec quatre affichages par seconde pour vérifier que les décisions du conducteur restent identiques. La Coupe de la maison et les records du contre-la-montre ont leurs propres replays. [Test reproductible](../../web/scripts/test-engine.mjs)

### Continuité des voitures sur la piste

En rejouant la Coupe avec la graine 3, les quatre voitures terminent la chambre. Papi parcourt les 8 946 pas de physique observés à 120 Hz sans remise en piste. Dans un second passage, Lola freine pour le laisser passer. Papi franchit la ligne du premier tour à 26,467 s, Lola à 26,683 s. Deux images de contrôle mesurent sa présence dans le cockpit de Lola de part et d’autre de la ligne. Le test de contacts mesure également les distances entre les carrosseries pendant neuf tours, sur les trois circuits. [Passage de la ligne et chute réelle du lit](bedroom-race/README.md) · [Mesures des contacts](car-contacts.json)

## Mac M1 Pro

Avec la couette matelassée, les collisions et les animations de chute de la révision `d496e01`, le binaire Release a couru 905,72 s en cockpit dans les trois pièces. La première mise à jour de la scène est arrivée en 3,23 s. Les 90 relevés sont thermiquement nominaux et le pic mémoire atteint 825 Mio. Dans la chambre, la médiane des 32 fenêtres de mesure atteint 72,23 mises à jour de scène par seconde, avec un minimum de 64,52. Le HUD Metal est désactivé sur cet essai. [Relevé de la version corrigée](mac-chambre-stability.json)

Sur macOS 27.3, l’application Release a enchaîné les trois pièces en vue aérienne pendant 905,78 s. Le premier rappel de la scène est arrivé 3,74 s après le lancement du processus. La mémoire physique de l’application a culminé à 778 Mio. Les 89 relevés thermiques étaient nominaux. Cet essai précède la surpiqûre finale du lit et la synchronisation du pilote de démonstration. Le rapport identifie l’exécutable mesuré par son empreinte. [Relevé de la vue aérienne](mac-m1-pro.json)

Le HUD Metal fournit 68 861 intervalles de présentation sur 886,23 s observées, soit 77,7 images/s en moyenne et 16,67 ms au 95ᵉ percentile. Les changements de pièce recréent la vue et réinitialisent son compteur. Sur les séquences où la continuité du compteur a pu être vérifiée, 26 120 intervalles donnent 76,4 images/s et le même 95ᵉ percentile. [Collecteur](../../scripts/profile-release.py) · [Calcul des intervalles](../../scripts/summarize-endurance.py)

En cockpit, la version finale a enchaîné les trois pièces pendant 905,58 s. Première mise à jour de la scène à 3,50 s, pic de 756 Mio et 89 relevés thermiques nominaux. La fenêtre était parfois en arrière-plan. Les rappels de scène sont alors descendus à une médiane de 10,06/s sur l’ensemble de l’essai. Un premier passage avec la surimpression de diagnostic Metal s’était interrompu à 455,64 s dans `libMTLHud` (`safeAreaInsets`). La mesure d’endurance complète utilise `--no-metal-hud`. [Relevé de 15 minutes en cockpit](mac-m1-pro-cockpit.json)

Un second essai a gardé le cockpit au premier plan sur les trois circuits pendant 217,53 s. Les 104 contrôles de fenêtre ont confirmé que le jeu était actif. Sur les 15 374 intervalles de présentation Metal observés, la moyenne atteint 72,25 images/s, la médiane 16,67 ms et le 95ᵉ percentile 25,00 ms. Certaines images dépassent donc le budget de 16,67 ms visé à 60 images/s. [Cadence au premier plan, détails par circuit](mac-m1-pro-cockpit-foreground.json)

## Arrêt du diagnostic Metal sur Mac

Sur macOS 27.3, deux essais du cockpit avec la surimpression Metal activée ont quitté le jeu. Le premier s’est arrêté à 14 h 02 après 7 min 36 s et le second à 15 h 17 après environ 6 minutes. Les deux pièces transmises pour 14 h 02 sont identiques. Les deux occurrences distinctes montrent sur le thread principal un accès à l’adresse nulle dans `HUDMTLLayerTracking.safeAreaInsets`, dans la bibliothèque Apple `libMTLHud`. Le premier essai lançait le binaire directement. Le second utilisait les services de lancement de macOS. Les deux essais avaient explicitement activé les deux variables du HUD.

Le lanceur de profilage désactive désormais la surimpression sur Mac, y compris si le shell lui transmet des valeurs actives. Le schéma Xcode partagé et la version distribuée utilisent le lancement normal. Le profilage iPad peut activer le HUD séparément avec `--metal-hud`. [Lanceur corrigé](../../scripts/profile-release.py)

Le même exécutable qui avait quitté pendant le deuxième essai a ensuite couru 905,90 s en cockpit dans les trois pièces avec le collecteur corrigé. Les 90 relevés thermiques sont nominaux, le pic mémoire est de 924 Mio, et le processus est resté vivant jusqu’à la fin des 15 minutes. [Relevé de stabilité, empreinte du binaire comprise](mac-stability-27.3.json)

## Courses sur le site publié

La révision `d496e01` publie la couette matelassée et le correctif de continuité des voitures. Sur le site public, les 19 modèles et les 50 textures ont les mêmes empreintes que les fichiers du dépôt, et le module WebAssembly est identique à l’artefact construit par GitHub Actions. Un rejeu de ce module retrouve les 8 946 états contrôlés de la course, les chronos de Papi et Lola au premier tour, et les poses de Lola pendant la chute et la reprise. [Ressources distribuées](web/public-assets-chambre.json) · [Publication de la version](https://github.com/nclsppr/turbomiette/actions/runs/48806383808)

Sur M1 Pro, Chrome 158 a chargé le garage en 1,83 s puis Dodo Rodéo en 5,07 s du clic à la première image de conduite, décompte compris. La course de démonstration a franchi les trois tours et les quatre voitures sont arrivées. À 960 × 620, en WebGPU allégé, 4 389 intervalles d’affichage donnent une moyenne de 60,0 images/s et 16,8 ms au 95ᵉ percentile. Les 29 demandes de modèles, de textures et de moteur portaient la révision publiée. [Mesure complète](web/chrome-chambre-public.json) · [Cockpit](web/chambre-publique-cockpit.webp) · [Vue aérienne](web/chambre-publique-aerienne.webp) · [Classement](web/chambre-publique-classement.webp)

Sur cette même révision, Safari sur macOS, Edge sur Windows, Firefox et Chrome sur Linux ont terminé la course en cuisine avec les mêmes quatre temps d’arrivée. Safari a composé les deux caméras en WebGL 2 sur GPU Apple. Sa moyenne atteint 39,85 images/s, avec 37 ms au 95ᵉ percentile. Les machines Windows et Linux dessinaient la scène en rendu logiciel. [Mesures des quatre navigateurs](web/bedroom-release-browsers.json)

### Version précédente du site

La révision web `305cd61` servait les 19 modèles, les 50 textures et les deux boucles audio. Les empreintes des modèles et des textures correspondaient à celles du dépôt. Le moteur WebAssembly utilisait un téléchargement gzip de 3,76 Mo. [Reçu du site public](web/public-assets.json) · [Publication GitHub Pages](https://github.com/nclsppr/turbomiette/actions/runs/48794398803)

Les contrôles partent d’un garage neuf. Ils sélectionnent Lola, entrent en course, vérifient la pause et la caméra, puis lisent chaque tour et les quatre places à l’arrivée. Les captures des deux caméras doivent montrer au moins douze couleurs distinctes au centre de la piste. La conduite de démonstration utilise les mêmes portes, collisions et adversaires que la partie au clavier. [Vue pilote en cuisine](web/public-cockpit.webp) · [Classement de cette manche](web/public-results.webp)

| Plateforme et profil | Clic → conduite ou grille¹ | Cadence en course | Résultat |
| --- | ---: | --- | --- |
| Chrome 158, Mac M1 Pro, WebGPU automatique | 14,00 s | 60,0 images/s, p95 16,8 ms | [3 tours, 4 arrivées](web/chrome-mac-public.json) |
| Chrome 158, Mac M1 Pro, WebGPU allégé | 10,45 s | 60,0 images/s, p95 16,8 ms | [3 tours, 4 arrivées](web/chrome-mac-public-low.json) |
| Safari 27.0.1, macOS 27.0.1 hébergé, WebGL 2 sur GPU Apple | 18,95 s (grille) | 54,6 images/s, p95 26 ms | [3 tours, 4 arrivées](web/safari-public.json) |
| Edge 158, Windows, WebGL 2 allégé et SwiftShader | 27,43 s | 0,61 image/s en rendu logiciel | [3 tours, 4 arrivées](web/edge-windows-public.json) |
| Chrome 159, Linux, WebGL 2 allégé et SwiftShader | 38,72 s | 0,45 image/s en rendu logiciel | [3 tours, 4 arrivées](web/chrome-linux-public.json) |
| Firefox 162, Linux, WebGL 2 allégé et llvmpipe | 43,22 s | 0,37 image/s en rendu logiciel | [3 tours, 4 arrivées](web/firefox-linux-public.json) |

¹ Chrome, Edge et Firefox chronomètrent du clic à la première image de conduite, décompte compris. Safari chronomètre du clic à l’affichage du premier tour sur la grille. Sur le M1 Pro, la page du garage s’est affichée en 9,90 s lors de l’essai par défaut et en 3,32 s lors de l’essai allégé. Les passages dans les deux profils ont transféré 7,37 Mo chacun. Sur le runner Windows, le garage s’est affiché en 1,43 s. Ces durées dépendent du réseau, du navigateur et du matériel. La cadence web mesure les intervalles de `requestAnimationFrame`. Les trois runners Windows et Linux calculaient chaque image sur le CPU. La fluidité d’un PC Windows équipé d’une carte graphique reste à mesurer. [Course sur Edge, Chrome et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/48795730214)

Le test de persistance utilise deux véritables enregistrements WebAssembly de Lola en cuisine. Deux onglets Chrome enregistrent simultanément 36,28 s et 38,60 s. Une nouvelle session Chrome retrouve le meilleur des deux, et le moteur affiche son fantôme au départ suivant. Le dossier de Malia reste indépendant. [Résultat de persistance](web/ghost-persistence.json) · [Reproduire le test](../../scripts/check-web-ghosts.mjs)

Sur le runner macOS, SafariDriver a pu suivre les tours et le classement. Une seconde course lit directement le tampon WebGL de chaque caméra pour vérifier les images composées par le GPU. [Vue aérienne de Safari](web/safari-overhead.webp) · [Cockpit de Safari](web/safari-cockpit.webp) · [Relevé des deux images](web/safari-views.json) · [Essai Safari](https://github.com/nclsppr/turbomiette/actions/runs/48796620303)

## Quinze minutes dans le navigateur

Chrome 158 sur M1 Pro a bouclé quatre Coupes de la maison sur la version publique avec le profil allégé en WebGPU à 960 × 620. En 905,07 s, Lola a terminé douze manches dans les trois pièces. Les 49 378 intervalles relevés en conduite donnent 59,98 images/s en moyenne et 16,70 ms au 95ᵉ percentile. Les 91 relevés thermiques de macOS sont nominaux. Les processus de cette instance dédiée de Chrome ont atteint ensemble 1 462 Mio de mémoire résidente au pic et 1 270 Mio au dernier relevé. La somme des RSS peut compter plusieurs fois les pages partagées entre processus. Un build a également utilisé le Mac pendant une partie de l’essai. [Relevé de la session complète](web/chrome-mac-endurance.json) · [Collecteur](../../scripts/profile-web.mjs)

```sh
npm ci --prefix web
node scripts/profile-web.mjs https://nclsppr.github.io/turbomiette/ .build/web-endurance.json 905
```

## La Coupe avec Malia

Depuis le garage, Chrome sur M1 Pro a chargé successivement les modèles de la cuisine, de la chambre et du garage et parcouru les neuf tours de la Coupe avec Malia. Après la deuxième manche, Lola et Baron avaient chacun trois points. Lola est passée devant grâce à sa place dans la chambre. Rita a remporté le garage en 1 min 27,99 s, devant Malia en 1 min 28,21 s. Malia a gagné la Coupe avec 11 points, devant Rita (10), Lola (5) et Baron (4). L’essai utilise le site local et le code web de la révision `305cd61`. [Résultats des trois manches](web/coupe-malia.json)

![Malia à deux secondes de course dans chacune des trois pièces, en vue aérienne](web/coupe-trois-circuits.webp)

## Commandes et reprise

Dans Chrome 158 sur Mac, Malia a pris le départ en contre-la-montre dans la chambre, commandes de démonstration désactivées. Le banc tactile utilise un écran émulé de 844 × 390. Un deuxième essai avec deux vrais onglets Chrome a vérifié la mise en pause automatique. L’horloge indiquait 0:00.9 au départ et au retour de l’onglet. Après reprise, le turbo s’est rechargé alors que la touche Espace pressée avant le changement d’onglet n’avait pas encore été relâchée. [Test tactile et clavier](../../web/scripts/qualify-input.mjs) · [Test de changement d’onglet](../../web/scripts/qualify-tabs.py)

## Appareils iOS et iPadOS

Sur iPhone 17 Pro simulé avec iOS 27.0, les deux parcours XCUITest du 11 décembre 2026 passent. Le premier termine la cuisine en duel, actionne « Circuit suivant » et retrouve les équipages dans la chambre. Le second choisit le contre-la-montre dans le garage, tourne, met la course en pause et reprend. [Résultat Xcode](ios-simulator/race-modes.json) · [Classement dans la cuisine](ios-simulator/coupe-classement.webp) · [Départ dans la chambre](ios-simulator/coupe-chambre-duel.webp)

Sur iPhone 18 Pro simulé dans GitHub Actions, plusieurs essais iOS 27.2 se sont interrompus pendant une allocation de tampon par le service graphique Metal du simulateur (code 102). Le journal conserve le nom des parcours et les appels concernés. [Diagnostics du simulateur hébergé](ios-simulator/ci-metal-27.2.json)

La révision suivante du simulateur réutilise le panorama de la pièce avec une sonde d’environnement globale. La Coupe en duel (70,02 s) et le contre-la-montre (30,30 s) passent sur l’iPhone 17 Pro simulé local. Le cadrage de la chambre montre la même texture de couette, les quatre bolides et la prochaine porte. [Essai et comparaison des couleurs](ios-simulator/sonde-globale.json) · [Capture après modification](ios-simulator/coupe-chambre-duel-sonde.webp)

Avec cette même sonde, les deux chronos passent sur iPhone 18 Pro simulé dans GitHub Actions. Les deux Coupes se terminent en erreur Metal 102 au niveau de la liaison XPC du pilote. Sur iOS 27.0, le pilote demandait une variante du pipeline. Sur iOS 27.2, il demandait le tampon de visibilité pour le rendu. [Résultats hébergés par version et scénario](ios-simulator/ci-metal-matrix.json) · [Exécution GitHub](https://github.com/nclsppr/turbomiette/actions/runs/48799619281)

Après la correction des contacts et des rubans de la couette, les deux parcours passent sur iPhone 17 Pro simulé sous iOS 27.0. La Coupe en duel termine la cuisine et rejoint la chambre en 69,853 s. Le second parcours choisit le contre-la-montre, tourne puis vérifie la pause et la reprise en 30,086 s. [Résultat et sources testées](ios-simulator/chambre-contacts-quilt.json) · [Grille de la chambre à 0,94 s](ios-simulator/coupe-chambre-couette.webp)

Sur le même code `d496e01`, GitHub a lancé trois des quatre parcours sur iPhone 18 Pro simulé. Le pilote Metal du simulateur a signalé une perte de liaison XPC (code 102) sur les trois. Les deux chronos avaient atteint le HUD quand RealityKit a demandé son tampon de visibilité. Pour la Coupe iOS 27.0, l’arrêt a eu lieu au lancement, lors de la demande d’une texture d’affichage IOSurface. GitHub a annulé la Coupe iOS 27.2 après plusieurs tentatives d’attribution d’un runner, avant toute étape de test. [Diagnostics par parcours](ios-simulator/chambre-ci-d496e01.json) · [Exécution GitHub](https://github.com/nclsppr/turbomiette/actions/runs/48806383859)

Sur le Mac M1 Pro, l’iPhone 18 Pro simulé avec le même iOS 27.0, les mêmes sources et les mêmes XCUITests a terminé les deux parcours dès le premier essai. La Coupe a rejoint la chambre en 76,404 s et le chrono a validé le braquage, la pause et la reprise en 32,936 s. La différence d’hôte reste pertinente pour les trois arrêts du pilote sur GitHub. Les essais ne déterminent pas la raison de la rupture de liaison du service Metal hébergé. [Comparaison locale à modèle égal](ios-simulator/chambre-iphone18-local.json)

Sur la révision `5c65c53`, les contre-la-montre hébergés réussissent sous iOS 27.0 et 27.2. Les deux Coupes en duel s’interrompent dans le service Metal du simulateur distant. [Quatre parcours, résultats et piles filtrées](ios-simulator/ci-metal-matrix.json)

Sur [`8ee4fe2`, en Coupe en duel iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/48984725822/job/150665462208), XCTest a perdu la connexion au jeu pendant le changement de pièce. Le diagnostic indique une rupture XPC dans `MTLSimDriver` avec `METAL 102`. Cet essai a échoué. La CI permet désormais un seul nouvel essai complet sur un simulateur neuf si le message XCTest, le processus, la date du rapport et la pile Metal concordent. Un échec ordinaire, une assertion ou un second incident restent bloquants. Les captures et les diagnostics filtrés du premier essai sont conservés dans `initial/`. Les tests locaux de cette règle emploient des commandes simulées. La reprise en cas de panne réelle reste à observer sur Xcode.

Deux autres messages XCTest ont accompagné le même arrêt du pilote. Pendant le [duel sous iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/49021458122/job/150783834535), le jeu s’est arrêté après la capture de la chambre. Pendant les [changements de caméra sous iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/49020442749/job/150780545860), XCTest n’a pas pu localiser le bouton de reprise. Dans les deux cas, la reprise exige la séquence exacte des dernières opérations du même test ainsi que le PID du processus arrêté. Une simple difficulté à toucher le bouton reste un échec.

Lors du [contrôle tvOS de 4df7f66](https://github.com/nclsppr/turbomiette/actions/runs/49028351380/job/150806149885), le simulateur a interrompu la vue aérienne entre la première image et le relevé de course. Le rapport indique le même code 102 avec une rupture XPC dans `MTLSimDriver`. Sur tvOS, les deux vues sont testées à chaque tentative. Une seule rupture confirmée avec l’autre vue réussie autorise un nouveau passage complet. Le contrôle échoue en cas de délai dépassé, de diagnostic incomplet ou d’autre erreur. Les tests Python simulent ces commandes, la reprise sur Xcode reste à observer.

La version Release pour appareil physique a été compilée et sa signature vérifiée. Le binaire arm64 cible iPhone et iPad à partir d’iOS/iPadOS 18. L’iPad Pro M4 jumelé a demandé son code, puis la connexion à Xcode a été interrompue. La prochaine mesure de cadence, de mémoire et de température demande de reconnecter et de déverrouiller cet iPad.

### Coupe en promenade en duel sur simulateur

Sur `8ee4fe2`, [XCTest sur iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/48984725822/job/150665462519) a attendu plus de 250 s la réponse à une requête d’accessibilité en pleine course. Aucun arrêt de processus, rapport Metal 102 ou incident de mémoire n’a été relevé. Le [même parcours sous iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/48984725822/job/150665462253) se termine avec les mêmes avertissements du simulateur sur les ombres. La cause précise de l’attente reste à établir.

Avec Lola, Bob, la graine 3 et la difficulté tranquille, les moteurs Swift et WebAssembly terminent les trois manches en local. Le test Swift reproduit une cadence irrégulière avec la limite de 0,25 s par mise à jour. Le test iOS attend désormais le bouton de la manche en cours, puis vérifie le panneau du podium. Le délai de 240 s et les contrôles de résultat sont conservés. Une expiration reste un échec, sans reprise automatique.

### Arrivée dans le même dixième sur le Web

La [course de contrôle](https://github.com/nclsppr/turbomiette/actions/runs/48994261396/job/150697827959) affiche Lola première en 36,27 s. Le chronomètre au dixième peut déjà indiquer 36,2 s juste avant l’arrivée. Depuis que le jeu évite de réécrire les textes inchangés, surveiller le seul chronomètre peut manquer le passage à « Arrivé ». Le [test de stabilité](../../web/scripts/qualify-resilience.mjs) observe les trois textes du rang, de la porte et du temps. Il reproduit séparément le cas du dixième inchangé et exige toujours que le rang et le temps officiels soient visibles avant la fin du délai des rivaux et restent identiques jusqu’au podium.

### Fin du parcours des six caméras sur iPhone simulé

Sur la [PR du garage, iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/49037625790/job/150836160237), GitHub a classé le job comme annulé. Le journal commence à 23 h 30 min 24 s UTC le 12 décembre 2026. XCTest signale la réussite à 23 h 59 min 52 s, les six captures et le résumé sont envoyés à 0 h 00 min 04 s le 13 décembre, et le nettoyage se poursuit après la limite de 30 minutes. Le résumé indique un test réussi au premier essai. Le diagnostic ne relève ni crash ni arrêt par pression mémoire. Les avertissements de rendu du simulateur persistent.

Le parcours des caméras dispose désormais de 32 minutes au total, avec une limite de 30 minutes sur l’étape de test. Les autres parcours restent à 30 minutes. Le script de qualification et les critères de reprise restent identiques. Confirmer la fin du job sur les deux versions d’iOS en CI.

### Caméras au quatrième lancement du jeu sur iPhone simulé

Sur `11263c3`, les deux parcours ont terminé cuisine, chambre et garage. Au lancement du bac à sable, [iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/48994261356/job/150695637853) a dépassé le délai de consultation de `cameraModeButton`. Sous [iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/48994261356/job/150695637909), le chargement de l’accessibilité a échoué pendant `launch()`, avant toute recherche du bouton. Aucun rapport de crash ni d’arrêt pour pression mémoire dans les deux diagnostics. Ces journaux ne permettent pas d’attribuer la panne à un modèle précis.

Le test ouvre désormais la sélection de circuit puis touche le bouton de départ. En Debug sur simulateur iOS seulement, une notification Darwin propre à chaque lancement signale le premier rafraîchissement du tableau de bord après la synchronisation de la scène. Son attente et celle de la commande de caméra se partagent 40 secondes. La capture vérifie aussi le centre de l’image. Les lignes `TM_COCKPIT` distinguent lancement, départ, recherche des commandes, bascule et fin sur chacun des six circuits. Le signal ne prouve pas que Metal a présenté une image. Vérifier les captures et les deux parcours sous Xcode.
