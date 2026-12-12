# Phase 6 Studio · La Coupe des flocons

## Partir en piste

**Dans le navigateur**, choisis **Coupe des flocons** dans le menu **Épreuve** pour lancer la saison ou choisis **Épreuve spéciale** pour t’entraîner. **Commandes** donne accès à la leçon de Lola et au réglage des deux postes de pilotage. Dans **Profils et options**, ouvre **Succès** pour consulter les récompenses. **Atelier** change la carrosserie de la première voiture.

**Sur iPhone, iPad, Mac et Apple TV**, ouvre **Saison et collection**. La leçon commence par les directions, puis aborde le frein, le turbo, la première porte et le tour complet. Sur le web, quatre consignes accompagnent le premier chapitre. Les deux versions observent la conduite pour faire avancer la leçon. [Langues et traductions](LOCALISATION.md) · [Commandes Apple TV](APPLE-TV.md)

| Spéciale | Décor | Conseil |
| --- | --- | --- |
| Seau express | Square | Prends la planche dans le sens inverse du circuit habituel. |
| Le grand détour | Forêt | Longe la clairière et resserre la trajectoire à l’approche du panier. |
| Étoile polaire | Jardin de Noël | Prépare ta sortie de glace avant le virage des cadeaux. |

Chaque tracé a sa propre géométrie, sa ligne de départ et ses trois portes. Les décors et leurs obstacles sont ceux des trois circuits extérieurs. La saison se joue seul contre trois rivaux. Chaque manche dure deux tours et rapporte 5, 3, 2 ou 1 point, zéro hors délai. La manche la plus récente départage les égalités. Termine les trois manches dans la même session pour obtenir le classement général. Les récompenses acquises sont enregistrées à chaque podium hors démo ou invité. Les trois coupes classiques conservent leur reprise de grille.

Le premier podium, les seuils de 3, 9 et 18 étoiles, la première coupe, la première spéciale, la saison terminée et la victoire de saison constituent les huit succès. Une spéciale terminée ou trois étoiles débloquent **Raid**. La saison terminée ou neuf étoiles débloquent **Sprint**. Ces carrosseries ajoutent des éléments de rallye ou de piste aux véhicules des huit pilotes. Elles ne modifient ni leur vitesse ni leur tenue de route.

## Les choix de réalisation

- Le garage web associe les illustrations du jeu aux miniatures des huit voitures, avec un plan tiré des coordonnées de course. Les couleurs du pilote, les damiers, les titres en Barlow Condensed et les chiffres alignés relient garage, atelier et podium. Les polices et leurs licences sont livrées localement. Les options de réduction des animations s’appliquent aux transitions et aux effets de course.
- Le rendu 3D tient compte de l’ambiance de chaque pièce, des reflets, des points de contact des roues et des surfaces. Les particules changent entre les miettes, le sable, les feuilles et la neige. Sur Apple, les carrosseries sont visibles dans le garage 3D, l’arrivée et le ralenti. Un budget de particules réduit prend le relais en cas de chauffe.
- Sur le web, les éléments fixes de même finition sont regroupés et les maillages répétitifs simplifiés. Le cache de géométries est borné. Lors d’un nouvel export des décors extérieurs, vérifier les portes en vue aérienne et au cockpit. Le remplacement des anciennes arches utilise la palette réservée des modèles actuels, dans `web/src/course-art.js`.
- Les huit pilotes conservent leurs personnalités. En spéciale, les écarts de vitesse et d’adhérence sont resserrés pour tous. Les rivaux peuvent lancer un sprint, conserver une réserve pour défendre leur place ou accélérer à la sortie d’un virage. Ils tiennent compte de la proximité des autres voitures, du terrain et du dernier secteur. Les règles du contre-la-montre restent séparées.
- Le clavier web propose huit affectations modifiables. Un doublon intervertit deux touches. Chaque poste dispose d’une sensibilité et d’une inversion frein/turbo. Les réglages Apple couvrent aussi la zone neutre, l’inversion sur manette et, selon l’appareil, la télécommande, le clavier et la position des commandes tactiles. Les boutons de menu conservent leurs fonctions.

## Défier un ami et changer d’appareil

Un contre-la-montre terminé permet d’exporter sa trajectoire réelle, même si elle est moins rapide que le record. Le fichier `.tmghost` est lisible en clair et contient les poses, temps de passage et paramètres de course. Le défi importé reste hors classement, sans écraser un record. Le format est commun au navigateur et aux applications pour iPhone, iPad et Mac. Un essai aller-retour sur matériel Apple reste à faire.

