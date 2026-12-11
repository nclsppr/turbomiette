# Matières et circuits de la Promenade

Les affiches du garage ont servi à choisir les repères et les matières visibles depuis le siège. Le moteur Core fixe la taille des voitures, les portes, les empreintes des objets et la hauteur des rampes. Les mêmes scènes RealityKit servent aux applications Apple et à l’export glTF du jeu web.

| Circuit | Surfaces de course et de décor | Objets repères |
| --- | --- | --- |
| Tartines en cavale | Placage de chêne ciré plus chaud, assises à passepoil, joints de faïence, peinture bleue et moulures en relief sur les placards. | Cristaux du sucre, croûte poreuse de la céréale, beurre satiné et cuillère brossée reçoivent des finitions distinctes. La tasse, les assiettes, la tartine, le café, la confiture, les règles et la serviette emploient leurs matières dédiées et leur géométrie existante. |
| Dodo Rodéo | Parquet miel à joints décalés, boucles du tapis, rideaux plissés en maillage continu et couette matelassée. | Poil court de la licorne, menuiserie mauve de l'armoire, tuiles en rangs décalés sur le toit de la maison. Les livres, blocs, coffre, oreiller, rampes arc-en-ciel et rouleaux de la literie gardent leurs finitions papier, bois, laque, coton ou plastique selon leur usage. |
| Boucan au garage | Résine bleu-gris mouchetée, murs en enduit, chants et fixations visibles sur l’établi. | Bande de roulement à relief alterné et anneaux du flanc de la roue. Les surfaces métalliques brossées, poignées, peinture, chaussures, tissu du chiffon, rouleau de câble et huile utilisent leurs propres réponses à la lumière. |
| Pelle Position | Sable compacté et granuleux, planche vernie sur la bosse, gazon et brins groupés autour du cadre en bois. | Seau bleu évasé à anse, râteau rouge, château crénelé et banc adulte. Le square et ses façades apparaissent au-delà du bac. |
| Miettes en sous-bois | Humus, feuilles et mousse, nappe vichy, relief d’écorce de la racine franchissable et bordure de branchages. | Panier d’osier bombé, rebords roulés, anse, linge, pommes et bouteille, pommes de pin à écailles superposées, troncs et feuillage à la lisière. |
| Mon beau dérapage | Neige creusée, plaque de glace, congères au bord du parcours et halo chaud des lanternes au crépuscule. | Sapin à sept étages d’aiguilles, branches lobées, guirlande en spirale, ampoules, boules métalliques, nœuds et étoile. Les deux paquets ont un ruban en relief. Le chalet et sa clôture se détachent devant le panorama du jardin. |

Les petits détails de sol sont regroupés par couleur. Les motifs de terrain et les panoramas se chargent avec le circuit choisi. Les textures répétées conservent leurs mipmaps et leur échelle physique. L’export transmet la brillance douce des tissus et les reflets directionnels du métal, convertit les coordonnées verticales des UV et préserve le décalage de chaque répétition. Les rubans et ombres de contact restent hors de la passe d’ombres du navigateur.

Les quatre tuiles de sol, les quatre matières d’accessoires et les trois horizons sont des créations ImageGen pour le jeu. Les résumés des instructions, les ressources effectivement emballées et leurs empreintes sont conservés dans le [manifeste des matériaux](../../../Resources/Art/Tracks/outdoor-materials.json).

## Vérification

Depuis la racine, `bash scripts/render-human-scale.sh .build/promenade-captures all` produit les scènes natives en 1 600 × 1 000, leur pose, les empreintes des sources et le nombre de maillages texturés. La vue de détail extérieure garde la voiture sur la trajectoire à côté du repère. Les captures cockpit emploient la caméra de course à la position de départ.

