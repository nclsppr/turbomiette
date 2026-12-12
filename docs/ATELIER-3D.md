# Turbo Miette · Les miniatures en course

Le jeu utilise 34 ensembles Blender, dont huit équipages, et treize textures de terrain et de glace. Chaque assemblage a deux sorties issues du même maillage. Le web charge un GLB compacté avec Meshopt. RealityKit charge un USDZ depuis le dossier Studio de l'application. Les bases existantes restent disponibles en cas d'échec. Les scripts et le [manifeste](../Resources/Art/Studio/manifest.json) permettent de régénérer et de vérifier les ressources.

## Ce qui change en piste

| Circuit | Objets du catalogue | Traitement |
| --- | ---: | --- |
| Tartines en cavale | 13 | Pâtisseries sur les deux assiettes. Finitions sur les deux boissons, la cuillère, le beurre, les sucres, les céréales et le linge de table. |
| Chambre | 24 | Deux licornes avec poses indépendantes. Train et passagers sur le coffre. Attaches sur les dix rails du lit et des rampes. Détails du coussin, des livres, des cubes, de l'armoire et de la maison. |
| Boucan au garage | 14 | Radio, lampe articulée et outils sur l'établi. Accessoires sur les pieds, la roue, le vélo, les pots de peinture, la caisse à outils, les chaussures, le tournevis et l'enrouleur. |
| Pelle Position | 3 | Nouveau seau et bateau, râteau et château. Sable avec de légers sillons et des empreintes. |
| Miettes en sous-bois | 3 | Panier tressé, pique-nique et couverture. Deux orientations des pommes de pin à 89 écailles. Sol forestier unique. |
| Mon beau dérapage | 3 | Sapin de 1,42 m à 85 rameaux et 60 lampes, cadeaux noués, neige et glace. Étang, berges, roseaux, patins, écharpe et moufles à l'est. |

Les 60 entrées du [catalogue](../scripts/studio3d/placements.json) comprennent des structures, par exemple les quatre pieds du même établi. La passe remplace les neuf obstacles extérieurs et les deux licornes. Les pièces intérieures restantes conservent leurs volumes de base avec des ajouts regroupés par pièce. Les portes, les roues, les rampes et les surfaces de conduite gardent les coordonnées de Core. Les trois spéciales réutilisent les mêmes décors.

Le bassin décoratif de 1,56 × 1,08 m se trouve hors de la trajectoire, côté est du jardin. L'adhérence de la plaque existante sous le sapin reste inchangée. Les chronos et fantômes existants restent comparables. Les toits de Baron et Prune ont été relevés pour laisser passer les casques. Les gabarits de collision restent ceux des voitures d'origine.

## Au-delà de la piste

Les accessoires des murs se trouvent dans le groupe de la vue pilote. Leur disparition en vue aérienne conserve la coupe des pièces. Les plantations, les animaux et le chalet restent visibles dans les deux caméras. Les neuf ensembles utilisent les coordonnées de la pièce en millimètres, avec X vers l’est, Y vers le nord et Z vers le haut avant conversion.

| Circuit | Ensembles Blender | Repères depuis le volant |
| --- | --- | --- |
| Tartines en cavale | `kitchen-walls` | Vaisselier, bocaux, basilic, ustensiles et affiche de la tartine |
| Chambre | `bedroom-walls` | Frise de collines, affiche de baleine, sac lapin, toise girafe et mobile |
| Boucan au garage | `workshop-walls` | Porte articulée, manomètre, affiche de rallye et écusson sous l’établi |
| Pelle Position | `park-edge`, `park-grove` | Massifs, moulins à vent, pas japonais, cerisiers, nichoir et mésange |
| Miettes en sous-bois | `forest-edge`, `forest-grove` | Talus, fougères, champignons, bouleaux, chênes et chouette |
| Mon beau dérapage | `winter-edge`, `winter-cottage` | Congères et sapins, bonhomme de neige et lapin à l’ouest, guirlande à l’est et chalet au nord |

Le square et la forêt gardent leurs arbres d’origine en réserve. Le remplacement de la rangée nord ne s’effectue qu’au chargement du bosquet correspondant. Les panoramas restent ceux du jeu. Un dôme plus large et plus bas décale les raccords en miroir par rapport aux axes de la piste. Lors d’un changement, reporter les mêmes dimensions et azimuts dans `OutdoorArt.horizon` et `prepare-tracks.mjs`.

