# TurboMiette · Plan de production 3D

**Décision proposée le 12 décembre 2026** · Audit du rendu de `64bdf17`. La première passe sur les six circuits et les huit équipages est décrite dans [Atelier 3D](ATELIER-3D.md). Les mesures ci-dessous sont celles de la référence initiale. Les mesures sur fichiers et les résultats antérieurs sont distingués des budgets proposés.

## Le premier tour à produire

**Choisir Blender pour les formes, les UV et les matières. Conserver RealityKit et Three.js pour jouer.** Le premier livrable est un virage de *Mon beau dérapage*, jouable avec les mêmes commandes que la version actuelle. En approchant de la plaque de glace, on doit reconnaître le sapin de loin, lire le changement d’adhérence et apercevoir les mains de Lola sur son volant dans un ralenti. En vue aérienne, on doit pouvoir suivre quatre voitures sous les branches sans perdre la prochaine porte.

Le premier comparatif dure douze secondes. Le même enregistrement de commandes est rendu avant et après, en vue haute puis au cockpit. Une seconde prise montre le van de Papi de trois quarts. Ces deux voitures éprouvent les deux cas difficiles, un habitacle ouvert et un visage derrière une vitre. Valider ce virage sur les deux moteurs avant de généraliser la méthode.

Les [affiches des circuits](../Resources/Art/Tracks/README.md) guident les couleurs et les repères à grande échelle. Les [portraits](../Resources/Art/Avatars/README.md) et les [bolides du garage](../Resources/Art/Vehicles/README.md) servent de références pour les visages, les accessoires et les proportions. Le tracé, les hauteurs, les collisions et les temps de passage restent ceux de `TurboMietteCore`.

## Ce qui bloque aujourd’hui

| Observation vérifiée | Conséquence pour la production |
| --- | --- |
| [OutdoorArt.swift](../Sources/TurboMiette/OutdoorArt.swift) répète la neige tous les **76 cm**. Sur les 3,50 × 2,80 m du jardin, le motif revient environ 4,6 fois par 3,7. Le pourtour reprend le même pas. | Une texture plus grande gardant ce réglage répéterait les mêmes creux. Créer une répartition propre au jardin et traiter le raccord du pourtour. |
| [SurfaceCraft.swift](../Sources/TurboMiette/SurfaceCraft.swift) remplace la couleur d’une matière existante. Dans le GLB livré, `gardensnow.jpg` reçoit le relief et la rugosité du béton, `firneedles.jpg` ceux du bois. Les deux couleurs mesurent 624 × 624 px. | Produire relief et rugosité à partir de la vraie matière. La neige doit diffuser la lumière et la glace rester lisible à contre-jour. |
| Le sapin répète sept fois le même profil de révolution à onze lobes. [BedroomArt.swift](../Sources/TurboMiette/BedroomArt.swift) construit la peluche par assemblage de sphères, puis la met à l’échelle de l’obstacle. | Remplacer le contour et la construction des volumes. Réserver les textures aux détails trop fins pour modifier la silhouette. |
| Les huit GLB de carrosserie ont des matériaux sans images externes. Le casque de Lola, la tête générique, Malia et Pampy disposent déjà de pivots animés. | Réutiliser les animations existantes. Dessiner d’abord les visages, les cheveux, les sièges et les mains visibles. |

### Point de départ mesuré sur les fichiers web

| Circuit | GLB et images référencées en octets | Marge sous les 4 Mio | Triangles dans les maillages |
| --- | ---: | ---: | ---: |
| Cuisine | 3 411 001 | 783 303 | 706 906 |
| Chambre | 1 724 466 | 2 469 838 | 549 149 |
| Garage | 2 728 875 | 1 465 429 | 433 338 |
| Square | 2 125 443 | 2 068 861 | 114 725 |
| Forêt | 2 167 117 | 2 027 187 | 103 247 |
| Jardin | 1 969 966 | 2 224 338 | 233 768 |

Lecture des six GLB de [web/public/models/tracks](../web/public/models/tracks), avec chaque URI d’image comptée une fois par circuit selon [check-assets.mjs](../web/scripts/check-assets.mjs). Triangles obtenus en additionnant `accessors[primitive.indices].count / 3` pour chaque primitive indexée des maillages. Le nombre réellement dessiné dépend des instances, de la caméra, des ombres et de la simplification au chargement. Les voitures seules vont de 68 313 triangles pour Bob à 178 642 pour Malia selon cette même convention. **Économiser les triangles des volumes ronds pour les réinvestir dans les silhouettes.**

