# Turbo Miette — un grand prix très mal élevé

Direction commune au 8 septembre 2026 : des petits bolides de collection qui prennent toute la maison pour un championnat du monde. Le cobalt profond accueille le jaune acidulé, le cyan et le rose du nouveau logo approuvé. Les volumes bombés, les reflets de peinture et les grandes roues rendent les jouets attirants pour les enfants ; l'excès de sérieux et la mauvaise foi sportive donnent une seconde lecture aux ados. L'inspiration Micro Machines concerne l'échelle domestique, les rivalités et le plaisir de rouler parmi les objets.

Mise à jour du 4 octobre 2026 : distinction entre identité active et sources archivées, et ajout de la vue pilote solo sur les trois circuits. Les preuves de septembre restent datées ; celles de la nouvelle révision sont suivies dans [qa/first-person](qa/first-person/README.md).

Mise à jour des 5–6 octobre : palette plus saturée dans les trois pièces et les deux vues, voitures vernies avec livrées numérotées, étincelles de dérive, jets de turbo et feux d'artifice aux vraies arrivées. Le [rapport de la passe artistique](qa/art-pass/README.md) conserve les comparaisons natives et distingue lumière PBR/HDR, bloom et ray tracing.

## Identité active et sources historiques

Le master de l'[icône jaune approuvée](../Resources/AppIcon-master.png) reste intact comme source historique : petit coupé rond sur une tartine, fond cobalt, peinture jaune et bande beurre. Il a fixé l'échelle miniature et la qualité tactile recherchée ; Baron Beurre en reprend les ailes bombées et le profil dodu. L’[icône native active, produite dans Icon Composer 2](../Resources/Art/IconComposer/README.md), reprend désormais Lola et sa voiture cyan, rose et jaune, avec le casque étoilé, le mégaphone et la tartine. Le projet Xcode sélectionne `TurboMiette.icon` ; ses rendus de compatibilité proviennent de cette nouvelle composition.