Le contrôle des fichiers décode les triangles après compression et vérifie leur dégagement par rapport aux trois terrains extérieurs, à l’étang et aux patins. Le calcul de lumière prolonge chaque sol extérieur par une surface à 14 pixels par unité de jeu. Elle se fond dans le sol distant et partage le même atlas et le même appel de dessin que la piste.

## Animation et contact au sol

Les neuf ensembles portent 19 pivots `Live` définis en millimètres autour des points d’appui réels. Le générateur Blender place chaque groupe sous un objet vide. Les deux exports conservent son origine et son nom. Les formules se trouvent dans `web/src/scenery-motion.js` et dans `SceneryMotion` de `RaceWorld.swift`. Les hélices tournent autour des axes inclinés de leurs supports. Les têtes des animaux pivotent indépendamment des pattes. Les deux guirlandes possèdent chacune deux groupes d’ampoules. Seule leur émission varie.

La pause fige ces animations et le réglage de réduction des mouvements restaure les poses de repos. La neige disparaît en qualité allégée sur le Web. Sur Apple, trois maillages la cantonnent à la périphérie du jardin sur appareil. Elle est désactivée sur simulateur. En économie d’énergie ou en cas de pression thermique, les mouvements de décor s’arrêtent sur Apple.

Le moteur transmet le sol déjà calculé pour chacun des deux joueurs. Le rendu peut ainsi distinguer la neige de la glace et la nappe de la terre. Les particules gardent le matériau reçu à leur émission. La réception d’un saut déclenche une projection sur les deux roues. Ces effets sont indépendants du calcul des trajectoires et de l’adhérence.

Après une modification, reconstruire le moteur WebAssembly et lancer `npm --prefix web test` pour vérifier les deux pilotes, les sols et les atterrissages. `node web/scripts/check-assets.mjs` vérifie les pivots, le retour au repos, la neige et la séparation des ampoules. Les triangles décodés sont testés à plusieurs instants du mouvement.

## Suivi du travail graphique

La passe sur les murs et les lisières est intégrée depuis la PR 16. Les mouvements de décor et les projections de roues sont intégrés dans la passe suivante. Pour la suite, vérifier d’abord les résultats de la CI et les captures disponibles. Les priorités restantes sont les finitions des carrosseries et des pilotes vus de près, la cohérence des reflets entre les matières, puis la fluidité sur appareil et le confort en mouvement réduit. Vérifier les six circuits et les trois spéciales en conservant la même géométrie de course. Conserver les liens vers les résultats de validation et actualiser cette section à chaque livraison.

## Reproduire les exports

L'environnement de référence utilise Blender 4.3.2, Python 3.11 ou 3.12 avec OpenUSD 26.11 et Node 24. Les outils de génération restent hors des dépendances du jeu. Depuis la racine du dépôt, sur un système où Blender est dans le PATH, exécuter les commandes suivantes.

```bash
mkdir -p .build/studio-tools
python3 -m venv .build/studio-tools/python
source .build/studio-tools/python/bin/activate
python3 -m pip install usd-core==26.11
npm install --prefix .build/studio-tools sharp@0.35.5 gltfpack@1.3.0 gltf-validator@2.0.0-dev.3.10
export NODE_PATH="$PWD/.build/studio-tools/node_modules"
export PATH="$NODE_PATH/.bin:$PATH"
npm ci --prefix web
bash scripts/studio3d/build.sh
```

Le répertoire de travail par défaut est `.build/studio3d`. La variable `TM_STUDIO_BUILD` permet d'indiquer un chemin absolu différent. Les scènes en mètres utilisent X vers l'avant et Z vers le haut. Les pilotes prennent une largeur de casque comme unité. Leur point d'ancrage correspond au siège. Le convertisseur passe une seule fois à Y vertical. Il sépare les nœuds Body, Head et Pampy et utilise une palette sRGB par modèle. Les instances de jeu placent huit unités du monde par mètre. Les modèles sont assemblés avant l'animation des roues et des têtes.

Si les positions changent, reconstruire le WASM, exécuter `node scripts/studio3d/placements.mjs`, vérifier les contacts et relancer la génération. Le contrôle des ressources bloque un catalogue obsolète. La [préparation des circuits](../scripts/studio3d/prepare-tracks.mjs) est intégrée à l'export macOS. Elle identifie les groupes à remplacer dans les GLB existants. Un changement de leur structure doit être inspecté si les nombres de pièces ne correspondent plus. Le script de migration des voitures ne sert qu'aux anciennes bases de la révision 485273b.