## Chaîne de production à construire

1. **Un original Blender par famille d’objets.** Figer une version stable de Blender et de ses exporteurs après l’essai sur Noël. Conserver les `.blend`, sources de matières, auteurs, droits et empreintes dans un stockage versionné. Joindre au dépôt les recettes d’export, un manifeste et les fichiers optimisés. Définir les vues face, profil, dessus et trois quarts avant de sculpter. Pour les éléments récurrents, programmer les variantes sous Blender avec une graine fixe.
2. **Modèle détaillé puis modèle de jeu.** Sculpter le volume, reconstruire une topologie économique, biseauter les arêtes exposées et contrôler les normales. Déplier les UV avec des marges adaptées aux niveaux de mipmap. Trianguler avant le calcul des normales tangentes et figer ces triangles à l’export. Transférer plis, coutures et petits raccords sur les cartes de normales et d’occlusion. Vérifier la forme en aplat à 64 px avant de travailler les textures.
3. **Un matériau commun à deux sorties.** Base et émission en sRGB. Normales, occlusion, rugosité et métal en données linéaires. Pour glTF, ranger occlusion, rugosité et métal dans les canaux rouge, vert et bleu, et déclarer la texture d’occlusion séparément. Pour RealityKit, fournir les canaux attendus par le matériau natif. Contrôler une sphère étalon, un dégradé et une couture sous la même lumière. Éviter les ombres directionnelles peintes dans la couleur. Garder vernis et reflets avancés comme enrichissements.
4. **Deux exports issus de la même scène Blender.** Pour Apple, exporter en USD, empaqueter en USDZ avec ses textures, vérifier avec `usdchecker`, puis charger la hiérarchie en amont du départ dans RealityKit. Pour le web, exporter en glTF 2.0, optimiser avec `gltfpack` en préservant les noms utiles, vérifier avec glTF Validator avant compression et contrôler le décodage Meshopt après compression. Tester les deux versions en jeu. Les extensions, les matériaux et les axes ne sont pas interchangeables automatiquement.
5. **Insertion progressive par identifiant.** Le manifeste indique le fichier de chaque plateforme, ses variantes, sa taille réelle, le pivot, les points de fixation et son empreinte. Commencer par `christmas-fir`. Lors de l’export de la variante enrichie du décor, placer un repère nommé avant le regroupement des maillages, charger le modèle au même repère sur les deux plateformes et supprimer le double géométrique. Garder le décor actuel comme variante de secours pendant le déploiement. Un échec de chargement doit retrouver une scène complète.
6. **Ne pas casser l’export historique.** [Le script macOS](../scripts/export-web-models.sh) extrait aujourd’hui les objets Swift, reconstruit le dossier des modèles et traite chaque GLB avec `gltfpack`. [L’exporteur Swift](../scripts/export-web-models.swift) attend les textures enregistrées par le jeu, force les canaux rouge et bleu des cartes de rugosité et filtre les noms de nœuds. Conserver les objets Blender à part de cette conversion et de ses dossiers régénérés. Ajouter au contrôle des 4 Mio toutes les dépendances de chaque variante, y compris les fichiers chargés à part. Publier ensemble manifeste, modèles et textures, puis vérifier un changement de version avec cache chaud.

**Pourquoi cette combinaison** · La génération Swift conserve son avantage pour les portes, le tracé, les rampes et les objets paramétriques. Blender apporte la sculpture, la continuité des formes et le contrôle des matières. Reality Composer Pro peut aider à inspecter la version Apple. Une migration de moteur ou une seconde équipe qui resculpte les mêmes objets pour le web ferait perdre le bénéfice du travail partagé.

### Contrat de scène et risques à lever au premier essai