Le [nouveau logo illustré officiel fourni par l'utilisateur](../Resources/Art/Title/turbo-miette-title-approved.png) est l'emblème principal de l'app et de son écran-titre, et la référence du casting. Le PNG de **1448 × 1086 pixels possède une véritable couche alpha RGBA**. On conserve sa composition entière et sa transparence : roadster cyan, rose et jaune, pilote au casque étoilé, mégaphone, miettes, café et lettres en relief. **Lola Pop et La Popcornette** reprennent ce duo et son humeur de fanfare. Le précédent logo au bolide rouge reste conservé dans [turbo-miette-title-red-previous.png](../Resources/Art/Title/turbo-miette-title-red-previous.png). Le fichier `turbo-miette-title-master.png` est une proposition encore antérieure, également conservée comme source historique.

Le [mot-symbole compact](../Resources/Art/Title/WORDMARK.md) et `TurboWordmark()` dans [BrandWordmark.swift](../Sources/TurboMiette/BrandWordmark.swift) sont conservés comme sources historiques ; ils ne sont plus affichés dans les écrans actuels. Ce dessin représente les deux lignes **TURBO / MIETTE** en tracés SwiftUI Canvas. TURBO est jaune `#FFE43B`, MIETTE blanc, avec un contour cobalt `#185BFF` et une extrusion navy `#071236`. Les exports SVG et monochromes partagent les mêmes contours et le ratio 1000:470 ; la provenance et les commandes d'export restent documentées dans `WORDMARK.md`. Les surfaces actuelles utilisent le titre illustré approuvé via `TitleEmblem`.

## Palette commune

Les couleurs du casting reprennent exactement le [brief créatif](CREATIVE-BRIEF.md) et le modèle `Driver`. La base d'interface est vérifiée dans `Palette` ; les contours du mot-symbole ont leurs valeurs dédiées.

| Usage | Couleur |
| --- | --- |
| Fond cobalt principal | `#1028A8` |
| Bleu électrique d'interface | `#2655F5` |
| Jaune acidulé, accent principal et Baron | `#FFE43B` |
| Encre navy d'interface | `#091443` |
| Papier blanc froid | `#F5F8FF` |
| Rita, rouge piment | `#FF4438` |
| Bob, cyan | `#00BFEA` |
| Papi, tangerine | `#FF942E` |
| Gigi, lime | `#B8ED27` |
| Prune, magenta/violet | `#D64AF4` |
| Lola, repère rose d'interface et accents | `#FF2FA8` |
| Malia, violet iris dominant et repère d'interface | `#8254DE` |
| Malia, accent vert menthe | `#A7E4BC` |
| Malia, accent abricot | `#FFAA64` |
| La Popcornette, carrosserie cyan | `#19D9F4` |
| Contour cobalt du mot-symbole | `#185BFF` |
| Extrusion navy du mot-symbole | `#071236` |

Les grands aplats cobalt portent les images et le jaune signale la sélection ou l'action principale. Le texte utilise l'encre sombre sur les surfaces claires et le blanc sur le cobalt. Le cyan, le lime et le jaune servent aux objets et aux accents ; leur usage ne dispense pas de vérifier le contraste des petits textes. La silhouette, le nom et un signe reconnaissable complètent toujours la couleur du pilote.

Le petit-déjeuner garde ses matières naturelles : bois miel, pain doré, café brun, chrome et porcelaine. Des bandes cyan, des bordures bleues et un carrelage cobalt `#244CA3` / `#2A55AC` rattachent la cuisine à la marque. La crème reste une couleur locale du beurre ou du pain. La palette crème, rouge et vert sauge de la première proposition est remplacée comme système d'identité.

## Huit pilotes, huit carrosseries

Les sept premiers modèles possèdent une construction dédiée dans [WorldArt.swift](../Sources/TurboMiette/WorldArt.swift). Le huitième, La Bricabrac de Malia, est construit dans [MaliaCarArt.swift](../Sources/TurboMiette/MaliaCarArt.swift) et appelé par la même fabrique. Les [sept rendus natifs archivés](qa/diecast/README.md) documentent les maillages et matières des sept premiers hors interface : six rendus initiaux, puis une preuve distincte de Lola consignée dans le même manifeste. Le dossier de preuve distinct de Malia est [qa/malia-car/README.md](qa/malia-car/README.md).

| Pilote / bolide | Silhouette jouable | Caractère |
| --- | --- | --- |
| Rita Piment · Piment GT | Hotrod rouge, long nez, moteur et échappements chrome, roues avant dégagées, arceau et quatre feux ronds. | Toute imprudence prouve son talent. Casque-piment et sourire de défi. |
| Bob Myrtille · Bulle Express | Petite hatch cyan, habitacle très rond, toit cobalt et phares ovales. | Veut gagner sans paraître faire d'effort. Lunettes et air détendu. |
| Papi Biscotte · Biscotte Bus | Van tangerine haut, fenêtres latérales, toit clair froid et pare-chocs chrome. | Connaît toujours une ancienne règle favorable. Grande moustache blanche. |
| Gigi Boulon · Boulon Buggy | Buggy lime ouvert, pneus crantés, suspensions exposées et cage bleu sombre. | Chaque pièce perdue devient une amélioration. Clé et lunettes rondes dans le portrait. |
| Prune Panique · Panique RS | Wedge magenta, nez bas, verrière sombre et aileron cyan démesuré. | Toute erreur faisait partie du plan. Crête et rire bravache. |
| Baron Beurre · Motte GT | Coupé jaune dodu, ailes rondes, verrière intégrée, jantes dorées et rayure beurre. | Son titre de noblesse vaut priorité de passage. Petite couronne et moue suffisante. |
| Lola Pop · La Popcornette | Roadster ouvert cyan, bande rose, accents jaunes, grandes roues et mégaphone arrière. | Célèbre avant le départ et exige un rappel. Casque rose, jaune et cyan avec étoile. |
| Malia Doux · La Bricabrac | Voiture ouverte en briques de construction génériques, avec tenons visibles et quatre roues. Malia conduit ; Pampy occupe le siège voisin. | Enfant blonde aux grandes lunettes, accompagnée de son Golden Retriever orange. Chaque choc devient une nouvelle version ; Pampy surveille surtout les goûters. |

Les roues restent aux mêmes points d'attache pour préserver leur animation. Les volumes visuels n'altèrent ni les caractéristiques des pilotes, ni les collisions, ni les règles du moteur de course.

Les briques de La Bricabrac expriment la construction imaginative d'un enfant, sans logo, nom de marque ni pièce marquée. Le violet iris dominant de Malia relie le bolide à son interface, avec des accents vert menthe et abricot. Cette palette lui donne une identité distincte du cyan, du rose et du jaune de Lola. Ses lunettes, ses cheveux blonds et la silhouette orange mandarine vif de Pampy (`#FF791A`) restent les signes prioritaires du duo.

## Images du casting et rendu du jeu

Les [portraits des sept premiers pilotes](../Resources/Art/Avatars/README.md) sont des images générées originales de figurines, avec une lumière de studio et un fond cobalt. Chacune de ces sept sources carrées mesure **1254 × 1254 pixels, RGB sans alpha** ; les imagesets `DriverRita`, `DriverBob`, `DriverPapi`, `DriverGigi`, `DriverPrune`, `DriverBaron` et `DriverLola` en contiennent des copies identiques. Conserver le cadrage entier protège couronne, crête, lunettes, casque étoilé et autres signes. Les prompts et empreintes sont archivés avec les fichiers.

Les [portraits des sept premiers bolides](../Resources/Art/Vehicles/README.md) sont des illustrations de garage de **1448 × 1086 pixels**, en trois-quarts sur fond cobalt. Les imagesets `VehicleRita`, `VehicleBob`, `VehiclePapi`, `VehicleGigi`, `VehiclePrune`, `VehicleBaron` et `VehicleLola` utilisent les sources conservées dans `Resources/Art/Vehicles`. Leur peinture et leur composition guident la présentation du casting. Le portrait et le bolide de Lola prennent le nouveau logo approuvé comme référence.

Les deux illustrations de Malia et Pampy sont intégrées, avec les fichiers source [driver-malia.png](../Resources/Art/Avatars/driver-malia.png) et [malia-vehicle.png](../Resources/Art/Vehicles/malia-vehicle.png). Leur direction conserve le fond cobalt, l'échelle de jouet, les grandes lunettes de Malia et le pelage orange de Pampy. Le portrait mesure 1254 × 1254 pixels ; la voiture 1448 × 1086 pixels. Les deux PNG RGB ont été inspectés visuellement et copiés à l’identique dans `DriverMalia` et `VehicleMalia`. Leurs fiches, prompts initiaux, corrections de couleur et empreintes sont archivés avec les sources.

La course utilise les vrais maillages procéduraux RealityKit. Les images de garage ont davantage de détail de surface, d'expressivité et de finesse photographique. Les modèles jouables conservent couleurs et grandes silhouettes avec une géométrie adaptée à leur taille à l'écran. Ils ne reproduisent pas exactement chaque illustration : le toit du van est bleu clair, aucun pilote détaillé n’est visible derrière les verrières fermées et les casques des voitures ouvertes restent simplifiés. Les [preuves die-cast](qa/diecast/README.md) montrent les sept premiers modèles, dont le casque étoilé et le mégaphone du roadster de Lola. Le modèle de Malia ajoute deux occupants stylisés visibles dans une carrosserie ouverte.

## Illustrations de sélection des circuits

Chaque illustration part d’un rendu du circuit réellement construit. Après une modification de géométrie, on renouvelle d’abord cette référence native, puis l’image de sélection. La lumière et les matières peuvent reprendre la richesse du logo et des portraits ; l’emplacement des meubles, les passages et le rapport entre voitures et objets restent fidèles au jeu.

| Circuit | Accroche | Illustration intégrée |
| --- | --- | --- |
| **Tartines en cavale** | Ne débarrasse surtout pas. | [tartines-en-cavale.png](../Resources/Art/Tracks/tartines-en-cavale.png) |
| **Dodo Rodéo** | Les licornes n’ont pas le permis. | [dodo-rodeo.png](../Resources/Art/Tracks/dodo-rodeo.png) |
| **Boucan au garage** | Papa avait pourtant tout rangé. | [boucan-au-garage.png](../Resources/Art/Tracks/boucan-au-garage.png) |

Les trois nouvelles illustrations sont des PNG RGB de **1586 × 992 pixels**, intégrés aux imagesets `TrackTartinesEnCavale`, `TrackDodoRodeo` et `TrackBoucanAuGarage`. Les copies Xcode sont identiques aux sources. Les [références natives refaites](../Resources/Art/Tracks/References), les prompts et le [manifeste de génération](../Resources/Art/Tracks/generation-manifest.json) conservent leur provenance. Les deux vues antérieures à la refonte sont [archivées séparément](../Resources/Art/Tracks/Archive/2026-09-08-diorama). Dans l’interface, les noms et accroches restent du texte SwiftUI distinct des images ; leur contrôle à l’écran est suivi séparément dans [QA.md](QA.md).

## Matières, lumière et lisibilité

Les carrosseries utilisent des coques lissées et une couche de vernis ; les pneus mats, jantes métalliques et vitrages sombres créent des séparations lisibles. [HouseholdMaterials.swift](../Sources/TurboMiette/HouseholdMaterials.swift) fournit aux trois pièces des textures procédurales partagées de couleur, relief et rugosité : fibres du bois, trame des tissus, grain du béton, caoutchouc, métal, céramique, plastique et papier. La répétition dépend de la taille physique de la surface. Les ressources sont mises en cache et réutilisées ; le décor n’est pas reconstruit à chaque image.

La [passe de textures du 6 octobre](TEXTURE-REVIEW.md) remplace les matières de quelques grandes surfaces par des scans CC0 : placage de chêne sur table/établi, maille de coton sur la couette, enduit sous la peinture claire du garage. Les UV restent continus entre fragments et suivent les dimensions physiques des scans. Le sol bleu satiné du garage est conservé après comparaison ; la couleur sombre du scan d’enduit a été écartée. Les sources et droits sont dans [TEXTURE-SOURCES.json](TEXTURE-SOURCES.json). Les coutures de couette et la géométrie des voitures restent des priorités distinctes.

La vue aérienne emploie une caméra orthographique inclinée de 15 degrés par rapport à la verticale. La vue pilote solo utilise une caméra perspective à hauteur de miniature, avec capot courbé, instruments et volant en 3D dans [CockpitArt.swift](../Sources/TurboMiette/CockpitArt.swift). Ses couleurs suivent le pilote, dont Lola cyan et Malia iris/abricot ; les compléments de pièce et panneaux face à l’approche sont construits dans [FirstPersonTrackArt.swift](../Sources/TurboMiette/FirstPersonTrackArt.swift). Ils apparaissent seulement dans cette vue. Le duel conserve son cadrage aérien partagé.

Deux lumières directionnelles, un environnement HDR original et deux rebonds colorés sans ombre donnent du relief aux pièces. Sur iOS/macOS 27, le soleil utilise des cascades d'ombres et les effets lumineux reçoivent un bloom sélectif ; le mode économie réduit ces coûts. La lumière de fête diminue doucement l'exposition pendant les bouquets, puis retrouve le réglage normal. Le cockpit partage l’éclairage de la pièce. Le flou de mouvement, le grain et la profondeur de champ sont désactivés dans la vue de course ; l'anticrénelage est réglé à 4×. Le réglage Réduire les animations supprime les particules, le roulis décoratif, l’inclinaison de la caméra pilote et sa variation de champ de vision sous turbo. Les différences entre cadrage de course et cadrage de collection sont volontaires : la trajectoire doit rester lisible pendant l'action.

## Trois pièces aux proportions humaines

La règle commune est **une unité de rendu pour 12,5 cm réels**, soit 800 unités du moteur par mètre. Les voitures restent des miniatures de poche d’environ 7 cm, avec de petites variations de carrosserie. Les meubles et objets gardent leurs dimensions domestiques. On peut cadrer une partie d’un meuble ; on ne le raccourcit pas pour faire entrer toute la pièce dans l’image. Les [règles et références fabricant](HUMAN-SCALE.md) précisent ce contrat.

**Tartines en cavale** occupe une table de 2,40 × 1,10 m à 75 cm du sol. Six chaises adultes l’entourent, avec une assise à 46 cm. Un frigo de 1,86 m et les meubles de cuisine s’alignent contre le mur du fond ; le plan de travail, l’évier et la fenêtre rendent la pièce habitable. Sur la table, les assiettes mesurent 26 cm et les morceaux de sucre environ 2 cm. Deux ponts de règles franchissent la fente. Le pot renversé et sa traînée de confiture racontent le petit accident du matin. [KitchenScene.swift](../Sources/TurboMiette/KitchenScene.swift) et [KitchenTrack.swift](../Sources/TurboMietteCore/KitchenTrack.swift) partagent les dimensions.

**Dodo Rodéo** conserve sa chambre rose, violette, cyan et jaune, ses licornes, ses livres, son coffre et ses jouets. Le lit possède un matelas complet de 90 × 200 cm, à 50 cm du sol, avec un vrai espace pour dormir et un oreiller de 60 × 40 cm. La course utilise son pied. Deux rampes arc-en-ciel relient le matelas au sol ; pieds, épaisseur du lit et ombres rendent la différence de hauteur lisible. La maison de poupées mesure 60 cm de large et possède un passage traversant sous un toit opaque. [BedroomArt.swift](../Sources/TurboMiette/BedroomArt.swift) reprend les constantes de [BedroomTrack.swift](../Sources/TurboMietteCore/BedroomTrack.swift).

**Boucan au garage** se déroule sur un sol en béton de 3,8 × 4,6 m. L’établi de 2,2 × 0,70 m est à 90 cm du sol ; le vélo adulte et la roue de secours servent d’étalons d’échelle. Une boîte à outils de 45 cm, des chaussures de 28 cm, de petits pots de peinture et un tournevis parsèment la pièce. La course traverse le dessous de l’établi, puis une passerelle de bois haute de 4 cm franchit une rallonge orange. Les traits de craie et la tache d’huile donnent leur personnalité au parcours. [GarageArt.swift](../Sources/TurboMiette/GarageArt.swift) utilise le même layout que [GarageTrack.swift](../Sources/TurboMietteCore/GarageTrack.swift).

La maison de poupées et l’établi conservent leur toit ou plateau opaque. En vue aérienne, un cercle pointillé montre la position du joueur pendant l’occultation ; la caméra solo suit la voiture humaine et celle du duel garde les deux joueurs visibles en tenant compte de leurs hauteurs. La vue pilote passe au niveau de la voiture sous ces objets. Les huit silhouettes extérieures et leurs points d’attache de roues restent les mêmes sur les trois circuits ; le propre modèle extérieur est masqué quand on conduit depuis le cockpit.

Les anciens dossiers [cuisine](qa/kitchen/README.md) et [chambre](qa/bedroom/README.md) sont des archives de la version précédente. Les nouvelles preuves doivent distinguer mesures physiques, rendus natifs, parcours dans l’application et illustrations de sélection.

## La mauvaise foi sportive

Les pilotes prennent une course minuscule beaucoup trop au sérieux. Une phrase doit être comprise par un enfant et laisser entendre à un ado que personne n'assume son dernier virage. Leur mauvaise foi vise leur résultat, le circuit ou le règlement ; elle ne rabaisse pas le joueur. Les instructions restent directes et les blagues vivent dans le casting, les réactions et les résultats.

« C'était un raccourci. La table a bougé. » donne le ton : phrase orale, image concrète et chute courte. On conserve les répliques et tempéraments du [brief créatif](CREATIVE-BRIEF.md), avec des signes visuels aussi lisibles que les mots. Les huit biographies de [CHARACTERS.md](CHARACTERS.md), reprises dans `Driver.bio`, donnent à chacun des obsessions et des faits absurdes concrets. Le garage affiche la biographie du pilote choisi et sélectionne Lola Pop par défaut. Sa fanfare autoproclamée, ses passagers en pop-corn et ses demandes de rappel prolongent le mégaphone du logo. Malia ajoute l'imagination des briques à assembler et les priorités gourmandes de Pampy : « Pampy, le turbo ! Pas le goûter ! »

## Niveau de preuve

Les sources d'image des sept premiers pilotes et bolides, prompts, exports vectoriels et sept rendus RealityRenderer sont archivés. Ces derniers prouvent le rendu de ces sept modèles hors interface ; le manifeste distingue le lot initial de six et l'ajout de Lola, avec leurs empreintes de sources respectives. Ils ne constituent pas une preuve du nouveau modèle de Malia ; celle-ci est consignée séparément dans [qa/malia-car/README.md](qa/malia-car/README.md). Ses deux illustrations sont générées et intégrées avec leur palette distincte. Les seize anciennes preuves de cuisine et de chambre conservent les sources et cadrages de leur version ; elles ne valident pas les trois circuits refondus. Les [nouveaux rendus natifs](qa/human-scale/native) disposent de manifestes de sources et de mesures physiques ; leur cadrage et leurs empreintes correspondent aux références utilisées pour les trois illustrations refaites. La vérification de la nouvelle interface sur iPhone, iPad et Mac, les commandes tactiles, la lisibilité en mouvement et la fluidité sur appareil sont des contrôles distincts, suivis dans [QA.md](QA.md). Aucun rendu fixe ne garantit une fréquence d'images ou une équivalence photographique avec les illustrations de garage.