Avec les serveurs Vite des deux versions démarrés, `node web/scripts/qualify-scenery.mjs URL_CANDIDATE DOSSIER URL_REFERENCE` compare le rendu WebGPU de Chrome sur les deux caméras. La simulation rejoue Lola, graine 42, au même instant avec 180 intervalles d’affichage par caméra. Chaque couple circuit–qualité démarre dans un nouveau processus de navigateur. Les profils « low » et « auto » suivent les réglages réels du moteur. L’option `--cold` alterne les deux versions sur cinq essais de démarrage par circuit intérieur et par qualité.

Le contrôle `node web/scripts/check-assets.mjs` applique un plafond de 4 Mio au GLB de chaque circuit et aux textures distinctes qu’il référence. Ce poids exclut les voitures, l’audio et le moteur WebAssembly. Le rapport sépare les octets transférés, la mémoire résidente des processus et les intervalles d’affichage.

Les planches montrent la [Coupe de la maison](maison.webp), la [Coupe en promenade](promenade.webp) et les [mêmes poses avant et après sur le web](pieces-avant-apres.webp). Le [rapport Chrome](mesures-web.json) conserve les poses, les deux profils de rendu, les mesures et la méthode.

Sur l’Apple M1 Pro, Chrome 158 en WebGPU à 960 × 620 a livré un p95 de **16,7 à 16,8 ms** dans les 36 séquences de caméra des 18 sessions comparées. Cinq nouveaux processus Chrome par couple circuit–qualité–version ont également mesuré les trois intérieurs. Sur les six comparaisons de médianes, le délai de rendu initial varie de **−2,3 % à +7,4 %** et la somme des mémoires résidentes échantillonnées de **+0,3 % à +4,5 %**. Ces essais utilisent des serveurs Vite locaux. Le réseau public, la chauffe d’un téléphone et l'endurance sont des mesures distinctes.

La [vue de l’épingle de Noël](epingle-de-noel.webp) montre la rive givrée sur RealityKit, l’approche en cockpit web et les balises depuis la caméra de course en qualité réduite. Dans le contre-la-montre, Lola suit la trajectoire puis braque vers l’intérieur de l’épingle. La commande `node web/scripts/qualify-scenery.mjs URL_CANDIDATE DOSSIER --ice-hairpin` rejoue cette pose. Sur cette version du jardin, les quatre séquences ont donné 16,7 à 16,8 ms au p95, avec 1 969 490 octets pour le modèle et ses textures.


## Bords en vue aérienne

Le gazon du square, l’humus de la forêt et la neige du jardin se poursuivent de 64 m au-delà de chaque bord. Le décor utilise un seul quadrilatère de deux triangles par circuit. La taille des motifs en mètres reste indépendante de la surface couverte. Le compactage web traite le terrain séparément pour conserver la précision des accessoires et des petites lumières.

Le test en duel sur simulateur iPhone 17 Pro sous iOS 27 a reproduit la sortie du bac en laissant les voitures atteindre la barrière sans intervention. Après 20 s, 20,11 % de la capture était noire sur l’ancienne version. Le terrain étendu donne 0 % sur toute l’image à 20 s et 0 % dans la bande médiane droite à 20 et 24 s. Le [comparatif des bords](bords-des-circuits.webp) présente les deux captures et les trois matières extérieures.

La caméra aérienne placée aux quatre coins avec l’écartement maximal d’un duel couvre entièrement le sol sur 12 images RealityKit en 1 360 × 626 et 48 images Chrome en 1 360 × 626 et 1 600 × 450, en qualité automatique et réduite. Les 10 216 320 pixels natifs et les 37 712 640 pixels web ont donné zéro pixel du fond de contrôle. Les commandes `bash scripts/render-human-scale.sh .build/promenade-outer-edges outer-edges` et `node web/scripts/qualify-outdoor-edges.mjs URL_VITE .build/web-outer-edges` reproduisent ces prises. Les tailles actuelles du modèle et des textures référencées sont de 2 125 443 octets pour le square, 2 167 117 pour la forêt et 1 969 966 pour le jardin.