- Travailler en mètres. [HouseholdScale](../Sources/TurboMietteCore/HouseholdScale.swift) donne 8 unités du monde et 800 unités Core pour un mètre. Appliquer la conversion une seule fois, en tenant compte du parent déjà mis à l’échelle. Tester un cube de 10 cm, soit 0,8 unité du monde. Vérifier la hauteur Y, le sens de la piste et le nez des voitures vers +X après import.
- Préserver `Zone RouteGuide`, `CockpitEnclosure`, la découpe spatiale et les quatre roues `wheel-*` directement sous la racine du bolide. Remapper explicitement les noms normalisés par USD et GLB. Les pivots de tête, freins, turbo, aiguilles et volant doivent survivre à la fusion des maillages. [VehicleMotion.swift](../Sources/TurboMiette/VehicleMotion.swift) et [scene.js](../web/src/scene.js) en dépendent.
- Remplacer la détection des anciennes arches par couleur dans [course-art.js](../web/src/course-art.js) par des groupes nommés avant de réutiliser leurs couleurs sur les jouets. Vérifier les trois spéciales, les tours libres et les circuits classiques. Une boule jaune du sapin doit rester visible lorsque la porte change.
- Préparer les niveaux de détail hors ligne. [studio-models.js](../web/src/studio-models.js) reconnaît actuellement certaines sphères et boîtes par leur nombre de sommets. Exclure les objets importés de cette heuristique et des fusions qui supprimeraient leurs variantes de matériaux ou leurs pivots. À chaque retour au garage, libérer les ressources propres à la course et conserver uniquement un cache borné de ressources partagées.

## Direction artistique par circuit

### 1 · Mon beau dérapage

**Neige.** Peindre une carte unique à l’échelle du jardin, avec des zones soufflées, des congères, des passages tassés et des reflets chauds des fenêtres obtenus par l’éclairage. Répartir deux ou trois textures fines selon un masque irrégulier. Pour la première version, calculer ce mélange hors ligne, avec une couleur unique de 2 048 px au plus et des cartes de relief et de rugosité dédiées, à tester d’abord en 1 024 px. Réduire les contrastes du pourtour et fondre les bords. Réserver les congères en relief aux zones hors trajectoire. Les marques décoratives restent valables dans les deux sens de course.

Comparer cette version à un mélange stochastique en temps réel sur appareils rapides seulement si des motifs persistent. Lors d’une rotation de tuile, réorienter aussi les normales et vérifier le rendu lointain. Mesurer la répétition par autocorrélation de la couleur du sol redressée, hors objets et ombres, aux décalages de 76 et 152 cm sur les deux axes. Viser une baisse de moitié du pic initial et revoir le balayage caméra en mouvement. Écarter une solution qui atteint le chiffre en floutant la neige.

**Sapin.** Garder la hauteur de référence de 1,42 m jusqu’à l’étoile et le rayon indicatif de 38 cm. Modeler quatre familles de branches orientées, avec des extrémités souples et du vide entre les masses. Varier leur longueur, leur affaissement et la neige retenue sur le dessus. Regrouper les aiguilles en mèches opaques. Conserver l’étoile, quelques grosses boules et un ruban rouge pour être lisible de loin. Utiliser une guirlande émissive et de légères touches de lumière précalculées. Éviter les milliers d’aiguilles transparentes et les lumières par ampoule. Vérifier l’ombre au sol, la visibilité de la glace et la voiture la plus proche du tronc en duel.

### 2 · Dodo Rodéo

Sculpter la licorne en peluche autour d’une seule silhouette souple. Donner du poids au ventre, un museau court, des pattes comprimées contre le sol, une crinière en mèches et une corne torsadée. Prévoir des yeux brodés lisibles, des coutures aux changements de tissus et un velours doux à contre-jour. Garder le sens du poil et les plis en texture. Produire deux poses en conservant l’emprise réelle des peluches. Arrondir les coins du coffre, gaufrer les couvertures des livres et déformer les oreillers au point de contact. Laisser les deux rampes et le tunnel de la maison pleinement dégagés. Tester la sortie du tunnel au ras du sol et le saut vu du dessus.

### 3 · Les quatre autres décors

| Circuit | Priorité artistique | Contrôle en course |
| --- | --- | --- |
| Tartines en cavale | Croûte irrégulière, mie alvéolée, confiture translucide par endroits, porcelaine et veines de bois continues. Mutualiser les textures avant tout ajout. | Les deux règles restent visibles. Le reflet du café reste distinct du vide entre les tables. |
| Boucan au garage | Pneu sculpté, face usée de la clé, câble souple, peinture écaillée par touches aux points de prise. | La flaque d’huile se distingue du béton et le sommet du pont reste lisible. |
| Pelle Position | Sable tassé et sable meuble, lèvre du seau moulée, râteau rayé, château légèrement effondré. | Vérifier le sens inverse de Seau express. Les traces ne dictent pas la trajectoire. |
| Miettes en sous-bois | Courbure du panier et tressage, ourlet de nappe, racine irrégulière, pommes de pin et litière en bouquets. | La racine franchissable reste visible dans Le grand détour. Le quadrillage voulu de la nappe suit ses plis. |