## Contrôle continu

Une fois le moteur web construit, les commandes ci-dessous vérifient les empreintes des fichiers, le plafond de 4 Mio par décor avec ses dépendances et 400 Kio par voiture avec son équipage. Le navigateur doit être disponible localement, par exemple via `CHROME_BIN`.

```bash
npm --prefix web run build
node web/scripts/qualify-studio.mjs .build/controle-course --race
node web/scripts/qualify-studio.mjs .build/mesures
node scripts/studio3d/inspect.mjs malia train virage etang
node scripts/studio3d/inspect.mjs --before malia train virage etang
```

Le test de course croise les deux caméras, les six circuits et les huit pilotes. Il rejoue chaque départ en forçant une réponse 404 pour le répertoire Studio. Il vérifie le graphe d'origine et compare les positions des voitures au même instant. Les images du test sont les vues de jeu. Le script d'inspection emploie la scène du jeu avec cadrage, lumière et ombres de présentation. Son option `--before` nécessite la révision 485273b dans l'historique local.

Le contrôle des exports valide chaque glTF avant compression, puis chaque paquet avec OpenUSD. Le test Chromium décode la version Meshopt. La livraison Apple reste à vérifier avec Xcode et sur appareil pour le chargement RealityKit, les couleurs des palettes, le vitrage, la mémoire et le temps de rendu. La mesure sur un rasteriseur logiciel sert à comparer les géométries. Pour les seuils matériels et les niveaux de détail envisagés, voir le [plan 3D](PLAN-3D-STUDIO.md).

## Lumière en course

Les six réglages de lumière se trouvent dans `web/src/light-rig.js` et dans `StudioLighting.Room` pour RealityKit. Les couleurs du soleil, du remplissage et de la fenêtre sont communes aux deux moteurs. Le panorama de réflexion suit la direction du soleil. Le Web le calcule sur 256 × 128 pixels. Apple emploie 512 × 256 pixels ou 256 × 128 sur le profil allégé. Les intensités de Three.js et les lux de RealityKit se règlent séparément.

Pour modifier le décor, régénérer les ombres après les modèles. Depuis la racine du dépôt avec Node 24, après `npm ci --prefix web`, exécuter les commandes suivantes.

```sh
node web/scripts/bake-light.mjs
node web/scripts/bake-light.mjs --check
```

Le calcul hors ligne lit les triangles des GLB et leurs instances avec les poses du jeu. Il projette les silhouettes sur les sols, les tables, le lit, l’établi et la berge. Trois rayons de flou distinguent les pieds des meubles et les branches en hauteur. Les portes changent de place selon les épreuves et restent exclues du calcul. Chaque circuit reçoit un seul atlas, inclus dans la limite de 4 Mio. En cas de chargement incomplet, les ombres de contact restent disponibles. Les reflets utilisent un environnement précalculé pour chaque lieu. Les voitures et le décor mobile ne sont pas redessinés en miroir sur la glace.

### Contrôles de rendu

```sh
node web/scripts/qualify-studio.mjs .build/jeu --race
node web/scripts/qualify-lighting.mjs .build/lumiere
node web/scripts/qualify-lighting.mjs .build/decors --surroundings
```

Le premier test compare 24 vues avec et sans les ressources facultatives. Le second active le rendu physique sur WebGL 2 avec SwiftShader pour contrôler les ombres dynamiques, les reflets, les textures et l’exposition dans les deux caméras. Un second chemin facultatif vers un dossier de référence vérifie les poses de chaque pilote et des caméras. La variante `--surroundings` place la caméra à hauteur de pilote en quatre points par circuit pour inspecter les côtés, soit 24 vues de contrôle. Les deux modes vérifient la visibilité des différents éléments selon la caméra. Les captures logicielles ne mesurent pas la cadence sur matériel.

Sur Apple, la projection suit la taille jouable du circuit. La vue aérienne conserve une cascade. La vue pilote en utilise trois sur les appareils récents lorsque le budget thermique le permet. Les pièces peintes partagent une géométrie allégée et les pièces texturées conservent leurs UV. Le cache des ressources Studio conserve les équipages et libère ses références au décor précédent au changement de circuit. Les scènes encore visibles restent propriétaires de leurs ressources. Vérifier sur appareils la mémoire dans Instruments, la stabilité des ombres dans les virages, les vitres des habitacles et les contacts en saut et sur les rampes.