| Support | Progression | Portée |
| --- | --- | --- |
| Web | Fichier chiffré `.tmprofiles` et code séparé | Entre navigateurs en HTTPS ou en local. Aperçu, confirmation, retour à la copie précédente. |
| iPhone, iPad, Mac | Archive locale `.tmcareer` en clair | Entre applications Apple. Vérification avant remplacement et restauration possible. |
| Apple TV | Profils locaux | Aucun import ou export de fichier dans le prototype. |

Les transferts se font à la demande. Les formats des carrières web et Apple sont distincts. Aucune synchronisation permanente par compte n’est active. Le [relais web facultatif](../worker/optional/README.md) consomme un code à usage unique et expire après quinze minutes. La table D1 distincte et la purge planifiée ne sont pas activées par la publication habituelle. Le transfert par fichier fonctionne sans ce relais.

## Mesures et portée des essais

Les résultats ci-dessous ont été obtenus dans Chromium 156 sous Linux, WebGL 2 sur SwiftShader en qualité allégée. Chaque scène de référence mesure 960 × 620 pixels CSS. Les douze comparaisons reprennent la même pose pour chacun des six circuits, dans les deux vues. La première image inclut la préparation de la scène. Les six mesures de rendu suivantes imposent une lecture des pixels pour que le travail du pilote graphique soit terminé.

| Mesure | Avant | Phase 6 |
| --- | ---: | ---: |
| Appels de dessin, cumul des 12 poses | 3 723 | 1 723 |
| Triangles, même cumul | 17 810 495 | 2 480 587 |
| Préparation de la scène, médiane | 124 ms | 212 ms |
| Première image, médiane | 1 566 ms | 1 293 ms |
| Rendu avec lecture forcée, médiane des médianes | 703 ms | 224 ms |

La préparation est plus coûteuse à cause du regroupement et de la simplification. Sur les six départs avec un réseau simulé de 25 Mbit/s et 50 ms de latence, le délai médian entre le clic et le compte à rebours est de 1 825 ms à froid puis de 803 ms à chaud. Une seule paire de mesures par circuit. Sur quinze relances dans le même onglet, le tas JavaScript après collecte passe de 12,16 à 12,74 Mio entre le sixième et le quinzième retour au garage. Deux canevas restent dans la page. Aucune perte de contexte sur cette séquence.

La course complète sous rendu logiciel à 640 × 420 donne 6,3 images par seconde. Ces mesures n’établissent pas les performances sur GPU matériel. Il reste à relever les temps d’image, la latence des commandes, la mémoire GPU et la chauffe en partie prolongée. L’objectif de 60 images par seconde reste à vérifier.

- 131 tests Swift réussis. Les 960 combinaisons des six circuits classiques conservent leur classement entre le franchissement et le podium à 60 et 4 mises à jour par seconde.
- Sur les 48 manches des spéciales avec la graine 42, les huit pilotes dirigés par la démonstration gagnent 17 manches sur 24 en difficulté tranquille et 10 sur 24 en difficulté élevée. Aucun abandon adverse. Cette sonde ne remplace pas des parties avec des joueurs de niveaux différents.
- Les contrôles automatisés couvrent les deux langues, les menus de 320 à 1 366 pixels, les commandes simultanées, le remplacement d’une manette simulée, les défis, le transfert et la restauration locale. Le catalogue partagé contient 826 entrées. Quinze cas dynamiques complètent la comparaison Swift et JavaScript.
- Sur Apple, les contrôles Linux couvrent la syntaxe, les règles, la progression et les données de rendu. La compilation Xcode, le rendu RealityKit, le focus et les essais avec Siri Remote, DualSense et DualShock 4 sur boîtier physique restent à confirmer. Deux tests XCUITest ciblent la leçon en anglais et la saison sur le simulateur iOS 27.2.

## Reproduire les contrôles

Après installation des dépendances web et compilation du moteur WebAssembly selon [le guide de compilation](APPLE-WEB.md), exécuter depuis la racine du dépôt. Les parcours navigateur utilisent Chrome ou le chemin fourni dans `CHROME_BIN`.

```sh
swift test
node web/scripts/test-season.mjs
node web/scripts/test-sharing.mjs
node web/scripts/test-translations.mjs --swift
node web/scripts/qualify-finishes.mjs finishes.json
npm --prefix web run build
node web/scripts/qualify-language.mjs
node web/scripts/qualify-studio.mjs .build/studio
node web/scripts/measure-memory.mjs memory.json
```

Pour tester les parcours du paquet compilé, servir `web/dist` en HTTP sur la boucle locale puis lancer les deux commandes suivantes dans un autre terminal.

```sh
node web/scripts/qualify-collection.mjs 'http://127.0.0.1:8080/?renderer=webgl2' .build/parcours
node web/scripts/qualify-sharing.mjs 'http://127.0.0.1:8080/?renderer=webgl2' .build/parcours
```