## Les huit bolides et leurs occupants

**Chaque véhicule reçoit son pilote.** En gros plan, modéliser tête, torse, épaules, avant-bras et gants. Placer les paumes sur deux attaches du volant, tourner les roues avant et le volant à partir du même braquage, puis vérifier les limites gauche et droite. Prévoir un léger regard vers la corde et une réaction amortie au freinage, désactivables avec la réduction des animations. Au cockpit local, masquer la tête au niveau de la caméra et conserver les mains et le volant. Garder les pilotes adverses visibles.

| Duo | Détail qui doit se lire en premier | Risque à contrôler |
| --- | --- | --- |
| Lola Pop · La Popcornette | Casque étoilé, lunettes, deux bandes, mégaphone arrière. | L’arceau reste derrière le casque à pleine compression. |
| Papi Biscotte · Biscotte Bus | Moustache blanche, lunettes de cuivre, pavillon crème au-dessus du van orange. | Le montant central du pare-brise laisse apparaître les yeux et la moustache. |
| Malia Doux · La Bricabrac | Lunettes, casque violet, briques menthe et abricot, Pampy orange dans le siège voisin. | Les pattes de Pampy restent sur le rebord et ses oreilles mobiles ne traversent pas Malia. |
| Gigi Boulon · Boulon Buggy | Boucles, lunettes d’atelier, châssis vert, cage et suspensions exposées. | Les roues braquées ne traversent ni les ressorts ni la coque. |
| Rita Piment · Piment GT | Casque piment, mèche rouge et compresseur chromé à trois prises. | Le compresseur laisse lire le regard, la tige verte reste sous le toit. |
| Bob Myrtille · Bulle Express | Sourire en coin, frange bleue et verrière bombée. | Le reflet principal suit le bord de la vitre, loin des yeux. |
| Prune Panique · Panique RS | Crête magenta, nez en coin, grand aileron. | Le siège est assez bas pour la crête et la ligne de toit reste tendue. |
| Baron Beurre · Motte GT | Couronne, moustache blonde et ailes rondes du coupé jaune. | La couronne tient sous le pavillon, y compris au rebond. |

Tester une vitre externe unique à reflets atténués devant un intérieur opaque. Contrôler l’ordre de transparence face à la glace, au fantôme et aux particules. À distance, remplacer l’intérieur par une silhouette teintée du casque et du visage. Les deux kits Raid et Sprint conservent leurs attaches. Revoir systématiquement une planche des huit voitures avec leurs trois finitions dans les mêmes poses et sous les mêmes lumières.

## Budgets et critères de décision

Les valeurs ci-dessous sont **des cibles de départ**, sauf la limite de transfert déjà appliquée. Les calibrer sur le virage de Noël avant la production en série. Un gain en triangles n’autorise pas à augmenter les temps d’image.

| Poste | Budget proposé pour le premier essai |
| --- | --- |
| Voiture avec pilote | 28 000 triangles de près, 10 000 en course, 3 000 au loin. Démarrer avec des seuils de largeur projetée de 220 et 75 px. Prévoir 15 % d’hystérésis pour éviter les bascules répétées. Garder roues et pivots dans chaque variante. |
| Sapin et licorne | Respectivement 24 000 et 12 000 triangles au plus de près, puis 8 000 et 4 000. Construire une silhouette lointaine à 2 000 triangles ou moins. |
| Matières et mémoire | Deux à quatre matières par accessoire principal. Un atlas de 1 024 px par famille là où le partage est possible. Une seule image RGBA8 de 2 048² avec mipmaps occupe environ 21,3 Mio en mémoire non compressée. Viser au maximum 24 Mio supplémentaires de textures résidentes pour la variante enrichie de Noël par rapport à l’existant. |
| Transfert web | Maintenir **4 Mio maximum par circuit** avec toutes ses textures et les objets associés. Viser 400 Kio par bolide de course avec ses textures propres. Charger le niveau de présentation à la demande. Mesurer aussi la requête complète de départ avec quatre voitures, cockpit, audio, scripts et moteur. |
| Fluidité | Viser 60 images/s sur les appareils de référence. Sur une fenêtre de jeu stable, temps d’image présenté au 95ᵉ centile ≤ 17,5 ms et au 99ᵉ ≤ 25 ms sur écran à 60 Hz. Viser moins de 12 ms en moyenne par fil principal et de rendu sur Apple. Prévoir un profil 30 images/s stable sur le matériel qui en a besoin, 95ᵉ centile ≤ 34 ms. |
| Chargement et stabilité | Même profil de test réseau que la [phase 6](PHASE-6.md), 25 Mbit/s et 50 ms de latence. Sur dix départs à froid puis dix à chaud par décor, viser des médianes ≤ 2,0 s et ≤ 0,9 s. Après quinze retours au garage, aucune perte de contexte ni ressource de course qui s’accumule. |

**Tester la compression, puis choisir.** Comparer JPEG/PNG avec KTX2, ETC1S pour les aplats et UASTC pour les normales et dégradés fragiles. Brancher le transcodeur local dans le chargeur Three.js après détection du matériel. Compter son propre téléchargement, sa mémoire et le temps de conversion. Pour Apple, comparer la compression proposée par les outils de la cible, dont ASTC si disponible, au rendu de référence. Rejeter les halos, le moiré et les visages dégradés. Les formats compressés retenus peuvent différer entre plateformes.

## Validation et utilisation de GPT‑6.3 Astra

L’[annonce officielle du 11 décembre 2026](https://developers.openai.com/codex/whats-new/gpt-63-astra) décrit la compréhension vidéo et audio, le travail 3D et le mode persistant. Utiliser ces capacités quand elles sont disponibles dans l’environnement de travail. Le jeu reste autonome sur chaque appareil.

1. **Capturer** avec une graine, un tracé, des commandes et une caméra fixés. Ranger par révision les images, une vidéo en temps réel, les temps de trame et le profil de l’appareil. Associer une séquence de vol, un freinage, un passage de porte et une transition de niveau de détail. Vérifier en plus le cas des deux joueurs aux extrémités du circuit.
2. **Faire revoir le film** par Astra avec la planche du garage et les références du circuit. Demander pour chaque défaut un minutage, une zone, une hypothèse et un essai de correction. Insister sur le scintillement de la guirlande, la neige qui semble glisser, l’apparition soudaine d’une branche, les mains qui quittent le volant et la synchronisation du bruit des roues avec la glace. Réexaminer les instants litigieux image par image. Croiser les observations avec les relevés des moteurs.
3. **Répartir le travail** entre un agent d’outillage Blender et d’export, un agent d’intégration Apple, un agent web et une revue indépendante des captures. Leur donner le même manifeste, des dossiers distincts et les mêmes critères chiffrés. Si le mode persistant est disponible, limiter le premier essai à trois itérations comparables, avec arrêt dès que les critères sont atteints. Un artiste choisit la silhouette finale à partir des deux meilleures options.
4. **Automatiser les contrôles** des fichiers, des pivots, de la présence des huit pilotes, des canaux couleur, des noms, de la taille et des matériaux manquants. Comparer les replays pour confirmer que les trajectoires et les temps de passage n’ont pas changé. Sur les pixels, utiliser des zones de contrôle et des tolérances propres à chaque moteur. Synchroniser les poses et l’exposition pour la comparaison artistique.
5. **Profiler sur matériel** avec Xcode, Instruments et captures GPU Metal, puis dans Safari et Chromium avec WebGPU lorsque présent et WebGL 2 forcé en secours. Tester iPhone et iPad de générations différentes, Mac, Apple TV 4K avec manette et télécommande, navigateur mobile et ordinateur à GPU intégré. Refaire le test après 20 minutes de conduite, avec qualité allégée et réduction des animations. Distinguer les ralentissements de compilation, la chauffe, le coût des ombres et la mémoire. Laisser explicitement ouverte toute ligne de la matrice sans appareil disponible.

Le dépôt fournit déjà [qualify-studio.mjs](../web/scripts/qualify-studio.mjs) pour les poses de référence, [measure-memory.mjs](../web/scripts/measure-memory.mjs) pour les cycles de jeu, [profile-web.mjs](../scripts/profile-web.mjs) pour la Coupe de la maison sur macOS et [benchmark-render.swift](../scripts/benchmark-render.swift) pour le rendu Apple. Étendre ces scénarios à Noël, à la chambre, aux huit pilotes et aux trois spéciales. Mesurer séparément le coût des poses sur rendu logiciel et la cadence réelle sur GPU. Les compteurs de ressources JavaScript ne donnent pas la mémoire vidéo allouée.

## Ordre de livraison

Estimation de planification pour un artiste 3D à temps plein, un développeur rendu à temps plein et une revue artistique et QA régulière. Réestimer après le premier virage selon les jours réellement consommés et la disponibilité du matériel.

| Période indicative | Travail et responsable principal | Condition de passage |
| --- | --- | --- |
| Jours 1 et 2 | L’équipe fige les captures, la scène de référence, l’échelle et les mesures de départ. | Même entrée de conduite sur les deux moteurs, enregistrement répétable et inventaire vérifié. |
| Semaines 1 à 3 | L’artiste réalise le sapin, la neige et les études d’habitacle de Lola et Papi. Le développeur livre les deux exports, le placement, les contrôles et la variante de secours. | Virage de Noël jouable. Montrer les deux films, la comparaison des matières et les temps d’image. Corriger la chaîne avant toute commande en série. |
| Semaines 4 et 5 | L’artiste termine la chambre. Le développeur finalise l’animation et les niveaux de détail des deux voitures pilotes. | Tunnel dégagé, peluches reconnaissables en vue haute, mains et visages convaincants de près. |
| Semaines 6 à 10 | Produire les six autres équipages par paires. Réutiliser les outils validés sur les quatre autres décors, par ordre de visibilité en course. | Huit voitures, 24 variantes avec kits, six circuits et trois spéciales comparés sur les deux moteurs. |
| Semaines 11 et 12 | Optimisation, tests de chauffe, accessibilité, essais sur matériel, corrections et déploiement progressif. | Conserver la variante précédente lorsqu’un appareil échoue. Publier les mesures, les limites et la procédure de retour arrière par famille. |

**Première décision après le prototype** · Si la matière ne se répète plus mais que la course ralentit, conserver la nouvelle carte du sol, les silhouettes et les visages. Réduire d’abord les ombres secondaires, les transparences et les détails invisibles. Si le double export déforme les objets, suspendre les nouveaux modèles et corriger l’échelle, les pivots ou les matériaux sur le seul virage d’essai.

## Documentation consultée le 12 décembre 2026

- **Production** · [Guide de création temps réel de Khronos](https://github.com/KhronosGroup/3DC-Asset-Creation/blob/main/asset-creation-guidelines/RealtimeAssetCreationGuidelines.md), [exporteur glTF de Blender et ses tests](https://github.com/KhronosGroup/glTF-Blender-IO), [outils OpenUSD](https://openusd.org/release/toolset.html), [spécification glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html), [glTF Validator](https://github.khronos.org/glTF-Validator/), [options de gltfpack](https://github.com/zeux/meshoptimizer/blob/master/gltf/README.md).
- **Apple** · [Chargement des entités](https://developer.apple.com/documentation/realitykit/loading-entities-from-a-file), [matériaux PBR](https://developer.apple.com/documentation/realitykit/physicallybasedmaterial), [profilage RealityKit](https://developer.apple.com/documentation/realitykit/improving-the-performance-of-a-realitykit-app), [charge CPU](https://developer.apple.com/documentation/realitykit/reducing-cpu-utilization-in-your-realitykit-app), [charge GPU et mémoire des textures](https://developer.apple.com/documentation/realitykit/reducing-gpu-utilization-in-your-realitykit-app).
- **Web** · [Three.js WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html), [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html), [guide KTX de Khronos](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md), [bonnes pratiques WebGL de MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices).
- **Répétition des textures** · Thomas Deliot et Eric Heitz, [Procedural Stochastic Textures by Tiling and Blending](https://eheitzresearch.wordpress.com/738-2/). Cette technique est une piste à comparer avec le calcul hors ligne, surtout pour les effets de filtrage à distance.
- **Codex** · [GPT‑6.3 Astra](https://developers.openai.com/codex/whats-new/gpt-63-astra), [modèles et disponibilité](https://developers.openai.com/codex/models/), [organisation des sous-agents](https://developers.openai.com/codex/subagents/).
