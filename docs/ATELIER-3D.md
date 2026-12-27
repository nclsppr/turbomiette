# Turbo Miette · Les miniatures en course

Le jeu utilise 36 ensembles Blender, dont huit équipages. Le catalogue comprend aussi dix-neuf textures de sols et de glace, quatre repères de porte et deux anneaux de secours. Chaque assemblage a deux sorties issues du même maillage. Le web charge un GLB compacté avec Meshopt. RealityKit charge un USDZ depuis le dossier Studio de l'application. Les bases existantes restent disponibles en cas d'échec. Les scripts et le [manifeste](../Resources/Art/Studio/manifest.json) permettent de régénérer et de vérifier les ressources.

## Ce qui change en piste

| Circuit | Objets du catalogue | Traitement |
| --- | ---: | --- |
| Tartines en cavale | 13 | Pâtisseries et poussins en meringue sur les deux assiettes. Abeilles près de la tartine et sur le pot de miel. Sablés sur les deux tasses. Finitions sur les deux boissons, la cuillère, le beurre, les sucres, les céréales et le linge de table. Aimant de Malia et Pampy, grille-pain et oiseau à la fenêtre. |
| Chambre | 24 | Parquet de chêne à lames de 14 cm. Deux licornes ailées à cœur de feutrine avec poses indépendantes. Train et passagers sur le coffre. Deux poupées à médaillons et ballerines à nœud. Deux cœurs sur la cheminée du train. Maison aux horloges en forme de chat et aux fenêtres de nuit. Attaches sur les dix rails du lit et des rampes. Malia et Pampy dans les montgolfières de l’armoire. Détails du coussin, des livres et des cubes. |
| Boucan au garage | 14 | Dalles de résine bleue avec éclats et traces de gomme. Radio au chaton casqué, lampe articulée et outils sur l’établi. Accessoires sur les pieds, la roue, le vélo, les pots de peinture et leurs pinceaux, la caisse à outils, les chaussures, le tournevis et l'enrouleur. Souris mécanicienne dans la roue de secours, robot Volt sur l’enrouleur, gouttes émaillées sur les pots et médaille de Pampy dans le couvercle. |
| Pelle Position | 3 | Seau au baleineau et aux deux voiliers en relief, bateau en papier à fanion, tortue et poisson du râteau, roi crabe et château aux trois blasons marins. Sable avec de légers sillons et des empreintes. Pont à hublots et lattes peintes. Moulins étoilés au soleil et à la lune. |
| Miettes en sous-bois | 3 | Panier tressé à poignée fleurie et broche coccinelle, mésange à la cerise, écureuil, papillon sur la gourde et nappe. Deux pommes de pin à 89 écailles et leurs coccinelles. Escargot facteur, trois maisons, boîte aux lettres et huit bouquets aux pétales en cœur. Sol forestier unique. Chouette à lunettes, bibliothèque sous le champignon et glands à l’écoute. |
| Mon beau dérapage | 3 | Sapin de 1,42 m à 85 rameaux, 60 lampes, trois boules animalières, une étoile souriante et six friandises. Maisonnette dans le tronc, faon sur la palissade du chalet, cadeaux au renard et au manchot, neige et glace. Étang, berges, roseaux, patins aux étoiles souriantes, écharpe et moufles aux bonshommes de neige à l’est. Lanterne étoilée et deux carpes sous la glace. |

Les 60 entrées du [catalogue](../scripts/studio3d/placements.json) comprennent des structures, par exemple les quatre pieds du même établi. La passe remplace les neuf obstacles extérieurs et les deux licornes. Les pièces intérieures restantes conservent leurs volumes de base avec des ajouts regroupés par pièce. Les portes, les roues, les rampes et les surfaces de conduite gardent les coordonnées de Core. Les trois spéciales réutilisent les mêmes décors.

Le bassin décoratif de 1,56 × 1,08 m se trouve hors de la trajectoire, côté est du jardin. L'adhérence de la plaque existante sous le sapin reste inchangée. Les chronos et fantômes existants restent comparables. Les toits de Baron et Prune ont été relevés pour laisser passer les casques. Les gabarits de collision restent ceux des voitures d'origine.

## Au-delà de la piste

Les accessoires des murs se trouvent dans le groupe de la vue pilote. Leur disparition en vue aérienne conserve la coupe des pièces. Les plantations, les animaux et le chalet restent visibles dans les deux caméras. Les neuf ensembles utilisent les coordonnées de la pièce en millimètres, avec X vers l’est, Y vers le nord et Z vers le haut avant conversion.

| Circuit | Ensembles Blender | Repères depuis le volant |
| --- | --- | --- |
| Tartines en cavale | `kitchen-walls` | Vaisselier, pot de miel à bouton en forme d’abeille, bocaux, basilic, ustensiles et affiche de la tartine |
| Chambre | `bedroom-walls` | Frise de collines, affiche de baleine, sac lapin, toise girafe et mobile |
| Boucan au garage | `workshop-walls` | Porte articulée, manomètre, affiche de rallye, radiateur rayé, écusson et trois petits robots sur les bidons de la tablette |
| Pelle Position | `park-edge`, `park-grove` | Massifs, moulins à vent, pas japonais, cerisiers, nichoir, mésange et biplan de Pampy |
| Miettes en sous-bois | `forest-edge`, `forest-grove` | Talus, fougères, champignons, bouleaux, chênes et chouette |
| Mon beau dérapage | `winter-edge`, `winter-cottage` | Congères et sapins, bonhomme de neige et lapin au tambour à l’ouest, guirlande à l’est et rouge-gorge sur le chalet au nord |

Le square et la forêt gardent leurs arbres d’origine en réserve. Le remplacement de la rangée nord ne s’effectue qu’au chargement du bosquet correspondant. Les panoramas restent ceux du jeu. Un dôme plus large et plus bas décale les raccords en miroir par rapport aux axes de la piste. Lors d’un changement, reporter les mêmes dimensions et azimuts dans `OutdoorArt.horizon` et `prepare-tracks.mjs`.

Le contrôle des fichiers décode les triangles après compression et vérifie leur dégagement par rapport aux trois terrains extérieurs, à l’étang et aux patins. Le calcul de lumière prolonge chaque sol extérieur par une surface à 14 pixels par unité de jeu. Elle se fond dans le sol distant et partage le même atlas et le même appel de dessin que la piste.

## Animation et contact au sol

Les neuf ensembles portent 19 pivots `Live` définis en millimètres autour des points d’appui réels. Le générateur Blender place chaque groupe sous un objet vide. Les deux exports conservent son origine et son nom. Les formules se trouvent dans `web/src/scenery-motion.js` et dans `SceneryMotion` de `RaceWorld.swift`. Les hélices tournent autour des axes inclinés de leurs supports. Les têtes des animaux pivotent indépendamment des pattes. Les deux guirlandes possèdent chacune deux groupes d’ampoules. Seule leur émission varie.

La neige tombe au-dessus du jardin et des rafales emportent des feuilles en forêt. La qualité allégée du Web divise leur nombre par deux. La pause fige les animations et la réduction des mouvements coupe la météo. Sur Apple, la météo reste désactivée sur simulateur. Les mouvements du décor s’arrêtent en économie d’énergie ou en cas de pression thermique.

Chaque pneu arrière prélève le matériau à son point d’appui. Sur le bord de la patinoire, une roue peut soulever de la poudreuse et l’autre des éclats de glace. Dans le vide, la roue ne projette rien. À la réception d’un saut, chaque particule garde le matériau reçu à son émission. Le son et la conduite utilisent toujours le sol sous le centre du bolide. Ces effets sont indépendants du calcul des trajectoires et de l’adhérence.

Sur Apple, au passage de 72 à 20 particules, les projections et les étincelles les plus récentes restent visibles. Au retour à la qualité normale, le prochain éclat utilise une place libre. Le [test Swift](../Tests/TurboMietteCoreTests/RacingParticlePoolTests.swift) parcourt toutes les positions du curseur avec des durées de vie différentes. Sur Mac Apple Silicon, `bash scripts/check-art-pass.sh` vérifie aussi les positions des salves, leurs traînées et la réutilisation des 144 entités RealityKit.

Après une modification, reconstruire le moteur WebAssembly et lancer `npm --prefix web test` pour vérifier les deux pilotes, les sols et les atterrissages. `node web/scripts/check-assets.mjs` vérifie les pivots, le retour au repos, la neige et la séparation des ampoules. Les triangles décodés sont testés à plusieurs instants du mouvement.

## Carrosseries et feux

Les huit équipages sont livrés avec les pièces fixes de leur carrosserie. Les passages de roues, la préparation du moteur et les accessoires partagent les matériaux du groupe Body. Les numéros, les phares et les roues d’origine restent dans le châssis de base. Le remplacement de l’équipage est facultatif. En cas d’échec de chargement, le châssis conserve son habitacle d’origine.

| Fichier Blender générateur | Pièces visibles |
| --- | --- |
| `open_cars.py` | Ouïes et porte-voix de Lola, compresseur et échappements de Rita, ressorts et garde-boue de Gigi |
| `coupes.py` | Calandres et pièces de carrosserie des coupés de Bob, Prune et Baron |
| `van.py` | Verrières des trois coupés, pare-brise et vitres latérales du fourgon, saute-vent de Rita |
| `utility_cars.py` | Arches et briques de Malia, écusson, pare-chocs et toit du fourgon de Papi |

`coachwork.py` exprime les positions en millimètres depuis le centre du châssis, X vers l’avant et Z vers le haut. Avant la sauvegarde, le générateur compare les sommets et centres de faces des pièces ajoutées aux pneus de `WorldArt.addDieCastWheels` à 25 angles de braquage, de −0,48 à +0,48 radian. Ce contrôle se fait au repos de la suspension. Examiner aussi les réceptions en course. Les vues de contrôle acceptent le nom d’un pilote seul ou suivi de `-face`, `-profile`, `-rear` ou `-top`.

```sh
node scripts/studio3d/inspect.mjs prune prune-face prune-profile prune-rear prune-top
```

Les cinq équipages vitrés partagent le même motif RGBA de 128 × 64 pixels, intégré à chaque GLB et USDZ. Le centre reste clair, avec une opacité proche de 4 %. Les traits de lumière longent les montants et les bords sont teintés. Le reflet dynamique du lieu se superpose au motif. Les UV sont continus sur le nez du coupé et repartent à chaque montant. Sur le fourgon, la projection de la vitre latérale est affine pour éviter une cassure du reflet. Le contrôle de compilation relit le canal alpha dans le GLB et vérifie la présence du même PNG dans le paquet Apple.

Le Web reprend les quatre états de matériau de `RacingCarPolish`. Les cabochons rouges restent visibles et les commandes de frein des deux joueurs sont indépendantes, même avec deux exemplaires du même bolide. Les adversaires et le mode de démonstration utilisent la décélération.

### Confort et profil léger

En mouvement réduit, les têtes, le volant et la suspension reviennent au repos. Le mouvement des pneus suit la distance parcourue. À la reprise, les virages et les réceptions effectués pendant cette période ne déclenchent aucun rattrapage. Sur Apple, le changement de préférence resynchronise aussi la scène en pause. Sur le Web, la pause conserve son image et le changement s’applique à la première image suivante.

Sur le Web, le regroupement des peintures détache les conteneurs anonymes qu’il a vidés. Le test applique le braquage, la suspension et les feux sur les huit voitures avec et sans équipage Studio. Il compare les maillages et les matrices avec ceux de la hiérarchie complète. Les huit assemblages Studio totalisent 273 nœuds contre 778 auparavant, et les huit versions de secours 212 contre 809. La fréquence d’affichage sur appareil reste à mesurer.

## Raccords du ruban sur les neuf tracés

À l’intérieur de certains virages, les bords des deux segments se croisaient en X. À l’extérieur, un espace de plusieurs voitures séparait les bandes. [Le découpage partagé](../Sources/TurboMietteCore/RouteTape.swift) joint maintenant les deux morceaux sur la bissectrice du virage. La coupe tient compte de la longueur disponible entre deux virages serrés, en particulier dans le bac à sable. Les interruptions devant les trous, les obstacles, les surfaces à risque et les fortes marches sont conservées. Le tracé de course et les portes ne changent pas.

- Les [tests Swift](../Tests/TurboMietteCoreTests/RouteTapeTests.swift) vérifient la fermeture du tour sur sol nu, la largeur des coupes, le rythme des couleurs et la séparation des bandes sur les neuf décors. Sur les tracés du jeu, le nombre de paires de morceaux qui se chevauchent passe de 319 à zéro, hors flèches.
- Pour les six classiques Web, le ruban est déjà inclus dans le GLB. Cette passe Linux remplace les deux maillages de couleur concernés par circuit à partir des sommets Swift, y compris la découpe sur les coutures du lit. Elle conserve les autres objets. Pour régénérer la salle complète sur macOS, utiliser `bash scripts/export-web-models.sh`. Le [test Web](../web/scripts/test-stage-ribbon.mjs) contrôle directement l’absence de croisements dans les triangles décodés. Une tolérance de 0,001 unité de scène absorbe la quantification.
- En local sur Chromium logiciel, les 23 vues du profil léger conservent leurs 2 264 appels de dessin. La comparaison des états de course avant et après sur 1 800 images des neuf tracés et des six duels retrouve les mêmes positions, caméras, portes et résultats. Seule la géométrie décorative du ruban des spéciales est exclue de cette comparaison.

## Balisage des trois spéciales

Les découpes du ruban jaune et cobalt et les cartes en papier viennent de `RouteTape.swift`. Apple les lit directement. Le navigateur demande les sommets à la première ouverture de chaque spéciale. Il remplace seulement les encres des cartes d’origine et assemble le tout en un maillage. Les obstacles et les zones à conserver visibles, dont la planche, la racine et la glace, interrompent le ruban. Un ancien moteur en cache garde le guidage simplifié. Les portes restent à leurs coordonnées de course.

`npm --prefix web test` contrôle les trois tracés sur les vrais modèles, la direction des flèches, les portes et les feux des huit équipages. La qualification des deux vues vérifie également les performances des trois spéciales.

L’arche d’arrivée des spéciales Web porte six bandes anthracite sur fond jaune. Elle se distingue de la porte 1 même quand le tube masque le damier au sol. Les deux couleurs partagent les 1 680 triangles du modèle et un seul appel de dessin par arche. Le [contrôle des portes](../web/scripts/test-gate-art.mjs) échantillonne les 24 sections depuis le dessus dans les deux profils de rendu.

## Se repérer en course

Les six circuits et les trois spéciales partagent les [quatre motifs de porte](../scripts/studio3d/gate-approach.mjs). Le filet crème et le fond bleu nuit détachent les chevrons du sable, de la neige et des sols sombres. L’arrivée se reconnaît au damier. Les quatre PNG communs à Apple et au Web pèsent 19 785 octets au total. Core calcule leur position en amont de chaque porte, y compris sur la couette et entre les obstacles de la cuisine et du garage. Seuls les repères visés par les joueurs humains sont visibles. En duel, les deux joueurs peuvent viser deux portes différentes.

La mini-carte entoure la cible, coche les portes franchies et trace la flèche du pilote au premier plan. En tours libres, les portes apparaissent sans itinéraire imposé. Sur le Web, le fond est recalculé au changement de cible ou de parcours. En vue pilote, la jauge du turbo suit le bas du chronomètre même lorsqu’il occupe deux lignes. Le contrôle tactile vérifie leur espacement en paysage et sur des écrans de 390 et 320 pixels de large. En contre-la-montre, l’habitacle et les roues du fantôme se détachent en bleu nuit sur la coque cyan. Une passe de profondeur limite les superpositions. Le fantôme s’efface lorsque les centres des bolides sont distants de 12 unités Core ou moins en vue aérienne, de 53 ou moins en vue pilote.

Les tests Swift vérifient 117 points par motif sur les 36 emplacements. Les tests Web contrôlent les positions issues du moteur WASM, le duel, la mini-carte et les fantômes des huit équipages avec et sans ressources Studio. Sur Chromium logiciel, les 23 cadrages de référence conservent les mêmes poses, triangles et appels de rendu que la version précédente. Les maxima sont de 250 appels et 388 345 triangles. Dans les essais séparés avec un record, le fantôme ajoute deux appels Web lorsqu’il est visible. Les temps sur appareil restent à relever.

Le double contour bleu nuit et ivoire est plus large pour les petites vues. Trois chevrons marquent les portes, un damier de quinze cases distingue l’arrivée. Sur les 13 flèches de route du jardin enneigé et du bac à sable, le cobalt remplace le crème. Les autres encres restent celles des pièces d’origine.

Douze des 59 cartes latérales empiétaient sur un pied, un damier ou un repère d’approche. Core les décale le long du bord ou sur le bord opposé dans les virages courts. Les 47 autres restent en place. Sur les modèles Web déjà exportés, le navigateur retrouve les quatre coins de chaque carte classique et déplace ensemble papier, dessin et adhésif au chargement. Les spéciales reçoivent directement les nouveaux sommets. Les tests contrôlent les dégagements sur les neuf tracés, les six modèles Web et les deux profils de rendu.

## En vue pilote

Le volant suit le sens et la vitesse du virage, même pendant une démonstration. Une aiguille jaune plus large lit la vitesse du bolide sur les onze graduations. Elle reste lisible quand la réduction des animations immobilise le volant. Le calcul commun se trouve dans [RaceCockpitCamera.swift](../Sources/TurboMietteCore/RaceCockpitCamera.swift). Les huit habitacles Web conservent leur peinture et leurs six témoins de turbo.

En solo, la vue aérienne suit la hauteur du sol pendant le passage en vue pilote. Le changement de caméra conserve les filtres de pente et de zoom, sans dessiner deux vues. Sur le Web, le guidage et la minicarte changent dès la première image dans la nouvelle vue, même après un téléchargement tardif. [Le test de caméra](../web/scripts/test-race-camera.mjs) compare la sortie de rampe à une montée complète en vue aérienne et entraîne les instruments avec le vrai moteur WebAssembly.

## Retrouver une porte et revenir en piste

Après une arrivée avec une porte manquante, **Reviens** guide vers l’entrée de la porte. À distance, la flèche suit la portion du parcours qui précède cette porte pour rejoindre notamment les règles de la cuisine et éviter le flanc du lit. À contresens, elle vise les chevrons au sol. **Traverse** prend le relais du côté de l’entrée. Seul le moteur de course peut valider un passage. Les tours libres sans porte manquée gardent la visée directe.

En vue pilote sur le Web, l’anneau jaune de la porte manquée se découpe en quatre traits pendant **Reviens**. Il se referme dès que **Traverse** apparaît, même en tours libres. Le numéro reste visible jusqu’au franchissement. La forme de l’anneau distingue les deux consignes sans animation ni changement de couleur.

Le Web et Apple lisent la cible de chaque joueur dans `RaceEngine.gateGuidance(for:)`. Le panneau du cockpit Web utilise le même cap que la petite flèche et le dessine selon huit orientations. Les consignes de chute et de reprise ont priorité. La flèche directionnelle laisse place à une flèche vers le bas pendant la chute. Chaque message est disponible en français et en anglais. Le navigateur ne répète pas la consigne dans la zone d’annonce quand le cap seul change.

Les [anneaux](../scripts/studio3d/rescue.mjs) portent des triangles tournés vers l’intérieur à la chute et des chevrons tournés vers l’extérieur à la reprise. Une paire de textures de 19 348 octets est partagée entre les joueurs. Le mode mouvement réduit conserve les repères fixes. Si le chargement échoue, un anneau géométrique prend le relais. Les fenêtres de chute et de reprise viennent toujours de `recoveryVisual`.

Les [essais de guidage](../web/scripts/test-gate-cue.mjs) font franchir la ligne trop tôt sur chaque tracé. En suivant uniquement la direction affichée, le pilote rejoint la bonne porte et la valide sans gagner de tour. Swift vérifie les deux sens de passage aux 27 portes. Sur Chromium logiciel, les anneaux ajoutent chacun un appel et deux triangles en WebGL 2 et WebGPU. Les positions et les coûts des 23 vues de référence sont inchangés. Ces mesures ne donnent pas la fréquence d’image sur appareil.

## Lire le classement et les commandes

Les plaques de rang du Web gardent une largeur fixe lors d’un dépassement. Le numéro reste lisible en plus des teintes or, argent et bronze. En cas de progression identique, le tableau reprend le départage Apple par identifiant de course. Cela distingue deux exemplaires du même équipage. Le résultat officiel reste prioritaire dès l’arrivée. Les [essais de classement](../web/scripts/test-rank.mjs) vérifient les 384 grilles de duel, une égalité après le départ et deux manches jusqu’au podium, dont un abandon.

Le voyant rouge du frein fait apparaître un point d’exclamation sur le cadran du pilote concerné. Il suit la commande après réaffectation des boutons. En duel, les deux jauges de turbo conservent la même longueur malgré les changements de statut et de pourcentage. Le seuil de redémarrage a un filet sombre sur les fonds clairs. Le réglage de confort et la réduction des animations du système suppriment l’éclair de recharge. Le libellé accessible donne la réserve, l’état du turbo et le freinage.

Les essais locaux sous Chromium et WebKit Linux ont couvert les deux langues, du format 320 × 568 au format 1024 × 768. Les [contrôles de duel](../web/scripts/qualify-duel.mjs) vérifient les commandes indépendantes et la longueur des jauges. Les changements restent limités à l’interface et au calcul du rang provisoire Web. Aucun modèle, appel 3D ni résultat officiel supplémentaire.

## Commandes tactiles du duel

La [capture de la deuxième manche sur iPhone simulé](https://github.com/nclsppr/turbomiette/actions/runs/48989185246/job/150679532864) montre que le suffixe « J2 » coupe plusieurs commandes. Chaque poste possède déjà son bandeau « Joueur 1 » ou « Joueur 2 ». Les huit touches affichent donc le nom court de leur action, avec une réduction de police limitée aux fenêtres étroites. VoiceOver garde les noms complets et distincts de chaque poste, traduits avant affichage. Le test du duel contrôle les huit noms accessibles après le changement de pièce. Les zones tactiles, les affectations des commandes et la télécommande tvOS restent inchangées.

## Suivi du travail graphique

Les [murs et lisières](https://github.com/nclsppr/turbomiette/pull/16), les [mouvements et contacts](https://github.com/nclsppr/turbomiette/pull/17), les [carrosseries, feux et spéciales](https://github.com/nclsppr/turbomiette/pull/18), les [vitrages et réglages de confort](https://github.com/nclsppr/turbomiette/pull/19) et les [repères de porte et fantômes](https://github.com/nclsppr/turbomiette/pull/22) précèdent le [guidage de retour](https://github.com/nclsppr/turbomiette/pull/23) validé en [CI Web](https://github.com/nclsppr/turbomiette/actions/runs/48989185221). La référence `8ee4fe2` a passé les contrôles [Web](https://github.com/nclsppr/turbomiette/actions/runs/48984725903), [Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/48985618435), [Safari](https://github.com/nclsppr/turbomiette/actions/runs/48985618445) et [tvOS sur simulateur](https://github.com/nclsppr/turbomiette/actions/runs/48984725822/job/150665462057). Un [incident Metal en duel iOS](https://github.com/nclsppr/turbomiette/actions/runs/48984725822/job/150665462208) est suivi dans le [journal de validation](proofs/VALIDATION.md).

[Le guidage](https://github.com/nclsppr/turbomiette/pull/23) et [les instruments du duel](https://github.com/nclsppr/turbomiette/pull/24) sont en ligne sur la révision `f21b8fa`. Les vérifications [Web](https://github.com/nclsppr/turbomiette/actions/runs/48991819889), [Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/48993068425) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/48993068426) ont réussi. La PR de guidage a aussi passé [la cuisine sur tvOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/48989185246/job/150679532470) et le duel sur simulateur iOS 27.0 et [27.2](https://github.com/nclsppr/turbomiette/actions/runs/48989185246/job/150679532738), au premier essai. L’affichage des nouveaux libellés de commandes reste à revoir sur les prochaines captures et sur appareil.

La [PR des commandes tactiles](https://github.com/nclsppr/turbomiette/pull/25) est passée sur la révision `1d5cfcf` en [CI Web](https://github.com/nclsppr/turbomiette/actions/runs/48996752287), sur [Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/48998043943) et sur [Safari](https://github.com/nclsppr/turbomiette/actions/runs/48998043909). Les deux échecs du parcours caméra sur une révision précédente de cette PR sont détaillés dans le [journal de validation](proofs/VALIDATION.md).

La [révision des caméras](https://github.com/nclsppr/turbomiette/pull/26) a passé les parcours des [six circuits sur iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/49008103733/job/150740405085), du [duel sur iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/49008103733/job/150740404976) et des [deux caméras sur tvOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/49008103733/job/150740404746) en simulation. Les captures de Safari sur Mac ont révélé une perte de couleur que le classement et la diversité des pixels ne détectaient pas. Le [journal de validation](proofs/VALIDATION.md#matières-de-la-cuisine-sur-safari) décrit la reproduction et le contrôle de la palette.

### Le jardin en hiver et les jouets de la chambre

- Sur **Mon beau dérapage** et **Étoile polaire**, les nervures et les nœuds du tronc restent visibles sous les 85 rameaux. Un bourrelet de neige raccorde le pied au sol. Les 22 arbres de la lisière ont des couronnes décalées et des pointes de branches sous la neige. Les deux modèles totalisent 46 141 triangles contre 46 175. À la première porte de la spéciale, contrôler le chiffre jaune depuis le cockpit de Malia.
- Le [générateur de neige](../scripts/studio3d/snow.mjs) varie les reliefs sur toute la surface du jardin. La plaque de glace de 36 × 25 cm partage ses coins arrondis avec la zone de glisse. Le contrôle mesure la continuité des bords, le contraste à distance et la répétition à 76 et 152 cm dans les deux axes.
- Dans **Dodo Rodéo**, un poussin conduit le train de l’ours et du lapin. Les bielles relient les roues, la cheminée est creuse et une étoile se lit sur le toit. Les quatorze roues gardent leurs appuis. Le train utilise deux lots de rendu et 14 428 triangles.
- Sur les deux poupées, les jambes raccordent les chaussures au corps et les mains prolongent les poignets. Les cols étoilés, les fleurs et les deux robes plissées partagent le lot de `bedroom-details` avec les autres détails de la pièce, pour un total de 23 778 triangles. Le générateur vérifie les deux extrémités de chaque jambe contre les volumes de la chaussure et du corps.
- Par rapport à `294cd58`, les 23 cadrages WebGL 2 en qualité basse gardent le même nombre d’appels de dessin et les mêmes positions. Le maximum mesuré localement avec SwiftShader atteint 250 appels et 388 311 triangles. Les douze vues en rendu physique gardent les positions des quatre concurrents. Ces mesures ne donnent pas la fréquence d’affichage sur appareil.

- Sur [Safari Mac, révision 3e28b0e](https://github.com/nclsppr/turbomiette/actions/runs/49022539351), le bois de la cuisine et le rose du cockpit de Lola sont à nouveau visibles dans les deux cadrages contrôlés. Voir les [mesures et limites de la comparaison](proofs/VALIDATION.md).
- Dans **Miettes en sous-bois** et **Le grand détour**, les dix chênes se ramifient au-dessus des racines et les neuf bouleaux portent des marques d’écorce. Les feuilles pliées cassent le contour des couronnes. Dans **Pelle Position** et **Seau express**, les douze arbres du parc reprennent ce dessin, avec des bouquets de cerises et seize massifs étagés. Le [contrôle des ressources](../web/scripts/check-assets.mjs) vérifie que les feuillages mobiles restent en retrait de la piste sur toute l’amplitude du vent.
- Dans **Dodo Rodéo**, les manches du gilet s’ouvrent sur le parquet. Le col, la bande de losanges, la poche étoilée et les boutons partagent un seul lot avec les attaches du train. Le modèle `rails` conserve les 5 428 triangles des attaches et en ajoute 3 794 pour le gilet.
- Les cinq paires GLB et USDZ se régénèrent à l’identique avec le même environnement. Chaque modèle reste sous 24 000 triangles. Par rapport à `3e28b0e`, les 23 vues légères gardent leurs appels de dessin et les positions des bolides. Le maximum reste à 250 appels et 388 311 triangles. Pour les gros plans, lancer `node scripts/studio3d/inspect.mjs chenes perchoir bouleaux taillis verger branche pommier gilet maille couture`.
- Sur le Web, après une baisse de résolution, chaque remontée demande six secondes de cadence stable. Un palier trop coûteux est écarté pour le reste de la course. Après douze secondes stables au plafond, les effets peuvent revenir au chargement suivant. Le [test de cadence](../web/scripts/test-render-quality.mjs) simule aussi les pauses et les profils allégés.
- Sur le podium Web, **Revoir mon arrivée** affiche le tracé complet sans lecture automatique en mode calme ou avec la réduction des animations du système. Les flèches du curseur permettent d’avancer pose par pose. En lecture animée, déplacer le curseur suspend la lecture. Le [test du podium](../web/scripts/qualify-resilience.mjs) rejoue ces gestes dans une course de démonstration.

- La [révision des bosquets](https://github.com/nclsppr/turbomiette/pull/28) passe le [contrôle public Safari sur Mac](https://github.com/nclsppr/turbomiette/actions/runs/49029448097) avec les deux cadrages attendus. Le [simulateur tvOS](https://github.com/nclsppr/turbomiette/actions/runs/49028351380/job/150806149885) a quitté la vue aérienne en cuisine sur une rupture XPC du pilote Metal. La vue pilote a atteint la course. Les [critères de reprise](proofs/VALIDATION.md) exigent un diagnostic concordant avant de rejouer les deux vues.
- Dans **Boucan au garage**, le panneau de l’établi porte trois clés sur une réglette, une pince articulée, un mètre déroulé et un manche nervuré. L’ardoise reprend les 22 points du tracé, les trois portes et le damier de la véritable ligne d’arrivée. Le [test du modèle compressé](../web/scripts/test-stage-ribbon.mjs) vérifie les points, les centres des repères et les quatre coins du damier par rapport au moteur de course. Les deux chaussures reprennent l’éclair de la caisse, avec bout ivoire, col rembourré et lacets asymétriques.
- Les deux modèles du garage utilisent 23 837 et 23 580 triangles. Les exports GLB et USDZ sont reproductibles avec l’environnement ci-dessous. Le chargement du décor Web pèse 3 202 402 octets avec les textures et la lumière. Sur les 23 prises légères comparées à `4df7f66`, le nombre d’appels et la position du premier pilote restent identiques. Les deux prises du garage gagnent 1 764 triangles chacune. Le maximum de la série reste de 250 appels et 388 311 triangles. Les douze prises en éclairage complet conservent les caméras et les positions des quatre bolides.

### Duels à distance et confiture à la fraise

La [version du garage](https://github.com/nclsppr/turbomiette/pull/29) a passé les courses publiques sous [Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49040013696) et [Safari Mac](https://github.com/nclsppr/turbomiette/actions/runs/49040013654). Sur [simulateur tvOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/49037625790/job/150836159755), les deux vues de la cuisine ont atteint la course au premier essai.

- Quand la voiture devient petite en duel, un anneau évidé et une pointe montrent son orientation réelle. La pointe se déploie entre 30 et 20 pixels sur le Web, ou points sur Apple. Elle disparaît quand les bolides se rejoignent. Le pilote reste visible et les lettres J1 et J2 distinguent les deux équipages sans dépendre de la couleur. Les symboles de retour en piste restent prioritaires.
- À 560 × 320, dans le garage, le bouton Pause et les chronos pouvaient masquer J1 sous l’établi, même si son étiquette restait dans l’écran. La projection Web tient compte de la place occupée par les bandeaux et les touches, sans changer le moteur de course. Quand les deux noms ne tiennent plus à la verticale, ils se placent sur les côtés. Sur Apple, ils se tournent vers le centre utile si la place le permet.
- En duel dans les trois pièces, un fond bleu nuit entoure la maquette. Sur le Web, un dégradé peint dans les sommets ajoute une ombre de contact autour du socle. Le [contrôle des repères](../web/scripts/test-duel-markers.mjs) vérifie les six circuits à la taille minimale, le changement de vue, les chutes et les dimensions des trois socles du jeu. Il se lance avec `npm --prefix web test` après la compilation du moteur.
- Sur la table de **Tartines en cavale**, le pot renversé porte une fleur de fraisier en relief et une frise de feuilles autour de l’étiquette. La confiture rejoint la traînée existante. Le couvercle reprend les crans et le motif vichy de la cuisine. Les 10 268 triangles des autres accessoires restent inchangés. Le lot `breakfast-details` passe à 23 938 triangles. Les deux exports GLB et USDZ sont reproductibles. Pour comparer les détails, lancer `node scripts/studio3d/inspect.mjs pot couvercle confiture croissant the sucre cereales`.
- Le chargement de la cuisine pèse 3 821 226 octets sur le Web. Les 23 vues légères comparées à `5a3f6fb` conservent les positions du premier pilote. Seule la vue du dessus de la chambre ajoute un appel et 392 triangles pour le contour. La série culmine à 250 appels dans la chambre et 401 488 triangles dans la cuisine, sous les limites de 300 et 500 000. Ces mesures sur poses fixes ne donnent pas la cadence sur appareil.

### Quand le premier pilote termine

Sur la [révision des duels](https://github.com/nclsppr/turbomiette/pull/30), une arrivée avec un grand écart pouvait mettre le dernier pilote hors champ. Dans **Boucan au garage**, en mode calme avec la graine 27, la caméra retrouvait une hauteur de 8,4 alors que son centre suivait encore les deux voitures. Sur 1 024 × 768, le centre de l’étiquette J2 se retrouvait 38 pixels au-dessus de l’écran.

Le [cadrage partagé](../Sources/TurboMietteCore/RaceCameraFraming.swift) du Web et de RealityKit conserve la marge nécessaire au dernier humain pendant le recentrage. Les spectateurs et le mode solo gardent leur cadrage. Le [test Web](../web/scripts/test-duel-markers.mjs) rejoue l’arrivée à 4 Hz, puis vérifie le retour au zoom normal. Les tests Swift couvrent les deux places, le décalage horizontal et vertical, les reliefs et la réduction des animations.

En local, les deux versions WASM ont donné les mêmes 72 podiums et les mêmes états de course sur 20 286 pas, à l’exception de 186 cadrages. Ce contrôle utilise les six circuits, trois formats, deux graines et les deux réglages de mouvement. Les 5 cas de recouvrement ou de sortie constatés en mode calme sur la graine 27 ont disparu sur les six formats contrôlés. Les essais sur appareils Apple restent à faire.

### Autour de la table et dans le garage

Les deux nouveaux ensembles restent visibles dans les deux caméras, indépendamment des accessoires muraux de la vue pilote. Les exports GLB et USDZ sont reproductibles avec les outils ci-dessous.

- `kitchen-furniture` ajoute un verger en papier découpé derrière les rideaux, un pot de basilic, des casseroles en cuivre, une manique, le pain dans le four et les aimants du réfrigérateur. Les six dossiers cintrés portent des médaillons de fruits assortis aux assises. Le tout représente 23 380 triangles.
- `bicycle` donne du relief aux deux pneus et aux jantes du vélo. Les valves, les rayons croisés, les leviers, les câbles et le pédalier suivent le cadre existant. Le lot représente 16 534 triangles.
- Le [test des maillages livrés](../web/scripts/test-room-details.mjs) décode les GLB compressés. Il vérifie que le mobilier reste hors de la piste, que les dossiers proches laissent voir la table, que les pneus touchent le sol dans le volume prévu et que les deux bandes de roulement ont chacune 48 crampons. Pour inspecter les pièces, lancer `node scripts/studio3d/inspect.mjs jardin fenetre plan chaise dossier magnet four cuivre velo roue profil pneu`.
- Sur les 23 vues Web légères comparées à `3138059`, les positions du premier pilote restent identiques. L’écart maximal est de deux appels de dessin. Les pics de 250 appels et 424 200 triangles restent sous les plafonds de 300 et 500 000. Les ressources de la cuisine occupent 3 957 994 octets et celles du garage 3 281 189 octets, sous les 4 Mio par décor.

### Pendant le chargement sur le Web

Le [dernier contrôle Safari avant cette passe](https://github.com/nclsppr/turbomiette/actions/runs/49047085185) a relevé 21,485 s entre le clic et la grille. Cette mesure isolée inclut le réseau et le premier rendu. Les décors complémentaires et l’éclairage démarrent désormais dès le premier fragment du modèle de la piste. Le [test du chargement](../web/scripts/test-track-loading.mjs) vérifie les six listes de ressources, les réponses en cache, les erreurs et la libération des ressources arrivées en retard.

En local, sur trois chargements par variante avec les mêmes 64 URL et une latence simulée sur le bois, les murs et la lumière, la médiane du chargement de la scène de cuisine passe de 1 260 à 835 ms sous Chromium et de 1 055 à 894 ms sous WebKit Linux. Cette mesure s’arrête avant la première image. Pour suivre le délai complet en production, comparer plusieurs exécutions du contrôle Safari.

La carte de départ reprend l’illustration du circuit ou de la spéciale et le ou les pilotes de la manche. Les chronos et les commandes attendent la grille. Pause reste disponible. Le [contrôle des interruptions](../web/scripts/qualify-resilience.mjs) ralentit la deuxième manche, vérifie la carte et demande une pause avant le décompte. Les essais locaux couvrent aussi six formats en français et en anglais sous Chromium et WebKit Linux.

### Les instruments au volant et les appuis brefs

Sur quatre des 24 captures historiques du simulateur iPhone 18 Pro, le cadran ou la jante du volant était incomplet. Le contrôle du centre de l’écran ne couvrait pas les instruments. La cause exacte de ces disparitions reste à confirmer sur appareil.

[La planche de bord et le capot](../Sources/TurboMiette/CockpitGeometry.swift) utilisent les mêmes formes dans RealityKit et les huit GLB du Web. Toutes les pièces du volant suivent un seul pivot. L’aiguille et les six voyants gardent leur mouvement indépendant.

Le contrôle iOS des six circuits conserve la première capture. Sur le simulateur en 2 622 × 1 206, il normalise l’orientation et mesure le fond du cadran et le sommet de la jante. Si l’un manque, il examine deux autres images de la même course. Les lectures sont consignées sous `TM_INSTRUMENTS`. Trois lectures incomplètes font échouer le test. Le contrôle Swift ci-dessous vérifie les maillages, leurs normales, leurs UV et la projection des instruments à 27 angles de braquage, avec trois témoins privés respectivement de la planche de bord, du volant ou du capot. Il fonctionne sans RealityKit et tourne dans la CI Web.

```bash
mkdir -p .build
swiftc -parse-as-library Sources/TurboMiette/CockpitGeometry.swift \
  Tests/TurboMietteUITests/CockpitReadability.swift \
  scripts/check-cockpit-geometry.swift -o .build/check-cockpit
.build/check-cockpit
```

La [leçon en anglais sur iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/49055459610/job/150894305359) est restée à la première consigne après un appui de 180 ms. L’ancien code ne lisait les touches qu’à la mise à jour de la scène. Le coach observe aussi le début d’un appui gauche, droite ou frein pendant la course. Un geste entre deux images peut ainsi valider la consigne sans conserver une commande après le relâchement. La consigne de direction reste visible pendant une chute. Comme sur le Web, un geste de direction reste reconnu pendant cet intervalle. Le frein attend le retour en piste. Le turbo, les portes et le tour exigent toujours leur effet dans le jeu. [Le contrôle de carrière](../scripts/check-local-career.swift) couvre les appuis brefs, le maintien du bouton et le refus d’un turbo non déclenché.

### Les jouets du bac à sable et la visibilité des décors

Dans **Pelle Position** et **Seau express**, un crabe et une baleine en relief se partagent les deux faces du seau. Une vague relie les voiliers. Des fenêtres cintrées, des briques et deux étoiles de mer complètent le château. Les grains de sable utilisent moins de facettes. Les deux exports du lot `sandbox` comptent chacun 23 664 triangles. Le script Blender contrôle les sommets par rapport aux trois obstacles du catalogue. Pour les gros plans, lancer `node scripts/studio3d/inspect.mjs crabe baleine plage amer voilier mousse chateau cour`.

Sur le Web, la sphère qui entoure un groupe d’objets peut recouvrir la piste alors qu’aucun objet n’est visible. Le [contrôle de visibilité](../web/src/track-culling.js) examine alors les boîtes de chaque exemplaire, indépendamment pour chaque caméra et chaque ombre. Les éléments mobiles gardent le comportement de Three.js. Le [test](../web/scripts/test-track-culling.mjs) parcourt les six circuits compressés.

Sur les 23 vues Web légères, l’optimisation seule a conservé les pixels et la pose du pilote par rapport à `f3326d4`. En incluant les nouveaux jouets, le total passe de 2 775 à 2 543 appels de dessin et de 4 900 910 à 4 450 393 triangles. Les maxima passent de 250 à 230 appels et de 424 200 à 399 017 triangles. Ces comptages sur images fixes ne mesurent ni les images par seconde ni le temps de chargement. Le [dernier test Safari avant cette passe](https://github.com/nclsppr/turbomiette/actions/runs/49056426396) a relevé 26 s du clic à la grille et 40,3 images/s. Répéter les mesures sur le même matériel avant de conclure.

Sur [iOS 27.2 dans la PR #33](https://github.com/nclsppr/turbomiette/actions/runs/49064400303/job/150923217990), cinq circuits ont montré les instruments dès la première lecture. Dans le jardin, la première image affichait les six témoins et l’aiguille sans le panneau, la jante et le centre du capot. Les scores sont passés de 0/0 à 68/64 à la deuxième lecture. Les trois maillages concernés avaient des coordonnées de texture. Cette corrélation ne prouve pas la cause.

Le simulateur emploie des teintes unies pour tout l’habitacle. Sur appareil et pour les exports, les maillages conservent leurs UV et leurs matériaux texturés. Le contrôle iPhone archive aussi les images de suivi éventuelles, avec les mêmes délais et seuils. Comparer en priorité les premières images et les relevés `TM_INSTRUMENTS` des deux versions d’iOS.

### Le goûter et les cadeaux

Le renard brodé sur le panier de **Miettes en sous-bois** et du **Grand détour** porte une écharpe sur le cadeau rouge de **Mon beau dérapage** et d’**Étoile polaire**. Le paquet turquoise arbore un manchot. Les fleurs sur les deux côtés du panier se retrouvent sur la gourde et son bouchon. La face du nœud accueille une abeille et des cerises. Chaque objet garde trois groupes de matériaux et ses dimensions d’origine.

| Ensemble | Triangles GLB et USDZ | Gros plans avec `node scripts/studio3d/inspect.mjs` |
| --- | ---: | --- |
| Panier | 23 656 | `ruban broderie nomade couronne souci vichy` |
| Cadeau rouge | 13 150 | `renardeau lutin houx frimas` |
| Cadeau turquoise | 13 780 | `bonnet floconBleu` |

Les 23 cadrages légers gardent les poses et les 2 543 appels de dessin de `6ccf985`. La somme passe de 4 450 393 à 4 467 799 triangles (+0,39 %). Le maximum reste de 230 appels et 399 017 triangles. Un contrôle local supplémentaire a couvert les quatre passages de chacune des trois spéciales dans les deux caméras. Sur ces 24 images, les maxima sont de 169 appels et 322 543 triangles. Les mesures proviennent de Chromium en rendu logiciel.

### La minicarte dans les raccourcis

En allant tout droit avec Lola dans la forêt, la flèche du pilote sortait du dessin avant le bord du terrain. Sept tracés ont reproduit ce problème, y compris les trois spéciales. La minicarte conserve son échelle et ses repères. Seules les icônes des véhicules s’arrêtent au bord, sans changer de cap. Sur le Web, la marge suit les quatre coins arrondis.

[Le calcul commun](../Sources/TurboMietteCore/Minimap.swift) découpe le tracé aux distances déjà employées par le guidage. Un trait jaune bordé et deux fois plus large indique la section à parcourir. En tours libres, aucune ligne ne relie les portes. Le libellé accessible indique l’objectif courant ou le résultat, sans nouvelle annonce à chaque image. Apple prépare le plan au changement de manche. Le Web reçoit les sections au chargement du catalogue et redessine le fond quand la cible change. Un ancien moteur hors ligne conserve les portes et le tracé simple.

Les [tests Swift](../Tests/TurboMietteCoreTests/MinimapTests.swift) couvrent les virages, les distances et quatre dimensions d’affichage. Le [test Web](../web/scripts/test-minimap.mjs) entraîne les neuf parcours jusqu’à l’arrivée, les raccourcis, les coins, les tours libres et le cache. Sur 1 800 pas de simulation, les neuf courses et six duels ont conservé les états de course de `6ccf985`.

La [dernière vérification Safari de la version précédente](https://github.com/nclsppr/turbomiette/actions/runs/49066549469) a relevé 21,67 s jusqu’à la grille et 47,45 images/s sur une course. Pour la suite, comparer les relevés de `TM_INSTRUMENTS` aux captures des deux versions d’iOS. Vérifier les repères dans les coins de la minicarte avec VoiceOver, notamment en récupération. Vérifier le duel à fort écart sur iPhone avec les commandes tactiles et sur Apple TV à distance du canapé. Sur appareil Apple, vérifier le tableau de bord en virage, les repères à distance du téléviseur, les changements de pièce et le coût des reflets avec quatre véhicules. Conserver les tracés, les portes et la physique de Core.

### Le garage à 360°

La fiche d’un pilote s’ouvre sur son illustration. **Voir en 3D** présente son bolide avec le modèle utilisé en course. On peut alors changer de pilote et comparer les voitures sous le même éclairage. En duel, J1 retrouve la carrosserie équipée et J2 garde la carrosserie de série.

- Sur le Web, [la galerie](../web/src/studio.js) emprunte le canvas du jeu à l’arrêt. Deux GLB suffisent pour l’équipage sélectionné. Le [rendu](../web/src/showroom.js) redessine la scène sur demande. Au changement de pilote et à la fermeture, il annule les téléchargements et libère la scène. Une erreur ou une attente de plus de 12 secondes ramène à l’illustration.
- Le glissement horizontal fait un tour complet sur la largeur de la vue. Les boutons tournent par pas de 45°. Sur le Web, les flèches gauche et droite du clavier font de même dès l’ouverture du modèle et après le choix d’un autre pilote. La touche Début rétablit la pose de départ.
- Sur Apple, [la première commande](../Sources/TurboMietteCore/ShowcaseRotation.swift) interrompt le tour automatique à l’angle courant. La vue reste immobile au départ en mode calme, avec la réduction des animations ou sur simulateur. Sur tvOS, les deux boutons utilisent le focus système. La caméra vise 4 cm plus haut pour conserver l’arceau de Lola dans le cadre.

Lola porte une étoile émaillée sur son mégaphone. Rita gagne un becquet bas et Gigi un siège baquet à sangles et un moteur nervuré. Les contours des feux de Bob, Baron et Prune laissent désormais les cabochons dégagés. On distingue les bulles de Bob, les deux tuyères en laiton de Baron et les chevrons de Prune. Les gabarits de jeu et les groupes de matériaux sont conservés.

Le [contrôle géométrique](../web/scripts/test-showroom.mjs) calcule les limites de chaque modèle pendant une révolution, avec et sans équipage. Il vérifie aussi les kits Raid et Sprint. Ses 600 rayons testent si les ajouts Studio occultent les feux et le turbo de dos. Les trois anciens coupés échouent à ce contrôle. Le châssis de base peut encore recouvrir des bords de lentille. Sur Chromium logiciel, les 23 poses légères de `a8e525e` gardent leurs 2 543 appels de dessin. La somme passe de 4 467 799 à 4 483 959 triangles (+0,36 %). Les maxima de 230 appels et 400 197 triangles restent dans les budgets. Ces mesures ne donnent pas la cadence sur appareil.

Pour les [essais navigateur](../web/scripts/qualify-showroom.mjs), lancer le jeu Web localement puis utiliser l’adresse du serveur. L’option `--all` ajoute les huit pilotes, les deux sièges, un abandon en plein chargement, un fichier manquant et le démarrage d’un duel. Ajouter `--webkit` pour la version Playwright de WebKit.

```sh
node web/scripts/qualify-showroom.mjs 'http://127.0.0.1:5173/?renderer=webgl2' .build/garage --all
node scripts/studio3d/inspect.mjs bob-tail baron-tail prune-tail lola-rear rita-wing gigi-rear
```

Le [dernier passage Safari de la version précédente](https://github.com/nclsppr/turbomiette/actions/runs/49071884832) a terminé les trois tours et validé les deux caméras (20,21 s jusqu’à la grille et 57,03 images/s sur une course). Sur Apple, vérifier le focus entre les pilotes et les boutons à la Siri Remote et à la manette, le glissement dans la collection, VoiceOver et la netteté des feux en course. Le suivi des instruments et de l’erreur Metal sur simulateur iOS 27.0 reste distinct de ce contrôle.

### Libération des reflets Web

La [PR du garage](https://github.com/nclsppr/turbomiette/pull/35) a passé les [essais Web avant fusion](https://github.com/nclsppr/turbomiette/actions/runs/49074873627). Les [deux compilations tvOS et le simulateur Apple TV 4K](https://github.com/nclsppr/turbomiette/actions/runs/49074873616/job/150956446620) ont aussi réussi. Les captures montrent les deux vues de la cuisine sous tvOS 27.2. Le contrôle des commandes du garage sur matériel reste à faire.

Sur `ed9c9fd`, après la fermeture du garage, chaque sélection laisse une cible de rendu, une géométrie, une texture et trois tampons d’uniformes supplémentaires dans les compteurs de Three.js. La conversion du panorama en reflets conserve son cube de travail. [La scène](../web/src/scene.js) produit désormais elle-même les reflets et libère le générateur et le panorama immédiatement. Seule la cible filtrée sert encore au rendu. Elle est libérée à l’annulation de l’aperçu ou à la fin de la course. Le profil diffus en course reste inchangé.

Le [test de la galerie](../web/scripts/qualify-showroom-memory.mjs) compare les ressources après trois ouvertures et fermetures avec un même moteur WebGL 2. La CI Web le lance après les essais audio. En local, avec Chromium configuré dans `CHROME_BIN`, exécuter `node web/scripts/qualify-showroom-memory.mjs`. Sur les trois fermetures, le test est passé de 4, 5 puis 6 textures à 3, 3 puis 3. Ces compteurs mesurent les ressources suivies par Three.js. La consommation de mémoire physique et la fluidité doivent être mesurées sur appareil.

### Les cartes au sol en WebGPU

Dans les cinq circuits qui déplacent des cartes, Three.js 0.187 peut réutiliser un programme attendant des positions entières pour le lot passé en virgule flottante. Le pilote WebGPU rejette alors la commande et l’image peut rester sur la vue précédente. La cuisine, où aucune carte ne bouge, permet de repérer le problème en enchaînant sur la chambre.

Pour les seuls lots modifiés, [le balisage](../web/src/stage-ribbon.js) décode aussi les normales compactées. Le cache de Three.js reconnaît ainsi deux formats distincts. Les coordonnées, les dessins et les matériaux partagés sont conservés. [Le test de balisage](../web/scripts/test-stage-ribbon.mjs) exerce la clé réelle du moteur et compare les normales avant et après conversion. En complément, contrôler les deux caméras sur les neuf tracés avec WebGPU actif. Vérifier dans la console que chaque chargement se termine sans erreur de validation GPU et que l’image change bien avec le circuit.

### Huit postes de conduite

Le haut du tableau de bord reprend la peinture du bolide et ses bandes. Lola garde le rose au-dessus du capot turquoise. Le médaillon émaillé porte le numéro de l’équipage et un petit damier souligne la jauge. Le volant a deux poignées tricolores. Les couleurs Raid et Sprint suivent le choix de carrosserie, y compris lors du passage de la vue aérienne à la vue pilote en pleine course.

- Avec les volants personnalisés, les huit GLB occupent 316 000 octets au total contre 1 042 856 à l’origine. Chacun compte 15 maillages au lieu de 46 à 49 et 4 706 à 5 348 triangles, voyants allumés. Le [test Web](../web/scripts/test-race-camera.mjs) décode les huit fichiers, lit les chiffres par lancer de rayons, vérifie les teintes, les budgets et l’animation. Conserver le rose de Lola dans le contrôle de palette de la cuisine.
- Sur [iOS 27.2 avant cette modification](https://github.com/nclsppr/turbomiette/actions/runs/49074873616), la seconde capture a encore été nécessaire sur deux circuits. L’habitacle est désormais préparé avant la pièce. Sur simulateur uniquement, chaque finition est découpée en groupes de 240 sommets maximum. Le contrôle Swift reconstitue les triangles d’origine et vérifie les huit chiffres. Le relevé `TM_INSTRUMENTS` ajoute `bonnet` pour distinguer la disparition du capot d’un volant incomplet. Les critères de réussite du cadran et du volant sont inchangés. Comparer les **premières** captures iOS 27.0 et 27.2 après ce changement. Le résultat du simulateur reste à confirmer sur appareil.
- Sur le Web, les pièces opaques identiques d’une même suspension partagent un appel de dessin en qualité haute. Le [test des bolides](../web/scripts/test-bake-paint.mjs) compare les transformations, les peintures et les ombres des modèles Studio et de secours. Les roues, les têtes, les feux et les vitrages restent indépendants. Le fantôme est construit avant ce regroupement.

Comparaison locale avec [2a8dd6b](https://github.com/nclsppr/turbomiette/commit/2a8dd6bf8b2c8357a0e7967b333ba129747e2861), sur Chromium et SwiftShader, aux mêmes positions et avec les mêmes caméras. Sur les six circuits et trois spéciales, les deux vues en qualité haute totalisent, sous WebGL 2 comme sous WebGPU, 9 007 appels de dessin contre 11 530 (−21,9 %), avec 2,0 % de triangles en moins. Dans le profil léger de `qualify-studio.mjs`, les neuf vues pilote passent de 1 150 à 871 appels (−24,3 %). Les 14 autres vues gardent leur coût. Ces mesures comptent les commandes de rendu. La cadence réelle reste à mesurer sur appareil.

### Choisir un équipage au clavier ou au toucher

Le garage Web précise la carrosserie et l’angle dans la vue 3D. Les deux boutons de sélection annoncent J1 ou J2, même si les deux joueurs choisissent le même pilote. À la fermeture, le focus revient au joueur concerné. Les portraits de la galerie gardent des cibles de 44 pixels CSS au minimum. Sur une fenêtre très basse, les deux rangées peuvent défiler verticalement. La [qualification du garage](../web/scripts/qualify-showroom.mjs) couvre le clavier, les libellés, les formats compacts et les interruptions de chargement. Vérifier encore les annonces avec VoiceOver et la rotation avec une manette physique.

### Relief des 36 ensembles et lisière du jardin

La [livraison précédente](https://github.com/nclsppr/turbomiette/pull/38) est passée en [CI Web](https://github.com/nclsppr/turbomiette/actions/runs/49087561748), puis sur le site public sous [Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49088718645) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49088718607). Le [duel de la PR 37 sur iPhone simulé 27.0](https://github.com/nclsppr/turbomiette/actions/runs/49085256107/job/150989101140) a réussi à la deuxième tentative après une interruption XPC du pilote Metal 102. Ces résultats concernent les versions précédentes.

- Le [calcul des ombres de contact](../scripts/studio3d/occlusion.py) lance 32 rayons par sommet dans Blender. Les surfaces d’un même groupe mobile se font de l’ombre entre elles. Un regard du pilote, un balancement de Pampy ou une rafale ne laissent donc aucune silhouette fixe sur le décor voisin. Le verre et les lumières restent à part. Les grandes faces limitent la portée des coins sombres.
- Le modèle conserve une seule palette par ensemble, les mêmes dimensions de texture et le même nombre de matériaux. Sept niveaux de lumière occupent la bande centrale de chaque case. Les deux moteurs reçoivent le même PNG. Le contrôle Web vérifie les marges de couleur et les trois coins de chaque triangle après décompression.
- Dans le jardin, 22 sapins secondaires portent des branches fourchues, des pousses plus claires et des amas de neige décalés. Le tronc, la hauteur et les appuis de chacun sont conservés. Le sapin de course, les balises et la glace jouable restent en place. La lisière utilise 23 743 triangles sur 24 000 et sept groupes de rendu. Le calcul des ombres au sol modifie uniquement la carte du jardin.
- Les exports finaux comptent 636 479 triangles indexés par plateforme. L’extraction retire 56 faces de surface nulle du fourgon de Papi, déjà écartées par le compresseur Web. Sur les GLB, 24 très petits triangles se confondent encore après quantification des positions à 16 bits, comme sur `28efa5c`. Les cinq vitrages conservent leurs coordonnées. Les deux versions partagent les mêmes pivots.
- Les essais locaux de conduite mixte couvrent le clavier et le toucher après la prise en main d’une manette dans Chromium et WebKit. L’inversion frein et turbo ne concerne que les deux boutons de cette manette, le gain ne modifie que son stick. En duel, chaque profil suit sa place, même si J1 utilise la manette d’index 1 et J2 celle d’index 0.

### Chargement et fluidité sur le Web

Les modèles de la cuisine et de la chambre contenaient 23 primitives texturées sans coordonnées, soit 69 erreurs de validation glTF. [La projection à l’export](../web/scripts/repair-model-uv.mjs) réutilise la fonction de secours du jeu après la compression des positions. Pour les quatorze géométries concernées, les deux profils retrouvent les mêmes coordonnées par triangle et passent de 8 718 à 4 791 sommets. Les deux fichiers prennent 38 388 octets supplémentaires au total. Les autres circuits gardent leurs GLB. Le secours reste disponible pour un ancien cache. Installer les dépendances de développement avec `npm ci --prefix web` avant l’export macOS.

Les pièces de roue identiques d’un même bolide partagent désormais leur rendu avec les matériaux physiques. Les quatre pivots gardent leur braquage et leur rotation. Les décors immobiles gardent leurs matrices. Les animations des pivots `Live`, les bolides et les effets restent mobiles.

Mesures locales sur Chromium avec SwiftShader, comparées à `28efa5c` aux mêmes positions des voitures et des caméras. Les appels et triangles sont cumulés sur les poses, ombres comprises.

| Profil | Poses | Appels avant | Appels après | Triangles avant | Triangles après |
| --- | ---: | ---: | ---: | ---: | ---: |
| Matériaux physiques, vue haute | 9 | 5 790 | 4 098 | 7 966 232 | 7 971 464 |
| Matériaux physiques, vue pilote | 9 | 3 217 | 2 553 | 4 862 927 | 4 878 437 |
| Léger, dont trois spéciales et deux kits | 23 | 2 264 | 2 264 | 4 404 149 | 4 410 689 |

Le total des deux caméras baisse de 26,2 % en appels de dessin avec les matériaux physiques. Les rameaux et la marge de visibilité des roues au garage ajoutent 0,16 % de triangles. Le profil léger culmine à 199 appels et 400 164 triangles. La cuisine reste le décor le plus lourd avec 4 015 098 octets pour un plafond de 4 Mio. Le débit d’images, la teinte des ombres en RealityKit et les commandes sur appareils physiques, y compris Apple TV, restent à mesurer.

### Les sols et les appuis des miniatures

La [livraison précédente](https://github.com/nclsppr/turbomiette/pull/39) a passé les contrôles [Web](https://github.com/nclsppr/turbomiette/actions/runs/49091920680), [Chrome, Firefox et Edge en production](https://github.com/nclsppr/turbomiette/actions/runs/49093139211) et [Safari sur Mac](https://github.com/nclsppr/turbomiette/actions/runs/49093139208). Pour cette même PR, la [compilation tvOS et le test sur simulateur](https://github.com/nclsppr/turbomiette/actions/runs/49090854672/job/151006790314) ont réussi.

- Le [générateur des sols](../scripts/studio3d/room-floors.mjs) peint chaque pièce en une seule fois. Dans la chambre, les fibres du chêne contournent les nœuds et les extrémités des lames suivent les joints en relief. Au garage, les traces de gomme entourent la roue de secours et les gouttes de peinture partent des pots du circuit. Les JPEG de couleur, de relief et de rugosité sont identiques sur les deux plateformes. Ils pèsent 293 852 octets pour le parquet et 399 866 pour la résine. Chaque circuit reste sous 4 Mio.
- Le [contrôle des pièces](../web/scripts/test-room-details.mjs) vérifie le calage des trois textures sur le parcours à 289 endroits par sol et par niveau de détail. La projection tient compte de la bordure de la chambre et du demi-tour du garage. Quatre joints dépassaient du bord droit de la chambre de près de 13 cm. Le contrôle vérifie aussi les limites des pièces au ras du sol, même dans les lots de plusieurs objets. Seul le sol reçoit les nouvelles coordonnées de texture. Les meubles qui partagent sa boîte conservent les leurs. Si un fichier manque, le jeu conserve le sol initial.
- Au ras de la table, un filet de jour séparait les assiettes et les tasses du bois. Le [modèle du petit-déjeuner](../scripts/studio3d/breakfast_details.py) ajoute les pieds en biscuit de porcelaine et le rebord du beurrier. Le contrôle du GLB décompressé couvre les douze accessoires, dont les deux extrémités de la cuillère. Le modèle passe de 23 938 à 23 890 triangles en trois lots. Sur les 23 cadrages légers de Chromium en local, le total reste à 2 264 appels de dessin et passe à 4 409 633 triangles. Les positions et les collisions restent inchangées.
- En solo sur le Web, remplacer une manette débranchée rendait le clavier et le tactile inopérants. Le [test en course](../web/scripts/qualify-duel.mjs) reconnecte la manette à un autre index, freine au clavier puis au toucher. En duel, les commandes restent réservées à leur pilote.
- Le [pont WebAssembly](../web/Bridge/RaceBridge.swift) ajoute quatre valeurs à la fin de la trame. Un indice négatif désigne une roue dans le vide. Une valeur absente dans un ancien moteur conserve l’effet du centre du bolide. En local, avec Lola en démo, graine 42 à 60 Hz sur les six circuits et les trois spéciales, les 33 540 états comparés à `d6b27d5` concordent hors nouveaux champs visuels. Les 960 qualifications d’arrivée donnent les mêmes classements.

À vérifier sur matériel Apple après déploiement de cette version, en particulier le reflet du parquet en vue pilote, la transition neige-glace, les deux postes en duel, la manette PlayStation et la Siri Remote sur Apple TV.

### Feuillages, dévers et commandes de course

La [PR 40](https://github.com/nclsppr/turbomiette/pull/40) a passé les contrôles [Web](https://github.com/nclsppr/turbomiette/actions/runs/49098633646), [Chrome, Firefox et Edge sur le site publié](https://github.com/nclsppr/turbomiette/actions/runs/49099638392) et [Safari sur Mac](https://github.com/nclsppr/turbomiette/actions/runs/49099638423). Ces contrôles ne qualifient pas les applications natives.

- **Pelle Position**, **Seau express**, **Miettes en sous-bois** et **Le grand détour** partagent quatre nouveaux bosquets. Les [feuilles peintes](../scripts/studio3d/leaf_paint.py) forment des bouquets pointus au square et des lobes plus ronds en forêt. On voit des fleurs roses au départ des cerises. Les feuilles passent du vert froid sous les branches au jaune au soleil. Les 32 motifs occupent le bas des palettes des quatre modèles. Le haut reste réservé aux dégradés de contact. Les [contrôles de texture](../web/scripts/check-assets.mjs) comparent les PNG inclus dans les GLB et USDZ. Les [tests UV](../web/scripts/check-model-uv.mjs) vérifient les 32 emplacements et les raccords après compression. Aucun matériau ni pivot ajouté.
- Les quatre ensembles restent sous 24 000 triangles chacun. Deux exports locaux successifs donnent les huit mêmes fichiers octet pour octet. Éclairage recalculé compris, le contrôle de chargement compte 3 296 685 octets au square et 3 890 744 en forêt. Après compilation WebAssembly, lancer `node scripts/studio3d/inspect.mjs pommier cerises printemps bosquetSquare perchoir bouleaux nappeSousBois clairiere` pour revoir les détails.
- Les [appuis](../Sources/TurboMietteCore/TireSurfaces.swift) prennent la pente dans les deux axes. Le châssis et le fantôme gardent le tangage lissé aux crêtes. Les ombres suivent le plan local. Les roues projettent leurs particules depuis leur position inclinée. Sur Apple, la hauteur est lue à la position affichée sur les règles et le pain grillé. L’ombre reste au-dessus de la nappe et de la glace même à cheval sur le bord. Les tracés, les collisions et les enregistrements restent inchangés.
- En local face à `6d6f45b`, Lola en démo à 60 Hz avec la graine 42, sur les neuf parcours, 365 poses sur 7 639 plaçaient au moins un des quatre points de contrôle de l’ombre sous la pente sur le Web. Aucune après correction. Cette mesure porte sur les poses où les quatre roues sont sur un même plan. Les [tests Swift](../Tests/TurboMietteCoreTests/TireSurfacesTests.swift) et [Web](../web/scripts/test-contact.mjs) couvrent aussi les traversées de biais. Les quatre combinaisons de JavaScript et WebAssembly avant et après concordent hors angles ajoutés en fin de trame sur 4 500 états et 705 poses d’un ancien fantôme.
- En qualité légère, les roues de même finition et de géométrie identique partagent leur dessin. Les quatre moyeux gardent leur propre rotation. Sur les 23 vues de référence sous Chromium logiciel, le total passe de 2 264 à 2 112 appels de dessin et de 4 409 633 à 4 416 775 triangles. En WebGL 2 et WebGPU avec matériaux physiques, les 18 vues conservent 6 651 appels, avec 12 860 363 triangles contre 12 845 845. Ces sommes sur images fixes ne mesurent pas la cadence sur appareil.
- Au clavier, Espace et Entrée maintiennent le bouton de conduite qui a le focus. Le [contrôle de duel](../web/scripts/qualify-duel.mjs) vérifie que freiner avec J2 ne déclenche pas le turbo de J1 et que deux touches Maj ou deux doigts se relâchent indépendamment. Les raccourcis du système restent disponibles.

À vérifier sur appareil Apple avec les deux caméras, notamment le feuillage au loin en mouvement, les deux rampes de la chambre, un fantôme sur la pente, la nappe et la glace. Sur Apple TV, reprendre le duel à la manette PlayStation et avec la Siri Remote.

### Coupe en promenade sur iPhone simulé

Pendant [la première manche de la PR 41](https://github.com/nclsppr/turbomiette/actions/runs/49101941835/job/151041843778), le pilote Metal du simulateur iOS 27.0 a signalé une rupture XPC (code 102). XCTest attendait le bouton de manche suivante et son message de plantage ne contenait aucun identifiant de processus. La reprise a donc été refusée. Les traces brutes étant privées au simulateur, le rapport public ne permet pas de confirmer cet identifiant après coup.

Le [contrôle iOS](../scripts/check-ios-journey.py) peut maintenant recouper le processus de l’unique rapport de plantage avec celui du flux de l’application dans le même résultat Xcode. Ce cas se limite au premier podium de la Coupe en promenade après un lancement unique. Une preuve manquante ou ambiguë, une autre action, une assertion, une pression mémoire ou un second échec restent bloquants. Seul un parcours complet réussi sur un simulateur neuf peut valider la reprise. Les [tests locaux](../scripts/test-ios-journey.py) simulent les deux essais. Le comportement sur Xcode reste à confirmer.

### Le virage du garage et les sapins du jardin

La [PR 42](https://github.com/nclsppr/turbomiette/pull/42) a passé les contrôles [Web](https://github.com/nclsppr/turbomiette/actions/runs/49104493553), [Chrome, Firefox et Edge en production](https://github.com/nclsppr/turbomiette/actions/runs/49105699774) et [Safari sur Mac](https://github.com/nclsppr/turbomiette/actions/runs/49105699747). La file des simulateurs Apple est distincte.

- **Mon beau dérapage** et **Étoile polaire** partagent les [aiguilles et les décors peints](../scripts/studio3d/winter_paint.py). La nervure suit chaque rameau. La teinte refroidit près du tronc. Les 24 boules ont trois frises, étoiles sur le rouge, losanges sur le turquoise et perles sur l’or. Les tests décodent les GLB compressés, vérifient les raccords des quinze motifs et les 2 160 triangles des boules, puis comparent les textures embarquées avec les USDZ.
- **Boucan au garage** reprend les couleurs des outils sur les treize ailettes du radiateur. Une clé entourée d’étoiles marque le virage avant la deuxième porte. Les trois bidons ont une étiquette en relief et le raccord en laiton est fixé au mur. La tablette laisse le sol libre. L’aiguille du manomètre garde son pivot.
- Deux générations locales avec Blender, glTF et OpenUSD ont donné les six mêmes fichiers octet pour octet. Le sapin compte 23 706 triangles, la lisière 23 743 et les murs 23 776. Avec la lumière, le contrôle Web mesure 3 554 165 octets pour le jardin et 3 731 771 pour le garage, sous le plafond de 4 Mio par circuit.

### Visibilité et coût des instruments

- Dans la leçon Web, les conseils suivent la hauteur du chrono et laissent de la place au turbo. Le [test de la leçon](../web/scripts/qualify-collection.mjs) couvre les deux caméras avec une marge haute simulée de 59 px et les mouvements réduits. Si la vue pilote échoue, le bouton annonce « Réessayer » puis retrouve son nom initial après la [reprise](../web/scripts/qualify-resilience.mjs).
- Les six voyants partagent un seul dessin en qualité légère. À pleine charge, sur les neuf vues pilote de référence, les appels de dessin passent de 871 à 826. Sur les 23 vues, le total passe de 2 112 à 2 067 appels et de 4 416 775 à 4 417 650 triangles. Avec les matériaux physiques en WebGL 2, les 18 vues gardent 6 651 appels et passent de 12 860 363 à 12 862 113 triangles. Les trajectoires et les 960 contrôles de classement à 4 et 60 Hz restent identiques. Ces mesures locales sur rendu logiciel ne donnent pas la cadence sur appareil.
- Les [roues](../web/src/studio-models.js) ne réutilisent la géométrie peinte que si leurs pièces, leurs matériaux et leurs transformations locales sont identiques. Les [tests](../web/scripts/test-bake-paint.mjs) comparent les tampons finaux et les transformations des huit bolides, y compris avec les modèles de secours.

Sur iPhone, vérifier les deux orientations et la leçon avec VoiceOver. Sur Mac et Apple TV, surveiller les motifs en mouvement près des guirlandes et la lisibilité de la porte devant le radiateur. Refaire le passage avec la manette PlayStation et la Siri Remote.

### Lecture du podium en duel sur iPhone simulé

Les [contrôles Web](https://github.com/nclsppr/turbomiette/actions/runs/49114024628) et [les courses publiques sous Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49115027178) de la [PR 43](https://github.com/nclsppr/turbomiette/pull/43) ont réussi. La révision `c3be9cb` a servi les 95 ressources vérifiées. La course de trois tours dans le jardin a aussi abouti en WebGPU logiciel.

Sur [le duel iOS 27.2 de la PR 41](https://github.com/nclsppr/turbomiette/actions/runs/49101941835/job/151041843915), XCTest a redémarré pendant les lectures répétées du classement. Le journal ne contient ni assertion en échec, ni rapport de plantage du jeu, ni arrêt pour pression mémoire. La cause du redémarrage reste indéterminée.

Les [deux parcours de duel](../Tests/TurboMietteUITests/TurboMietteUITests.swift) attendent toujours le podium, puis lisent ses quatre lignes sur un seul instantané d’accessibilité. Ils vérifient quatre identifiants distincts et conservent les contrôles des médailles, des abandons et des chronos des deux joueurs. Les délais et la règle de reprise Metal restent inchangés. À confirmer sur simulateur avec la capture de la deuxième manche.

### Dodo Rodéo · le coffre à jouets

La [PR 45](https://github.com/nclsppr/turbomiette/pull/45) a passé les contrôles [Web](https://github.com/nclsppr/turbomiette/actions/runs/49120720704), [Chrome, Firefox et Edge en production](https://github.com/nclsppr/turbomiette/actions/runs/49121846680) et [Safari sur Mac](https://github.com/nclsppr/turbomiette/actions/runs/49121846733).

- Les deux [licornes](../scripts/studio3d/plush.py) gardent leurs appuis et reçoivent un nœud de satin, des sabots surpiqués et six couleurs de feutre peigné. Le [tissu](../scripts/studio3d/toy_paint.py) suit les mèches et le relief de la peluche.
- Sur les [poupées](../scripts/studio3d/bedroom_details.py), deux couettes accompagnent les marguerites, deux chignons les étoiles. Chaque motif occupe quatre panneaux et se répète cinq fois. Le [contrôle UV](../web/scripts/check-model-uv.mjs) vérifie les 160 triangles des jupes, leurs raccords et la présence des onze motifs de la chambre.
- Le [train](../scripts/studio3d/nursery.py) garde les quatorze points d’appui et le gabarit d’origine. Les roues motrices ont des rayons et des bielles. Le cœur ailé de la chaudière, les étoiles filantes des wagons et les coussinets des passagers restent dans les deux finitions existantes.

Deux exports locaux avec Blender, glTF et OpenUSD ont donné les six mêmes fichiers octet pour octet. On compte 11 892 triangles pour la licorne, 23 814 pour les détails de la chambre et 18 966 pour le train. Avec la lumière recalculée, la chambre occupe 2 789 764 octets au contrôle Web. Pour reproduire les gros plans, lancer `node scripts/studio3d/inspect.mjs licorne lit criniere rubans boucles sabots poupee marguerite jupon soeur couettes tutu train locomotive wagons bielles autorail ourson`.

### Fluidité et lecture du garage

- Après assemblage, les pièces rigides gardent leur [matrice locale](../web/src/vehicle-motion.js). Les roues, les suspensions, les têtes, le volant et l’aiguille gardent leurs pivots. Sur les huit bolides de série Studio réunis, les recompositions locales par image passent de 545 à 146 en qualité complète et de 273 à 146 en qualité légère. Pour les huit tableaux de bord, elles passent de 224 à 24 et de 136 à 24. Les 310 320 matrices monde comparées localement sur les différentes combinaisons sont identiques.
- Sur 18 vues des six circuits et trois spéciales avec matériaux physiques, WebGL 2 et WebGPU conservent chacun 6 651 appels de dessin. Le total des triangles passe de 12 862 113 à 12 872 449 (+0,08 %). Les 23 vues légères conservent 2 067 appels. Ces mesures locales ne mesurent pas la fréquence d’affichage sur appareil.
- Dans le garage, les commandes de rotation indiquent aux lecteurs d’écran le côté visible et l’angle du socle en français et en anglais. La caméra commence à trois quarts avant droit. [Le test Web](../web/scripts/test-showroom.mjs) utilise la position réelle de la caméra pour contrôler chaque degré. [Le test Swift](../Tests/TurboMietteCoreTests/ShowcaseRotationTests.swift) couvre les huit positions et le passage par zéro. Vérifier VoiceOver avec rotation manuelle sur iPhone et télécommande sur Apple TV.

### Diagnostic des simulateurs

Le [test iOS de la saison](https://github.com/nclsppr/turbomiette/actions/runs/49103609021/job/151047090740) a expiré dans une recherche XCTest sur toute la hiérarchie. Il attend désormais le bouton de fin d’étape, puis vérifie toujours le classement. Sur [tvOS](https://github.com/nclsppr/turbomiette/actions/runs/49103609021/job/151047090532), la vue aérienne montrait l’accueil du simulateur après un relevé de course valide. La cause de l’arrêt reste inconnue. Le [contrôle](../scripts/check-tv-simulator.py) vérifie la console avant et après chaque capture et conserve les durées et codes de sortie en cas d’échec. Seule la déconnexion Metal déjà documentée autorise une relance. Les tests locaux du script ne remplacent pas une exécution Xcode.

### Du square à la patinoire

La [PR 46](https://github.com/nclsppr/turbomiette/pull/46) a passé les contrôles [Web](https://github.com/nclsppr/turbomiette/actions/runs/49126700132) et [les trois courses publiques](https://github.com/nclsppr/turbomiette/actions/runs/49127800752). Revoir séparément les essais [Apple](https://github.com/nclsppr/turbomiette/actions/runs/49126700101) et [Safari sur Mac](https://github.com/nclsppr/turbomiette/actions/runs/49127800672).

Les [seize motifs](../scripts/studio3d/season_paint.py) s’enroulent sur les volumes existants. Le [contrôle des modèles](../web/scripts/check-model-uv.mjs) vérifie le nombre de faces peintes de chaque matière, même lorsque deux pièces partagent le même tissu. Les deux générations locales des trois fichiers GLB et des trois USDZ sont identiques octet pour octet. Les pivots gardent leurs coordonnées et les cartes de lumière restent valides.

| Circuit et spéciale | Finitions | Triangles du modèle | Octets du circuit Web avec éclairage |
| --- | --- | ---: | ---: |
| Pelle Position et Seau express | Tours du château, grain du sable, veinage du râteau et frise marine sur le seau | 23 664 | 3 342 021 |
| Miettes en sous-bois et Le grand détour | Peau des trois pommes, farine et croûte de la baguette, ruban et émail de la gourde | 23 656 | 3 971 400 |
| Mon beau dérapage et Étoile polaire | Étoiles en relief sur les pointes, ailes bleues du cuir, moufles et écharpe en maille | 16 696 | 3 575 965 |

Reproduire les gros plans avec `node scripts/studio3d/inspect.mjs chateau crabe voilier cour rateau plage picnic pommeRouge croute nomade ruban vichy moufles bottine paire revers tricot patins`. Vérifier sur appareil les petits motifs à distance, notamment en vue pilote devant les moufles.

### Dérapages, réserve et visibilité des décors

- Le [pont Swift](../web/Bridge/RaceBridge.swift) ajoute en fin de trame les deux gains de dérapage reçus du moteur. Le [tableau de bord](../web/src/drift-feedback.js) affiche chaque gain pendant 1,1 seconde de course et l’annonce avec le numéro du joueur en duel. La réduction des animations conserve la quantité gagnée. Avec un ancien module en cache, seul le signe + apparaît. Le [test de pilotage](../web/scripts/test-engine.mjs) reproduit un gain de 15 points pour J2 en cuisine et de 13 points pour J1 dans la chambre. Les 960 classements à 60 et 4 Hz restent identiques.
- Le [rendu des étincelles](../web/src/drift-effect.js) réunit les huit éclats d’un pilote en un dessin. Sur 26 images locales de duel, les pixels coïncident avant et après avec WebGL 2 et WebGPU. En gros plan, un éventail partiellement hors champ soumet aussi ses pointes masquées. Sur cette série, on passe de 225 à 34 appels et de 1 800 à 2 176 triangles.
- Les [décors fixes](../web/src/track-culling.js) conservent leurs sphères de visibilité dans le repère du circuit. Le contrôle local de 1 637 lots à 60 positions sous trois angles donne les mêmes 294 660 décisions. La médiane de cette série isolée sous Node passe de 24,18 à 21,50 ms. La fluidité sur appareil reste à mesurer.
- Sur les 18 cadrages de référence des neuf parcours, WebGL 2 et WebGPU gardent chacun 6 651 appels et passent de 12 872 449 à 12 873 001 triangles. Les 23 cadrages légers gardent 2 067 appels. Les positions des bolides et des caméras sont inchangées.

### Retour au jeu après un changement de caméra sur iPhone simulé

Dans [le parcours iOS 27.0 de la PR 45](https://github.com/nclsppr/turbomiette/actions/runs/49120669062/job/151101021255), le diagnostic indique une rupture XPC du pilote Metal (code 102). XCTest signalait que le bouton Reprendre était inaccessible. Pour ce cas précis, le [contrôle](../scripts/check-ios-journey.py) exige aussi un processus concordant et un arrêt horodaté pendant les recherches du bouton. L’unique relance autorisée rejoue tout le parcours. Une assertion seule, deux incidents ou une chronologie incertaine restent des échecs. Les [essais locaux](../scripts/test-ios-journey.py) simulent les identifiants et horaires absents de l’archive publique. Vérifier la reprise sur Xcode lors du prochain incident de ce type.

### Les casques et le cœur de Pampy

La [PR 47](https://github.com/nclsppr/turbomiette/pull/47) a passé les [contrôles Web et la publication](https://github.com/nclsppr/turbomiette/actions/runs/49133449677) puis [les trois courses publiques](https://github.com/nclsppr/turbomiette/actions/runs/49134862131). Avant le chantier suivant, les tests [Apple](https://github.com/nclsppr/turbomiette/actions/runs/49133449718) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49134862103) attendaient encore des machines.

Le [dessin des casques](../scripts/studio3d/helmet_paint.py) suit le bord du front, les joues et la nuque. Le casque de Malia porte une empreinte de la couleur du foulard de Pampy. Un cœur rose serti de jaune remplace le bouton du foulard. Les sept autres motifs reprennent les ailes de Papi, les bulles de Bob, l’écrou de Gigi, les éclairs de Prune, les flammes de Rita, les losanges du Baron et le sillage de l’étoile de Lola.

Le [contrôle des UV](../web/scripts/check-model-uv.mjs) vérifie les 704 triangles peints de chaque coque après compression. Les huit textures de 256 × 256 conservent la palette dans les 64 premières lignes. Deux exports Blender indépendants ont produit les mêmes 16 fichiers GLB et USDZ. Les huit GLB passent ensemble de 756 604 à 873 976 octets. La Bricabrac avec Malia et Pampy reste l’ensemble le plus lourd, à 354 480 octets sur les 400 Kio autorisés. Le médaillon ajoute deux triangles, pour un total de 17 906 sur les 18 000 permis à cet équipage.

```sh
node scripts/studio3d/inspect.mjs duo malia-helmet lola-helmet rita-helmet gigi-helmet papi-helmet baron-helmet bob-helmet prune-helmet
```

### Comparer les pilotes et alléger les effets de piste

- Les deux joueurs lisent les notes de vitesse et de tenue des véhicules de série sur une même échelle fixe. Les [tests Swift](../Tests/TurboMietteCoreTests/GarageRatingsTests.swift) et [Web](../web/scripts/test-showroom.mjs) contrôlent les seize notes. Les valeurs de conduite et les réglages des spéciales restent inchangés. Les deux sélecteurs ont été examinés en français et en anglais sur 21 formats avec Chromium et WebKit Linux. Vérifier sur appareil l’annonce VoiceOver et la navigation avec la Siri Remote.
- Les [projections sous les roues](../web/src/race-effects.js) ne transmettent que la plage des couleurs modifiées. Sur un duel de contrôle avec douze matériaux, les mises à jour de couleurs passent de 87 à 53 et de 62 640 à 8 436 octets hors création. Les [flocons](../web/src/scenery-motion.js) ne réécrivent que les six coefficients variables sur seize. Les 90 images de projections et les 12 vues de neige comparées pour chaque moteur logiciel WebGL 2 et WebGPU sont identiques au pixel près.
- Sur les neuf tracés, les mêmes 18 vues gardent 6 651 appels de dessin par moteur et passent de 12 873 001 à 12 873 055 triangles. Les 23 vues légères gardent 2 067 appels. Les 960 classements à 60 et 4 Hz coïncident avec la version précédente. La cadence et la mémoire sur matériel, ainsi que le rendu des casques dans RealityKit, restent à mesurer.

### Une ronde sur l’étang du jardin

La [PR 48](https://github.com/nclsppr/turbomiette/pull/48) a passé les [contrôles Web et la publication](https://github.com/nclsppr/turbomiette/actions/runs/49139027424) puis les [courses publiques sur trois navigateurs](https://github.com/nclsppr/turbomiette/actions/runs/49140389334). Les tâches [Apple TV](https://github.com/nclsppr/turbomiette/actions/runs/49137893233/job/151155786563) et [duel sur iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/49137893233/job/151155786774) de cette PR ont réussi sur simulateur. Les essais sur matériel restent à faire.

Dans **Mon beau dérapage** et **Étoile polaire**, les [deux figurines](../scripts/studio3d/skaters.py) reprennent le renard et le manchot des paquets. Leur ronde dure dix secondes. Un seul pivot `LiveSkaters` anime les deux corps et leurs accessoires sur le Web et sur Apple. Les lames suivent le même sillon de 115 mm de rayon. La pause fige le mouvement et la réduction des animations remet les figurines face à la piste. La [lumière fixe](../web/scripts/bake-light.mjs) exclut ce pivot pour éviter une ombre fantôme. La plaque de verglas jouable, les trajectoires et les portes restent inchangées.

- Le [contrôle du GLB livré](../web/scripts/check-scenery-motion.mjs) vérifie les deux appuis, le rayon balayé, la vitesse et le retour au repos. Le [test en course](../web/scripts/qualify-studio.mjs) vérifie que le pivot bouge encore après les optimisations du décor dans les deux vues.
- Les berges conservent leurs 4 451 triangles. Les figurines en partagent 11 858 dans un seul maillage. Deux exports Blender ont produit les mêmes fichiers GLB, USDZ, couleur et normales. Les positions, normales, indices et coordonnées UV de la source glTF et de l’USDZ concordent après conversion de l’axe vertical des textures. Le jardin passe de 3 575 965 à 3 635 017 octets sur les 4 Mio disponibles.

```sh
node scripts/studio3d/inspect.mjs patineurs patinage ronde pirouette rive berges etang
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
```

### Feuilleter les cartes et alléger l’animation des roues

- La loupe du garage permet de feuilleter les circuits du mode en cours, dans l’ordre de la coupe ou des spéciales. Les flèches du clavier font défiler les cartes sur le Web et sur Mac. Sur le Web, elles déplacent la vue quand la carte est agrandie. Fermer l’album conserve le circuit de départ. Les [essais Web](../web/scripts/qualify-collection.mjs) et le [scénario iOS](../Tests/TurboMietteUITests/TurboMietteUITests.swift) couvrent le retour au choix initial.
- Les [roues](../web/src/studio-models.js) réutilisent les transformations communes sur un même moyeu. La distance continue de s’accumuler en vue pilote. Les [tests de pose](../web/scripts/test-bake-paint.mjs) vérifient le premier affichage, l’arrêt, le braquage et le retour de la caméra. Sur huit bolides en mouvement, les multiplications locales par image passent de 264 à 168 en qualité complète et de 64 à 0 en léger. Une fois les roues immobiles, les écritures dans les instances tombent à zéro. Les 125 952 matrices comparées à la PR 48 sur 384 images visibles par profil sont identiques à l’octet près.
- Sur les neuf tracés, les mêmes 18 vues passent de 6 651 à 6 654 appels de dessin et de 12 873 055 à 12 908 629 triangles pour chacun des deux moteurs logiciels WebGL 2 et WebGPU. Les 23 vues légères passent de 2 067 à 2 069 appels, avec un pic à 404 119 triangles. Les 960 classements à 60 et 4 Hz restent identiques.
- Les essais locaux Chromium et WebKit Linux couvrent 14 formats en français et en anglais, le tactile, le retour du focus à la loupe et une DualSense simulée. À contrôler sur appareil avec la Siri Remote et VoiceOver, en particulier le nom de la carte à chaque changement, puis la fluidité de la ronde en vue pilote.

### Le petit-déjeuner, les projections des roues et le garage 3D

- La [PR 49](https://github.com/nclsppr/turbomiette/pull/49) sert de référence. Le [déploiement Web](https://github.com/nclsppr/turbomiette/actions/runs/49145684371), les [trois navigateurs](https://github.com/nclsppr/turbomiette/actions/runs/49147052060) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49147052078) sont passés. Les builds des applications Apple restent en attente au moment de cette comparaison.
- Sur **Tartines en cavale**, deux frises de douze fleurs reprennent les couleurs des tasses. Les [motifs](../scripts/studio3d/bakery_paint.py) suivent les plis du croissant, les bords de la mie, la confiture et les fraises coupées. L’étiquette dorée, la pulpe du citron, le beurre, le cœur de mousse, la broderie et le couvercle émaillé se partagent le troisième atlas. Les 18 motifs utilisent les trois textures existantes. Chaque assiette gagne 192 triangles. Le circuit Web passe de 4 020 258 à 4 115 750 octets, pour 4 194 304 autorisés.
- Sur la branche principale, le script Blender échouait à reconstruire la table. La méthode `Table.loft` transmet désormais les bandes peintes à la classe de base. Un [test Blender](../scripts/studio3d/test_breakfast.py) vérifie leur raccord, les faces unies et la transformation de la tasse. Une reconstruction locale isolée des 36 modèles et des 25 textures reproduit les empreintes du manifeste. OpenUSD et le décodeur GLB confirment la correspondance des trois paires de maillages.
- Les [projections](../web/src/race-effects.js) transmettent uniquement les matrices des particules actives. Dans un duel local sur douze surfaces, les 87 mises à jour après création passent de 334 080 à 113 856 octets par moteur. Les 90 images de chaque série restent identiques au pixel près sous Chromium avec SwiftShader. Le [test de contact](../web/scripts/test-contact.mjs) couvre aussi le cas où le rendu saute une mise à jour.
- Sur les neuf tracés, les 18 mêmes vues totalisent 6 655 appels de dessin et 12 910 529 triangles par moteur logiciel (WebGL 2 et WebGPU), contre 6 654 et 12 908 629. Les 23 vues légères restent à 2 069 appels avec un maximum de 404 119 triangles. Les 960 classements à 60 et 4 Hz restent identiques. Ces essais ne mesurent pas la fluidité sur appareil.
- Le [garage](../web/scripts/qualify-showroom.mjs) conserve l’angle choisi à la main pendant le changement de pilote. Le viseur central rétablit la vue initiale. Les essais Chromium et WebKit Linux couvrent les huit équipages, les angles intermédiaires et le passage au second joueur. Sur Apple, le [scénario d’interface](../Tests/TurboMietteUITests/TurboMietteUITests.swift) reste à exécuter. Vérifier le focus avec la Siri Remote, l’annonce VoiceOver et le changement de carrosserie en mode confort.

```sh
node scripts/studio3d/inspect.mjs croissant amandes feuilletage porcelaine tartine fraises brioche gouter citron sachet rosette beurre couvercle
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
node web/scripts/test-contact.mjs
```

### Boucan au garage, sens de course et commandes de pause

- La [PR 50](https://github.com/nclsppr/turbomiette/pull/50) sert de référence. Le [déploiement Web](https://github.com/nclsppr/turbomiette/actions/runs/49152351241), les [trois navigateurs](https://github.com/nclsppr/turbomiette/actions/runs/49153693113) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49153693248) sont passés. Le [simulateur tvOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/49150864803/job/151197193350) a enregistré 28,37 mises à jour par seconde en vue aérienne et 41,92 en vue pilote sur la première période.
- Sur les baskets, une partie du cuir rentrait dans la semelle. Le [test de géométrie](../web/scripts/test-room-details.mjs) échoue sur le modèle précédent et vérifie désormais les deux chaussures en place. Les [17 motifs](../scripts/studio3d/garage_paint.py) se partagent les trois atlas existants. Regarder les surpiqûres et les perforations des baskets, le flanc du pneu, le damier des pots, la sangle du poste, les manches des outils, la fourche et la selle matelassée. Les trois paires GLB et USDZ concordent sur les positions, normales, coordonnées de texture et indices. La reconstruction isolée des 36 modèles et des 25 textures reproduit les empreintes du manifeste.
- Le circuit Web passe de 3 731 771 à 3 800 332 octets sur 4 194 304. Les 18 vues fixes des neuf tracés conservent 6 655 appels de dessin par moteur logiciel (WebGL 2 et WebGPU). Elles passent de 12 910 529 à 12 911 297 triangles. Les 23 vues légères gardent 2 069 appels et un maximum de 404 119 triangles. Les 1 800 états de course comparés et les 960 classements à 60 et 4 Hz sont identiques à la référence.
- Un chevron suit le sens du tronçon actif sur la [minicarte Web](../web/src/minimap.js) et sur [Apple](../Sources/TurboMietteCore/Minimap.swift). Il laisse la place aux numéros et au damier, disparaît en tours libres, en chute, au retour en piste et en cas de porte manquée. Il tient sur 28 des 36 tronçons au format Web et sur 26 au petit format Apple de 100 × 58 points. Les portes, le tracé et la physique restent inchangés.
- Sur Apple, les bolides, ombres et effets regroupent les changements de position, d’échelle et d’orientation. Avec des doublures instrumentées sous Linux, 30 secondes de démo à 60 Hz en vue aérienne sur la cuisine passent de 179 728 à 70 359 écritures de transformation. Les 5 544 000 états d’entités comparés concordent. Mesurer le gain réel sous RealityKit. Le [contrôle tvOS](../scripts/check-tv-simulator.py) distingue désormais le démarrage de deux périodes en course d’environ dix secondes chacune, pour chaque caméra.
- Le [chrono sur iOS 27.0 de la PR 49](https://github.com/nclsppr/turbomiette/actions/runs/49144515166/job/151176923235) échoue avant l’envoi du toucher sur « On reprend ». XCTest a trouvé le bouton puis lancé deux recherches successives. Le journal ne permet pas de conclure à un plantage. Le [parcours](../Tests/TurboMietteUITests/TurboMietteUITests.swift) attend directement les boutons interactifs et vérifie la disparition de la direction pendant la pause puis son retour après la reprise. Les commandes de course en arrière-plan quittent aussi le parcours VoiceOver. Vérifier sous Xcode, puis sur appareil avec VoiceOver, le clavier Mac, la Siri Remote et la manette.

```sh
node scripts/studio3d/inspect.mjs lacets cuir talon semelle languette damier peinture outillage garage transistor email embouts poignees guidon selle rayons fourche cyclisme
node web/scripts/check-model-uv.mjs
node web/scripts/test-room-details.mjs
node web/scripts/test-minimap.mjs
python3 scripts/test-tv-simulator.py
```

### Dodo Rodéo, retour en piste et bolides hors champ

- Référence de comparaison [PR 51](https://github.com/nclsppr/turbomiette/pull/51). La [publication Web](https://github.com/nclsppr/turbomiette/actions/runs/49158825510), les [courses Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49160087692) et la [course Safari](https://github.com/nclsppr/turbomiette/actions/runs/49160087714) ont réussi. Les parcours Apple natifs continuent dans une file distincte.
- Dans la [chambre](../scripts/studio3d/bedtime.py), la lune en relief, les nuages et les cinq pendentifs reprennent les couleurs de l’oreiller et de la licorne. Une frise descend jusqu’au pied du lit. Les douze supports de rampe et le coffre à fermoir cœur utilisent le même matériau que les attaches de rambarde. Le [contrôle du modèle compressé](../web/scripts/test-room-details.mjs) mesure les appuis sur les pieds d’origine et l’écart entre les deux panneaux de bois. Les deux faces sont espacées de 4 mm pour éviter le scintillement.
- Le [train des doudous](../scripts/studio3d/nursery.py) reçoit une fleur sur l’oreille de la lapine, une casquette étoilée, une cheminée évasée et des vis sur les moyeux. Six [motifs](../scripts/studio3d/nursery_paint.py) partagent la texture du train. Les [tests UV](../web/scripts/check-model-uv.mjs) vérifient aussi les 28 points de contact des quatorze roues. Le train compte 22 734 triangles et le mobilier avec les attaches et le gilet en compte 23 542, sur 24 000 par modèle. La chambre Web passe de 2 789 764 à 2 916 753 octets sur 4 194 304. La reconstruction isolée des 61 ressources reproduit le manifeste. OpenUSD et la source GLB concordent sur les 36 106 sommets, les normales, les coordonnées de texture et les indices des deux modèles.
- La [minicarte](../Sources/TurboMiette/RaceMinimap.swift) et le [guidage Web](../web/src/gate-cue.js) indiquent la chute même après la disparition du premier repère au sol. Un point d’exclamation remplace le cap, puis un anneau le rétablit pendant les 650 ms du retour. Une porte manquée précise « Reviens » ou « Traverse ». Les [tests](../web/scripts/test-minimap.mjs) reproduisent la chute de Malia entre les tables avec et sans réduction des animations. Dans le jeu local, le texte accessible et l’indication à l’écran passent ensemble de la porte à la chute puis au retour en piste, en français sous Chromium et en anglais sous WebKit Linux.
- Les [bolides](../web/src/vehicle-motion.js), le fantôme, les marques de reprise et la caméra masqués suspendent la propagation des matrices dans leur partie de la scène. Le [test](../web/scripts/test-vehicle-motion.mjs) vérifie leur premier affichage après le changement de vue, même si le temps de course n’avance pas. Sur la cuisine en WebGL 2 logiciel, les multiplications de matrices de scène passent de 19 827 à 15 825 sur 120 images légères et de 9 064 à 7 563 sur 36 images complètes. Les 156 images restent identiques au pixel près dans ce test isolé. Mesurer la cadence sur appareil séparément.
- Sous Chromium avec SwiftShader, les mêmes 18 vues aériennes et pilote des neuf tracés conservent 6 655 appels de dessin pour chaque moteur (WebGL 2 et WebGPU). Elles passent de 12 911 297 à 12 976 113 triangles. Les 23 vues légères restent à 2 069 appels, avec 4 479 716 triangles au total et un maximum de 404 119. Les 1 800 états de course et les 960 classements à 60 et 4 Hz restent identiques à la référence.
- Vérifier sur appareil la lecture des consignes VoiceOver en vue pilote, le changement de caméra à la manette et le retour au jeu avec la Siri Remote. Contrôler la façade du coffre et les deux rampes en contre-la-montre avec Malia.

```sh
node scripts/studio3d/inspect.mjs veilleuse lune songes etoiles sommier pieds viaduc piliers traversee coffre serrure tresors train lapine chef ourson roues sifflet
node web/scripts/test-room-details.mjs
node web/scripts/check-model-uv.mjs
node web/scripts/test-minimap.mjs
node web/scripts/test-vehicle-motion.mjs
```

### Pause chocolat dans le jardin et écarts du contre-la-montre

La [PR 52](https://github.com/nclsppr/turbomiette/pull/52) a passé la [publication Web](https://github.com/nclsppr/turbomiette/actions/runs/49165294640) et les [courses publiques sur Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49166735239). Les vérifications Apple ont leur propre calendrier.

- Sur **Mon beau dérapage** et **Étoile polaire**, [un ourson sur sa luge](../scripts/studio3d/sled.py) tient sa tasse à deux pattes. Son bonnet reprend le rouge du manchot et son écharpe le vert du renard. Le [chalet](../scripts/studio3d/winter_cottage.py) accueille deux chats en papier entre les rideaux et les vitres éclairées. Les silhouettes sont en hauteur pour rester visibles derrière la clôture. Cinq nœuds à liséré doré suivent les montants.
- Les [sondes du modèle compressé](../web/scripts/check-scenery-motion.mjs) vérifient les appuis de la luge, le disque balayé par les patineurs, les plans des fenêtres et les cinq étoiles. L’étang compte 23 929 triangles et le chalet 23 893 sur 24 000 chacun. Leurs pivots restent les mêmes. Les 30 659 sommets des sources GLB concordent avec les USDZ, ainsi que les normales, indices et UV après inversion verticale. La reconstruction isolée des 61 ressources reproduit le manifeste. Seul l’éclairage du jardin change. Le circuit Web passe de 3 635 017 à 3 701 516 octets sur 4 194 304.
- Le [rendu Web](../web/src/track-culling.js) met à jour les branches mobiles du décor une fois la scène assemblée. Une transformation du circuit ou de son parent rétablit le parcours complet. Sur six décors de 720 images, le [test](../web/scripts/test-track-culling.mjs) compte 42 428 visites au lieu de 1 708 560 et vérifie les 1 708 560 matrices, neige et réduction des animations comprises. Mesurer la cadence sur appareil séparément.
- Sous Chromium avec SwiftShader, les 18 vues des neuf tracés passent de 6 655 à 6 663 appels de dessin et de 12 976 113 à 13 053 599 triangles pour chaque moteur (WebGL 2 et WebGPU). Les 23 vues légères passent de 2 069 à 2 073 appels et de 4 479 716 à 4 519 082 triangles, avec un maximum de 416 182. Les 1 800 états de course et les 960 classements à 60 et 4 Hz restent identiques à la référence.
- Le [chrono Web](../web/src/trial-gap.js) et les [versions Apple](../Sources/TurboMiette/Localization.swift) distinguent avance, retard et égalité à la milliseconde. L’intitulé accessible indique le record personnel ou le fantôme ami. Huit cas concordent en Swift et JavaScript. Sous Chromium, 288 configurations du bandeau ont été contrôlées et une course locale avec un fantôme de test a confirmé la mise à jour de l’écart au passage de la première porte.
- Le [parcours caméra iOS 27.2 de la PR 50](https://github.com/nclsppr/turbomiette/actions/runs/49150864803/job/151197193746) a perdu la connexion XPC du pilote Metal pendant la reprise dans la chambre. Sur le [parcours actuel](../Tests/TurboMietteUITests/TurboMietteUITests.swift), XCTest attend directement le retour de la caméra pendant cinq secondes. Le [contrôle de la CI](../scripts/check-ios-journey.py) distingue cette assertion et exige un seul incident Metal 102, le processus concordant, la perte de surveillance de la boucle et des animations, et un horodatage dans la fenêtre de reprise. Le seul nouvel essai autorisé rejoue les six circuits sur un simulateur neuf. Un bouton absent seul ou un second échec restent bloquants pour ce contrôle.
- Dans [la cuisine sur la PR 51](https://github.com/nclsppr/turbomiette/actions/runs/49157666085/job/151218879850), le même pilote a perdu la connexion en revenant en vue pilote. XCTest a écrit « matching snapshot » au singulier. Lorsque le diagnostic confirme la rupture Metal et que le message de perte de connexion donne le processus exact, le contrôle accepte aussi cette variante. La cause de la déconnexion dans le pilote du simulateur reste à vérifier sur les prochains parcours.
- À vérifier sur matériel Apple avec VoiceOver, manette et Siri Remote, particulièrement la reprise après changement de caméra et les écarts en défi ami. Sur navigateur mobile, vérifier la lecture du chalet en vue pilote et la fluidité au passage de l’étang.

```sh
node scripts/studio3d/inspect.mjs refuge facade volets barriere bassin luge nounours cacao patinette pompon banquise chaton velours noeud epicea lucarne palissade echarpeBleue
node web/scripts/check-model-uv.mjs
node web/scripts/test-track-culling.mjs
node web/scripts/test-translations.mjs --swift
python3 scripts/test-ios-journey.py
```

### Les roues des huit bolides et le classement en duel

La [PR 53](https://github.com/nclsppr/turbomiette/pull/53) a passé la [publication Web](https://github.com/nclsppr/turbomiette/actions/runs/49171558162), les [courses publiques Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49172927314) et [Safari sur Mac](https://github.com/nclsppr/turbomiette/actions/runs/49172927339). Les contrôles de l’application Apple sont suivis [séparément](https://github.com/nclsppr/turbomiette/actions/runs/49171558188).

- Les [roues natives](../Sources/TurboMiette/WheelArt.swift) et les [inserts Web](../web/src/wheel-art.js) reprennent les couleurs de chaque pilote. Sur les moyeux, chercher l’éclair de Rita, les bulles de Bob, la tartine de Papi, l’écrou de Gigi, les chevrons de Prune, la couronne du Baron, l’étoile de Lola et l’empreinte de Pampy autour du bouton de la Bricabrac.
- Le flanc en caoutchouc atteint 0,565 dans le repère de la roue. L’ancien marquage à 0,505 disparaissait sous sa surface. Le [contrôle des 32 roues](../web/scripts/test-wheel-art.mjs) sonde les 2 824 triangles peints depuis l’extérieur, compare les sommets, les indices et les normales aux pièces Swift et vérifie les pivots. Les roues passent ensemble de 91 768 à 78 728 triangles dans les modèles Web équipés. Le garage et la course utilisent les mêmes pièces. Les anciens GLB restent utilisables si le pilote détaillé manque ou si les quatre roues ne sont pas reconnues ensemble.
- Le [roulement Web](../web/src/vehicle-motion.js) lit le diamètre du modèle. Un quart de tour prend désormais la même distance que sur Apple, avec un rayon de 7,4 cm pour sept bolides et de 7,8 cm pour le buggy de Gigi. Ce test inclut le retour de la caméra embarquée. La simulation, les tracés et les coordonnées des portes restent inchangés.
- La lame Sprint est reliée au châssis par un support central. Les marchepieds prennent moins de place entre les essieux. En vue de profil, le kit Sprint cachait 103 triangles de peinture sur les huit voitures à l’arrêt. Les sondes Web vérifient le dégagement avec les deux kits, roues droites et aux deux butées de direction.
- Les [décors de course](../web/src/course-art.js) gardent leurs matrices locales entre deux images. Les plaques suivent la caméra et les repères suivent les deux joueurs. Sur les neuf tracés à raison de 360 images chacun, les produits de matrices monde de ces seuls décors passent de 43 200 à 144 par profil. Le contrôle isolé des portes à instant identique sous Chromium donne les mêmes pixels sur 108 paires de vues.
- Dans les 18 vues fixes de Chromium sur SwiftShader, pour chacun des deux moteurs WebGL 2 et WebGPU, on passe de 6 663 à 6 462 appels de dessin et de 13 053 599 à 12 879 729 triangles. Les 23 vues légères conservent 2 073 appels et passent de 4 519 082 à 4 454 342 triangles. Les positions et les caméras concordent avec la PR 53. La fluidité sur appareil reste à mesurer.
- Le [classement Web](../web/src/race-place.js) et les [libellés Apple](../Sources/TurboMiette/Localization.swift) annoncent le pilote, le joueur et la position sur le nombre de concurrents. En duel, deux Lola se distinguent à la lecture. Le contre-la-montre et l’abandon n’attribuent aucun rang. Les plaques Apple reprennent les couleurs du podium. Huit cas français et anglais sont vérifiés sur les deux versions.
- À contrôler sur appareil avec VoiceOver, texte agrandi et Siri Remote, notamment le duel avec un pilote en double. Observer le passage de la vue pilote à la vue haute et le contraste des marquages à pleine vitesse. Pour le prochain export RealityKit, revérifier les petites surfaces après compression et retirer l’adaptation des anciens GLB une fois les huit modèles remplacés.

```sh
node scripts/studio3d/inspect.mjs malia-rim malia-wheels malia-alloy lola-rim rita-rim bob-rim papi-rim gigi-rim prune-rim baron-rim
node web/scripts/test-wheel-art.mjs --swift
node web/scripts/test-bake-paint.mjs
node web/scripts/test-vehicle-motion.mjs
node web/scripts/test-gate-art.mjs
node web/scripts/test-translations.mjs --swift
```

### Raid et Sprint, freinage et neige dans le champ de la caméra

La [PR 54](https://github.com/nclsppr/turbomiette/pull/54) a passé la [publication Web](https://github.com/nclsppr/turbomiette/actions/runs/49179118541), les [courses publiques Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49180184021) et [Safari sur Mac](https://github.com/nclsppr/turbomiette/actions/runs/49180183992). La [validation de l’app Apple](https://github.com/nclsppr/turbomiette/actions/runs/49179118547) est distincte.

- **Feux arrière.** Depuis l’arrière, la traverse Sprint occultait les 200 points sondés sur les témoins du turbo et 106 des 400 points des feux stop. Sur Raid, six points étaient masqués chez Bob. Le [test du garage](../web/scripts/test-showroom.mjs) vérifie désormais la carrosserie et chaque kit sur les huit bolides. Les 1 200 sondes des kits trouvent le feu devant toute pièce rapportée.
- **Miniatures.** Raid porte quatre phares longue portée à visière, des anneaux de remorquage, des bavettes et une valise sanglée en retrait de la vitre du fourgon. Sprint reçoit une calandre en creux, des bas de caisse avec prises d’air, une aile qui dégage celle de Prune, deux sorties à rebord métallique et un diffuseur sous les feux. Les [74 profils](../Sources/TurboMiette/KitProfiles.json) sont en millimètres dans le repère du châssis. Les sections indiquent la profondeur puis l’échelle du contour ou le rayon. Les pièces ouvertes permettent de revenir vers l’intérieur du tube. Les contours des pièces pleines doivent être convexes et orientés dans le sens trigonométrique.
- **Web et Apple.** Les [pièces Swift](../Sources/TurboMiette/KitArt.swift) et [Web](../web/src/studio-models.js) partagent ces profils. Le [contrôle croisé](../web/scripts/test-wheel-art.mjs) compare indices, positions et normales des quatre finitions et vérifie le dégagement des roues, y compris en braquage. Les deux lots de dessin Web restent en place. Raid passe de 3 148 à 2 980 triangles et Sprint de 1 856 à 1 716. Les masses, les collisions, les portes et les tracés restent inchangés.
- **Jardins d’hiver.** Sur Mon beau dérapage et Étoile polaire, la [neige](../web/src/scenery-motion.js) conserve sa graine, son balancement et son atténuation près du pare-brise. La caméra de course sélectionne les flocons avec une marge qui couvre leur déplacement et leur rayon. Le transfert ne porte que sur les matrices retenues. En pause, un changement de vue recalcule la sélection sans avancer l’animation. Sur les 1 440 images du [test de cadrage](../web/scripts/test-track-culling.mjs), on soumet 54 932 flocons au lieu de 276 480. En isolant la neige sous Chromium avec SwiftShader, 100 paires de rendus WebGL 2 et 100 paires WebGPU donnent les mêmes pixels avant et après dans chaque moteur. Sur les 99 mises à jour après création, les transferts de matrices passent de 1 216 512 à 208 384 octets par moteur.
- **Budgets locaux.** Dans les 18 vues fixes des neuf tracés, chacun des deux moteurs garde 6 462 appels et passe de 12 879 729 à 12 875 241 triangles. Pour les 23 vues légères, 2 073 appels et 4 454 034 triangles contre 4 454 342. Les poses et les caméras correspondent à la PR 54. Ces mesures ne donnent pas la fréquence d’affichage sur appareil.
- **Sortie du virage.** La [jauge Web](../web/src/turbo-gauge.js) et le [texte Apple](../Sources/TurboMiette/Localization.swift) indiquent « Relâche le frein » puis « Redresse » tant que le dérapage chargé attend la reprise d’adhérence. La consigne de relâcher le turbo est distincte à la lecture. Sur Chromium, le pourcentage du compteur reste disponible et la consigne passe par sa description accessible. Les dix exemples français et anglais comprennent le duo, la recharge et le freinage. Seul le bonus gagné déclenche une annonce de dérapage.
- **À vérifier sur appareil.** Dans le garage, observer les fixations de Papi et Prune en faisant tourner la miniature. En duo sur Apple TV, contrôler les deux jauges avec VoiceOver et manettes, puis la pause avec la Siri Remote. En vue pilote, surveiller le bord de l’écran dans le jardin enneigé en tournant et en changeant de caméra. Relever le temps des images sur appareil avant de modifier les seuils de qualité.

```sh
node scripts/studio3d/inspect.mjs malia-raid papi-raid prune-sprint rita-sprint
node scripts/studio3d/inspect.mjs gigi-projecteurs malia-sabot papi-galerie lola-bavette prune-aileron rita-diffuseur bob-prise baron-jupe
node web/scripts/test-showroom.mjs
node web/scripts/test-wheel-art.mjs --swift
node web/scripts/test-track-culling.mjs
node web/scripts/test-engine.mjs
node web/scripts/test-translations.mjs --swift
```

### Pause noisette, dernier tour et contrôle des vues sur Apple TV

La [PR 55](https://github.com/nclsppr/turbomiette/pull/55) a passé la [publication Web](https://github.com/nclsppr/turbomiette/actions/runs/49183959080) et les [courses publiques Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49185463089). Les essais [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49185463192) et les deux vues sur le [simulateur tvOS 27.2 de la branche](https://github.com/nclsppr/turbomiette/actions/runs/49182717153/job/151299176520) ont réussi. Le [suivi Apple de main](https://github.com/nclsppr/turbomiette/actions/runs/49183959095) reste indépendant.

- **Contrôle tvOS.** Les deux exécutions de la PR 53 ont perdu la vue aérienne après le relevé initial. Sur la [branche](https://github.com/nclsppr/turbomiette/actions/runs/49170368263/job/151259514869), la vue pilote a passé les deux fenêtres suivantes. Sur [main](https://github.com/nclsppr/turbomiette/actions/runs/49171558188/job/151263316434), la première capture montre l’accueil tvOS et le cockpit a perdu la console pendant la seconde capture. Ni les rapports ni les journaux ne confirment la cause. Le [script](../scripts/check-tv-simulator.py) vérifie la disponibilité de l’affichage avant chaque lancement et la présence des marqueurs de début et de fin du PNG. Si la première vue échoue, la seconde part sur un simulateur neuf. Les relevés horodatés et le diagnostic filtré de chaque vue sont conservés séparément. La reprise d’une vue interrompue reste réservée au cas documenté de rupture XPC du pilote Metal.
- **Miettes en sous-bois et Le grand détour.** Un [écureuil](../scripts/studio3d/squirrel.py) au foulard menthe serre un gland contre son ventre, assis sur le coin en vichy. Les deux cerises rejoignent la gourde. Sur chacune des [pommes de pin](../scripts/studio3d/pinecone.py), une coccinelle se tient sur six pattes, avec trois points en relief par élytre. Les orientations existantes donnent deux vues différentes. L’anse reste le point haut du panier. La position des obstacles, les collisions et les portes sont inchangées.
- **Vérification des modèles.** Le [test des GLB décodés](../web/scripts/check-model-uv.mjs) contrôle le contact au sol, le volume, les oreilles, les antennes et les budgets. En allégeant le tressage, l’anse et les écailles, le panier passe de 23 656 à 23 158 triangles et chaque pomme de pin de 5 810 à 5 654. Les deux exports indépendants donnent les mêmes fichiers GLB et USDZ octet pour octet. La silhouette des nouveaux modèles change aussi les ombres projetées. Après l’export, recalculer la lumière avec `node web/scripts/bake-light.mjs`. Seul l’atlas `forest-picnic.png` change ici.
- **Décors Web.** Pour les grands ensembles rigides, le [filtrage](../web/src/track-culling.js) regroupe les triangles en fonction de leur centre et englobe leurs trois sommets. Il ne saute un dessin que si tous ses groupes sont hors champ. Sur [2 160 vues des neuf tracés](../web/scripts/test-track-culling.mjs), 3 569 dessins et 12 155 454 triangles de décor sont évités. Dans Chromium avec SwiftShader, 18 paires WebGL 2 et 18 paires WebGPU, à instant et caméra identiques, donnent les mêmes pixels avec et sans ce filtrage.
- **Mesures locales.** Les 18 vues fixes passent de 6 462 à 6 424 appels et de 12 875 241 à 12 696 355 triangles par moteur. Les 23 vues légères passent de 2 073 à 2 049 appels et de 4 454 034 à 4 331 489 triangles. Les caméras et les positions concordent avec la PR 55. Mesurer le coût de chargement et la cadence sur matériel réel.
- **Dernier tour.** Un damier et un fond jaune distinguent le dernier tour de chaque joueur. La [lecture Web](../web/src/race-lap.js) et la [lecture Apple](../Sources/TurboMiette/Localization.swift) donnent le tour sur le total de la course en français et en anglais. À l’arrivée ou en cas d’abandon, le statut final prend le relais. Les vérifications locales couvrent les six circuits, les trois spéciales et dix cas de lecture. Sur Apple TV, contrôler le contraste depuis le canapé, le texte agrandi et la lecture de chaque joueur par VoiceOver. Les deux caméras restent à valider sous Xcode.

```sh
python3 scripts/test-tv-simulator.py
node scripts/studio3d/inspect.mjs gourmand noisette ecureuil panache recolte coccinelle antennes cone elytres
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
node web/scripts/test-track-culling.mjs
node web/scripts/test-engine.mjs
node web/scripts/test-season.mjs
node web/scripts/test-translations.mjs --swift
```

### Le roi des sables et les feux de départ

La [PR 56](https://github.com/nclsppr/turbomiette/pull/56) a passé la [publication Web](https://github.com/nclsppr/turbomiette/actions/runs/49191554124) et les [courses publiques sur Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49192808613). Les contrôles [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49192808499) et [Apple](https://github.com/nclsppr/turbomiette/actions/runs/49191554114) sont indépendants.

- **Pelle Position et Seau express.** Les [médaillons du seau](../scripts/studio3d/sandbox.py) inspirent deux [jouets en volume](../scripts/studio3d/beach_toys.py). Un crabe couronné salue les pilotes depuis la cour du château. Un baleineau soulève sa queue devant le bateau en papier. Un poisson rayé et trois bulles suivent la traverse du râteau. Les deux teintes de chaque ventre partagent leurs sommets de bord pour éviter une séparation en dents de scie.
- **Modèles et ombres.** Les faces enterrées des créneaux et les profils du manche ont été allégés. Le bac à sable passe de 23 664 à 23 046 triangles pour les deux mêmes lots de dessin. Les [contrôles après décodage](../web/scripts/check-model-uv.mjs) mesurent le contact au sol des trois pièces, leurs limites, la couronne, les deux pinces, le jet, la queue et les bulles. Les deux exports Blender indépendants produisent les mêmes GLB et USDZ à l’octet près. Seul l’atlas de lumière du square change.
- **Départ.** Trois feux jaunes s’éteignent un à un avec les chiffres, puis « Partez ! » ou « Go! » s’affiche pendant les 0,9 premières secondes de course. Le [Web](../web/src/start-signal.js) et [Apple](../Sources/TurboMiette/GameSession.swift) suivent l’horloge du moteur. La pause la suspend. Une seule annonce sert aux deux joueurs. Les tests comparent 16 états dans les deux langues. Sous Chromium, le départ de Seau express sans son et avec les animations réduites conserve la séquence après une pause. Les contrôles de mise en page couvrent neuf dimensions sous Chromium et WebKit Linux.
- **Mémoire Web.** Après la simplification et le montage des décors, le [compactage](../web/src/studio-models.js) écarte les sommets sans triangle. Le [test des maillages](../web/scripts/test-bake-paint.mjs) compare les attributs dans l’ordre des triangles, les limites et les indices partagés. Pour les seuls attributs des pièces simplifiées, avant regroupement en qualité haute, le cumul des six circuits passe de 4 726 396 à 1 071 308 octets et celui des huit voitures de 1 087 044 à 146 772 octets. Pour les [huit fantômes Studio](../web/scripts/test-ghost-art.mjs) sans kit, les positions, couleurs et indices réunis passent de 16 589 973 à 8 476 122 octets. Un seul fantôme roule à la fois. Ces volumes excluent les textures, le reste de la scène et la mémoire temporaire.
- **Comparaison locale avec la PR 56.** Les 18 vues des neuf tracés conservent leurs poses et 6 424 appels de dessin au total par moteur (WebGL 2, WebGPU sous SwiftShader). Les triangles passent de 12 696 355 à 12 691 411 par moteur. Les 960 classements à 60 et 4 Hz restent identiques.
- **Contrôles sur appareil.** Vérifier la lecture de VoiceOver au départ et après pause, le contraste à distance sur Apple TV, les commandes PlayStation et Siri Remote et la fluidité en vue pilote. Mesurer le temps de chargement et la mémoire avec un GPU physique.

```sh
node scripts/studio3d/inspect.mjs roi donjon remparts pincesRoyales diademe trone corail ecume baleineau regate flots capitaine poisson peche ratissage
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
node web/scripts/test-bake-paint.mjs
node web/scripts/test-ghost-art.mjs
node web/scripts/test-translations.mjs --swift
```

### La leçon en anglais sur iPhone simulé

La [PR 57](https://github.com/nclsppr/turbomiette/pull/57) a passé la [publication Web](https://github.com/nclsppr/turbomiette/actions/runs/49197351136). La révision et les 95 fichiers contrôlés correspondent au site public. Les [courses sur trois navigateurs](https://github.com/nclsppr/turbomiette/actions/runs/49198883561), [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49198883462) et [Apple](https://github.com/nclsppr/turbomiette/actions/runs/49197351129) ont leurs propres résultats.

Sur la version de la PR 55, le [test de la leçon sous iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/49183959095/job/151303132452) attendait l’étape 2 après l’appui sur « Left ». Le diagnostic signale une déconnexion XPC du pilote Metal du simulateur. L’archive filtrée ne permet pas de rattacher avec certitude cet arrêt au processus et à l’instant du geste. L’échec reste enregistré.

Le [script de contrôle](../scripts/check-ios-journey.py) peut rejouer la leçon entière une seule fois sur un simulateur neuf. Il exige une seule erreur, un rapport Metal 102 du même processus identifié dans le résultat Xcode local et la disparition du libellé de l’étape 2 au retour en portrait. L’arrêt doit survenir entre l’envoi du geste inclus et la première recherche après rotation exclue. Le calcul soustrait les dates avant la conversion en secondes pour respecter cette limite à la microseconde près. Un blocage sans ces preuves ou un nouvel échec reste bloquant. Les deux diagnostics filtrés sont conservés.

Les [38 tests du script iOS](../scripts/test-ios-journey.py) passent en UTC, à Paris et à Los Angeles avec une horloge simulée pour les scénarios chronométrés. La reprise reste à vérifier sous Xcode.

### Un sapin gourmand et le chrono à l’arrivée

La [PR 58](https://github.com/nclsppr/turbomiette/pull/58) a passé la [publication](https://github.com/nclsppr/turbomiette/actions/runs/49200412243) et les [courses publiques Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49201884000). Les [deux vues de la cuisine](https://github.com/nclsppr/turbomiette/actions/runs/49199152173/job/151352307527) ont été capturées sur le simulateur tvOS 27.2. La compilation pour la cible Apple TV a également réussi. La [course Safari de la PR 57](https://github.com/nclsppr/turbomiette/actions/runs/49198883462) couvre les changements de jeu précédents.

- **Mon beau dérapage et Étoile polaire.** Une [étoile à deux visages](../scripts/studio3d/fir_sweets.py) coiffe le sapin à 1,42 m. Deux bonshommes de pain d’épices et quatre sucres d’orge sont suspendus entre les lampes existantes. Les pointes des aiguilles sont plus claires, la neige épouse le bord des branches et le vent décale les bourrelets de neige sur les [22 sapins alentour](../scripts/studio3d/winter_edge.py). Seul l’atlas de lumière du jardin change.
- **Modèles.** Les [contrôles après décodage](../web/scripts/check-model-uv.mjs) mesurent la hauteur, le dégagement sous les branches, les deux faces de l’étoile et les six friandises. Deux exports indépendants donnent des GLB et USDZ identiques à l’octet près pour chaque format. Le grand sapin passe de 23 706 à 23 460 triangles et la lisière de 23 743 à 23 703, avec respectivement quatre et sept lots de dessin. Les 24 boules gardent leur peinture. Les deux GLB réunis augmentent de 10 636 octets.
- **Arrivée.** Sur le [Web](../web/src/race-finish.js), le pilote qui passe la ligne voit immédiatement le temps du podium, au centième. Le chrono du second joueur continue. Une coche ou une croix différencie arrivée et abandon. Les [annonces Apple](../Sources/TurboMiette/GameSession.swift) regroupent deux arrivées simultanées. Les tests de lecture comparent neuf cas en français et en anglais et les mesures de mise en page couvrent 444 configurations sous Chromium et WebKit Linux.
- **Mémoire Web.** La [préparation des peintures](../web/src/studio-models.js) écrit directement dans les tableaux typés. Sur les huit équipages Studio sans kit, le cumul des tables temporaires de réindexation passe de 720 020 à 229 108 octets au départ en qualité légère et de 2 506 776 à 176 244 octets au garage. Les positions, normales, teintes et indices concordent octet par octet. Ces chiffres excluent les textures et les autres allocations du jeu.
- **Roues.** Deux finitions peuvent partager une suite de matrices uniquement si elles utilisent les mêmes pivots et transformations dans le même ordre, sur un seul bolide. Sur 240 pas pour chacun des neuf tracés et des six duels, les 14 400 poses par qualité conservent les mêmes matrices. Les écritures passent de 364 000 à 229 900 en qualité haute et de 89 400 à 44 700 en légère. Ces mesures portent sur le travail du processeur.
- **Sur appareil.** Vérifier au prochain essai le contraste de l’arrivée en duel à distance sur Apple TV, la lecture des durées avec VoiceOver et la fluidité dans le jardin en vue pilote avec une manette et la Siri Remote.

```sh
node scripts/studio3d/inspect.mjs frimousse polaris nordique etoile sapin biscuitMenthe papillon rouge doubleSucre givre menthe canne orge bosquet branches
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
node web/scripts/test-bake-paint.mjs
node web/scripts/test-gate-cue.mjs
node web/scripts/test-translations.mjs --swift
```

### Les secrets de la cuisine et le guidage au volant

La [PR 59](https://github.com/nclsppr/turbomiette/pull/59) a passé la [publication Web](https://github.com/nclsppr/turbomiette/actions/runs/49210533855) et les [courses publiques Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49212126338). Pour cette version, les [essais Apple](https://github.com/nclsppr/turbomiette/actions/runs/49209337275) ont déjà validé le passage de la cuisine en vue aérienne et pilote sur simulateur tvOS 27.2 et les trois étapes de la coupe Flocons sur simulateur iOS 27.2.

- **Tartines en cavale.** Sur le réfrigérateur, Malia et Pampy tiennent un cœur sous la liste de courses. L’écusson du grille-pain reprend la patte de Pampy et l’une des deux tartines est dorée en forme de cœur. Un oiseau bleu sculpté se pose en face du basilic. Les [trois objets](../scripts/studio3d/kitchen_furniture.py) sont intégrés au mobilier, hors de la table. Les [contrôles du GLB](../web/scripts/test-room-details.mjs) vérifient le relief du portrait, le dégagement autour du carnet, les deux tranches de pain et les appuis de l’oiseau et du grille-pain.
- **Budget de la cuisine.** La simplification de petites garnitures et la suppression des faces cachées ramènent le mobilier de 23 380 à 23 321 triangles en trois lots. Deux exports Blender indépendants donnent les mêmes octets pour chaque format. Le GLB augmente de 704 octets et l’USDZ de 4 263 octets. Les 61 teintes tiennent dans la texture de 64 × 64 pixels. Les six cartes de lumière restent identiques.
- **Décors Web.** Quand les dernières copies d’un même objet fixe se trouvent hors champ, le [moteur](../web/src/track-culling.js) raccourcit le lot pour ce seul dessin. Les matrices et l’ordre restent intacts. Le [test des neuf parcours](../web/scripts/test-track-culling.mjs) compte 249 832 copies envoyées sur 274 762 dans les lots visibles de 2 160 vues simulées. En local, sur 24 poses solo et duel à 480 × 300 sous Chromium, le gain isolé atteint 149 520 triangles en WebGL 2 et autant en WebGPU, à nombre de dessins égal. La cadence sur appareil reste à mesurer.
- **Pause.** En solo et en duel, chaque pilote retrouve sa porte et l’un des huit caps dans le [menu Web](../web/src/gate-cue.js) et sur [Apple](../Sources/TurboMiette/GameSession.swift). La direction reste relative au volant quand on change de caméra. En chute ou en fin de course, seul l’état du pilote s’affiche. Sur tvOS, la valeur accessible du bouton de reprise porte les deux indications en duel. Contrôles locaux sur 32 cas bilingues et 128 configurations d’affichage sous Chromium et WebKit Linux.

Sur appareil, vérifier la lisibilité des nouveaux détails depuis la table et la reprise d’une porte oubliée avec VoiceOver, en particulier au téléviseur avec une manette PlayStation et la Siri Remote. Vérifier également le changement de caméra pendant la pause sur iPhone et la visibilité des deux lignes de guidage en grands caractères.

```sh
node scripts/studio3d/inspect.mjs retrouvailles aimants complices magnet frigo biscuitin mie levier grille tartinette merle reveil compagnon baie aube
node web/scripts/check-model-uv.mjs
node web/scripts/test-room-details.mjs
node web/scripts/test-track-culling.mjs
node web/scripts/test-gate-cue.mjs
node web/scripts/test-translations.mjs --swift
```

### La maison des songes et l’arrivée du duel

La [PR 60](https://github.com/nclsppr/turbomiette/pull/60) a passé la [publication Web](https://github.com/nclsppr/turbomiette/actions/runs/49218438926), les [courses publiques Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49219941126) et la [course Safari](https://github.com/nclsppr/turbomiette/actions/runs/49219941169).

- **Dodo Rodéo.** Un renard dort côté piste et un lapin côté coffre. Deux horloges en forme de chat, des guirlandes et neuf rangs de tuiles par versant habillent la [maison de poupées](../scripts/studio3d/dollhouse.py). Les deux poupées portent chacune un nœud et un médaillon. Les livres retrouvent des arcs-en-ciel en relief. Seule la carte de lumière de la chambre change.
- **Passage et budget.** Le [test du GLB](../web/scripts/test-room-details.mjs) confronte chaque triangle aux 140 × 180 mm libres entre les murs du catalogue, jusqu’au bord du toit. Le [contrôle des motifs](../web/scripts/check-model-uv.mjs) vérifie les 576 triangles peints de chaque versant et les deux jupes. En retirant des faces cachées et en simplifiant les petits décors, le modèle passe de 23 814 à 23 290 triangles en un seul lot. Le GLB prend 30 256 octets de plus et l’USDZ 111 930. Deux exports indépendants ont donné les mêmes octets par format.
- **Chargement Web.** Le [simplificateur](../web/src/studio-models.js) réutilise ses tableaux de travail en laissant les indices finaux à chaque maillage. Mesure locale sur les six circuits et les huit bolides, pour chacun des deux niveaux de qualité, avec les mêmes données en sortie. Les allocations cumulées des tableaux mesurés (positions, élargissement des indices, copies des sources et réindexation) passent de 486 à 110, soit de 19 918 848 à 4 641 368 octets. Le pic de mémoire et la cadence restent à mesurer sur appareil.
- **Arrivée en duel.** Le podium distingue les deux joueurs même avec le même pilote. Il reprend le classement officiel et soustrait les deux temps affichés. Il annonce « Même centième » si les chronos coïncident et omet la comparaison en solo ou en cas d’abandon. Vérification locale avec deux Lola dans Chromium en français et WebKit Linux en anglais à quatre tailles d’écran. Les 20 cas d’écart sont communs à Swift et au Web.
- **À vérifier sur appareil.** Comparer les profils Web et le rendu Apple en traversant la maison dans les deux sens. Écouter le podium avec VoiceOver, en particulier le bouton qui prend le focus sur tvOS, puis relancer la manche avec la Siri Remote et une manette PlayStation.

```sh
node scripts/studio3d/inspect.mjs pavillon goupil nuit lapereau conte toiture minuit horloge portique villa poupee poupette medaillonLilas arcenciel livreTrain
node web/scripts/check-model-uv.mjs
node web/scripts/test-room-details.mjs
node web/scripts/test-bake-paint.mjs
node web/scripts/test-duel.mjs
node web/scripts/test-translations.mjs --swift
```

### L’heure du conte et les alertes d’adhérence

- **Point de départ.** La [PR 61](https://github.com/nclsppr/turbomiette/pull/61) est passée sur le [Web](https://github.com/nclsppr/turbomiette/actions/runs/49225923915), [Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49227445856) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49227445765). Sur le [simulateur tvOS](https://github.com/nclsppr/turbomiette/actions/runs/49224246803/job/151432729909), la vue aérienne a quitté la course après le premier signal, avant la première mesure. La capture montre l’accueil système. Les deux compilations et les trois relevés en vue pilote ont abouti. Aucun rapport ne donne la cause de l’arrêt.
- **Démarrage tvOS.** Le lancement direct attend désormais une scène active avant de construire la course et ne rejoue pas les arguments au retour du garage. Deux repères du simulateur à 5 et 10 secondes précisent où s’arrête la première fenêtre. Une capture de l’accueil, même avec un code de sortie nul, reste un échec. Refaire le départ à froid dans les deux vues. L’effet de ce changement reste à confirmer.
- **Miettes en sous-bois et Le grand détour.** La chouette porte ses lunettes sur la tête animée et tient un livre ouvert sous le bec. À l’abri du champignon, trois petits livres et deux glands écoutent. Le [décor](../scripts/studio3d/woodland.py) réutilise les trois lots et le nuancier de 512 pixels. Les quatre teintes du tronc reçoivent des veines d’écorce. La ramure éloignée est simplifiée. Les trois lots passent de 23 978 à 23 809 triangles. Le GLB gagne 20 860 octets et le USDZ 43 524. Deux exports locaux identiques, vérification des pages et du dégagement du bec sur 65 positions.
- **Visibilité Web.** Seules les extrémités hors champ des lots statiques admissibles sont raccourcies. L’animation et les passes d’ombre gardent leurs indices. Pour isoler cette optimisation sur les modèles précédents, les 18 cadrages en WebGL et les 18 en WebGPU ont été comparés avant et après. Les 36 paires d’images sont identiques. Par moteur, les triangles soumis passent de 12 519 637 à 12 359 836 pour les mêmes 6 424 appels. Ce comptage ne mesure pas les images par seconde sur appareil.
- **Adhérence.** Chaque pilote voit « Ça glisse » sur la glace, l’huile et le café ou « Ça colle » sur la confiture. La surface est précisée dans le guidage accessible et en pause. Les indications de retour en piste et de porte manquée restent prioritaires. L’alerte disparaît pendant le saut au seuil utilisé par la simulation. Les 44 cas de guidage en pause concordent en français et en anglais sur Web et Apple.
- **Contrôles locaux.** Les 960 classements à 60 et 4 Hz sont identiques à la PR 61. Les 168 tests Swift et les 69 scénarios Python passent. Les sources des cinq cibles Apple ont été analysées syntaxiquement sous Linux. Il reste à écouter les indications avec VoiceOver sur appareil et à essayer le retour de pause avec la Siri Remote et une manette PlayStation.

```sh
node scripts/studio3d/inspect.mjs hulotte spectacles lecture lectrice veillee foyer enluminure grimoires mycologie fable somnolence clochette glands legende bois
node web/scripts/check-scenery-motion.mjs
node web/scripts/test-track-culling.mjs
node web/scripts/test-gate-cue.mjs
node web/scripts/test-translations.mjs --swift
python3 scripts/test-tv-simulator.py
```

### Pause au stand dans Boucan au garage

- **Suivi.** La [PR 62](https://github.com/nclsppr/turbomiette/pull/62) a passé les [quatre contrôles Web](https://github.com/nclsppr/turbomiette/actions/runs/49234230159) et les [courses publiques Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49235770612). Au début de ce chantier, la [relance sur Apple TV](https://github.com/nclsppr/turbomiette/actions/runs/49232772787) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49235770526) attendaient encore un exécuteur. Le démarrage à froid en vue aérienne reste à vérifier.
- **Roue de secours.** La conversion de la profondeur dans [GarageArt](../Sources/TurboMiette/GarageArt.swift) inversait déjà l’axe. Une seconde inversion dans l’angle des crampons faisait dépasser certaines extrémités du pneu de 31 mm. Les quarante blocs suivent maintenant la tangente. Sur le GLB de piste, seules les transformations de ces instances changent. Le [test des pièces](../web/scripts/test-room-details.mjs) échoue sur le bloc 1 de l’ancien fichier et vérifie un débord de 5 mm au maximum dans les deux qualités du nouveau. Aucun changement des collisions, portes ni surfaces.
- **La mécanicienne.** La [souris](../scripts/studio3d/pit_crew.py) porte des lunettes en laiton, un foulard à pois et une salopette à éclair. Les tests du GLB contrôlent le contact au sol, les manches sous la lèvre du pneu et l’ouverture de la clé. Les deux pinceaux plongent dans les couleurs et passent devant les anses. La surface bombée recouvre l’ancien fil métallique au centre de chaque pot.
- **Budget du garage.** Les [accessoires du vélo](../scripts/studio3d/bicycle_fittings.py) rejoignent le cadre, hormis deux inserts conservés dans le lot émaillé du garage. Leurs 2 475 sommets, 2 338 faces et 10 matériaux source restent identiques. Les deux maillages conservent respectivement trois et deux lots. Le décor au sol passe de 23 772 à 23 768 triangles, le vélo de 16 794 à 20 643. Les deux exports Blender reproduisent les mêmes fichiers GLB et USDZ. Seule la lumière du garage change. Le chargement du circuit passe de 3 800 332 à 3 824 154 octets pour une enveloppe de 4 Mio. Sur les cadrages WebGL de référence du garage, la vue aérienne reste à 433 appels et la vue pilote passe de 311 à 312.
- **Préparation des décors.** La [visibilité](../web/src/track-culling.js) lit directement les coordonnées entières entrelacées des lots compatibles. Les autres formats passent par les conversions de Three.js. À modèles constants de la PR 62, les 3 223 volumes et les 36 paires d’images WebGL et WebGPU concordent. Sur 17 passages locaux, la médiane du calcul cumulé des 141 lots des six circuits passe de 86 à 48,4 ms dans Chromium et de 109 à 56 ms dans WebKit Linux. Ces chiffres concernent cette seule étape du chargement.
- **Lecture à l’arrêt.** La pause reprend la place et le tour de chaque pilote au moment précis de l’arrêt, même avec deux Lola. Le contre-la-montre omet la place et les pilotes arrivés ou retirés n’ont plus de tour à parcourir. Les 44 scénarios bilingues concordent entre Swift et Web. Essais locaux de 320 à 1 280 pixels sur le café en duel et la glace en solo. Les 168 tests Swift et 69 scénarios Python passent sous Linux. Le rendu Apple, la lecture VoiceOver et les commandes sur appareil restent à contrôler.

```sh
node scripts/studio3d/inspect.mjs mecano bandana petiteCle piloteGarage salopette relais derapage toupie spirale service gouache abricot cobalt pinceaux nuancier
node web/scripts/test-room-details.mjs
node web/scripts/bake-light.mjs --check
node web/scripts/test-track-culling.mjs
node web/scripts/test-gate-cue.mjs
node web/scripts/test-translations.mjs --swift
```

### Les huit équipages sur la grille

- La [PR 63](https://github.com/nclsppr/turbomiette/pull/63) a passé les [contrôles Web](https://github.com/nclsppr/turbomiette/actions/runs/49242971582), les [courses publiques Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49245041769) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49245041668). Les [tests Apple de cette révision](https://github.com/nclsppr/turbomiette/actions/runs/49242971588) attendaient encore un exécuteur. Sur la PR 62, la [relance du simulateur tvOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/49232772787/job/151460394551) a réussi pour les deux caméras. Le blocage au démarrage ne s’est pas reproduit pendant cet essai.
- Les [motifs des carrosseries](../scripts/studio3d/bonnet_art.py) réutilisent les couleurs des casques. L’étoile de Lola, les flammes de Rita, les bulles de Bob, les éclairs de Prune et la couronne du Baron suivent les capots. Gigi a des damiers sur les quatre ailes et un écrou entre les phares. Les ailes d’aviateur de Papi encadrent le 3 du toit. Devant Malia et Pampy, deux cœurs et deux empreintes se posent sur les plots de la Bricabrac. Les illustrations du menu restent inchangées. Pour inspecter les modèles, ouvrir la loupe puis choisir la vue 3D.
- Les surfaces s’intègrent au lot émaillé fixe de chaque carrosserie. Deux exports successifs donnent les mêmes huit GLB et huit USDZ octet pour octet. Les GLB gagnent ensemble 8 204 octets. La Bricabrac reste le plus gros équipage avec 17 974 triangles sur 18 000. Le [test du garage](../web/scripts/test-showroom.mjs) lance des rayons sur les pièces montées pour détecter un motif enfoui, un support trop éloigné ou un numéro recouvert. Sur les deux caméras des neuf tracés en WebGL 2 logiciel, on mesure 6 425 appels de rendu cumulés comme sur la PR 63, et 12 379 819 triangles contre 12 372 529.
- Pour les [roues en qualité complète](../web/src/studio-models.js), les poses des moyeux alimentent directement les matrices d’instances. À modèles constants, les 585 600 matrices comparées sur deux profils concordent octet pour octet. Sur huit équipages en local sous Linux, la médiane de synchronisation des roues passe de 7,73 à 5,27 µs sous Chromium et de 11,67 à 10,33 µs sous WebKit (24 séries alternées de 3 000 poses). Ce microtest ne mesure ni le débit de la course ni les performances d’un appareil Apple.
- En duel, le garage et la loupe distinguent les deux choix sur un même portrait, y compris dans la description accessible. La sélection active suit le joueur en cours de modification. En solo, les repères disparaissent. Les dix cas français et anglais concordent entre Swift et JavaScript. Le retour anglais → français → anglais a aussi révélé un défaut de cache des traductions Web. Sa correction est couverte par le [test de langue](../web/scripts/qualify-language.mjs). Les essais locaux de grille vont de 320 à 1 280 pixels sous Chromium et WebKit Linux. Le focus télécommande, VoiceOver et le rendu sur appareil restent à valider.

```sh
node scripts/studio3d/inspect.mjs {malia,gigi,lola,rita,bob,prune,baron,papi}-{grid,paint}
node web/scripts/test-showroom.mjs
node web/scripts/test-vehicle-motion.mjs
node web/scripts/test-translations.mjs --swift
node web/scripts/qualify-language.mjs
```

### Après l’école au square

La [PR 64](https://github.com/nclsppr/turbomiette/pull/64) a passé les [quatre étapes Web](https://github.com/nclsppr/turbomiette/actions/runs/49252357339) et les [courses publiques Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49254258353). Au début de ce chantier, les essais [Apple](https://github.com/nclsppr/turbomiette/actions/runs/49252357100) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49254258319) attendaient encore un exécuteur.

- Dans **Pelle Position et Seau express**, un [cartable renard et un biplan](../scripts/studio3d/park_bench.py) partagent le banc du verger. Les lunettes du renard reprennent le bleu de l’avion. Les cerises de sa poche rappellent les branches au-dessus du dossier. Les volutes et le placage complètent le banc d’origine, qui reste visible en cas de chargement partiel. Tout se trouve au-delà de la bordure du sable.
- Le profil à dix côtés des pneus laissait 1,4 mm sous les roues principales. Le [contrôle des modèles](../web/scripts/check-model-uv.mjs) vérifie les deux extrémités des trois contacts après compression, les oreilles, le fond du sac et les deux montants. Le [verger](../scripts/studio3d/park_grove.py) allège les petites feuilles, les branches secondaires et les faces éloignées des couronnes. Il passe de 23 298 à 23 204 triangles en conservant trois lots et les deux animations. Deux exports Blender identiques pour le GLB et l’USDZ. Seule la carte de lumière du square change.
- Le [filtrage des décors](../web/src/track-culling.js) sépare les plages d’indices éloignées qui reviennent dans une même cellule. À modèles constants de la PR 64, les lots concernés soumettent 5,12 % de triangles en moins sur 2 160 vues. Sur deux caméras par tracé, 93 619 triangles économisés au total sur la scène complète, à nombre d’appels constant. Sous WebGPU logiciel, le cockpit d’Étoile polaire alterne entre deux images qui diffèrent d’un pixel. Les deux variantes apparaissent avec et sans l’optimisation. Le calcul de visibilité coûte localement 2 à 4 µs de plus par vue. Il reste à mesurer la fluidité sur appareil.
- La pause affiche le temps écoulé tant qu’un pilote humain court encore. En duel, chaque pilote arrivé conserve son temps officiel. Le [Web](../web/src/race-finish.js) et [Apple](../Sources/TurboMiette/Localization.swift) partagent les règles de lecture des minutes et des secondes en français et en anglais. Les 14 cas de chronométrage concordent. Les deux ordres d’arrivée avec deux Lola ont été vérifiés sur quatre formats de 320 à 1 366 pixels sous Chromium et WebKit Linux à partir des états de course WASM. La lecture avec VoiceOver et le rendu sur Apple TV restent à confirmer.

```sh
node scripts/studio3d/inspect.mjs promenade balade volute piedBanc aHauteur cartable frimousseRenard trousse anse petitEcolier biplan helice ailes roulette envol
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
node web/scripts/test-track-culling.mjs
node web/scripts/test-translations.mjs --swift
node web/scripts/test-duel.mjs
```

### Les petits pas du chalet

La [PR 65](https://github.com/nclsppr/turbomiette/pull/65) a passé les [quatre étapes Web](https://github.com/nclsppr/turbomiette/actions/runs/49262509572) et les [courses publiques Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49264635602). Le suivi Apple a aussi fait remonter un incident plus ancien sur la Coupe des flocons.

- **Mon beau dérapage et Étoile polaire.** Un [rouge-gorge en bonnet](../scripts/studio3d/winter_robin.py) a laissé quatre paires d’empreintes sur le chalet. Les deux versants partagent une nappe de neige qui recouvre le motif répété du toit existant. La hauteur des empreintes suit les triangles de la pente. Le test du GLB décompressé sonde les deux versants, le faîtage, chacune des huit empreintes, les deux pattes sur la cheminée et le regard. Les deux guirlandes conservent leurs pivots et les quatre matériaux fixes sont inchangés. Les petites fixations et les corniches de la clôture coûtent moins de triangles. Le chalet passe de 23 893 à 22 899 triangles, le GLB de 139 704 à 138 948 octets et l’USDZ de 548 463 à 543 690 octets. Les deux exports Blender successifs concordent octet par octet. Seule la lumière du jardin change. Les deux caméras conservent les mêmes poses sur les neuf tracés.
- **Portes validées.** Le guidage de pause donne la progression individuelle du tour en cours, y compris après un sauvetage. Une coche remplace chaque numéro validé. La lecture annonce une fois le total par pilote. Les repères s’effacent à l’arrivée et après un abandon. Sur Apple, les spéciales et la Coupe des flocons affichent désormais « Tour » comme le Web, grâce au guidage actif du moteur. Les 48 lectures du guidage concordent en français et en anglais. Contrôle de 52 mises en page à partir d’états WASM sous Chromium et WebKit Linux. Reste à vérifier sur appareil avec VoiceOver et la télécommande Apple TV.
- **Calcul de visibilité Web.** Quand un volume est hors champ, on vérifie d’abord le même plan pour son voisin. La recherche repart à zéro par caméra et par passe d’ombre. Sur les modèles de la PR 65 et 2 160 cadrages, 1 321 508 distances aux plans contre 1 824 715, avec les mêmes triangles retenus. Avec le nouveau chalet, le total des 18 vues WebGL logicielles passe de 12 283 796 à 12 280 150 triangles et de 6 424 à 6 425 appels. L’appel supplémentaire concerne la vue aérienne d’Étoile polaire. Dans son cockpit, un pixel sur la clôture varie en WebGPU logiciel, également sur la référence. Ces mesures ne donnent pas la cadence sur matériel.
- **Reprise de la Coupe des flocons.** Sur [iOS 27.2, PR 64](https://github.com/nclsppr/turbomiette/actions/runs/49250397151/job/151518719750), XCTest a signalé un arrêt de son propre lanceur dans `handleStalledWait:` avant le début du test. Le [contrôle](../scripts/check-ios-journey.py) autorise alors un seul nouvel essai du parcours entier sur un simulateur neuf, avec les deux diagnostics conservés. Il exige le même processus, la séquence exacte de préparation et l’absence de lancement, d’assertion, de capture, d’incident du jeu ou de pression mémoire. Tout second échec reste bloquant. Cas vérifiés sous Python, exécution Xcode à confirmer.

```sh
node scripts/studio3d/inspect.mjs chalet duSiege hautJardin manteau faitage brique rougeGorge profilOiseau houppe becFin queuePlume serres etoileDuSoir boisGivre empreintes
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
node web/scripts/test-track-culling.mjs
node web/scripts/test-gate-cue.mjs
node web/scripts/test-translations.mjs --swift
python3 scripts/test-ios-journey.py
```

### Les sablés de Tartines en cavale

La [PR 66](https://github.com/nclsppr/turbomiette/pull/66) est déployée. Les courses publiques ont réussi sur [Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49275612553) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49275612584). Les [deux caméras sur simulateur tvOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/49271589956/job/151590952629) et le classement partagé ont également passé les contrôles de cette PR.

- **À la table du petit-déjeuner.** Deux [sablés](../scripts/studio3d/teatime.py) reprennent les motifs des jouets de Dodo Rodéo. Un lapin s’accroche à la tasse de thé avant la première traversée. Un ourson guette le retour depuis le café. Le glaçage au dos porte les initiales de Malia et Pampy. Deux cœurs assortis décorent les morceaux de sucre. Les douze petits cristaux reposent désormais sur le chêne. Le [contrôle du GLB](../web/scripts/test-room-details.mjs) vérifie le gabarit des tasses, les pattes, le regard, les oreilles, les initiales et les appuis. Le relief des coutures, des grains et du pot utilise moins de faces. À trois matériaux constants, l’ensemble passe de 23 890 à 23 700 triangles. Le GLB pèse 143 608 octets, l’USDZ 525 179. Les deux générations Blender concordent octet par octet. La cuisine complète occupe 4 124 685 octets pour une limite de 4 Mio.
- **Après la première arrivée.** Le [bandeau de course](../web/src/race-finish.js) indique quel joueur poursuit le duel, puis le nombre de pilotes qui roulent encore. Une fois les temps des joueurs figés, la pause indique aussi qui reste en piste. Sur Apple, le chrono commun cède sa place au suivi quand il ne reste que les adversaires virtuels. La jauge des commandes tactiles disparaît pour le pilote arrivé sans déplacer les commandes de l’autre joueur. Les 22 scénarios bilingues concordent en Swift et JavaScript. Sous Chromium et WebKit Linux, 198 vérifications locales du tableau de bord ont utilisé 17 états de course du moteur Web. Le [test navigateur](../web/scripts/qualify-browser.mjs) compare le temps du bandeau à celui du podium.
- **Neige du jardin.** Le [rendu Web](../web/src/scenery-motion.js) vérifie chaque flocon à sa position courante avec une marge de 1 mm et mutualise les calculs de balancement. Sur [2 880 poses](../web/scripts/test-track-culling.mjs) de Mon beau dérapage et d’Étoile polaire en portrait et paysage, 76 084 matrices envoyées contre 86 037. Les 120 comparaisons locales de la neige isolée sous WebGL 2 et autant sous WebGPU avec SwiftShader concordent au pixel près. La cadence sur appareil reste à mesurer.

- **Clôture sous la neige.** Sur Étoile polaire, deux rendus de la même pose en vue pilote sur la PR 66 différaient de six pixels en WebGL 2 et d’un en WebGPU. La neige et le bois se rejoignaient à hauteur du regard. Un [bourrelet de neige](../scripts/studio3d/winter_cottage.py) recouvre la jonction de chaque poteau. Le [test du jardin](../web/scripts/check-scenery-motion.mjs) contrôle les 18 sommets et leurs bords par 360 rayons. Quatre captures successives donnent désormais la même image dans chaque moteur logiciel. Le chalet passe à 23 331 triangles et garde ses quatre matériaux. Le jardin complet pèse 3 712 273 octets.

Sur les neuf circuits en vue haute et en vue pilote, les 18 prises de vue WebGL 2 totalisent toujours 6 425 appels de dessin, pour 12 278 966 triangles contre 12 280 150. Les 960 classements à 60 et 4 Hz concordent avec la PR 66. La relecture des simulations retrouve les mêmes 1 800 images. Les essais locaux sous Linux ne mesurent ni la fluidité sur matériel Apple ni les annonces VoiceOver.

Pour revoir les deux faces des sablés et contrôler les appuis depuis la racine du dépôt, après la préparation de l’atelier, lancer les commandes suivantes.

```sh
node scripts/studio3d/inspect.mjs mielBrun parfums passerelle petitNoir anseMiel longuesOreilles theVert versLeThe goutteOr duoSucre biscuit pourPampy chamallow pourMalia cristaux
node web/scripts/test-room-details.mjs
node web/scripts/check-model-uv.mjs
```

### La poste du sous-bois

La [PR 67](https://github.com/nclsppr/turbomiette/pull/67) a passé le [déploiement Web](https://github.com/nclsppr/turbomiette/actions/runs/49285024208), les [courses publiques sur Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49287721373) et le [contre-la-montre sur simulateur iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/49283186561/job/151630996498). Le [contrôle Safari](https://github.com/nclsppr/turbomiette/actions/runs/49287721328) reste à suivre.

- **Miettes en sous-bois et Le grand détour.** Un [escargot facteur](../scripts/studio3d/snail_post.py) rejoint la boîte rouge sur la rive est. La spirale suit le bombé de sa coquille. Le courrier dépasse de la sacoche. Trois maisons ont pris place sous les champignons de la [lisière](../scripts/studio3d/forest_edge.py). Leurs portes portent une lettre, les étoiles de la casquette ou les cerises du panier. Les 18 chapeaux ont maintenant des lamelles et des pois ajustés aux facettes. Les silhouettes des fleurs et des touffes ont été simplifiées pour tenir dans les deux appels de dessin existants. La lisière passe de 23 893 à 23 878 triangles. Éclairage compris, le circuit occupe 3 998 134 octets pour une limite de 4 Mio.
- **Contrôle des modèles.** Les premières vues au ras des rondins montraient du jour sous les toits. Les murs montent désormais dans les chapeaux. Le [test du modèle comprimé](../web/scripts/check-model-uv.mjs) contrôle les raccords avec 216 rayons et vérifie les deux lettres, les antennes et le relief des deux tours de la spirale. Les exports Blender répétés donnent les mêmes GLB et USDZ à l’octet près. Les 15 cadrages ci-dessous permettent de revoir les détails.
- **Chronos en duel.** Après la première arrivée, les deux temps se lisent au centième, même si le second joueur roule encore. La lecture accessible du chronomètre actif reprend les unités de la pause. Au drapeau, le bandeau annonce l’écart du podium entre les joueurs classés. Dans le duel local de la forêt, Prune a gagné en 55,96 s. Le bandeau donne 0,82 s entre Bob et Papi, deuxième et troisième. Les [contrôles de texte](../web/scripts/test-translations.mjs) comparent les écarts anglais et français en Swift et JavaScript. Le [contrôle dans le navigateur](../web/scripts/qualify-duel.mjs) vérifie aussi la mention d’égalité sur 190 pixels utiles par joueur.
- **Rendu Web.** Les [effets des roues](../web/src/race-effects.js) gardent l’orientation initiale des traînées et le demi-angle de lancement des grains. Sur 145 647 images de simulation, les 1 159 204 matrices de particules comparées localement concordent octet par octet. En qualité complète à 60 Hz, les appels aux sinus et cosinus de ces effets passent de 3 255 221 à 2 381 905. Les [décors mobiles](../web/src/track-culling.js) utilisent un second contrôle de visibilité à leur pose courante, y compris pour les ombres. Sur les [2 160 cadrages](../web/scripts/test-track-culling.mjs), 392 des 1 897 dessins des seuls objets animés ont pu être évités.

Pour chaque moteur logiciel, les 18 captures WebGL 2 et les 18 captures WebGPU totalisent 6 412 appels de dessin contre 6 425 et 12 251 291 triangles contre 12 278 966. Seules les vues de la forêt changent. Les mesures sur matériel Apple et l’écoute avec VoiceOver restent à faire.

```sh
node scripts/studio3d/inspect.mjs tournee routeDuCourrier promenadePostale marelle panierForet
node scripts/studio3d/inspect.mjs bureau etoileMauve cerise chapeaux amanites
node scripts/studio3d/inspect.mjs facteur casquette lettreDuFacteur boite colimacon
node web/scripts/check-model-uv.mjs
node web/scripts/test-contact.mjs
node web/scripts/test-track-culling.mjs
```

### Le train du matin

La [PR 68](https://github.com/nclsppr/turbomiette/pull/68) a passé le [déploiement Web](https://github.com/nclsppr/turbomiette/actions/runs/49294790896) et les [courses sur Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49296848984). Le contrôle du classement partagé et la Coupe en promenade sur simulateur iOS 27.0 ont réussi dans la [CI Apple de la PR](https://github.com/nclsppr/turbomiette/actions/runs/49292633805). Les autres parcours Apple et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49296848809) restent à suivre.

- **Dodo Rodéo.** Le [train du matin](../scripts/studio3d/morning_train.py) reprend les couleurs de la locomotive du coffre. Derrière les montants de la fenêtre, ses trois wagons traversent un viaduc à six arches. La montgolfière rappelle les portes de l’armoire. Sur l’étagère, la gare sert de serre-livres et la boule étoilée devient un réveil à deux cloches. Un socle de 9 mm rattrape les 6,25 mm de vide sous les trois livres les plus courts.
- **Modèles Web et Apple.** Les deux exports Blender successifs sont identiques octet par octet pour chaque format. Les anneaux des horloges partagent leurs bords et les reliefs des portes s’arrêtent dans le bois. Le modèle passe de 23 290 à 22 835 triangles dans le même matériau. [Le test des pièces intérieures](../web/scripts/test-room-details.mjs) sonde les moyeux du train, les rails, les arches, le support de chacun des sept livres, les pieds du réveil et sa fixation centrale sur le GLB décodé. Le circuit pèse 2 948 861 octets avec son éclairage recalculé.
- **Podium du duel.** En paysage compact sur le Web, l’illustration du vainqueur et l’écart entre les joueurs se placent à côté des quatre temps. Le classement général reste accessible en faisant défiler le contenu au clavier. Les essais locaux couvrent 1 296 mises en page en français et en anglais, sous Chromium et WebKit Linux, avec et sans marges latérales de 44 pixels. Le [scénario de duel](../web/scripts/qualify-duel.mjs) vérifie la visibilité de la quatrième place jusqu’à 560 × 320 et le défilement à 200 %.
- **Roues et suspension.** Les [calculs d’amortissement](../web/src/vehicle-motion.js) sont réutilisés à pas de temps égal. Deux roues de même orientation au repos partagent la rotation de leur essieu. Sur 58 143 images de simulation locale avec les huit équipages Studio, les appels à l’exponentielle passent de 823 368 à 105 512 et les produits de quaternions de 1 755 119 à 895 619. Les 5 169 088 matrices comparées restent identiques, y compris lors d’un second essai avec les modèles de secours.

Sur les 18 cadrages de référence de chaque moteur logiciel, WebGL 2 et WebGPU conservent chacun 6 412 appels de dessin. Les triangles envoyés au rendu passent de 12 251 291 à 12 251 577. Seuls les comptes de la chambre évoluent. Sur appareil, contrôler la lecture du podium agrandi et les traits fins du panorama à distance sur Apple TV. La fluidité reste à mesurer sur matériel réel.

```sh
node scripts/studio3d/inspect.mjs etagere bonneEtoile gare depuisLeQuai sonnerie contes
node scripts/studio3d/inspect.mjs viaducRouge arrierePlan panorama cheminDeFer ballonCiel matin depuisLeLit couchant
node web/scripts/test-room-details.mjs
node web/scripts/test-vehicle-motion.mjs
```

### La mare aux canards et les trois spéciales

La [PR 69](https://github.com/nclsppr/turbomiette/pull/69) a passé le [déploiement Web](https://github.com/nclsppr/turbomiette/actions/runs/49307296162), les [courses Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49310313056) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49310313118). Le parcours [Coupe en duel en simulateur iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/49304258532/job/151704373954) a aussi réussi. Les autres essais Apple restent à suivre.

- **Pelle Position et Seau express.** La [mare](../scripts/studio3d/duck_pond.py) se trouve au sud du bac à sable. La cane au bonnet de marin, les canetons, leurs sillages, les nénuphars et les roseaux sont fixes. L’eau opaque repose 11 mm au-dessus de la pelouse, derrière la bordure. L’herbe est plus basse dans l’axe du virage. Le tracé, les surfaces de conduite et les portes restent inchangés.
- **Modèles Web et Apple.** Les moyeux des deux moulins et la mare partagent le même émail. La [bordure](../scripts/studio3d/park_edge.py) passe de six à cinq lots et de 23 936 à 23 494 triangles. Les deux exports Blender successifs sont identiques dans chaque format. Le [contrôle du modèle décodé](../web/scripts/check-model-uv.mjs) vérifie les trois coques au niveau de l’eau, les fleurs, les roseaux et le dégagement de la piste. Un rayon vertical contrôle aussi le sommet de chacun des seize galets pour détecter les faces orientées vers l’intérieur. Seule la carte de lumière du square change. Le circuit pèse 3 335 270 octets sur le Web.
- **Turbo et dérapage.** Les [jets](../web/src/race-effects.js) et les [étincelles](../web/src/drift-effect.js) Web suivent le tangage et le dévers au lancement. Ils conservent cette orientation quand le bolide change de pente. Sur 15 courses de démonstration locales à 60 Hz, 434 des 3 995 jets étaient inclinés. L’écart maximal mesuré entre le centre du jet et sa trajectoire attendue passe de 21,82 mm à moins de 0,001 mm. Les 425 055 matrices des débris de pneus restent identiques. Les [tests de contact](../web/scripts/test-contact.mjs) couvrent aussi les dérapages et la réduction des mouvements.
- **Garage Web.** Les cartes des trois spéciales affichent le nombre de tours et la consigne du parcours en format compact. La description accessible réunit la progression du profil, la consigne et la position des portes en français et en anglais. Les [tests de sélection](../web/scripts/qualify-collection.mjs) contrôlent le changement de profil, la lecture et le retour aux circuits ordinaires. À 320 × 480, le départ reste accessible par défilement. Les essais Chromium et WebKit Linux sont à compléter sur écran tactile et avec VoiceOver.

Sur les 18 vues de référence, WebGL 2 et WebGPU logiciels passent chacun de 6 412 à 6 411 appels de dessin et de 12 251 577 à 12 246 836 triangles soumis. Dans la vue pilote de Seau express, le nouveau décor ajoute 1 069 triangles. Les trois autres vues du square en envoient moins. La fluidité et la lisibilité depuis le canapé restent à mesurer sur appareil.

```sh
node scripts/studio3d/inspect.mjs lagune flottille amiral poussin moussaillon couvee
node scripts/studio3d/inspect.mjs passageSud baignade escale joncs nenuphar becs
node web/scripts/check-model-uv.mjs
node web/scripts/test-contact.mjs
```

### Le tambour des neiges

Après la [PR 70](https://github.com/nclsppr/turbomiette/pull/70), le [déploiement Web](https://github.com/nclsppr/turbomiette/actions/runs/49321775459) et les [courses publiques Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49324417493) ont réussi. Les vérifications Safari et Apple sont encore en attente à la rédaction de cette note.

- **Mon beau dérapage et Étoile polaire.** Le [lapin de neige](../scripts/studio3d/winter_edge.py) joue du tambour sur une boîte à musique étoilée, à l’ouest du jardin. Les deux baguettes partagent un axe et frappent en alternance. Le bonnet et l’écharpe du bonhomme de neige portent deux motifs de tricot. Les trois nouveaux motifs utilisent l’atlas existant. La lumière au sol a été recalculée. Les tracés, les portes et les collisions restent inchangés.
- **Web et Apple.** Les deux rendus utilisent le pivot `LiveDrummer` et la même oscillation. La pause fige la pose et la réduction des animations replace les deux baguettes au repos. Le [test sur le GLB décodé](../web/scripts/check-scenery-motion.mjs) échantillonne 40 poses, mesure les deux frappes sur la peau et vérifie que les manches passent au-dessus du cercle doré. Les deux générations Blender successives ont donné des fichiers identiques dans chaque format. Le décor passe de 23 703 à 23 553 triangles et conserve sept lots. Le GLB prend 4 712 octets de plus et l’USDZ 11 208.
- **Turbo et dérapage sur le Web.** Lors d’une image longue, les particules naissaient déjà trop âgées. Seule leur première avancée est plafonnée à 100 ms. Le passage au profil léger conserve les particules les plus récentes. En pause, les étincelles gardent leurs matrices. Sur 15 courses locales à 4 Hz, les 804 émissions de turbo attendues restent visibles. À 60 Hz, les matrices et les couleurs des projections correspondent à celles de la version précédente sur 54 242 images de simulation.
- **Garage sur petit écran.** En mode spécial et dans la Coupe des flocons, le badge 3D se place à côté du bolide. Sur les écrans les plus courts, la carte et la consigne partagent une ligne. Le [contrôle du départ](../web/scripts/qualify-collection.mjs) vérifie notamment que le bouton et son contour de focus tiennent sans défilement à 320 × 480, réglages fermés. Les avertissements de profil et les propositions de reprise gardent la priorité. Les essais locaux en français et en anglais utilisent Chromium et WebKit Linux.

Les 18 vues de référence passent de 6 411 à 6 409 appels de dessin et de 12 246 836 à 12 245 516 triangles soumis en WebGL 2 et WebGPU logiciels. La vue de dessus d’Étoile polaire gagne 84 triangles. Dans les deux vues au volant, un appel disparaît. Les mesures de fluidité, le rendu RealityKit, la lecture avec VoiceOver et les commandes sur appareil, notamment sur Apple TV, restent à vérifier.

```sh
node scripts/studio3d/inspect.mjs fanfare concert pisteBlanche rassemblement poudre contrechamp
node scripts/studio3d/inspect.mjs refrain tambourin petiteNote caisseClaire baguettes carotte jacquard
node web/scripts/check-model-uv.mjs
node web/scripts/test-contact.mjs
```

### La pendule du petit déjeuner

Après la [PR 71](https://github.com/nclsppr/turbomiette/pull/71), le [déploiement Web](https://github.com/nclsppr/turbomiette/actions/runs/49333278264) et les [courses publiques](https://github.com/nclsppr/turbomiette/actions/runs/49335693688) ont réussi sur Chrome, Firefox et Edge.

- **Cuisine en vue pilote.** La [pendule pomme](../scripts/studio3d/kitchen_walls.py) porte une feuille pliée, une lunette dorée et un cœur suspendu. Deux petits chevalets soutiennent les assiettes cerise et agrume. Deux cœurs de crème flottent sur le chocolat, à côté du pot de miel. Les filets peints et les faces cachées simplifiées laissent la place au balancier dans les trois lots existants. Le modèle passe de 23 509 à 23 437 triangles.
- **Web et Apple.** Le pivot `LivePendulum` oscille de ±0,22 radian en 1,1 seconde. La pause fige le mouvement et le réglage de confort le recentre. Le contrôle du GLB échantillonne 44 positions entre les crochets et vérifie les appuis des assiettes ainsi que la hauteur de la crème. Deux exports Blender ont produit des fichiers GLB et USDZ identiques d’un export à l’autre.
- **Équipages Web.** Comme sur Apple, les pilotes accompagnent le virage et l’atterrissage, puis saluent à l’arrivée. Pampy regarde vers l’extérieur. En mouvement réduit, les poses restent au repos. Sur neuf courses à 60 Hz (graine 42, 31 641 images), le nombre d’écritures de rotation des têtes dans ce mode passe de 158 205 à 45. Les 506 256 orientations de roues comparées restent identiques.
- **Garage compact.** Le badge 3D dégage le pilote dans les modes classiques. En championnat à 320 × 480, le bas du bouton de départ remonte de 542 à 468 px et les six choix de circuit atteignent 44 px de haut. La largeur est corrigée dans la section suivante. Les 896 configurations testées sous Chromium et WebKit Linux, en français et en anglais, tiennent en largeur. Les coupes avec progression peuvent encore nécessiter un défilement vertical.

Les 18 vues de référence passent de 6 409 à 6 408 appels de dessin et de 12 245 516 à 12 246 212 triangles soumis, sur chacun des deux moteurs logiciels WebGL 2 et WebGPU. Seule la vue pilote du petit déjeuner change. Les 23 poses de lumière restent à 2 042 appels et passent de 4 091 446 à 4 091 430 triangles. L’éclairage précalculé reste valide. La fluidité et le rendu sur appareils Apple, dont Apple TV, restent à contrôler.

```sh
node scripts/studio3d/inspect.mjs cuisineReveilBois cuisinePommeRouge cuisineBalancier cuisineVaisselle
node scripts/studio3d/inspect.mjs cuisineCerisesDuo cuisineCitronne cuisineMielFleur cuisineChocolat
node web/scripts/check-model-uv.mjs
node web/scripts/test-vehicle-motion.mjs
```

### Les six circuits au doigt

La [PR 72](https://github.com/nclsppr/turbomiette/pull/72) a été [déployée](https://github.com/nclsppr/turbomiette/actions/runs/49346226135). Sur le site, les boutons de circuit mesuraient 43,84375 × 44 px à 320 × 480. Le relevé local arrondissait les valeurs et le test automatisé ne vérifiait que la hauteur.

- **Garage Web.** Six cibles de 44 px avec cinq intervalles de 4 px et deux marges de 7 px occupent exactement 298 px. En dessous, le garage range les six circuits sur deux lignes de trois, dans le même ordre. La carte garde son ratio 8/5. Les trois étapes des coupes et les spéciales gardent leur rangée. Le badge 3D se place aussi à côté du pilote sur les téléphones en portrait haut.
- **Contrôles.** Le [test du garage](../web/scripts/qualify-collection.mjs) mesure les deux dimensions de chaque bouton sans arrondi. À 320 × 480, les six boutons font 44 × 44 px. À 560 × 320, ils font au moins 79 × 44 px. À 320 px de haut, la sélection passe de deux lignes à une entre 633 et 634 px de large. Le départ reste visible en championnat dans ces quatre formats. Le relevé local de 1 088 configurations (34 tailles, huit modes, deux langues, Chromium et WebKit Linux) ne présente aucun débordement horizontal.

### Le courrier du hérisson

Le garage de la [PR 73](https://github.com/nclsppr/turbomiette/pull/73) a été [déployé](https://github.com/nclsppr/turbomiette/actions/runs/49353419444) puis [testé sur le site avec Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49356143544). Les six boutons de circuit respectaient les 44 px. Les huit portraits pouvaient encore descendre à 26,625 px en paysage.

- **Miettes en sous-bois et Le grand détour.** Sur le dernier livre de la bibliothèque, un [hérisson](../scripts/studio3d/woodland_reader.py) serre la lettre au cœur rouge de l’escargot facteur. Une pomme se niche entre ses 46 piquants. Le relief du museau guide les points de couture du sourire et des sourcils. Le [test du décor](../web/scripts/check-scenery-motion.mjs) vérifie l’appui des deux pieds sur la couverture, les yeux, les pattes et le cachet sur le modèle exporté.
- **Décor partagé.** Les feuillages et les racines du fond sont simplifiés. Le bosquet conserve trois maillages et passe de 23 809 à 23 753 triangles, de 303 324 à 294 120 octets en GLB et de 736 289 à 724 926 en USDZ. Deux exports Blender successifs donnent les mêmes fichiers à l’octet près. Les ombres de la forêt ont été recalculées. Les positions des arbres, les portes et les collisions sont inchangées.
- **Roues et turbo.** Les effets conservent la fraction de temps écoulée entre deux émissions. Une image lente ne déclenche pas de rafale de rattrapage. Sur quatre secondes de roulage continu, le test Web compte 100 émissions à 25, 30, 50, 60, 90, 120 et 144 Hz, ou 50 en mode économique. [Apple](../Sources/TurboMietteCore/RacingEmissionClock.swift) garde ses propres intervalles de 65 et 160 ms. Ces horloges ne modifient pas la simulation.
- **Choix du pilote sur le Web.** Sur les petits écrans, les huit portraits défilent horizontalement avec un repère de position. Une seule tabulation entre dans la rangée. Les flèches, Début et Fin déplacent le focus, Entrée ou Espace valident le pilote et son bolide. La rotation de l’écran conserve le portrait visible. Les 6 912 sélections locales en français et en anglais dans Chromium et WebKit Linux, sur neuf formats, gardent au moins 44 × 44 px. Le [test du garage](../web/scripts/qualify-collection.mjs) vérifie aussi le passage au bouton suivant et l’accès au départ à 634 × 320.

En local, les 18 vues de référence passent de 6 408 à 6 407 appels de dessin et de 12 246 212 à 12 245 745 triangles sur chacun des deux moteurs logiciels WebGL 2 et WebGPU. Les 23 poses de lumière restent à 2 042 appels et passent de 4 091 430 à 4 090 543 triangles. Le rendu, la fluidité et les commandes sur appareils Apple, dont Apple TV, restent à vérifier.

```sh
node scripts/studio3d/inspect.mjs motsDoux herisson piquants factrice billetDoux frimousseBois herbier
node scripts/studio3d/inspect.mjs petitCourrier posteRestante auPiedDuChene lectureEnsemble enLisiere gouterSurHerbe
node web/scripts/check-model-uv.mjs
node web/scripts/test-contact.mjs
```

### Volt au garage

Après le [déploiement du courrier du hérisson](https://github.com/nclsppr/turbomiette/actions/runs/49370918124), les [essais publics sur Chrome, Firefox et Edge](https://github.com/nclsppr/turbomiette/actions/runs/49373411288) passaient. Il restait un défaut au retour de l’atelier avec la manette. Avec Malia choisie, la flèche bas amenait sur Rita et deux pressions à droite depuis Malia pouvaient changer le mode de course.

- **Choix du pilote sur le Web.** Gauche et droite bouclent entre les huit portraits. Haut et bas quittent la rangée puis reviennent au pilote confirmé. Le contour bleu en pointillés indique qui recevra la prochaine validation. Le rose identifie le pilote retenu. [Le test du garage](../web/scripts/qualify-collection.mjs) utilise la boucle de lecture de la manette et vérifie aussi le retour par Maj + Tab. En local, 384 parcours à la croix ou au stick simulés couvrent les huit pilotes, six tailles et deux langues dans Chromium et WebKit Linux.
- **Boucan au garage.** [Volt](../scripts/studio3d/signal_bot.py) salue les pilotes depuis la poignée de l’enrouleur, à côté du pont. Deux bagues épousent la poignée de 24 mm. Le [test du modèle exporté](../web/scripts/test-room-details.mjs) contrôle leur appui, les yeux, le cœur et l’ouverture entre les deux pôles de l’aimant. Les spires intérieures du câble et des détails des chaussures sont simplifiés. Les trois maillages passent de 23 768 à 23 620 triangles sur 23 772 autorisés. Le GLB passe de 155 768 à 163 968 octets et l’USDZ de 522 155 à 569 069 octets. Deux exports Blender donnent les mêmes fichiers à l’octet près. Les ombres du garage sont recalculées, les portes et la physique inchangées.
- **Pneus et turbo.** Sur le Web, chaque projection écrit directement dans le tampon de rendu. Les essieux restent suivis même sans particules, pour détecter les atterrissages. Le [test de contact](../web/scripts/test-contact.mjs) remplit et réutilise les 60 ou 20 emplacements. Sur 33 733 images simulées de six duels et trois spéciales, les deux profils évitent au total 614 065 copies de matrices avec les mêmes positions et couleurs sur douze surfaces. [RealityKit](../Sources/TurboMiette/RacingVFX.swift) évite de relire l’état des jets déjà éteints.

Les 18 vues locales conservent 6 407 appels de dessin sur chacun des deux moteurs logiciels WebGL 2 et WebGPU. Le total passe de 12 245 745 à 12 246 739 triangles soumis. Dans le garage, la vue aérienne en montre 1 298 de plus et le cockpit 304 de moins. À la même image d’animation, les 23 poses de lumière restent à 2 042 appels et passent de 4 090 543 à 4 096 527 triangles. Seule la capture depuis le cockpit du garage change. Le second dossier facultatif de `qualify-studio.mjs` fournit les images de référence et le nombre d’images animées à reproduire. Le contrôle refuse de comparer deux instants différents. Les 960 classements à 4 et 60 Hz sont identiques à ceux de la PR 74. Les performances et les commandes sur appareils Apple, dont Apple TV, restent à mesurer.

```sh
node scripts/studio3d/inspect.mjs volt robotGarage sourireVolt antenneVolt brasVolt bobine coeurVolt
node scripts/studio3d/inspect.mjs accueilGarage relaisVolt acrobaties approcheVolt pontVolt
node web/scripts/test-room-details.mjs
node web/scripts/test-contact.mjs
node web/scripts/qualify-collection.mjs
# Après une première mesure conservée dans .build/reference
node web/scripts/qualify-studio.mjs .build/mesures .build/reference
```

### La lanterne de la patinoire

Le [simulateur iOS 27.2 de la PR 74](https://github.com/nclsppr/turbomiette/actions/runs/49367765434/job/151932019809) a signalé une déconnexion du pilote Metal (XPC 102) et XCTest a échoué sur le titre du dernier podium. « La coupe des flocons » et « Rejouer » figurent sur la troisième capture. Le rapport public filtré ne fournit ni le processus ni l’heure exacte du plantage. L’échec reste enregistré. Le [contrôle iOS](../scripts/check-ios-journey.py) autorise désormais un seul nouvel essai complet sur un simulateur vierge si le diagnostic local établit un incident unique du même processus pendant la recherche initiale du titre, suivie du retour au portrait et de deux recherches infructueuses. Le titre reste obligatoire. Les [tests locaux](../scripts/test-ios-journey.py) utilisent des identifiants et horodatages simulés. La reprise reste à observer sur Xcode.

Le [déploiement de Volt](https://github.com/nclsppr/turbomiette/actions/runs/49384069460) et les courses publiques sur [Chrome, Firefox, Edge](https://github.com/nclsppr/turbomiette/actions/runs/49387112150) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49387112378) ont réussi. Dans le garage, sur deux rangées, la flèche bas à la manette menait de la chambre au garage au lieu de la forêt. Au retour de l’affiche, le focus repartait de la cuisine, même avec le jardin sélectionné.

- **Choix du circuit.** Le [clavier et la manette](../web/src/pad-menu.js) suivent les lignes et colonnes visibles. Droite depuis Étoile polaire revient au début de la rangée. Le pointillé bleu indique où l’on va, le cadre jaune garde le choix confirmé. Le [test de navigation](../web/scripts/qualify-collection.mjs) couvre le retour à ce choix. En local, Chromium et WebKit Linux passent 864 parcours sur huit formats et deux langues au clavier, à la croix et au stick simulés, ainsi que 96 contrôles de coupes verrouillées et 384 parcours entre portraits.
- **Projections.** Sur le [Web](../web/src/race-effects.js) et dans [RealityKit](../Sources/TurboMiette/RacingVFX.swift), les gouttes de café, d’huile et de confiture suivent la tangente de leur trajectoire. Elles s’arrondissent au sommet et s’allongent en retombant. Le moteur Apple corrige aussi la durée des particules après une image lente et la dernière case du tampon circulaire. Sur 33 733 images simulées de six duels et trois spéciales Web, les positions, couleurs et nombres de particules sont inchangés. Les pics atteignent 27 sur 60 et 14 sur 20 selon le profil. En cuisine et au garage, une projection liquide fait passer le groupe à une silhouette à 20 faces tant qu’il contient au plus 24 particules. Au-delà, sur sol sec sans gouttes et en profil léger, la forme à huit faces prend le relais. Un seul appel de dessin et au plus 480 triangles par image pour cette traînée, 160 en profil léger.
- **Mon beau dérapage et Étoile polaire.** Une [lanterne en métal émaillé](../scripts/studio3d/pond_lantern.py) éclaire ses six vitres étoilées avec un masque de 32 × 32 pixels, sans lumière dynamique supplémentaire. Deux [carpes dessinées sous la glace](../scripts/studio3d/pond_paint.mjs) se devinent sous les fissures et les marques des lames. Les ombres du jardin sont recalculées. La simplification des détails peu visibles ramène l’étang de 23 929 à 23 833 triangles, toujours en deux maillages. Deux exports Blender donnent des GLB et USDZ identiques à l’octet près entre les deux essais. Le décor Web du jardin passe de 3 716 905 à 3 715 133 octets. Les tracés, portes et règles de conduite restent inchangés.

Les 18 vues locales des neuf parcours conservent 6 407 appels de dessin sur chacun des moteurs logiciels WebGL 2 et WebGPU. Le total de triangles soumis passe de 12 246 739 à 12 249 812 (+0,025 %). Les 23 poses d’éclairage gardent 2 042 appels et passent de 4 096 527 à 4 100 529 triangles au même instant d’animation. Les 960 classements à 4 et 60 Hz correspondent à la PR 75. Les 170 tests Swift sous Linux ne mesurent ni le rendu RealityKit ni la fluidité sur appareils Apple, y compris Apple TV.

```sh
node web/scripts/test-contact.mjs
node web/scripts/check-assets.mjs
node scripts/studio3d/snow.mjs --check
node scripts/studio3d/inspect.mjs lanterne etoileAmbre houx carpes ballet miroirGivre
```

### Le pont des petits marins

Le [déploiement de la lanterne](https://github.com/nclsppr/turbomiette/actions/runs/49396334375) et les [courses publiques sous Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49399125485) ont réussi. La validation [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49399125542) et les [contrôles Xcode](https://github.com/nclsppr/turbomiette/actions/runs/49396334325) restent à suivre.

- **Pelle Position et Seau express.** Le [pont](../scripts/studio3d/boardwalk.py) reprend le bleu du seau et les [portraits du baleineau et du roi crabe](../scripts/studio3d/pier_paint.py). Douze lattes traversent les deux pentes. Cinq hublots de chaque côté ferment la coque au ras du sable. Les deux motifs supplémentaires tiennent dans l’atlas de 256 × 256 pixels. La planche d’origine reste en place si le modèle manque. Le [contrôle des sommets décodés](../web/scripts/check-model-uv.mjs) vérifie les douze lattes, les dix hublots et l’emprise de 840 × 360 mm. La bosse culmine toujours à 45 mm sous le décor.
- **Tangage.** À l’image 1 133 de Seau express (démo de Lola, graine 42, 60 Hz), l’avant du bolide se levait de 34° sur le sable. Une sonde franchissait le flanc du pont. Le [châssis et le fantôme](../Sources/TurboMietteCore/TireSurfaces.swift) franchissent désormais le côté de la planche progressivement. À la même image, l’inclinaison atteint 10,8°. L’ombre suit le sol, les projections suivent les roues. Le [module Web](../web/Bridge/RaceBridge.swift) ajoute la levée et le roulis en fin de tableau pour préserver les champs existants. Les [tests](../Tests/TurboMietteCoreTests/TireSurfacesTests.swift) couvrent les deux flancs, les raccords et la crête. Sur les neuf démos à 30, 60 et 120 Hz, 347 des 472 396 poses changent à l’affichage, toutes sur Seau express. Positions, vitesses, hauteurs et classements restent identiques.
- **Contact des roues.** Sur [Web](../web/src/race-effects.js) et [Apple](../Sources/TurboMiette/RacingVFX.swift), le sable rebondit une fois puis freine. Feuilles, flocons et fibres oscillent perpendiculairement à la direction du bolide au moment de l’envol. Avec le moteur précédent, 226 positions de grains descendaient sous le sable. La garde au sol les corrige à elle seule. Le contrôle local avec le nouveau moteur retrouve zéro passage sous le sol en 478 729 positions sur les deux parcours, à 4, 30, 60, 120 et 144 Hz, en rendu normal et allégé.
- **Garage Web.** La [manette](../web/src/pad-menu.js) permet de feuilleter les affiches, de zoomer puis de déplacer la carte par tiers de vue. Le contour reste visible sur le cadre après un appui tactile. ○ ou B replie les réglages, comme Échap au clavier. Le [parcours de la collection](../web/scripts/qualify-collection.mjs) vérifie le retour au circuit choisi. En local, 96 parcours complémentaires passent sur Chromium et WebKit Linux en français et en anglais avec une manette simulée.

Deux exports Blender successifs donnent les mêmes octets pour chaque format. Le modèle compte 23 582 triangles sur 23 664 et garde deux matériaux. Les 18 vues de course locales totalisent 6 407 appels de dessin par moteur sur WebGL et WebGPU, comme avant. La géométrie soumise passe de 12 249 812 à 12 253 636 triangles. Les 23 poses fixes totalisent 2 042 appels et 4 102 401 triangles. Les mesures de fluidité sur appareil, le rendu RealityKit, la manette physique et la Siri Remote restent à vérifier.

```sh
swift test --filter TireSurfacesTests
node web/scripts/test-contact.mjs
node web/scripts/check-assets.mjs
node scripts/studio3d/inspect.mjs pontMarin planches traverseeDuBac hublot duSiegeMarin duSeau
```

### Les trois spéciales au garage

La [livraison du pont](https://github.com/nclsppr/turbomiette/actions/runs/49408180154) et les courses publiques sous [Chrome, Edge et Firefox](https://github.com/nclsppr/turbomiette/actions/runs/49411018481) et [Safari](https://github.com/nclsppr/turbomiette/actions/runs/49411018431) ont réussi. Les [contrôles Xcode](https://github.com/nclsppr/turbomiette/actions/runs/49408180108) restaient en attente au moment du relevé.

Le garage présentait six circuits, même quand les trois variantes en solo étaient disponibles sur le serveur. Pour les trouver, il fallait connaître le menu Épreuve.

- **Sur le Web**, le bouton cyan **3 spéciales** prend la place du fanion sur la carte. Le bouton jaune ramène au circuit, au mode et au partenaire de duel d’origine. Dans une coupe, l’ordre des manches reste imposé. Le zoom reste accessible indépendamment du bouton.
- **En lien direct**, [Seau express](https://turbomiette.com/?special=seau-express), [Le grand détour](https://turbomiette.com/?special=grand-detour) et [Étoile polaire](https://turbomiette.com/?special=etoile-polaire) ouvrent la bonne fiche avant le départ. Le garage accepte uniquement les identifiants du catalogue. Ouvrir un lien conserve les préférences enregistrées.
- **Sur les plateformes Apple**, l’entrée **3 spéciales** du garage ouvre les trois fiches avant la coupe des flocons. Chaque fiche fournit aux lecteurs d’écran le nom, la progression, la consigne et la description de la carte. Sur tvOS, cette entrée garde la position du menu Saison.

Le [parcours du garage](../web/scripts/qualify-collection.mjs) vérifie les liens, le retour au duel et la place du bouton sur les petits écrans. Les contrôles de production [Playwright](../web/scripts/qualify-browser.mjs) et [Safari](../web/scripts/qualify-safari.py) vérifient l’accès aux trois variantes, choisissent la dernière, puis reviennent aux six circuits avant la course. Les [tests Apple](../Tests/TurboMietteUITests/TurboMietteUITests.swift) couvrent les libellés et le feuilletage des trois cartes.

En local, les essais sous Chromium et WebKit Linux ont réussi sur onze formats en français et en anglais, soit 264 allers-retours. Les 960 classements concordent avec la livraison du pont. Aucun changement de modèle, de tracé, de porte ni de physique. L’analyse syntaxique Swift ne valide ni le rendu natif ni les commandes sur appareil.

```sh
node web/scripts/qualify-garage-loading.mjs 'http://127.0.0.1:8080/?renderer=webgl2'
node web/scripts/qualify-collection.mjs 'http://127.0.0.1:8080/?renderer=webgl2'
```

### La réserve de turbo et le menu des commandes

- **Duel.** Sur écran large, le passage de « Turbo » à « +15 % » agrandissait la barre de 4 px dans Chromium sans changement de réserve. Le [tableau de bord](../web/style.css) réserve 44 px à la récompense. Sur téléphone, elle reste au-dessus de la consigne. La largeur du zéro de Barlow ExtraBold sert de référence aux polices de secours pour garder « Aspiration ×2 » dans sa colonne. Les lecteurs d’écran conservent le texte complet.
- **Aide agrandie.** À 560 × 320 avec des paragraphes de 20 px, le premier contrôle sélectionné pouvait sortir du cadre. À l’ouverture des commandes, le [menu](../web/src/ui.js) le fait défiler au plus près du bord en gardant la place pour le contour de sélection.
- **Vérifications.** Le [parcours du duel](../web/scripts/qualify-duel.mjs) compare la position et la largeur des deux barres avant et après une récompense, sur grand et petit écran. Le [parcours du garage](../web/scripts/qualify-collection.mjs) vérifie que le contour reste dans la boîte de dialogue avec du texte agrandi. En local, Chromium et WebKit Linux ont passé 1 296 mesures en duel et 64 ouvertures du menu en français et en anglais. Ces essais utilisent une manette simulée. Aucun changement de règle, de modèle ou de rendu 3D.

### Voir les deux bolides à travers la neige et les feuilles

Dans le Jardin de Noël et la forêt, les [flocons et feuilles](../web/src/scenery-motion.js) rétrécissent à l’approche de la silhouette des pilotes en vue de dessus. La hauteur de caisse et le retour en piste comptent dans la projection. Quand les deux bolides se frôlent, seule la distance au plus proche compte. Le pare-brise conserve son propre fondu en vue pilote.

Le mode économie réduit le plafond de 192 à 96 flocons et de 24 à 12 feuilles, même si la caméra et le temps restent figés. Le [test de visibilité](../web/scripts/test-track-culling.mjs) contrôle les deux places du duel, le fondu à mi-distance, les concurrents masqués et le retour à la qualité initiale sans déplacement ni envoi supplémentaire à vue et qualité constantes.

### Les optiques et les appuis des huit bolides

Le garage Web perdait l’émission des vingt phares avant et des huit paires de feux arrière au [regroupement des peintures](../web/src/studio-models.js). En course, le profil léger perdait aussi les phares avant. Les lots concernés répartissent leurs douze octets par sommet entre la peinture et l’émission. Le freinage et le turbo gardent leurs commandes indépendantes. Les [tests des modèles](../web/scripts/test-showroom.mjs) comparent les teintes et le nombre de faces éclairées après simplification dans les deux profils.

Dans le garage et en course, les [ombres de contact](../web/src/tire-contact.js) suivent le profil des quatre pneus et du dessous de caisse de `StudioLighting` sur Apple. Le filtrage adoucit les contours quand la caméra s’éloigne. Dans la chambre, la hauteur suit le relief du tapis et le passage sur la couette tient compte de la surface sous le saut. La texture de 64 × 64 est partagée entre bolides, avec une opacité indépendante.

En local, `node web/scripts/qualify-studio.mjs` a comparé 23 vues fixes à la révision `2236255` sur les six circuits et les trois spéciales. Les positions concordent. Aucun appel de dessin ni triangle supplémentaire sur ces vues. Un essai dans le noir sous Chromium avec rendu logiciel WebGL 2 et WebGPU a mesuré un écart maximal de 1 sur 255 par canal entre les échantillons de référence et ceux regroupés. Les appareils physiques restent à vérifier.

### Un panneau lisible au volant et une commande de caméra explicite

Sur le Web, le panneau de la vue pilote se superposait à « Partez ! » et perdait sa netteté quand la résolution du moteur baissait. Le [guidage](../web/src/gate-cue.js) attend désormais la fin du signal de départ et se dessine à la résolution de l’interface. Les numéros jaune, cyan et rose reprennent les couleurs des arches. Le numéro ou le damier reste visible pendant le freinage et le retour vers une porte manquée. Une marge de trois degrés stabilise la flèche aux limites des huit directions. La ligne de chronométrage reste seule à annoncer les portes au lecteur d’écran.

Le bouton « Vue » indique la caméra affichée par un pictogramme et une description en français ou en anglais. Le [test de changement de caméra](../web/scripts/qualify-resilience.mjs) couvre le chargement différé, l’indisponibilité du modèle, une nouvelle tentative et les écrans compacts. Les [essais du guidage](../web/scripts/test-gate-cue.mjs) suivent aussi le cap du moteur après une porte manquée sur les neuf tracés.

Par rapport à `2d6ef40`, les 23 poses locales de `qualify-studio.mjs` conservent les positions des bolides. Chacune des neuf vues pilote économise une texture de 528 × 102 pixels, un appel de dessin et deux triangles pour le panneau. Les quatorze autres captures 3D sont identiques. Ces mesures WebGL 2 sous Chromium logiciel portent sur le rendu 3D. Elles ne mesurent ni la composition de l’interface ni la cadence sur appareil.

### Des objectifs stables et les mêmes numéros de porte dans chaque vue

En Grand Prix Web avec animations réduites à 844 × 390, le texte des objectifs se déplaçait de 241 px vers la gauche et de 50 px vers le bas à la fin de « Partez ! ». Le signal et le panneau occupent maintenant le même emplacement quand le guidage est activé. La leçon et les objectifs gardent leur place pendant une chute ou un retour en piste. Le [test Grand Prix](../web/scripts/qualify-grand-prix.mjs) mesure la position du texte avant et après le départ.

Deux téléchargements du cockpit refusés coup sur coup pouvaient aussi laisser « Réessayer » sans effet. Le [rendu](../web/src/scene.js) conserve la caméra demandée et applique le repli dès l’échec. Le [test de reprise](../web/scripts/qualify-resilience.mjs) simule une deuxième réponse 404 avant le rafraîchissement suivant, puis vérifie qu’un seul clic charge le cockpit.

Les [couleurs des arches](../web/src/gate-palette.js) se retrouvent sur le numéro à côté du chrono, le panneau, la mini-carte et la pause. Le cercle jaune du trajet entoure le numéro actif. Les coches, les chiffres, le damier et les annonces du lecteur d’écran permettent de suivre le parcours sans distinguer les couleurs. Les flèches du duel gardent la couleur de leur joueur. Le [test du duel](../web/scripts/qualify-duel.mjs) contrôle le contraste et la largeur du repère quand l’adhérence change. Le [test de la carte](../web/scripts/test-minimap.mjs) suit les portes des six circuits et des trois spéciales, aux coordonnées fournies par le moteur.

Ces changements portent sur le Web. Ils réutilisent le canevas de la mini-carte et les modèles existants. Aucun nouvel objet 3D, changement de physique ou déplacement de porte. La présentation native Apple, y compris tvOS, reste inchangée.

### Retrouver son bolide et lire la prochaine porte dans le peloton

Dans le garage, à 9,25 s de course avec Lola au départ et la graine 42, un adversaire recouvrait le chiffre 1. La [mini-carte Web](../web/src/minimap.js) fait désormais passer les concurrents derrière les numéros et le damier. La flèche du joueur et les symboles de sauvetage restent au premier plan. Le [test en navigateur](../web/scripts/qualify-race-effects.mjs) compare les pixels avec et sans adversaire au centre de chacune des 36 portes et arrivées.

Le [test de parcours](../web/scripts/test-minimap.mjs) couvre maintenant 32 tronçons fléchés sur 36, contre 28 auparavant. Sur Dodo Rodéo, Seau express, Le grand détour et Étoile polaire, un léger décalage le long du segment libère la place nécessaire. Les quatre tronçons trop courts conservent le trait jaune seul.

En solo, la pointe du [cercle turquoise](../web/src/race-effects.js) indique le cap réel du bolide en vue aérienne, même à contresens. Le liseré sombre le détache de la neige et du bois clair. La géométrie garde ses 80 triangles et utilise une bande de huit pixels, soit 32 octets de couleurs. Le [test des repères](../web/scripts/test-duel-markers.mjs) contrôle le cap, le format compact, les animations réduites et la priorité du sauvetage.

Par rapport à `6dd02ea`, les 23 vues de `qualify-studio.mjs` et neuf captures en course à 896 × 504 ont conservé les positions des bolides, les appels de dessin et les triangles. Ces comparaisons locales sous Chromium et WebGL 2 logiciel concernent le rendu 3D. Elles ne mesurent pas le coût du canevas de la mini-carte ni la cadence sur appareil. Les versions natives Apple, y compris tvOS, restent inchangées.

### Distinguer la ligne d’arrivée depuis le siège et au-dessus de la piste

La porte 1 et l’arrivée avaient la même traverse jaune dans la cuisine, la chambre et le garage. Six bandes anthracite signalent désormais l’arrivée, même quand la traverse masque le damier. La [version Web](../web/src/course-art.js) utilise un motif de 16 pixels sur la traverse existante. Le [test des arches](../web/scripts/test-gate-art.mjs) échantillonne les vrais modèles, y compris la porte inclinée du lit, et vérifie que la porte 1 reste jaune. Sur Apple, la [traverse et sa bordure](../Sources/TurboMietteCore/RouteTape.swift) comptent ensemble 384 triangles pour deux matériaux, contre 1 944 triangles pour les deux pièces d’origine. Les dimensions et les plans de passage restent identiques.

Sur les neuf parcours Apple, les rivaux passent derrière les chiffres et le damier de la [mini-carte](../Sources/TurboMiette/RaceMinimap.swift). Le repère du joueur et les symboles de sauvetage restent devant. Les flèches et les numéros actifs reprennent les teintes des arches. Le [calcul des chevrons](../Sources/TurboMietteCore/Minimap.swift) couvre 28 tronçons sur 36 au format compact de 100 × 58 points, contre 26 auparavant. Il en couvre 32 à 136 × 78 et au format Apple TV de 210 × 110. En vue aérienne solo, la pointe du cercle turquoise suit la voiture et laisse la place au sauvetage. Elle utilise la projection de la caméra, sans ajouter de modèle dans RealityKit.

Par rapport à `ea3c2e8`, les 23 vues fixes Web et les six captures de Malia à l’approche de ces trois arrivées conservent positions, triangles et appels de dessin sous Chromium et WebGL 2 logiciel. Les mêmes arrivées ont été chargées dans les deux caméras sous WebKit Linux et WebGPU logiciel. Les tests Swift locaux contrôlent la géométrie, les chevrons et le cap. Vérifier encore le rendu natif sur appareil, notamment la lisibilité à distance sur téléviseur.

### Reconnaître les trois extérieurs aux cartes en papier

Le sable reçoit six coquillages, la forêt cinq feuilles et la neige huit sapins. Les rainures du coquillage et la nervure de la feuille laissent voir le papier. Sur Web et Apple, chaque [motif](../Sources/TurboMietteCore/RouteTape.swift) tient en huit triangles, avec la même encre verte. Les trois spéciales conservent leurs doubles chevrons bleus.

Les GLB allégés perdaient des faces du rameau et une feuille de papier du jardin de Noël était sur la rive opposée à celle du jeu. Le [pont Swift](../web/Bridge/RaceBridge.swift) transmet ensemble les quatre découpes, la feuille et les deux adhésifs. Le [rendu Web](../web/src/stage-ribbon.js) utilise un seul maillage coloré par circuit pour ces cartes. Le [test des décors](../web/scripts/test-stage-ribbon.mjs) contrôle la position de chaque découpe et des languettes sur leur support, les normales, les encres et le repli sur les anciens modèles si le moteur en cache ne fournit pas les cartes.

Sur les 23 vues fixes de Chromium en WebGL 2 logiciel, par rapport à `60948c5`, les six vues classiques extérieures économisent chacune deux appels de dessin. Elles ajoutent 17 triangles sur le sable, 15 en forêt et 23 dans la neige. Les maxima restent à 192 appels et 395 542 triangles. Les positions des bolides sont identiques. Les deux caméras des trois circuits ont aussi été chargées sous WebKit Linux et WebGPU logiciel. Ces mesures ne donnent pas la cadence sur appareil.

### Guider dans les virages courts sur la mini-carte

Quand le cercle de sécurité habituel ne tient pas, le [calcul commun aux formats Apple](../Sources/TurboMietteCore/Minimap.swift) et la [mini-carte Web](../web/src/minimap.js) tiennent compte de l’orientation des deux branches du chevron. Seule la porte active porte un halo. Les [tests Swift](../Tests/TurboMietteCoreTests/MinimapTests.swift) et [Web](../web/scripts/test-minimap.mjs) mesurent indépendamment la distance du bord de chaque badge aux deux traits, contour inclus. Le chevron suit la direction d’un seul segment du tracé et disparaît pendant un sauvetage.

Sur le Web, les 36 tronçons des six circuits et des trois spéciales ont désormais une flèche. Sur les approches du damier de la cuisine et du garage, ainsi que de la porte 2 dans la chambre, les deux badges occupent presque tout le virage. Le chevron se décale alors de 20 unités sur le côté, perpendiculairement au segment, en conservant sa taille. Le calcul se fait quand le fond de carte change. Il ne touche ni aux portes ni au guidage du moteur.

Sur les 36 comparaisons de canevas avec `1da2414` en course guidée, les 33 flèches déjà en place gardent le même rendu dans Chromium et WebKit sous Linux. Le [contrôle Chromium](../web/scripts/qualify-race-effects.mjs) vérifie aussi que chaque flèche disparaît en cas de chute et que chaque porte retrouve son anneau continu au retour du bon côté.

Dans les projections Swift, le format compact 100 × 58 passe de 28 à 32, le format 136 × 78 de 32 à 33 et le format TV 210 × 110 de 32 à 34. Le damier de la cuisine bénéficie de la largeur supplémentaire sur TV. Vérifier encore la lisibilité à distance sur matériel Apple.

### Garder le sens de course et repérer le premier

Sur la [mini-carte Web](../web/src/minimap.js), le chevron jaune garde la priorité sur les concurrents et le fantôme. Son contour en V s’ajoute au masque des numéros et du damier lors du dessin du fond. Il disparaît avec la flèche, en particulier lors d’un sauvetage. Le joueur et le signe de retour en piste restent au premier plan.

En course solo, une couronne sur la plaque de rang indique que le joueur mène. Quand un rival le dépasse, la couronne entoure le point de couleur du premier sur le plan en vue pilote. La description accessible donne son nom en français ou en anglais, sans déclencher d’annonce supplémentaire à chaque image. Le classement vient du moteur. Les duels et les chronos gardent leurs repères habituels.

Le [test de projection](../web/scripts/test-minimap.mjs) vérifie les dépassements, les coins arrondis et la réutilisation du fond. Le [test Chromium](../web/scripts/qualify-race-effects.mjs) place un rival puis le premier sur les 36 chevrons, ainsi que le fantôme sur les 24 tronçons du contre-la-montre. Sur `999ed9f`, le fantôme centré recouvrait les 1 536 pixels jaunes isolés en comparant le plan normal à celui d’une chute. Après correction, les 1 536 restent visibles dans le même essai local.

### Dégager le ruban dans les virages et raccorder le câble du garage

Le coquillage sous le râteau de Pelle Position masquait la bande turquoise avant la première porte. Neuf cartes classiques et trois cartes de spéciales ont été décalées dans les axes du virage. Le [placement partagé](../Sources/TurboMietteCore/RouteTape.swift) conserve les emplacements du modèle Web d’origine, y compris le sapin sur la rive opposée dans le jardin. Les tracés, les portes, les collisions et les empreintes de course restent inchangés.

Le [test Swift](../Tests/TurboMietteCoreTests/RouteTapeTests.swift) vérifie sur les neuf parcours qu’au moins 6 mm séparent chaque feuille et ses deux languettes du ruban, même lorsqu’une bande traverse la feuille sans toucher ses coins. Le [test Web](../web/scripts/test-stage-ribbon.mjs) confronte les triangles de guidage des six GLB aux cartes installées, y compris en mode de secours.

Dans [Boucan au garage](../Sources/TurboMiette/GarageArt.swift), les cinq tronçons du câble orange reposent sur la résine et partagent leurs extrémités. Le coude se trouve à 5 cm du bord du pont. Seules les transformations des cinq instances changent dans le GLB. Le [contrôle du modèle décodé](../web/scripts/test-room-details.mjs) suit le câble depuis l’enrouleur dans les deux niveaux de qualité.

Sur les 23 vues fixes de Chromium en WebGL 2 logiciel, les poses, appels de dessin et triangles sont identiques à ceux de `5e14eba` pour chaque vue. Les maxima restent à 192 appels et 395 542 triangles. Les vues aérienne et cockpit de la chambre, du garage, du square et du jardin ont aussi été chargées sous WebKit Linux et WebGPU logiciel. Le rendu RealityKit et la fluidité sur appareil, notamment sur Apple TV, restent à vérifier.

### Lire les portes depuis le siège et dégager les projections des roues

Au square, la traverse masquait le bas du 1. Dans la neige, elle coupait aussi le mot FIN. Le panneau de chaque porte repose désormais sur un pied qui dépasse le sommet de l’arche de 0,055 unité de scène. Les [dimensions natives](../Sources/TurboMiette/CockpitGeometry.swift) sont communes au panneau et à son support. Sur le [Web](../web/src/course-art.js), la face avant porte le numéro ou FIN / FINISH, le dos reste uni. Le remplacement des panneaux intégrés aux GLB exige les quatre ensembles complets. Les numéros vus du dessus restent en place. Sur les spéciales, les damiers au sol ne gardent que la face peinte. L’arche et son panneau totalisent 1 512 triangles en cockpit, contre 1 682 auparavant.

Le [test des 36 portes](../web/scripts/test-gate-art.mjs) vise d’abord l’arche puis le bas, le milieu et le haut de chaque face depuis le siège. Il contrôle les deux langues et les deux niveaux de détail, ainsi que le passage en vue aérienne. Sur les neuf prises locales à 3,35 unités de la porte, les autres voitures masquées, aucun surcoût de dessin par rapport à `6de779e`. Sur les 23 vues de qualification WebGL 2 logiciel, les poses sont identiques. Les maxima passent de 192 à 188 appels et de 395 542 à 394 582 triangles. Au garage, une vue cockpit inclut un panneau de plus dans le champ (+1 appel et 72 triangles). WebKit Linux et WebGPU logiciel ont chargé les deux caméras du square, du garage, de Seau Express et du jardin.

Les grains de la règle et les fibres du tapis partent à hauteur de chaque roue arrière, même quand le centre de la voiture a quitté le support. Le [test Web](../web/scripts/test-contact.mjs) compare les projections aux surfaces des deux modèles décodés à 60 et 120 Hz. Sur les démos locales de Lola (graine 42, deux qualités), 134 centres sur 17 068 positions étaient sous leur support avant correction, aucun après. La correction concerne le départ des particules. Elle ne simule pas de collision ultérieure avec le bord de la règle. Les [sept cas Swift](../scripts/check-art-pass.swift) couvrent aussi le sable et les roues en hauteur. Le rendu RealityKit et les performances sur appareils Apple, dont tvOS, restent à vérifier.

### Lire le numéro en plein écran et laisser une empreinte sur les sols meubles

La vérification précédente isolait l’arche dans la scène 3D. Avec l’interface Web complète, à 640 × 360, le bandeau « Porte 1 » cachait le chiffre au square à 4,20 unités du portique. Le [guide](../web/style.css) rejoint la jauge de turbo à gauche. Sur téléphone en portrait, les libellés occupent leur propre ligne. En paysage court, la disposition plus basse laisse de la place aux consignes et aux commandes tactiles.

Le [test du cockpit](../web/scripts/qualify-resilience.mjs) réserve sur sept formats la largeur projetée du numéro vu de face. En local, le guide ou la jauge empiétait sur le 1 dans 11 des 16 cadrages initiaux, puis dans aucun. Les essais de disposition ont aussi couvert le départ, les objectifs, les touches et les textes longs en français et en anglais, sous Chromium et WebKit Linux avec et sans la police de jeu. Un panneau d’arrivée vu de très près est plus large que la zone garantie.

En vue aérienne, les roues arrière des joueurs creusent deux sillons de chevrons sur les trois pistes extérieures et leurs trois spéciales. Les [empreintes Web](../web/src/tire-prints.js) et [Apple](../Sources/TurboMiette/RacingVFX.swift) sont espacées de 0,20 unité parcourue par roue. Elles pâlissent en 1,65 s dans la neige, 1,25 s dans le sable et 1,05 s sur la terre, ou plus tôt quand la réserve se remplit. Un saut, une sortie de piste, un changement de sol ou une interruption coupent la série. La pause la fige. Le cockpit et la réduction des animations la masquent. Sur Apple, le mode d’économie des effets la coupe aussi.

- Un seul maillage pour le solo et le duel, au plus 48 empreintes de deux triangles, 24 en qualité légère Web. Sur six virages rejoués avec les mêmes positions que `92be772`, en WebGL 2 logiciel léger, les empreintes actives ajoutent un appel et 48 triangles par vue. Sur les 23 vues fixes de qualification, les poses et les décomptes restent identiques, au maximum 188 appels et 394 582 triangles.
- Le [contrôle Web](../web/scripts/test-contact.mjs) mesure l’espacement de 10 à 144 Hz. Sur les six parcours, les 54 416 centres échantillonnés évitent la glace, la racine, la nappe et la planche. Les [calculs Swift](../scripts/check-art-pass.swift) ont aussi été exercés sous Linux à 30, 60 et 120 Hz. Le rendu RealityKit, le coût sur appareil et les commandes physiques restent à vérifier, notamment sur Apple TV.

### Garder la ligne d’arrivée lisible sur téléphone en portrait

À la même distance du portique, « FINISH » prend deux fois la largeur du 1. À 320 × 568 au square, le turbo masquait le F et la carte recouvrait une partie du H. À 390 × 844, le guide passait devant le F. En [vue pilote Web](../web/style.css), jusqu’à 510 px de large, à partir de 560 px de haut et pour un rapport largeur/hauteur de 3/4 au plus, les trois instruments se rangent maintenant sur le capot au-dessus des commandes tactiles. Le [test de course](../web/scripts/qualify-resilience.mjs) vérifie leur position à 320 × 568 et 390 × 844 pendant les changements de format.

Les quatre cadrages de contrôle du square (320 × 568, 360 × 800, 390 × 844 et 430 × 932) utilisent une caméra fixe à 4,20 unités. Les essais de disposition sous Chromium et WebKit Linux simulent aussi les marges haute et basse, les objectifs longs et les commandes tactiles en français et en anglais. Ils restent à reproduire sur iPhone, notamment avec les barres de Safari déployées. Le chronomètre et les consignes temporaires peuvent toujours passer devant le décor selon l’angle de la caméra.

### Présenter les huit équipages sur un socle émaillé

Dans le garage 3D, une pièce tournée remplace les quatre disques. Le [profil commun](../Sources/TurboMiette/GaragePlinth.json) donne la hauteur des biseaux et les couleurs du plateau. Les [rendus Web](../web/src/garage-plinth.js) et [Apple](../Sources/TurboMiette/GaragePlinth.swift) répètent un panneau de 30° autour du socle. Deux rangées de damiers entourent le plateau, une étoile et les filets reprennent la finition Série, Raid ou Sprint. L’ombre du socle est peinte dans le fond fixe. Les appuis tournent avec le bolide. Sur Apple, si la ressource manque, les quatre disques restent disponibles.

- En WebGL 2 logiciel léger sous Chromium, les huit vues de contrôle économisent chacune trois appels de dessin et 96 triangles par rapport à `fd75cc8`. La texture de 128 × 128 s’accompagne d’un fond de 384 × 288. Le compteur de ressources de Three.js baisse de 337 068 octets par vue. Il revient au même niveau après trois fermetures du garage.
- Le [test de géométrie](../web/scripts/test-showroom.mjs) vérifie les jointures, les normales, le cadrage, les trois couleurs et les appuis sur un tour. En local, les calculs Swift sous Linux et JavaScript concordent sur 1 440 triangles et 49 152 pixels pour les trois peintures. Le [contrôle RealityKit](../scripts/check-art-pass.swift) demande macOS. Reste à voir le rendu sur matériel Apple et à distance sur téléviseur.

### Reconnaître la sélection et alléger les empreintes

Dans le garage Web, le pointeur jaune et bleu indique le choix confirmé, y compris quand le focus se déplace à la manette. Les pastilles J1 et J2 et la coche des spéciales accomplies gardent leurs rôles. Les six circuits annoncent le lieu imprimé et le titre, par exemple « Chambre · Dodo Rodéo ». Les [essais de collection](../web/scripts/qualify-collection.mjs) couvrent le changement de langue. Les vérifications locales des listes ont porté sur 240 configurations sous Chromium et WebKit Linux.

Le [test des animations réduites](../scripts/qualify-web-reduced-motion.mjs) lisait le dessin de la porte, masqué au lecteur d’écran. Il vérifie dans l’arbre d’accessibilité une seule occurrence de « Chute ! » puis de « Retour en piste » après une sortie du lit. En local, sans révision publiée, le rapport conserve une valeur nulle.

En course, le [rendu des empreintes](../web/src/tire-prints.js) garde les positions en place pendant le fondu. Il regroupe les plages modifiées entre deux affichages et replace la trace de droite quand la dernière empreinte de gauche disparaît. Le [test de contact](../web/scripts/test-contact.mjs) couvre ces trois cas.

Les six relectures extérieures de 28 secondes (graine 42, trois duels et trois spéciales, deux qualités à 60 et 120 Hz) conservent les sommets et les couleurs sur 60 480 images. Les plages de transfert demandées par Three.js pour ces deux attributs baissent de 59 à 85 % avec les appels GPU simulés. Les 23 poses WebGL 2 conservent les positions, appels et triangles de la référence, avec des maxima de 188 appels et 394 582 triangles. Ces mesures ne donnent pas la cadence sur appareil.

### Choisir sa main et retrouver les commandes de chaque pilote

Sur le Web, les touches émaillées reprennent le cyan de J1 et le jaune de J2. La face s’enfonce et vire au framboise à l’appui. La zone de contact reste fixe et mesure au moins 44 pixels CSS de côté. Les flèches, le disque de frein et l’éclair du turbo se retrouvent dans l’aide. Dans « Pause » puis « Son et confort », cocher « Solo · direction à droite » pour échanger les deux groupes. Le navigateur mémorise le choix et rétablit la disposition du duel pour les deux pilotes.

- Le [guide des commandes](../web/src/driving-school.js) suit les touches réaffectées et l’inversion frein/turbo de chaque manette, y compris après réinitialisation. Les [essais de langue](../web/scripts/qualify-language.mjs) vérifient le tableau en français et en anglais.
- Une activation d’assistance sans pointeur produit une impulsion de 250 ms. Chaque touche physique, doigt et impulsion garde son propre appui. La pause relâche les commandes. Les [essais solo](../web/scripts/qualify-input.mjs) et [duel](../web/scripts/qualify-duel.mjs) couvrent l’ordre et les appuis simultanés.
- Contrôles locaux sous Chromium et WebKit Linux sur 276 combinaisons de format, langue et disposition. Les 23 poses WebGL 2 gardent les mêmes positions, appels de dessin et triangles que `96d5038` (188 appels et 394 582 triangles au maximum). L’ergonomie et VoiceOver restent à essayer sur appareil.

### Rejouer la chute et attendre les podiums de la Coupe

Avec `BROWSER_QA_SOFTWARE=1`, le [test de chute](../scripts/qualify-web-reduced-motion.mjs) avance par pas de 50 ms et attend le relâchement réel à 100 ms de course. Un rendu logiciel lent pouvait prolonger le virage et éviter la chute. Le jeu conserve son horloge habituelle.

Sur le [simulateur iOS 27.2 de la PR nº 92](https://github.com/nclsppr/turbomiette/actions/runs/49535590898/job/152510912869), une requête XCTest en forêt a bloqué 137 secondes. La même révision a terminé la Coupe sous iOS 27.0. En mode Debug sur simulateur iOS, le [test de la Coupe](../Tests/TurboMietteUITests/TurboMietteUITests.swift) attend désormais un signal propre à la manche avant de chercher le bouton du podium. Le délai partagé reste de 240 secondes. Le résultat visible, les captures et les actions restent obligatoires. Le [test Swift](../Tests/TurboMietteCoreTests/OutdoorCupTests.swift) vérifie aussi la stabilité du classement une fois la course finie. La cause du blocage reste à confirmer sur simulateur.

### Le saut de la tartine, les volants et le garage

En cuisine, le châssis et la caméra perdaient d’un coup 0,11 unité de hauteur quand Lola quittait la croûte en pleine montée. Le [calcul de l’appui](../Sources/TurboMietteCore/TireSurfaces.swift) raccorde le bord sur un empattement et efface progressivement l’appui avant le sommet du saut. Le bolide, le fantôme et la vue pilote partagent ce calcul. L’ombre reste sur la table après la croûte. Les collisions, le saut physique et le tracé sont inchangés. Le [test Web](../web/scripts/test-contact.mjs) rejoue les trois décollages de Lola à 60 et 120 Hz.

Le [volant](../Sources/TurboMiette/CockpitGeometry.swift) remonte le moyeu dans le champ de vision tout en gardant le haut de la jante sous les instruments. Les poignées s’épaississent sur les côtés. Trois branches métalliques entourent un médaillon sombre où ressort le motif des roues de chaque équipage, dont la patte de Pampy et l’étoile de Lola. Aucune texture supplémentaire. Le [contrôle Swift](../scripts/check-cockpit-geometry.swift) vérifie le cadrage des huit reliefs. Le test des GLB vérifie les pleins et les creux vus depuis le siège, au centre et aux deux butées.

En local, deux exports successifs donnent les mêmes octets. Les huit habitacles gagnent ensemble 7 508 octets sur la version précédente. Sur les 23 poses de la scène de référence sous Chromium WebGL 2 logiciel, les positions et les appels de dessin sont identiques. Les neuf vues pilote de Lola perdent chacune 290 triangles, les autres vues gardent le même total. Ces mesures ne permettent pas de conclure sur la cadence sur appareil.

Dans le [garage Web](../web/src/showroom.js), deux demandes successives à angle et taille de rendu identiques réutilisent la même image. Le [contrôle mémoire](../web/scripts/qualify-showroom-memory.mjs) vérifie quatre rendus pour sept demandes. Sur Apple, la valeur accessible donne la vue et l’angle à la fin du tour automatique. Elle reste silencieuse entre les deux extrémités du tour. Contrôler la restitution avec VoiceOver et le cadrage RealityKit sur iPhone, iPad et Apple TV.

### Les peluches des cadeaux, les traces au sol et le choix des spéciales

Dans **Mon beau dérapage** et **Étoile polaire**, le renard à écharpe turquoise et le petit manchot coiffé d’un bonnet sortent du papier cadeau. Les quatre faces conservent leurs motifs. Les [deux peluches](../scripts/studio3d/parcel_toys.py) occupent le coin des couvercles où se trouvaient les découpes plates. Les visages se tournent vers la piste et se relèvent pour la vue aérienne. Les boucles du ruban restent le point le plus haut de chaque paquet.

Les bords en relief du papier utilisent un seul biseau et les petits rubans gardent des angles arrondis avec moins de sommets. Les deux exports Blender successifs donnent les mêmes GLB et USDZ, validés par glTF Validator et OpenUSD. Chaque paquet conserve trois lots de matériaux.

| Cadeau | Triangles avant | Triangles après | GLB en octets | USDZ en octets |
| --- | ---: | ---: | ---: | ---: |
| Renard | 13 150 | 12 892 | 80 508 | 307 468 |
| Manchot | 13 780 | 13 684 | 87 028 | 327 733 |

Le [test des décors](../web/scripts/test-room-details.mjs) mesure l’encombrement des fichiers compressés et vise les yeux, les oreilles, le museau, le bec et le pompon. Pour revoir les cinq cadrages, lancer `node scripts/studio3d/inspect.mjs pelucheRenard pelucheManchot lutin floconBleu cadeaux`. Le chargement Web du jardin, textures et éclairage compris, passe de 3 713 861 à 3 711 796 octets.

- **Contacts.** En quittant la neige pour la glace, les dernières empreintes pouvaient disparaître puis foncer à nouveau. La distance jusqu’à la prochaine empreinte et l’effacement des anciennes sont désormais distincts sur [Apple](../Sources/TurboMiette/RacingVFX.swift) et sur [le Web](../web/src/tire-prints.js). Le test suit chaque roue séparément, y compris quand le budget Web remonte. La trajectoire et l’adhérence ne changent pas.
- **Garage Web.** La loupe attend le catalogue pour ouvrir la bonne illustration. Le bouton « 3 spéciales » garde le focus. Le titre, les tours et la consigne sont regroupés pour la lecture vocale. Au retour, la légende signale la reprise du duel. Les contrôles locaux portent sur les arbres d’accessibilité français et anglais sous Chromium et WebKit Linux. La restitution vocale réelle et le rendu des peluches sur les appareils Apple, dont Apple TV, restent à confirmer.

### Le canard du garage, les remises en piste et la reprise à la manette

Sur le vélo de Boucan au garage, un canard aviateur coiffe la sonnette en laiton. On retrouve son profil en relief sur les deux réflecteurs de la roue avant, à hauteur de pilote. L’hélice reste fixe. Le [modèle Blender](../scripts/studio3d/bicycle_fittings.py) réutilise les deux matériaux du vélo et passe de 20 643 à 23 945 triangles. Avec les ombres recalculées, le garage pèse 3 851 824 octets sur le Web pour une limite de 4 Mio.

Le [test des décors](../web/scripts/test-room-details.mjs) vérifie sur le GLB compressé l’assise de la figurine, la largeur et la hauteur du bec, les deux pales, la fixation des réflecteurs et les contacts au sol. Pour comparer les cadrages, lancer `node scripts/studio3d/inspect.mjs velo guidon sonnette catadioptre`.

- **Retour de chute.** Sur la première règle de la cuisine, la remise en piste modifie instantanément le cap et la vitesse. Les roues, la suspension, les passagers et les feux stop des adversaires repartent sans réutiliser les mesures d’avant la chute. [Le scénario Web](../web/scripts/test-vehicle-motion.mjs) contrôle la pose de Malia et Pampy puis la vraie réponse au virage suivant. [Le contrôle Apple](../scripts/check-art-pass.swift) rejoue la suspension aux mêmes fréquences de 30, 60 et 120 Hz.
- **Manettes Web.** Au départ, à la reprise et entre les manches, chaque bouton de validation ou de retour maintenu doit être relâché avant de freiner ou de dépenser du turbo. Les autres commandes restent disponibles. [Le duel en navigateur](../web/scripts/qualify-duel.mjs) le vérifie avec deux manettes simulées et les boutons inversés pour J1.

Les essais sous Linux et les contrôles de format ne couvrent ni le rendu RealityKit sur appareil ni la prise en main avec une manette physique ou la Siri Remote.

### Les lapins des patins, les copeaux des rampes et le clavier du garage

Dans **Mon beau dérapage** et **Étoile polaire**, deux peluches se sont glissées dans les patins au bord de l’étang. Vanille salue les pilotes. Caramel dort, les pattes sur le revers. Leurs écharpes reprennent les couleurs des moufles et l’étoile du cuir. Les deux poses sont fixes. Le [modèle Blender](../scripts/studio3d/skates.py) simplifie les œillets, les lacets croisés, les supports des lames et la doublure sous les peluches pour garder les trois matériaux et rester à 17 994 triangles sur 18 000. Le jardin avec ses ombres pèse 3 720 530 octets sur le Web.

Le [contrôle du GLB](../web/scripts/check-model-uv.mjs) sonde le museau, les oreilles et les pattes de chaque peluche dans le repère de sa bottine. Il vérifie aussi la position des lames sur la neige et les limites de la berge. Les 23 vues de référence conservent leurs poses et leur nombre d’appels de rendu. Les deux vues où les patins sont dessinés gagnent chacune 1 298 triangles. Pour les gros plans, lancer `node scripts/studio3d/inspect.mjs patins terrier vanille caramel`.

- **Dodo Rodéo.** Une roue peut encore toucher la rampe quand la voiture a déjà rejoint le parquet. Le Web et Apple tiennent compte de la pente au lancer des copeaux. Ceux qui passent sous les bords restent en dessous. Le [test Web](../web/scripts/test-contact.mjs) compare la base des copeaux aux deux rampes du circuit décodé à 60 et 120 Hz. Le [contrôle Apple](../scripts/check-art-pass.swift) vérifie les deux sens de projection et le passage sous le tablier.
- **Commandes du garage Web.** Pendant la modification d’un raccourci, Rond/B ou Échap annule la saisie en gardant le dialogue ouvert. Tab et Maj+Tab changent de bouton. Une touche Maj seule reste assignable au relâchement. Le [parcours du garage](../web/scripts/qualify-collection.mjs) vérifie aussi le contour de la touche sélectionnée en paysage sur petit écran.

Les contrôles logiciels sous Linux ne mesurent ni la cadence ni le rendu RealityKit sur appareil. Les commandes physiques et la Siri Remote restent à essayer sur matériel.

### Des pneus sculptés pour les huit bolides

Les pneus de route reçoivent deux rangées de chevrons. Les crampons du buggy de Gigi sont plus larges. Sur la Bricabrac de Malia et Pampy, deux rangées de briques décalées reprennent les plots du capot. Sur chaque flanc extérieur, les lettres TM reprennent la couleur du pilote et laissent le moyeu dégagé. Le profil de roulement garde le même sens sur les roues gauches et droites. Les pivots, la physique et les diamètres de roulement sont inchangés.

Le [générateur Swift](../Sources/TurboMiette/WheelArt.swift) et son [équivalent Web](../web/src/wheel-art.js) réemploient les quatre matériaux des inserts. Les jantes passent de 48 à 44 segments. Sur les 32 roues, le total Web passe de 78 728 à 78 392 triangles. Le [contrôle croisé](../web/scripts/test-wheel-art.mjs) compare les sommets, les normales et les indices, puis vérifie le dégagement des 3 176 triangles peints et la position des sculptures par rapport au caoutchouc. Sur le Web, si un seul des quatre pneus d’origine ne correspond plus au modèle attendu, le jeu conserve tout le montage d’origine.

```sh
node web/scripts/test-wheel-art.mjs --swift
node scripts/studio3d/inspect.mjs gigi-tread rita-tread malia-tread malia-rim lola-rim
```

- **Décors Web.** Le [calcul de visibilité](../web/src/track-culling.js) sépare plus finement les portions d’un décor qui partagent un matériau. Un même plan de la caméra peut exclure plusieurs portions voisines. Sur les 2 160 vues des neuf parcours du [test](../web/scripts/test-track-culling.mjs), les décors des modèles avant simplification passent de 129 389 971 à 127 901 373 triangles soumis au total. Les 23 vues de référence du jeu conservent leurs poses et leurs appels de rendu. Dix-huit vues soumettent moins de triangles et cinq restent identiques.
- **Garage Web.** Sur deux rangées de quatre portraits, Haut et Bas conservent la colonne au clavier et à la manette. Seule la validation change de pilote. Les [essais en petit écran](../web/scripts/qualify-collection.mjs) couvrent aussi la sortie de la grille et le retour au choix confirmé. En [vue 3D](../web/scripts/qualify-showroom.mjs), les flèches horizontales du clavier font toujours tourner la miniature.

Les essais logiciels sous Linux ne mesurent pas la cadence sur appareil. Vérifier sur Apple le rendu des pneus en rotation, notamment sur tvOS, puis essayer le garage Web avec une manette physique.

### Les maisons des coccinelles et les empreintes des bolides

Dans **Miettes en sous-bois** et **Le grand détour**, une lettre dépasse de la porte de chaque pomme de pin. Les coccinelles gardent leurs antennes et leurs six pattes au sommet. Les [portes et fenêtres](../scripts/studio3d/pinecone_home.py) suivent la courbure du bois. Le cœur et les marguerites rappellent la lettre de l’escargot et le panier. Les [89 écailles](../scripts/studio3d/pinecone.py) partagent leur contour avec leur pointe pour économiser des faces cachées.

Le modèle garde deux matériaux et compte 5 769 triangles sur 5 810. Les deux exports successifs donnent les mêmes fichiers GLB et USDZ à l’octet près. Les [sondes sur le GLB](../web/scripts/check-model-uv.mjs) vérifient la première surface visible devant la lettre, la poignée, le cœur, les carreaux et les six fleurs. Les ajouts restent dans le rayon de 75 mm. La forêt avec ses nouvelles ombres pèse 3 996 869 octets sur le Web. Les 23 vues de référence conservent leurs poses et leurs appels de rendu. Seules trois vues de forêt augmentent de 115 ou 230 triangles selon le nombre de pommes de pin visibles.

```sh
node scripts/studio3d/inspect.mjs maisonnette logis heurtoir lucarne gardienne
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
```

- **Neige, sable et terre.** Les [empreintes Web](../web/src/tire-prints.js) et [Apple](../Sources/TurboMiette/RacingVFX.swift) reprennent les briques décalées de Malia et Pampy, les crampons larges de Gigi et les chevrons des six autres bolides. En duel, deux dessins différents se partagent la texture existante. Les deux joueurs gardent chacun leur dessin, même quand les premières traces s’effacent. Le [test Web](../web/scripts/test-contact.mjs) et les [contrôles Apple](../scripts/check-art-pass.swift) vérifient notamment le sens des chevrons. Les limites restent de 48 empreintes au total et de 24 en profil léger Web.
- **Choix des circuits Web.** Sur une tablette ou une fenêtre presque carrée, les six cartes tiennent sur deux rangées avec leur nom. Le [parcours du garage](../web/scripts/qualify-collection.mjs) vérifie la place du bouton de départ, les cibles de 44 px et la navigation verticale au clavier et à la manette simulée.

Les mesures locales sous Linux ne couvrent ni RealityKit sur appareil, ni la fluidité et les commandes sur Apple TV.

### Les albums de Dodo Rodéo, les particules et le Grand Prix

**Dans la chambre**, les pages des six livres étaient cachées dans les couvertures. Les [reliures](../scripts/studio3d/storybooks.py) en épousent les angles, avec des cahiers ivoire, des filets dorés et une, deux ou trois étoiles sur le dos de chaque volume. Le ruban rose du train porte un cœur et celui de l’arc-en-ciel une étoile. Les boîtes Web utilisent deux axes perpendiculaires. [BedroomArt](../Sources/TurboMiette/BedroomArt.swift) et Blender reprennent leur inclinaison et la longueur des deux axes pour éviter que la couverture traverse les feuillets du haut et du bas.

Le [contrôle de la chambre](../web/scripts/test-room-details.mjs) compare les surfaces des livres du circuit et des reliures dans les deux GLB décodés. Il vérifie aussi les douze étoiles et les deux rubans. Le [contrôle natif](../scripts/check-art-pass.swift) mesure les six repères dans RealityKit. Les parties cachées des nuages et les petits reliefs de la locomotive ont été simplifiés. Le modèle des détails de la chambre compte 23 075 triangles sur 23 290 et un seul lot. La chambre pèse 2 957 021 octets sur le Web, éclairage compris.

Sur les 23 vues WebGL 2 de référence, les poses et les nombres d’appels de rendu correspondent à la révision `4d7af42`. Seule la vue pilote de Dodo Rodéo change à l’image, avec 240 triangles de plus. Les vues de détail se reproduisent après compilation du moteur Web.

```sh
node scripts/studio3d/inspect.mjs livres reliures contesDuSoir pages locomotiveLivre
node web/scripts/test-room-details.mjs
```

**Flocons et étincelles Web.** Les [géométries indexées](../web/src/particle-geometry.js) réutilisent les sommets communs sans normale ni UV inutiles. Les tableaux statiques du lot de neige passent de 2 640 à 408 octets et ceux de chaque lot d’étincelles de 768 à 120 octets, hors matrices d’instances. Les 24 comparaisons locales des effets isolés en WebGL 2 et WebGPU logiciels sont identiques pixel par pixel sur chaque moteur. La cadence sur appareil reste à mesurer.

**Grand Prix Web.** Après le choix du chapitre, le bouton de départ pouvait recevoir le focus hors écran. À 360 × 800, il commençait à 959 px. Le [garage](../web/src/grand-prix.js) attend la traduction des objectifs puis montre le bouton avec son contour. Chaque chapitre annonce son numéro, son circuit, son titre et ses étoiles. Les 192 sélections locales ont réussi sur huit formats, dans les deux langues, sous Chromium et WebKit Linux, au clavier et à la manette simulée. Les commandes physiques et les appareils Apple, dont tvOS, restent à vérifier.

### Un petit déjeuner souriant, la neige et les résultats en paysage

**Tartines en cavale.** Le [papier du beurre](../scripts/studio3d/creamery.py) se replie autour du bloc existant. Un chalet et deux sommets enneigés se lisent du dessus. Les pâquerettes sur les côtés et le cœur sur la pastille dorée se découvrent au ras de la table. À côté de la cuillère, les [deux sucres](../scripts/studio3d/teatime.py) ont des joues roses et un sourire en chocolat. Celui au cœur turquoise fait un clin d’œil. Les faces enfouies dans le sucre, les bords du pot et le couvercle ont été retirés en conservant les filets dorés.

Deux exports Blender indépendants donnent les mêmes fichiers GLB et USDZ, validés avec glTF Validator et OpenUSD. Le [contrôle du modèle livré](../web/scripts/test-room-details.mjs) sonde le toit, le soleil, le cachet, les six fleurs et les deux visages sur les triangles décodés. Le décor de table utilise 23 879 triangles sur 23 890, en trois lots. Après recalcul de la lumière, la cuisine pèse 4 136 340 octets sur les 4 Mio du budget Web.

Sur 23 vues fixes en WebGL 2 logiciel comparées à `57ee908`, les poses et le nombre d’appels de rendu sont identiques. Seules les images de la cuisine changent, avec 179 triangles supplémentaires en vue aérienne et 723 en vue pilote.

```sh
node scripts/studio3d/inspect.mjs alpage chaletBeurre paquerettes pliage sourires malice clinOeil
node web/scripts/test-room-details.mjs
node web/scripts/bake-light.mjs --check
```

**Neige Web.** Dans le jardin et sur la spéciale d’hiver, [chaque flocon](../web/src/scenery-motion.js) transmet son centre et son rayon, soit 16 octets au lieu des 64 d’une matrice. Les feuilles conservent leurs rotations. Le [test des deux parcours](../web/scripts/test-track-culling.mjs) mesure 1 272 288 octets pour 79 518 positions visibles sur 2 880 images. En local, les 144 paires de captures de neige isolée sont identiques sous Chromium WebGL 2 et WebGPU et sous WebKit Linux WebGL 2. Sur 43 mises à jour par configuration, les transferts de positions passent de 220 160 à 55 040 octets, hors allocation initiale. La cadence sur appareil reste à mesurer.

**Podium Web.** Après une manche de la Coupe de la maison à 560 × 320, seule la première ligne du classement tenait en entier. La manette passait de la rediffusion aux boutons sans atteindre les points. Le podium solo reprend la disposition du duel en paysage. Le [test de fin de course](../web/scripts/qualify-resilience.mjs) vérifie les quatre lignes, le classement général au clavier et le défilement à la manette simulée avec un texte à 200 %. Cinq formats ont été essayés localement sous Chromium en français et WebKit Linux en anglais. Le matériel Apple, dont tvOS, et les commandes physiques restent à vérifier.

### Une tortue dans le sable, des empreintes allégées et une aide lisible à la manette

**Pelle Position et Seau express.** La [tortue du râteau](../scripts/studio3d/sandbox.py) regarde vers le seau. Depuis le bolide on distingue son sourire et ses joues roses. Du dessus, six écailles dorées entourent un petit cœur rouge. La tête du râteau garde son poisson et ses six dents. Le veinage suit les facettes du manche et les surfaces cachées sous le poisson et au pied des dents ont été retirées. Les nageoires tiennent dans la largeur du jouet. Aucun changement de collision, de porte ou de trajectoire.

Deux exports Blender indépendants ont produit les mêmes GLB et USDZ, validés avec glTF Validator et OpenUSD. Le [contrôle du modèle décodé](../web/scripts/check-model-uv.mjs) vérifie le relief du cœur, des yeux et du sourire, les quatre nageoires et le vide entre elles. Le lot du bac à sable passe de 23 582 à 23 562 triangles pour deux appels de rendu. Avec la lumière recalculée, le square pèse 3 358 781 octets sur les 4 Mio autorisés. Sur les 23 vues fixes en WebGL 2 logiciel comparées à `e9aaf7a`, le nombre d’appels reste identique. Seules la vue pilote de Pelle Position et les vues carte et pilote de Seau express changent à l’image.

```sh
node scripts/studio3d/inspect.mjs tortue nage carapace duManche
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
```

**Empreintes Web.** Sur les six tracés extérieurs, les [pneus](../web/src/tire-prints.js) partagent un quadrilatère. Chaque empreinte garde ses quatre coins précis. Le motif et l’opacité peuvent changer sans déplacer les sommets. Le [test de contact](../web/scripts/test-contact.mjs) couvre notamment une empreinte isolée, le changement de pilote sur un même emplacement et les écritures différées. Les tableaux de géométrie passent de 5 184 à 1 820 octets, hors texture inchangée. Les limites restent de 48 empreintes en qualité normale et 24 en léger.

Trois scènes locales à 640 × 400 avec anticrénelage 4× ont été comparées à `e9aaf7a` sous Chromium WebGL 2 et WebGPU et sous WebKit Linux WebGL 2. Les 228 paires d’images par moteur sont identiques, y compris en perspective oblique. Par moteur, les écritures partielles mesurées passent de 72 400 à 35 972 octets sur l’ensemble des trois scènes. La cadence réelle reste à mesurer sur appareil.

**Aide Web.** À 560 × 320, Bas depuis la personnalisation des commandes sautait les conseils de caméra, de tactile et de duel. La [navigation](../web/src/pad-menu.js) permet de lire le tableau et les six conseils par portions qui se recouvrent. Haut depuis « Leçon de Lola » ramène à la fin des conseils. Le [test du garage](../web/scripts/qualify-collection.mjs) vérifie les deux sens, la visibilité du cadre et le passage au clavier avec un texte agrandi. Essais locaux sous Chromium en français et WebKit Linux en anglais, avec manette simulée. Le matériel Apple, dont tvOS, et les commandes physiques restent à vérifier.

### Une mésange au pique-nique, des particules allégées et dix chronos lisibles

**Miettes en sous-bois et Le grand détour.** Une [mésange bleue](../scripts/studio3d/blue_tit.py) s’est posée sur le bord du panier, à l’opposé de l’écureuil. Elle tient une cerise par la tige. Les cinq entailles de la baguette s’effilent dans la croûte. Les anneaux de la gourde suivent ses 28 facettes. La suppression de surfaces cachées laisse de la place à l’oiseau dans les trois appels de rendu du panier. Ni la boîte de collision ni les portes ne changent.

Deux exports Blender ont produit les mêmes GLB et USDZ, contrôlés avec glTF Validator et OpenUSD. Le [test du modèle décodé](../web/scripts/check-model-uv.mjs) sonde le bec, le fruit, la feuille, les yeux, les ailes et les pattes. Le panier passe de 23 158 à 23 564 triangles sur 23 656 autorisés. La forêt occupe 4 001 453 octets avec son éclairage recalculé, sous la limite de 4 Mio. Sur les 23 vues WebGL 2 logiciel comparées à `5cf6c27`, les appels de rendu sont inchangés. Seules la vue pilote de la forêt et les trois vues de la spéciale changent à l’image.

```sh
node scripts/studio3d/inspect.mjs mesange cueillette plumage panierRetour sousAnse auPiedDuPanier croute
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
```

**Effets Web.** Pour les [projections des pneus](../web/src/race-effects.js) et les [feuilles](../web/src/scenery-motion.js), le processeur graphique reconstitue la dernière ligne constante des matrices. Chaque transformation occupe 48 octets au lieu de 64. Les [tests de contact](../web/scripts/test-contact.mjs) et de [décor](../web/scripts/check-scenery-motion.mjs) vérifient les positions, les couleurs et les plages d’écriture.

Sur les neuf tracés, 28 secondes de simulation WASM à 10 et 60 Hz en qualité normale et légère ont donné 320 223 transformations et couleurs identiques à `5cf6c27` sans filtrage caméra. Sur les scènes locales de contrôle des effets, les 224 paires d’images par moteur sont identiques sous Chromium WebGL 2, Chromium WebGPU et WebKit Linux WebGL 2. Par moteur, les écritures partielles mesurées, couleurs comprises et hors allocation, passent de 244 820 à 189 588 octets. La cadence sur appareil reste à mesurer.

**Classement Web.** À 560 × 320, le Top 10 laissait les quatre derniers chronos et le retour hors champ. Les rangs se lisent de gauche à droite sur cinq lignes. En grands caractères, une colonne défile au clavier et à la manette. Après une course, le focus suit le bouton remplacé par le classement, sans attendre la réponse du serveur. Le [test du garage](../web/scripts/qualify-collection.mjs) vérifie notamment le dernier rang, la durée annoncée et le retour à la sélection. Vérifications locales sous Chromium en français et WebKit Linux en anglais avec des classements simulés. Le matériel Apple, dont tvOS, les lecteurs d’écran et les manettes physiques restent à vérifier.

### Les habitants du sapin, les ombres des pneus et le guidage en pause

**Mon beau dérapage et Étoile polaire.** Parmi les 24 boules du [sapin](../scripts/studio3d/fir.py), trois reprennent le rouge-gorge de la cheminée, le manchot et le renard des cadeaux. Leurs joues et leurs plastrons tiennent dans les bandes existantes de [l’atlas](../scripts/studio3d/winter_paint.py). Les becs, les yeux et le museau sont en relief. Au ras de la neige, une [porte à étoile](../scripts/studio3d/fir_village.py) s’arrondit dans le tronc. De l’autre côté, un petit chat regarde la piste derrière la vitre. Le pied reste dans son rayon de 115 mm. Le bec du rouge-gorge reste dans les 380 mm de la couronne. Les portes de course et la physique sont inchangées.

Deux exports Blender identiques ont passé glTF Validator et les vérifications OpenUSD. Le [test des maillages décodés](../web/scripts/check-model-uv.mjs) contrôle les trois portraits, leur orientation, les yeux, le chat et la menuiserie. Le sapin passe de 23 460 à 23 672 triangles sur 23 706 autorisés, pour quatre appels de rendu. Le jardin occupe 3 725 593 octets sur 4 Mio, éclairage recalculé compris. Sur les 23 poses fixes sous WebGL 2 logiciel comparées à `116965e`, les changements d’image concernent la vue pilote du jardin et les trois vues de la spéciale. Aucun appel supplémentaire. En conservant le sapin et l’éclairage précédents, les 23 images sont identiques.

```sh
node scripts/studio3d/inspect.mjs bouleRouge bouleAzur bouleOr rouge portillon croisillon
node web/scripts/check-model-uv.mjs
node web/scripts/bake-light.mjs --check
```

**Contacts et dérapages Web.** Le [masque commun des ombres](../web/src/tire-contact.js) conserve ses 4 096 échantillons avec un canal au lieu de quatre. Le calcul porte sur un quart du masque. Le jeu recopie les trois autres quarts par symétrie avant l’envoi pour préserver le filtrage sur WebKit. La texture passe de 16 384 à 4 096 octets. Les huit [étincelles](../web/src/drift-effect.js) d’un pilote transmettent 384 octets de transformations au lieu de 512. Le [test du contact](../web/scripts/test-contact.mjs) vérifie chaque échantillon et la suspension des mises à jour pendant la pause.

Sur les neuf tracés, 30 secondes de simulation WASM à 10 et 60 Hz en qualité normale et légère ont permis de comparer 37 800 états d’ombre et 82 080 transformations et couleurs d’étincelles avec `116965e`. Le test déclenche un bonus de dérapage par seconde. Les 240 paires d’images par moteur sont identiques sous Chromium WebGL 2, Chromium WebGPU et WebKit Linux WebGL 2. Pour 181 écritures d’étincelles par moteur, le volume mesuré hors allocation passe de 92 672 à 69 504 octets. La cadence sur appareil reste à mesurer.

**Pause Web.** À 560 × 320, remonter depuis « Son et confort » sautait le guidage et sélectionnait le retour au garage. La [manette](../web/src/pad-menu.js) permet désormais de retrouver le chrono, les rangs et les portes des deux pilotes. Le cadre de sélection entoure le réglage entier. En portrait étroit et grands caractères, les curseurs passent sous les libellés. Le [test du duel](../web/scripts/qualify-duel.mjs) couvre le retour au guidage, son défilement et le passage au clavier. Contrôles locaux avec manettes simulées et 32 configurations solo sous Chromium en français et WebKit Linux en anglais. Matériel Apple, tvOS et manettes physiques à vérifier.

### Des ailes dans la chambre et des repères en contraste élevé

**Dodo Rodéo.** Sur le tapis et sur le lit, les [deux licornes](../scripts/studio3d/plush.py) portent un cœur rose bordé de crème à la base de chaque aile. Les trois plumes reprennent les mèches menthe, turquoise et violette de la crinière. Elles se soulèvent au-dessus de l’étoile et des points de couture. La tête garde sa pose propre à chaque jouet.

Le maillage de la crinière et des petits boutons a été allégé pour conserver 11 892 triangles, quatre appels de rendu et les huit motifs de tissu. Les deux exports Blender reproduisent les mêmes GLB et USDZ, vérifiés avec glTF Validator et OpenUSD. Le [contrôle du GLB décodé](../web/scripts/check-model-uv.mjs) sonde le relief des deux ailes, les cœurs, les étoiles, les limites du jouet et le pivot. Le budget de la chambre atteint 2 959 711 octets, dont 98 236 pour l’éclairage recalculé. Les 23 poses de référence sous WebGL 2 logiciel restent identiques à `ad88659`. Les plans rapprochés suivants montrent les peluches à l’écart de ces vues de départ.

```sh
STUDIO_WIDTH=1280 node scripts/studio3d/inspect.mjs reveAile coeurDeFeutre surLaCouette auGalop lesDeuxAiles
```

**Chargement Web.** Au sein de chaque décor, les [textures statiques](../web/src/studio-models.js) de même source, transformation et échantillonnage peuvent partager une seule copie. Les textures d’émission des guirlandes restent indépendantes. Les tests couvrent les [variantes incompatibles](../web/scripts/test-track-loading.mjs) et les [six décors](../web/scripts/test-bake-paint.mjs) dans les deux profils de qualité.

À modèles identiques, les neuf chargements cumulés en profil léger passent de 438 à 337 envois d’images par moteur sous Chromium logiciel, en WebGL 2 et WebGPU. Le volume RGBA de base estimé passe de 372 725 916 à 286 849 180 octets hors niveaux de détail. Les 54 paires de vues à 0, 6 et 12 secondes et les six paires en profil complet WebGL 2 au garage et dans le jardin sont identiques pixel par pixel. La mémoire réellement occupée et la cadence sur appareil restent à mesurer.

**Contraste élevé.** Les couleurs forcées faisaient disparaître les feux de départ, la charge et le seuil du turbo. Les couleurs système dessinent désormais les feux pleins ou creux, les deux jauges, les flèches, les pictogrammes et les damiers. Le [test des commandes](../web/scripts/qualify-input.mjs) reproduit le défaut sur la version précédente et contrôle les thèmes clair et sombre sous Chromium. Disposition vérifiée en mode normal sur quatre formats tactiles sous Chromium et WebKit Linux. Essais Apple et tvOS sur appareil à faire.

### Pampy dans la boîte à outils et deux gouttes de peinture

Dans **Boucan au garage**, les étiquettes plates dépassaient des pots de peinture. La [plaque émaillée](../scripts/studio3d/garage_details.py) recouvre chaque coin de papier et rejoint le métal sur les côtés. La goutte bleue fait un clin d’œil, la mandarine sourit. Dans la caisse rose, deux rubans à damier entourent le portrait de Pampy. Des embases relient la poignée au couvercle. Les quatre douilles ont un collet et le petit tournevis un embout et un manche antidérapant.

Le [test du modèle livré](../web/scripts/test-room-details.mjs) échouait sur l’ancien pot orange. Il vérifie maintenant le retour des deux plaques, le relief des gouttes, les reflets dans les yeux de Pampy, les rubans et les deux attaches de la poignée. Le maillage des rondelles et des lacets a été allégé. Deux exports Blender 4.3.2 ont produit des GLB et USDZ identiques entre les deux passes, validés avec glTF Validator et OpenUSD. Le lot passe de 23 620 à 23 551 triangles, avec trois appels de rendu et 44 teintes. Sur les 3 853 736 octets du garage, le GLB représente 165 812 octets et l’éclairage recalculé 90 022 octets. Sur les 23 vues fixes en WebGL 2 logiciel, seule la vue pilote du garage change par rapport à `cf3bfb2`. Avec les deux anciens fichiers, elle redevient identique. Le nombre d’appels de rendu reste stable sur les 23 vues. Dans le garage, la vue aérienne affiche 112 triangles de plus et la vue pilote 228 de moins. Aucun changement aux collisions, aux portes ou à la conduite.

```sh
STUDIO_WIDTH=1280 node scripts/studio3d/inspect.mjs duoPeinture goutteOrange goutteBleue profilPot couvercleRose boiteGarage poigneeCaisse depuisEtabli talon languette
```

**Atelier Web.** En paysage à 560 × 320, les trois carrosseries s’affichent à côté de l’équipage. La manette et le clavier peuvent atteindre les conditions de déblocage, y compris avec du texte agrandi. Les cartes verrouillées restent inactives. Le nom accessible du bouton de l’Atelier inclut la carrosserie choisie quand son nom est affiché. Le [scénario de collection](../web/scripts/qualify-collection.mjs) vérifie le focus, le maintien de la sélection et le retour au garage. Parcours ciblé testé sous Chromium et WebKit Linux, avec manette simulée.

**Rendu Web léger.** Dans les courses à plusieurs bolides sans ombres dynamiques, le [rendu](../web/src/scene.js) peut suspendre les transformations des pièces d’un bolide entièrement hors champ. Les appuis au sol et l’historique du mouvement continuent. Le [rayon de chaque modèle](../web/src/vehicle-motion.js) tient compte du braquage, de la suspension et des réactions du pilote et de Pampy. Les pièces animées non prises en charge et les bolides à moins de trois unités de la caméra conservent leur traitement habituel. Cette marge évite un écart de six pixels observé sur le square pendant les essais. Les [tests de mouvement](../web/scripts/test-vehicle-motion.mjs) couvrent les huit modèles et le retour dans le champ.

Sur les neuf épreuves à décor constant, 72 comparaisons de vues aériennes et pilote sous Chromium logiciel en WebGL 2 et WebGPU donnent les mêmes pixels. Sur 4 059 états de simulation en démonstration avec alternance de caméras, les appels à `updateMatrixWorld` dans les groupes de bolides passent de 674 001 à 564 028 (−16,3 %). Cette mesure porte uniquement sur ces opérations.

**Lancement iOS.** Le [test des caméras sur iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/49706604570/job/153116666777) a dépassé le délai de lancement dans la cuisine, avant la première vérification de caméra. L’argument `--track` présente directement le circuit demandé, sans transition depuis l’accueil. Le test vérifie la sélection avant le départ. Le diagnostic du simulateur relève les indices des menus effectivement actifs et conserve les critères d’échec. Le lancement normal et la navigation tvOS restent inchangés. La cause exacte du blocage et la correction restent à vérifier sur simulateur. Rendu Apple, fluidité et commandes sur appareil à contrôler.

### Le château du roi crabe et le choix des circuits sur téléphone

Dans **Pelle Position** et **Seau express**, le [château de sable](../scripts/studio3d/sandbox.py) porte les couleurs du square. Une étoile, une perle dans son coquillage et la baleine du seau occupent les trois remparts. Les tours ont huit fenêtres, miel de face et bleu lagon sur les côtés. Un petit cœur turquoise orne la clé de voûte. Le damier suit les plis des deux faces du fanion.

Le [contrôle du GLB décodé](../web/scripts/check-model-uv.mjs) vérifie les reliefs, les carreaux de chaque fenêtre, l’ouverture de la porte et les deux faces du fanion. Deux exports Blender 4.3.2 ont produit des GLB et USDZ reproductibles, validés avec glTF Validator et OpenUSD. La suppression de faces cachées ramène le lot de 23 562 à 23 535 triangles, avec deux appels de rendu et 29 teintes. Le GLB pèse 193 428 octets et l’éclairage recalculé 209 707, sur les 3 362 133 octets du square. Le tracé, les portes et la physique restent inchangés.

**Vues de contrôle.** Depuis le changement de caméra dans `a6d1cc9`, le [script de capture](../scripts/studio3d/inspect.mjs) ne trouvait plus le dernier appel de rendu. Il accepte maintenant les deux écritures et masque l’anneau du pilote en même temps que son bolide. La suite Web vérifie que le script peut toujours placer la caméra.

```sh
STUDIO_WIDTH=1280 node scripts/studio3d/inspect.mjs faceDuRoi baieDuNord tourCoquille vigie souffleMarin portePerle feuxDeMer fanionSable flancDuRoi
```

Sur les 23 vues fixes en WebGL 2 logiciel à 960 × 620, seuls les pixels de la vue pilote du square et des trois vues de Seau express changent par rapport à `a6d1cc9`. Avec le GLB et l’éclairage précédents, les 23 vues redeviennent identiques. Le nombre d’appels de rendu reste stable. La vue pilote du square affiche 85 triangles de moins et chaque vue de la spéciale 27 de moins.

**Ombres de contact Web.** Pour les neuf épreuves, le [masque au sol](../web/src/course-art.js) utilise un seul canal et réplique par symétrie 528 valeurs pour ses 4 096 texels. Les données passent de 16 384 à 4 096 octets par texture. Le [test](../web/scripts/test-gate-art.mjs) compare chaque valeur et vérifie que les scènes possèdent des textures distinctes. À décor constant, les 45 comparaisons par moteur ont donné des pixels identiques sous Chromium en WebGL 2 et WebGPU et sous WebKit Linux.

**Sélection Web.** Le raccourci des spéciales empiétait sur la carte à 540 × 320. Sur téléphone, le [sélecteur](../web/src/studio.css) réserve de la place au raccourci et affiche les noms sous les six vignettes. Les écrans à une colonne de 560 px de haut ou moins gardent les images seules pour laisser le départ accessible. Le [scénario de collection](../web/scripts/qualify-collection.mjs) vérifie la lisibilité des noms et le dégagement de la carte. Parcours ciblé en français et en anglais sous Chromium et WebKit Linux. Le rendu et les commandes sur appareils Apple, dont l’Apple TV, restent à valider.

### Une coccinelle dans le nœud du panier

Dans **Miettes en sous-bois** et **Le grand détour**, une [broche en forme de coccinelle](../scripts/studio3d/picnic.py) serre les deux pans du ruban. Le liseré rouge suit leur découpe en V. Trois pâquerettes reprennent le motif de la gourde sur la poignée en cuir vert. De l’autre côté du panier, un cœur rouge se cache dans la boucle au-dessus des oreilles du renard.

Le [test du maillage décodé](../web/scripts/check-model-uv.mjs) échouait sur l’ancien nœud. Il vérifie notamment que le ruban laisse le tour en laiton visible, que les deux pans ont chacun deux pointes et que la poignée conserve sa limite de hauteur. Les montants perdent leurs extrémités cachées et les brins s’arrêtent dans les deux bagues. Deux exports Blender 4.3.2 ont produit des GLB et USDZ identiques entre les deux passes, validés par glTF Validator et OpenUSD. Le panier passe de 23 564 à 23 547 triangles pour trois appels de rendu. La forêt occupe 4 005 240 octets, dont 219 140 pour le panier et 581 437 pour l’éclairage. Les collisions, les portes et la conduite restent inchangées.

```sh
STUDIO_WIDTH=1280 node scripts/studio3d/inspect.mjs gourmand rubansGourmands eclatDuNoeud anseFleurie anseBois attachePanier broderie surLePanier
```

Sur les 23 vues fixes à 960 × 620 en WebGL 2 logiciel, la vue pilote de la forêt et la carte du Grand détour changent par rapport à `0bd5338`. Elles affichent 17 triangles de moins chacune. Les 21 autres vues conservent les mêmes pixels. Avec les deux anciens fichiers de la forêt, les 23 vues redeviennent identiques. Le nombre d’appels de rendu reste stable partout.

**Particules Web.** Les [transformations](../web/src/particle-geometry.js) des projections des roues, des étincelles de dérapage et des feuilles s’écrivent directement dans les douze valeurs attendues par le GPU. Le [test de contact](../web/scripts/test-contact.mjs) compare chaque colonne avec la matrice de référence et contrôle les emplacements voisins. Sur neuf épreuves, 427 066 transformations identiques sur 37 800 images simulées à 10 et 60 Hz. Les 256 paires de vues par moteur donnent les mêmes pixels sous Chromium en WebGL 2 et WebGPU et sous WebKit Linux en WebGL 2.

Sur 31 répétitions alternées de 32 400 mises à jour à 60 Hz, la durée médiane du calcul des effets passe de 127,8 à 119,4 ms sous Chromium et de 164 à 144 ms sous WebKit Linux. Cette mesure locale exclut le rendu GPU. La fluidité, les commandes et le rendu sur appareils Apple, dont tvOS, restent à vérifier.

**Duel Web sur téléphone.** En portrait, la case du duel indique pourquoi le départ est bloqué et renvoie au message pour les lecteurs d’écran. En paysage, le badge 3D dégage la voiture du second pilote. À 560 × 320, une fois le bloc de réglages atteint, les deux sélecteurs clavier ou tactile et le départ tiennent dans la hauteur de l’écran. Les consignes plus longues des manettes restent accessibles par défilement. Le [test de rotation](../web/scripts/qualify-collection.mjs) couvre l’avertissement, le rétablissement du départ, la place de la voiture et la taille des commandes. Vérifications ciblées en français et en anglais sous Chromium et WebKit Linux.

### Deux bonshommes de neige sur les moufles

Sur la berge de **Mon beau dérapage** et d’**Étoile polaire**, les [moufles](../scripts/studio3d/skates.py) reprennent les expressions des lapins des patins. Le bonhomme au bonnet turquoise ouvre les yeux. Son voisin en bleu dort. Les nez en carotte pointent l’un vers l’autre et les écharpes rayées suivent la laine vers les pouces. Les quatre étoiles des bottines sourient des deux côtés de la paire.

Les faces enfouies dans le cuir et le tricot laissent de la place aux reliefs. L’ensemble passe de 17 994 à 17 928 triangles sur 18 000, toujours en trois appels de rendu. Deux exports Blender 4.3.2 ont donné des fichiers GLB et USDZ identiques entre les passes, contrôlés par glTF Validator et OpenUSD. Le circuit Web pèse 3 726 229 octets, dont 146 692 pour les patins. L’éclairage recalculé est identique. Les [rayons de contrôle](../web/scripts/check-model-uv.mjs) mesurent les visages, les pompons et le sens des écharpes sur le GLB décodé. L’ancien modèle échoue dès la première étoile.

```sh
STUDIO_WIDTH=1280 node scripts/studio3d/inspect.mjs patins flocons bonnetNeige tricot etoileDuPatin paire
```

**Projections des roues et du turbo sur le Web.** La [boucle de mise à jour](../web/src/race-effects.js) conserve les indices actifs dans l’ordre de dessin. Sur 37 800 pas simulés à 10 et 60 Hz sur neuf parcours, elle visite 207 392 emplacements au lieu de 1 339 460. Le [test de contact](../web/scripts/test-contact.mjs) couvre la saturation, le passage de 60 à 20 emplacements, le retour à 60 et la reprise après masquage. Les 256 paires d’images d’effets par moteur concordent au pixel près sous Chromium en WebGL 2 et WebGPU et sous WebKit Linux en WebGL 2. Ces mesures locales ne donnent pas la fréquence d’affichage sur appareil.

**Succès du profil Web.** Les flèches de la manette faisaient sauter la liste ouverte. Le [parcours des menus](../web/src/pad-menu.js) permet de la lire dans les deux sens, puis d’atteindre les réglages. Au clavier, Tab donne accès à la liste. Les huit récompenses précisent leur état aux lecteurs d’écran et passent sur une colonne en grand texte. Le [scénario de collection](../web/scripts/qualify-collection.mjs) couvre la navigation et les libellés à 200 %. Vérifications ciblées en français et en anglais sous Chromium et WebKit Linux avec manette simulée. À contrôler sur appareils Apple, notamment sur grand écran avec une manette physique.

### Les huit volants des miniatures

Les [volants vus de l’extérieur](../scripts/studio3d/steering.py) reprennent les couleurs et les emblèmes de la [vue pilote](../Sources/TurboMiette/CockpitGeometry.swift). La patte de Pampy accompagne Malia. Gigi tient un écrou, Lola une étoile, Papi un téléphone, Baron une couronne, Bob des bulles, Prune deux chevrons et Rita un éclair. Les bandes colorées suivent les poignées sous les pouces. Le rebord du tableau de bord de Papi est aminci pour dégager le téléphone. Les mains, sièges et pivots gardent leur place.

Les huit équipages passent de 120 386 à 120 132 triangles au total, avec un maximum de 17 970 sur 18 000 pour Malia et Pampy. La taille totale augmente de 6 708 octets sur le Web et de 31 157 sur Apple. Sur 23 vues de référence, le nombre d’appels de rendu reste stable. Avec les anciens équipages, les 23 images sont identiques au pixel près. Deux exports Blender par modèle ont donné des fichiers identiques pour chaque format, validés par glTF Validator et OpenUSD. Le [test des volants](../web/scripts/test-race-camera.mjs) vérifie les poignées et mesure le relief des motifs et leurs creux dans les GLB aux mêmes points que dans les habitacles. Les mêmes sondes ont aussi été passées localement sur les maillages USDZ décodés avec OpenUSD.

```sh
STUDIO_WIDTH=800 node scripts/studio3d/inspect.mjs malia-volant gigi-volant lola-volant papi-volant baron-volant bob-volant prune-volant rita-volant
```

**Visibilité des décors Web.** La [recherche](../web/src/track-culling.js) commence par retester la dernière portion visible de chaque maillage fixe. Si elle est sortie du champ, la recherche reprend depuis le début. Le [test de visibilité](../web/scripts/test-track-culling.mjs) couvre ce changement de caméra. Sur 2 160 vues des neuf épreuves, les lectures des boîtes englobantes passent de 595 962 à 415 204, soit 30,3 % de moins. En comptant aussi le découpage des plages de triangles, elles passent de 1 025 400 à 844 642. Les 83 520 décisions et plages comparées concordent, ombres comprises. Ces mesures locales ne préjugent pas de la fréquence d’affichage sur appareil.

**Réglages audio Web.** À 320 × 480 avec le texte à 200 %, le curseur recouvrait « Musique » sur 54 pixels. Dans le profil et en pause, les [réglages](../web/src/race-settings.css) passent le curseur sous le libellé et le pourcentage dès que la place manque. Le curseur dispose alors de 232 pixels au lieu de 65 dans ce cas. Le cadre bleu et la valeur sur fond jaune suivent la navigation. Le [test du profil](../web/scripts/qualify-collection.mjs) vérifie les dimensions et le défilement. Essais locaux en français et en anglais sous Chromium et WebKit Linux avec une manette simulée. Le rendu et la navigation sur appareils Apple, dont tvOS, restent à vérifier.

### Les poussins de Tartines en cavale

Le [poussin en meringue](../scripts/studio3d/meringue.py) du croissant a les yeux ouverts et un nœud framboise. Sur l’autre assiette, celui au nœud myrtille dort contre la tartine. Leurs pointes penchent en sens inverse. Le corps suit les cannelures d’une douille à pâtisserie et la base épouse la courbe de la porcelaine. Les deux becs, les ailes, les pieds et les yeux en chocolat sont modelés en relief.

Les [miettes et les grains de la fraise](../scripts/studio3d/bakery.py) utilisent des surfaces ouvertes côté support. Les deux ensembles conservent leurs deux appels de rendu chacun et restent sous 9 000 triangles, avec 8 920 pour le croissant et 8 278 pour la tartine. Deux exports indépendants par assiette donnent les mêmes fichiers GLB et USDZ. glTF Validator et OpenUSD les valident. Les [rayons de contrôle](../web/scripts/check-model-uv.mjs) mesurent notamment le sens des pointes, les boucles des nœuds et les paupières sur les GLB décodés. Les mêmes sondes ont été vérifiées localement sur les USDZ.

Après recalcul de la lumière, la cuisine pèse 4 142 316 octets sur les 4 Mio du budget Web. Sur les 23 vues fixes, seules les deux vues de la cuisine changent, sans appel de rendu supplémentaire. Les obstacles, les portes et les surfaces de conduite conservent leurs coordonnées.

```sh
STUDIO_WIDTH=950 node scripts/studio3d/inspect.mjs croissant meringueCitron tartine meringueVanille
```

**Empreintes et projections Web.** Un seul parcours des [empreintes](../web/src/tire-prints.js) suffit pour les faire vieillir et préparer leur affichage. Sur 37 800 pas simulés à 10 et 60 Hz sur neuf épreuves, les lectures passent de 1 343 306 à 675 383 pour les mêmes 672 442 empreintes affichées. Dans une seconde série en solo, les [projections](../web/src/race-effects.js) réutilisent 18 objets pour décrire 14 912 mises à jour des couleurs. Les [tests de contact](../web/scripts/test-contact.mjs) couvrent en particulier les mises à jour en attente. Les 288 paires d’images par moteur concordent au pixel près sous Chromium en WebGL 2 et WebGPU et sous WebKit Linux en WebGL 2. La cadence sur appareil reste à mesurer.

**Le garage sur petit écran.** Les jauges de vitesse et de tenue, auparavant masquées, tiennent côte à côte sous le nom du bolide. Le choix du mode conserve son texte entier sous WebKit. Le [test du garage](../web/scripts/qualify-collection.mjs) vérifie les valeurs à trois chiffres de Prune et de Papi, la place de l’illustration et l’accès au départ. En championnat, contrôle local des huit pilotes dans treize formats, en français et en anglais, sous Chromium et WebKit Linux. Les essais sur appareils Apple, dont tvOS, restent distincts.

### Le train des cœurs et les ballerines de Dodo Rodéo

Deux cœurs roses sortent de la [cheminée du petit train](../scripts/studio3d/nursery.py). La pointe de chacun entre dans le nuage de coton. On les voit depuis la chambre et depuis le lit. Les oreilles du lapin restent le point le plus haut du jouet. Sur les [quatre ballerines](../scripts/studio3d/bedroom_details.py), deux boucles de ruban entourent un fermoir en cœur. Le liseré reprend le vert menthe ou le lilas de la robe. Les souliers dorés gardent leurs appuis sur le parquet.

Les [sondes du maillage décodé](../web/scripts/check-model-uv.mjs) vérifient le nuage, les deux silhouettes, les boucles et les semelles. Deux exports Blender indépendants ont produit des GLB et USDZ identiques pour chaque ensemble. glTF Validator et OpenUSD ont validé les fichiers. Les mêmes sondes ont été rejouées localement sur les deux USDZ. Le train compte 23 926 triangles sur 24 000. Les détails de la pièce en comptent 23 275 sur 23 290 après simplification des petites sections des manches, des mains, du col et des chaussettes. La lumière recalculée est identique. La chambre atteint 2 967 239 octets sur 4 Mio côté Web. Parmi 23 poses fixes sous WebGL 2 logiciel comparées à `f714865`, seule la vue pilote de la chambre change et les appels de rendu sont inchangés.

```sh
STUDIO_WIDTH=950 node scripts/studio3d/inspect.mjs express vapeur panache chaussonsMenthe chaussonsLilas
```

**Les flocons et les feuilles.** Le [filtrage Web](../web/src/scenery-motion.js) commence par le dernier plan de caméra qui a écarté chaque particule. En vue aérienne, lorsque les deux plans latéraux sont perpendiculaires à l’axe X, le jeu écarte également les particules qui resteront à l’extérieur même au maximum de leur balancement. Les [tests](../web/scripts/test-track-culling.mjs) couvrent les changements d’angle, le roulis et les changements de caméra en pause.

Sur 19 200 pas simulés avec Baron en forêt et au jardin, y compris Le grand détour et Étoile polaire, les calculs de distance aux plans passent de 3 760 078 à 2 186 097. Les 223 970 poses envoyées conservent les mêmes valeurs et le même ordre. L’essai local alterne les deux caméras tous les 120 pas à 60 Hz dans les deux profils de qualité, en portrait et en paysage. La cadence sur appareil reste à mesurer.

**Consulter les neuf cartes.** Dans le [garage Web](../web/src/studio.css), la carte entière tient sous son titre même lorsque le texte prend deux lignes. Après un zoom tactile ou assisté, [la carte reçoit le focus](../web/src/ui.js) pour que la première direction à la manette ou au clavier la déplace. Le [scénario de collection](../web/scripts/qualify-collection.mjs) reproduit une activation qui laissait le focus sur la fermeture. Contrôle local du cadrage sur les neuf tracés en sept formats, en français et en anglais, avec titres ordinaires et doublés, sous Chromium et WebKit Linux. Les vérifications sur Safari, manette physique et Apple TV restent distinctes.

## Boucan au garage · le chat du transistor

Sur l’[établi](../scripts/studio3d/garage.py), un chaton roux serre la poignée du transistor entre ses pattes. Son casque reprend le vert de la lampe et l’éclair du haut-parleur. Un décalage de 32 mm vers l’antenne laisse voir le museau sous l’abat-jour. Le personnage est solidaire du poste. Le plan mural, les portes et les surfaces de course gardent leurs coordonnées.

L’atelier passe de 23 837 à 23 763 triangles sur 24 000. Les ressorts gardent onze tours et les plaques encastrées perdent leur dos invisible. La lumière du garage a été recalculée. Le circuit Web pèse 3 855 686 octets sur 4 Mio. Les 23 cadrages fixes comparés à `2f5ee14` en WebGL 2 logiciel gardent la même image et le même nombre d’appels de rendu. Les vues suivantes permettent d’inspecter le changement sur l’établi.

```sh
STUDIO_WIDTH=1152 node scripts/studio3d/inspect.mjs ondes chatRadio casque garage
```

Deux exports Blender indépendants donnent des fichiers identiques pour chaque format. glTF Validator et OpenUSD ont validé les deux modèles. Les [sondes géométriques](../web/scripts/check-model-uv.mjs) échouent sur l’ancien transistor. Elles vérifient la position du museau, des pattes, des yeux, des oreilles et des écouteurs, ainsi que le jour sous l’arceau. Elles ont aussi été rejouées localement sur les triangles du USDZ.

**Chargement des huit équipages.** Pendant la [préparation des peintures Web](../web/src/studio-models.js), les pièces qui partagent un même index ne le parcourent qu’une fois pour compter les sommets. La numérotation de chaque pièce permet de réutiliser la table de correspondance sans la remettre à zéro. Le [test d’assemblage](../web/scripts/test-bake-paint.mjs) combine des pièces en miroir et une pièce sans index. Sur les huit équipages Studio en course légère, les lectures d’indices passent de 1 644 750 à 1 446 426. Les tampons des 48 assemblages comparés localement restent identiques octet par octet. La cadence sur appareil reste à mesurer.

**Pause Web et texte agrandi.** Les trois actions suivent la taille du texte et passent sur plusieurs lignes au besoin. Les réglages et le guidage défilent séparément des boutons. Le [test de commandes](../web/scripts/qualify-input.mjs) vérifie les zones tactiles et le texte à 200 % à 320 × 480 et 500 × 320. Contrôle local sur quatorze formats en français et en anglais, à 100 et 200 %, sous Chromium et WebKit Linux. Safari et les appareils Apple restent à vérifier.

### Les voiliers de Pelle Position et de Seau express

Sur chaque face du [seau bleu](../scripts/studio3d/sandbox.py), la coque à trois hublots et les voiles suivent la courbure et la pente de la paroi. Le cœur rouge de la grand-voile se retrouve en blanc sur le fanion du bateau en papier. Les [motifs imprimés](../scripts/studio3d/season_paint.py) laissent le mât dégagé. Les trois obstacles conservent leurs dimensions et leurs appuis.

Les [sondes de relief](../web/scripts/check-model-uv.mjs) échouent sur les anciens hublots. Elles vérifient les deux coques, le jour de chaque côté du mât, les deux lobes du cœur et les plis du fanion. Deux exports Blender indépendants ont produit des fichiers identiques pour chaque format, validés par glTF Validator et OpenUSD. Les mêmes sondes passent aussi localement sur le USDZ.

Les faces cachées sous le seau et sa bordure, les nervures de la poignée et les bases des grains de sable ont été simplifiées. L’ensemble passe de 23 535 à 23 525 triangles sur 23 562 et garde ses deux matériaux. Avec le nouvel éclairage, le circuit pèse 3 364 303 octets sur 4 Mio côté Web. Comparées à `1075034` sous WebGL 2 logiciel, les 23 vues fixes conservent leurs appels de rendu. Seules les trois images de Seau express changent. Chacune affiche dix triangles de moins. La vue pilote de Pelle Position en affiche 58 de plus, sans différence visible sur la capture.

```sh
STUDIO_WIDTH=1080 node scripts/studio3d/inspect.mjs petitPort grandVoile tribord autreBord bateauPapier origami flamme
```

**Empreintes dans le sable, la terre et la neige.** Le [rendu Web](../web/src/tire-prints.js) calcule les quatre coins de chaque empreinte au contact. Il garde la précision du tampon graphique pour leurs positions et la double précision pour leur durée et leur fondu. Le [test](../web/scripts/test-contact.mjs) couvre l’expiration d’une trace quand l’autre roue en crée une, ainsi que les 765 valeurs autour des seuils d’opacité.

Sur 25 200 pas de simulation WebAssembly avec Lola, graine 42, en duel sur les trois pistes extérieures et en solo sur leurs spéciales, les 665 915 empreintes comparées sont identiques octet par octet. Les calculs de géométrie passent de 254 205 à 25 866. Chaque essai couvre 30 secondes à 10 et 60 Hz dans les deux profils de qualité. La cadence sur appareil reste à mesurer.

**Classement Web.** Le [Top 10 du garage](../web/src/studio.css) suit le grossissement du texte. À 320 × 480 avec le texte à 200 %, le rang reste à côté du chrono et la ligne suivante réserve toute la largeur au pseudo et au pilote. Le premier résultat tient sous la date. Après rotation, fermer le classement ramène le [bouton du Top 10](../web/src/ui.js) dans le champ de vision. Le [parcours de collection](../web/scripts/qualify-collection.mjs) vérifie la lecture jusqu’au dixième chrono avec une manette simulée. Contrôles locaux sur 15 formats en français et en anglais, à 100 et 200 %, sous Chromium et WebKit Linux. Les essais sur appareil et manette physique restent distincts.

### Un papillon à la table de l’écureuil

Sur **Miettes en sous-bois** et **Le grand détour**, un [papillon](../scripts/studio3d/picnic.py) se pose sur la marguerite du bouchon, en face de la mésange. Les ailes supérieures se replient au-dessus des ailes à ocelles turquoise. Les nervures dorées et les points crème restent visibles de l’autre côté du panier.

Sous la nappe, neuf rangs d’osier rejoignent directement la doublure sur leur face intérieure. Le bord supérieur garde son arrondi complet. Cette économie de 1 008 triangles permet d’en ajouter 1 014 au papillon. Le panier passe de 23 547 à 23 553 triangles sur 23 564, avec les mêmes trois groupes de matériaux. Le parcours Web avec son éclairage recalculé occupe 4 008 177 octets sur 4 Mio.

Les [sondes](../web/scripts/check-model-uv.mjs) vérifient la tête, les antennes, le relief des deux faces et la superposition des ailes. Elles échouent sur l’ancien panier et passent sur le GLB et, en contrôle local, sur le USDZ. Deux exports Blender indépendants donnent des fichiers identiques par format, validés par glTF Validator et OpenUSD. Sur 23 vues WebGL 2 logicielles comparées à `122f3b6`, les appels de rendu restent identiques. Seules la vue pilote de la forêt et deux vues du Grand détour changent à l’image.

```sh
STUDIO_WIDTH=1120 node scripts/studio3d/inspect.mjs monarque envolDuPanier reversAiles nomade recolte gourmand
```

**Roues des huit équipages.** Le [montage](../web/src/wheel-art.js) retire les supports de quantification vides et anonymes. Quand les quatre moyeux sont entièrement regroupés, le [rendu Web](../web/src/vehicle-motion.js) écrit directement les matrices sans recalculer les angles d’Euler. Le [test](../web/scripts/test-bake-paint.mjs) couvre aussi le retour dans le champ de la caméra et une quatrième roue indépendante.

Sur 1 800 images simulées par configuration, les 1 180 800 matrices comparées à `122f3b6` sont identiques à l’octet, avec et sans les modèles Studio, dans les deux qualités. Sous Node 24, sur 31 répétitions alternées de 28 800 mises à jour du mouvement des huit bolides Studio, le temps médian passe de 50,49 à 36,97 ms en qualité complète et de 23,06 à 14,72 ms en légère. Cette mesure exclut le rendu GPU. La cadence sur appareil reste à vérifier.

**Podium Web.** À 200 % de texte, les chronos, les écarts et les points du championnat suivent le grossissement des noms. Quand la place manque, le temps passe sous le pilote. Le [test du duel](../web/scripts/qualify-duel.mjs) vérifie les quatre temps, leur taille et leurs limites après l’arrivée. Vérifier aussi le défilement sur appareil avec une manette physique.

### Le faon du chalet et le choix des coupes

Sur **Mon beau dérapage** et **Étoile polaire**, un [faon miniature](../scripts/studio3d/winter_cottage.py) pose ses sabots dans la neige de la palissade. Un grelot doré ferme son écharpe turquoise. Les yeux, le museau et les bois sont sculptés. Les [sondes du chalet](../web/scripts/check-scenery-motion.mjs) vérifient le relief et l’appui des deux sabots sur le poteau.

Le chalet passe de 23 331 à 23 882 triangles sur 23 893, avec les mêmes quatre matériaux fixes et deux animés. Deux exports Blender donnent des GLB et des USDZ identiques par format, contrôlés avec glTF Validator et OpenUSD. Le jardin Web avec ses ombres recalculées occupe 3 730 629 octets. Sur 23 vues WebGL 2 logicielles comparées à `c5421a5`, seuls le cockpit du jardin et la vue aérienne de la spéciale changent à l’image. Aucun appel de rendu supplémentaire.

```sh
STUDIO_WIDTH=1120 node scripts/studio3d/inspect.mjs faon boisDuFaon facade belvedere
```

**Neige Web.** Le [calcul de visibilité](../web/src/scenery-motion.js) écarte les trajectoires entièrement hors champ, en tenant compte du vent et de toute la hauteur de chute. Sur 54 000 images simulées, les 1 061 556 positions visibles sont identiques à l’octet près. Les tests de plans passent de 10 584 900 à 8 140 278. Ces mesures sous Node ne donnent pas la cadence sur appareil.

**Garage Web.** Le [choix du mode](../web/src/mode-menu.js) regroupe les huit épreuves derrière six entrées. Seule l’entrée **Coupes** ouvre les trois itinéraires illustrés. L’ordre des images vient du catalogue de course. Le [test de navigation](../web/scripts/qualify-mode-menu.mjs) vérifie les neuf images, le retour sans perdre le duel, le clavier, le tactile et une manette simulée. Le [chargement différé](../web/scripts/qualify-garage-loading.mjs) couvre aussi l’arrivée des illustrations pendant le choix. La [galerie des équipages](../web/scripts/qualify-showroom.mjs) agrandit le nom du bolide et les notes avec le texte et sépare les commandes de rotation sur les petits écrans. Vérifier sur téléphone et à la manette physique.

### Du pot de miel à l’assiette

**Tartines en cavale.** Le médaillon du pot de miel a inspiré une [abeille en relief](../scripts/studio3d/sweet_bee.py) qui sert de poignée. Une seconde abeille, en pâte d’amande, replie ses ailes près de la tartine. Son envergure mesure 29,5 mm contre 118 mm sur le pot. Les [40 sondes des deux GLB](../web/scripts/check-sugar-bee.mjs) contrôlent entre autres les bandes, les yeux, les deux paires d’ailes et les antennes. Les deux exports Blender donnent des fichiers identiques par format. OpenUSD confirme les 556 triangles de chaque abeille dans les USDZ.

Le vaisselier atteint 23 993 triangles sur 24 000 et l’assiette 8 834 sur 9 000. Les deux modèles et les ombres ajoutent 6 460 octets au circuit Web, qui totalise 4 148 776 octets. Sur 23 vues WebGL 2 logicielles comparées à `f5290ff`, seule la vue pilote de la cuisine change, sans appel de rendu en plus.

```sh
STUDIO_WIDTH=960 node scripts/studio3d/inspect.mjs cuisineVaisselle cuisineRuche abeilleMiel tartine abeilleSucre
```

**Garage Web.** Dans le [choix du mode et des coupes](../web/src/mode-menu.js), Haut et Bas rejoignent le bouton d’en-tête en bout de colonne. La flèche inverse revient dans la même colonne. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) couvre ces trajets au clavier et à la manette simulée. À 320 pixels de large avec le texte à 200 %, le retour « Modes de jeu » tient sur deux lignes et le titre « Choisis ta coupe » garde ses mots entiers. Vérifié sous Chromium et WebKit Linux.

**Dérapages Web.** Les [huit étincelles](../web/src/drift-effect.js) partagent quatre rotations. Le [test des effets](../web/scripts/test-contact.mjs) reconstruit les deux côtés séparément et compare chaque valeur envoyée au GPU. Sur les six circuits en solo et en duel et les trois spéciales, de 4 à 144 Hz, les 493 920 poses visibles et leurs couleurs restent identiques à l’octet près à celles de `f5290ff`. Ce contrôle local ne mesure pas la fluidité sur appareil.

### Malia et Pampy dans les nuages

**Dodo Rodéo.** Les [deux nacelles de l’armoire](../scripts/studio3d/balloon_riders.py) accueillent Malia avec ses lunettes couleur miel et Pampy avec son foulard menthe. Leurs mains et leurs pattes reposent sur les rebords dorés. Chaque cœur reprend la couleur de son passager. Les volets de la maison partagent leur contour avec le cadre. Sur le coussin, seule la partie visible du fil est modélisée.

Le modèle passe de 23 275 à 23 257 triangles en un seul appel de rendu. Le circuit Web occupe 2 971 291 octets, soit 4 052 de plus. Deux exports Blender ont produit les mêmes GLB et USDZ à l’octet près. Les [sondes du GLB](../web/scripts/test-room-details.mjs) vérifient le relief des deux passagers et la position des seize attaches de rideaux. Sur l’USDZ, 44 sondes locales ont vérifié les couleurs et les profondeurs des nacelles. Sur 23 vues WebGL 2 logicielles comparées à `1a559bf`, seule la vue pilote de la chambre change. Aucun appel de rendu supplémentaire.

```sh
STUDIO_WIDTH=1024 node scripts/studio3d/inspect.mjs escapade duoAuCiel nacelleRose nacelleBleue volDeNuit maison nuage
```

**Carte du garage Web.** Le bouton **Choisir** de la [carte agrandie](../web/src/ui.js) confirme le circuit affiché ou la spéciale affichée. Les flèches permettent de parcourir les cartes sans changer le départ. Fermer conserve la sélection. Les trois coupes restent en consultation. La [qualification du garage](../web/scripts/qualify-collection.mjs) couvre la manette simulée, le retour du focus, les sélections distinctes des spéciales et des circuits classiques et le texte à 200 %. Les liens directs ont aussi été vérifiés sous Chromium et WebKit Linux.

**Feuilles en forêt.** Le [calcul de visibilité](../web/src/scenery-motion.js) vérifie si le vent peut amener une feuille dans le champ avant de calculer ses oscillations. Un [test](../web/scripts/test-track-culling.mjs) compare les deux caméras au rendu complet. Sur 21 600 images simulées de la forêt et du Grand détour à 60 Hz, les tests fins de distance aux plans passent de 658 834 à 489 181. Les 78 114 poses visibles sont identiques à l’octet près. Ces mesures sous Node ne donnent pas la cadence sur appareil.

## Boucan au garage · la petite équipe du stand

À la hauteur du radiateur rayé, les [trois bidons de lustreur](../scripts/studio3d/workshop_walls.py) deviennent des jouets à remonter. Le bleu fait un clin d’œil, le rouge lève la main et le vert dort sous son casque à oreilles de chat. Leurs pictogrammes restent visibles. Chaque casque repose sur le couvercle d’origine.

La visserie biseautée, les petites équerres et les panneaux adossés au mur libèrent assez de triangles pour les casques et leurs moufles. `workshop-walls` passe de 23 776 à 22 998 triangles sur 24 000. Le modèle conserve ses trois maillages et le pivot de l’aiguille. Le [contrôle du GLB](../web/scripts/check-scenery-motion.mjs) vérifie notamment le relief de chaque reflet, les paupières, la clé à remonter, l’antenne et les deux oreilles. Dans la vue pilote de référence, le garage garde ses 79 appels de rendu. La vue aérienne reste identique.

```sh
STUDIO_WIDTH=1220 node scripts/studio3d/inspect.mjs equipeStand lustreurs collectionGarage virageGarage
```

**Choix à deux sur le Web.** Le nom du bolide de J2 figure au-dessus du sélecteur, à côté de « Pilote J2 ». La description vocale contient déjà ce nom. Le [test du garage](../web/scripts/qualify-collection.mjs) parcourt les huit équipages en français et en anglais, y compris sur un écran de 560 × 320 pixels en paysage.

**Projections des roues.** Pour les débris secs, [le rendu Web](../web/src/race-effects.js) mémorise le cap au lancement et écrit les trois axes directement dans le tampon des particules. Le [test de contact](../web/scripts/test-contact.mjs) compare chaque axe au calcul par quaternion de Three.js pendant que le bolide vire à cheval sur la nappe et la terre. Une comparaison locale sur les neuf parcours, deux niveaux de qualité et cinq cadences simulées a retrouvé les mêmes poses et couleurs sur 1 245 022 particules visibles. La cadence sur appareil reste à mesurer.

## Le biplan de Pampy au square

Entre les portes 2 et 3 de **Pelle Position**, regardez à droite en vue pilote. Sur le banc, à côté du cartable renard, une [figurine de Pampy](../scripts/studio3d/park_bench.py) tient le bord du cockpit. Ses oreilles retombent de chaque côté du museau. Un petit cœur rose ferme son foulard menthe. **Seau express** partage le même décor. Malia et Pampy gardent la Bricabrac en course.

Les branches, les petites fleurs et les tiges des [cerisiers](../scripts/studio3d/park_grove.py) libèrent de la place pour les 1 312 triangles de la figurine. `park-grove` passe de 23 204 à 23 163 triangles sur 23 298, avec trois maillages et les deux pivots de la mésange et du feuillage. Le [test du GLB](../web/scripts/check-model-uv.mjs) vérifie les reliefs du visage, le cœur et les pattes après compression. La vue pilote de référence garde ses 63 appels de rendu. La vue aérienne reste identique.

```sh
STUDIO_WIDTH=1100 node scripts/studio3d/inspect.mjs bancDuSquare biplan aviateur museau foulard cerises
```

**Lecture des cartes sur le Web.** En paysage à 480 × 320 avec le texte à 200 %, la carte de Tartines en cavale passe de 200 à 337 pixels de large sous Chromium. Le titre occupe toute la première ligne. Les commandes restent à droite, à la même place d’un circuit à l’autre. La [qualification du garage](../web/scripts/qualify-collection.mjs) vérifie les six cartes en français et en anglais, leur cadrage, la taille des boutons et la position de la flèche suivante.

**Neige en vue pilote.** Le [rendu Web](../web/src/scenery-motion.js) écarte les flocons dont toute la chute reste hors champ, en tenant compte du vent et de l’inclinaison de la caméra. Le [test de visibilité](../web/scripts/test-track-culling.mjs) couvre les deux bords en portrait. Sur 2 880 images simulées de Mon beau dérapage et Étoile polaire, le nombre de calculs détaillés passe de 333 432 à 145 510 en profil complet et de 170 696 à 76 255 en profil léger. Les poses visibles restent identiques à l’octet près. Ces mesures locales sous Node portent sur les calculs de neige, sans mesure de cadence sur appareil.

## Les trois carrosseries de chaque équipage

**Atelier Web.** Sélectionner un pilote puis ouvrir **Atelier** pour comparer les versions Série, Raid et Sprint, y compris avant leur déblocage. Le portrait indique le nom du bolide et garde les deux membres de l’équipage de la Bricabrac. Les phares de rallye et l’aileron sont aussi décrits aux lecteurs d’écran. Les conditions de déblocage, la sauvegarde et les performances des bolides restent identiques.

Le [générateur](../web/scripts/bake-kit-previews.mjs) emprunte la caméra, les modèles et les pièces du [présentoir 3D](../web/src/showroom.js). Il assemble une planche WebP de 720 × 180 par pilote, en trois vues de 240 × 180. Depuis `web/`, une fois le moteur WebAssembly construit, exécuter `node scripts/bake-kit-previews.mjs` après toute modification des carrosseries ou des équipages. Deux exports successifs sur le même Chromium Linux ont donné les mêmes octets.

Seul l’équipage choisi est téléchargé à l’ouverture, entre 18 286 et 19 908 octets pour les trois vues, avec un plafond de 32 Kio. L’atelier ne sollicite aucun rendu 3D en direct. Les aplats rayés restent disponibles en cas de fichier indisponible. Le [contrôle du garage](../web/scripts/qualify-collection.mjs) vérifie le chargement à la demande, le cadrage des 24 vignettes, le choix à la manette et le maintien des verrous.

**Collection Apple.** Le [parcours anglais de la PR 122](https://github.com/nclsppr/turbomiette/actions/runs/49879401819/job/153710624053) avait trouvé le bouton de lancement de la saison, puis dépassé le délai de lecture de son libellé avant le départ de la leçon. Le [test iOS](../Tests/TurboMietteUITests/TurboMietteUITests.swift) lit les huit intitulés dans un seul instantané de l’arbre d’accessibilité, en exigeant la présence et l’unicité de chaque bouton. Le geste de conduite et la vérification de l’étape suivante restent réels. Le [test de diagnostic](../scripts/test-ios-journey.py) refuse toujours ce dépassement de délai.

La [collection](../Sources/TurboMiette/SeasonCollection.swift) conserve les commandes et les 200 points du présentoir. Sur iOS et macOS, sa scène RealityKit se construit à la première apparition dans la zone visible, puis reste disponible pendant la visite. Sur tvOS, le chargement immédiat préserve la navigation par le focus. Le rôle de cette charge dans le délai du simulateur reste à confirmer avec Xcode.

## Le loir de la clairière

Dans **Miettes en sous-bois**, regardez à droite avant la porte 2 en vue pilote. Dans **Le grand détour**, regardez au-dessus des deux glands en passant la porte 1. Le [loir](../scripts/studio3d/dormouse.py) s’est endormi en serrant une étoile contre lui. Elle reprend le motif du livre de la chouette et le cœur de la lettre du hérisson.

Les chênes du second rang gardent leur écorce peinte. Leurs racines, les nervures en relief et une partie du feuillage à l’arrière ont laissé la place au loir. Le bosquet passe de 23 753 à 23 671 triangles sur 23 809, avec trois maillages et les deux mêmes pivots. Les [contrôles du modèle compressé](../web/scripts/check-scenery-motion.mjs) vérifient les appuis du menton et du ventre, le relief du museau, des pattes et du cœur ainsi que la courbure de la queue.

```sh
STUDIO_WIDTH=1100 node scripts/studio3d/inspect.mjs sieste loir reve panacheDuLoir depuisLaPiste bois
```

Sur le Web, les [feuilles](../web/src/scenery-motion.js) écrivent leurs trois axes directement dans le tampon de rendu. Le [test de visibilité](../web/scripts/test-track-culling.mjs) compare les 6 240 poses de 360 images à la rotation YZX de Three.js, y compris pendant les pauses et les changements de caméra. Sur les vues de référence, les deux parcours gardent le même nombre d’appels de rendu et les vues aériennes sont identiques. Ces mesures ne donnent pas la cadence sur appareil.

**Retour en duel.** Après une spéciale en solo, le menu Modes → Coupes rétablit le deuxième joueur au retour dans la même coupe, comme le raccourci Ma coupe. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie aussi le changement de pilote, le choix d’une autre coupe et la désactivation volontaire du duel.

## La chouette du virage glacé

Dans **Étoile polaire**, juste avant la porte 1, regardez à droite en vue pilote. Une [petite chouette](../scripts/studio3d/fir_village.py) guette les voitures depuis le nœud du sapin. Ses pattes reposent sur la neige et son écharpe porte la même étoile que la porte du tronc. Dans **Mon beau dérapage**, on voit d’abord une feuille rousse sous la glace en approchant du virage.

Le [sapin](../scripts/studio3d/fir.py) passe de 23 672 à 23 660 triangles avec quatre groupes de rendu. Les économies viennent des boucles du ruban, du bas de l’écorce, du fil et des attaches des boules. La position des lampes reste indépendante du découpage du fil. Les [sondes sur le GLB](../web/scripts/check-model-uv.mjs) contrôlent le bec, les reflets des yeux, l’écharpe, les ailes et le contact des pattes avec la neige.

Sur les deux parcours, la [glace](../scripts/studio3d/snow.mjs) de 36 × 25 cm reprend les bleus du bassin. Les bulles et les deux feuilles apparaissent sous les fissures sans modifier le relief de surface ni la zone de glisse. Les deux textures totalisent 50 374 octets contre 55 486 auparavant, avec les mêmes fichiers pour le Web et Apple. La vérification compare les fichiers des deux plateformes, la transparence du contour et la lisibilité des feuilles à 48 × 32 pixels.

```sh
node scripts/studio3d/snow.mjs --ice
node scripts/studio3d/snow.mjs --check
STUDIO_WIDTH=1080 node scripts/studio3d/inspect.mjs hulotteDesNeiges cachette hiverAuCreux glace verglas auRasDuGivre virageDuSapin sousLesBranches
```

**Fluidité et duel Web.** Les [jets de turbo](../web/src/race-effects.js) conservent leurs axes dès la sortie de la tuyère. Une matrice remplace le quaternion de chaque emplacement de la réserve. Le [test de contact](../web/scripts/test-contact.mjs) compare les matrices envoyées au rendu à 60 et 120 Hz. Les 23 vues de référence des neuf parcours gardent leurs nombres d’appels de rendu. La cadence sur appareil reste à mesurer.

Dans le garage, cocher « À deux sur cet écran » ramène le départ à l’écran dans la limite de l’espace disponible sous la case. Sur un écran très court, la case conserve le focus et la touche Tab permet d’atteindre le départ. Le [contrôle du menu](../web/scripts/qualify-collection.mjs) couvre les deux langues et l’aide agrandie. Sur matériel Apple, vérifier la lecture de la glace en mouvement et le liseré de neige au creux du tronc, notamment sur Apple TV.

## Les cadrans des huit bolides

En vue pilote, les cinq grandes pointes argentées découpent la course de l’aiguille en quatre. Les seize traits courts reprennent la couleur de l’équipage. À l’approche de la vitesse maximale, le filet extérieur se sépare en cinq barrettes de plus en plus épaisses. Un éclair indique la réserve de turbo même lorsque les six lampes sont éteintes.

Le [moule Swift commun](../Sources/TurboMiette/CockpitGeometry.swift) conserve les pivots et les dimensions des instruments. Les émaux plats et le logement unique des lampes économisent 474 triangles par tableau de bord. Les huit GLB Web passent ensemble de 316 000 à 297 572 octets. Sur les 23 vues de référence des six circuits et des trois spéciales, le nombre d’appels de rendu reste inchangé. Les neuf vues pilote gagnent chacune 474 triangles et les quatorze autres images restent identiques.

Le [contrôle Swift](../scripts/check-cockpit-geometry.swift) lit les grandes pointes, le losange, l’éclair et le fond des six logements depuis le siège sur les huit bolides puis à 27 angles de volant chez Lola. Le [test Web](../web/scripts/test-race-camera.mjs) vérifie aussi les traits courts, les interruptions de l’arc et les séparateurs dans les fichiers compressés. Sur appareil Apple, y compris Apple TV, vérifier le contraste des émaux clairs et de l’éclair en plein braquage, de jour et sous le sapin.

**Braquage et retour au garage sur le Web.** Le [mouvement des roues](../web/src/vehicle-motion.js) utilise directement les petites variations de cap. Le [test des moyeux](../web/scripts/test-bake-paint.mjs) compare les rotations à la formule circulaire, y compris au passage de ±π dans les deux sens. Après un [duel](../web/scripts/qualify-duel.mjs), le départ et son contour de focus reviennent à l’écran. Si l’écran a pivoté en portrait, la case de duel et le message de rotation réapparaissent ensemble et la case reçoit le focus.

## Dodo Rodéo · le sommeil de Pampy

Sur le lit, regardez vers la rampe en vue pilote. Un avion en papier marqué d’un cœur fait une boucle sous l’arc-en-ciel. À droite, trois empreintes remontent la porte jusqu’à Pampy endormi dans la lune. Son foulard reprend le vert menthe de la nacelle du ballon. Le [décor en relief](../scripts/studio3d/bedtime_sky.py) appartient au mur est, visible en vue pilote. Les rideaux et le mobile gardent leurs pivots.

Les [moulures de la porte](../scripts/studio3d/bedroom_walls.py) s’appuient sur le panneau bleu. Les appliques peu profondes gardent leur profil et leur face avant avec un anneau de moins au dos. Le GLB et l’USDZ passent chacun de 23 791 à 23 268 triangles en quatre maillages. Le GLB gagne 2 436 octets et l’USDZ 40 971 octets. Sur les 23 vues Web des neuf parcours, 22 images restent identiques. La vue pilote de la chambre dessine 459 triangles de moins, à nombre d’appels constant.

Les [sondes du modèle compressé](../web/scripts/test-room-details.mjs) vérifient les six bandes, les deux nuages, les plis de l’avion, le museau, le bonnet, les pattes et le dégagement de la poignée. Pour examiner le décor depuis le lit et de près, lancer `STUDIO_WIDTH=1080 node scripts/studio3d/inspect.mjs envolDuLit arcEnCiel porteDesReves nuitDePampy petitsPas`. Sur Apple TV et sur téléphone, vérifier en mouvement la séparation des couches de papier et la visibilité de la rampe.

**Roues et garage Web.** À l’assemblage, les [inserts de roue](../web/src/studio-models.js) dont la transformation locale préserve l’axe X utilisent 24 multiplications par matrice au lieu de 48. Une seule pièce inclinée conserve le produit complet pour le groupe. Le [test des matrices](../web/scripts/test-vehicle-motion.mjs) compare les trois montages à Three.js. La cadence sur appareil reste à mesurer.

La [galerie des équipages](../web/scripts/qualify-collection.mjs) rend le focus au deuxième siège quand le téléphone passe en portrait pendant le choix du pilote. La commande et son contour restent entièrement visibles à la fermeture, même si le départ à deux est temporairement indisponible.

**Roulis sur Apple, y compris tvOS.** Dans les virages, la [caisse suspendue](../Sources/TurboMiette/VehicleMotion.swift) penchait toujours du même côté car la mesure du dérapage est positive dans les deux sens. Elle reprend maintenant le calcul du Web à partir de la vitesse et du changement de cap signé. Le roulis est limité à 0,095 radian et s’annule en vol, en chute ou avec la réduction des animations. Les roues conservent leurs appuis. Le [contrôle RealityKit](../scripts/check-art-pass.swift) compare des virages opposés à 30, 60 et 120 Hz, la pause, le saut de la cuisine et le retour sur la table. Sur Mac, le lancer avec `bash scripts/check-art-pass.sh`.

## Tartines en cavale · le renard boulanger

Depuis la grille en vue pilote, le lapin de la tasse regarde vers le [renard boulanger](../scripts/studio3d/pastry_fox.py). Son enseigne en relief occupe la portion libre du mur est, entre le basilic et le vaisselier. Il tient un croissant aux extrémités recourbées. La toque blanche porte un cœur de confiture. Le liseré doré reprend les couleurs de la pendule.

Les [murs de la cuisine](../scripts/studio3d/kitchen_walls.py) gardent trois maillages, dont le torchon et le balancier avec leurs pivots. Les spirales de cannelle et les traits peints suivent la surface. Les moulures plaquées au mur perdent leur dos invisible. Le GLB et l’USDZ passent de 23 993 à 23 415 triangles. Le premier passe de 152 728 à 151 836 octets, le second de 729 966 à 739 451 octets. Sur les 23 vues Web des neuf parcours, la vue pilote de la cuisine dessine 574 triangles de moins à nombre d’appels constant. Les 22 autres captures sont identiques.

Les [sondes du modèle livré](../web/scripts/check-scenery-motion.mjs) contrôlent le bord roulé, les yeux, le museau, le cœur, les pattes et le feuilletage. Pour inspecter la scène, lancer `STUDIO_WIDTH=1024 node scripts/studio3d/inspect.mjs cuisineDepart boulangerie petitBoulanger toqueBlanche croissantChaud`. Sur Apple, vérifier la lecture du croissant à distance et le relief des joues dans le premier virage, y compris sur téléviseur.

**Appuis des bolides sur le Web.** Les [orientations](../web/src/vehicle-motion.js) du châssis et de son ombre sont mises à jour séparément quand elles sont visibles et changent. Le [test de contact](../web/scripts/test-contact.mjs) vérifie une variation de pente indépendante, le retour à l’écran et la reprise après une chute. Le gain de cadence sur appareil reste à mesurer.

**Choix du mode et de la coupe.** Le [menu](../web/src/mode-menu.js) ramène le choix actif dans la zone visible si la grille se réorganise. Le [test de rotation](../web/scripts/qualify-mode-menu.mjs) garde le focus sur « Tours libres » puis « Coupe des flocons » en passant de 844 × 390 à 390 × 844 avec le texte agrandi à 200 %.

## Étoile polaire · le manchot en luge

En vue pilote, le [manchot](../scripts/studio3d/penguin.py) salue les concurrents derrière la première porte. Les deux patins recourbés s’enfoncent dans la butte sud du jardin de Noël. Le bonnet reprend l’étoile des lanternes. Le décor reste fixe, hors du tracé et du bassin. Les pilotes, les portes et les collisions sont inchangés.

Les deux exports de [winter-edge](../scripts/studio3d/winter_edge.py) passent de 23 553 à 23 460 triangles, toujours en sept maillages. Les petites pièces de la guirlande et la neige lointaine ont moins de facettes. Le [conditionnement Web](../scripts/studio3d/package.py) regroupe les rives par bandes d’un mètre avant compression pour écarter les triangles hors champ. L’ombre du jardin a été recalculée. Les [sondes du GLB](../web/scripts/check-scenery-motion.mjs) vérifient le relief des yeux, du bec et de l’étoile ainsi que la position des patins par rapport à l’assise.

Sur les 23 vues Web locales comparées à la PR #128, 20 restent identiques. À nombre d’appels constant, la vue pilote du jardin dessine 124 triangles de moins. Sur Étoile polaire, la vue pilote en dessine 543 de moins et la carte 2 250 de moins.

```sh
STUDIO_WIDTH=960 node scripts/studio3d/inspect.mjs pistePolaire lanterneDuSud lugeRouge petitManchot patinsEnBois
```

**Neige et feuilles sur le Web.** Si toutes les trajectoires restent du côté visible d’un plan de profondeur, le [rendu](../web/src/scenery-motion.js) évite ce test pour chaque particule. Les [essais](../web/scripts/test-track-culling.mjs) couvrent les deux plans, une tranche étroite et les changements de caméra en pause. La cadence réelle reste à mesurer sur appareil.

**Garage à 200 % de texte.** Après rotation de 320 × 568 à 568 × 320, le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie que la dernière carte et son contour restent visibles au clavier et à la manette simulée. Le déplacement du focus conserve le départ confirmé. Sur iPhone et Apple TV, vérifier également la lecture du manchot derrière la porte et le contraste du bonnet dans la neige.

## Boucan au garage · du jour à la nuit

Depuis la grille en vue pilote, deux [plaques émaillées](../scripts/studio3d/flight_panels.py) surplombent le robot. L’avion survole les crêtes au soleil levant. Sur le second volet, la fusée monte vers un croissant de lune. Les vis, le moyeu de l’hélice et le hublot sont en relief. Les [sondes du GLB](../web/scripts/check-scenery-motion.mjs) vérifient les faces visibles, les épaisseurs et le dégagement du joint de la porte.

Le tuyau de l’enrouleur utilise six côtés sur sa section. Les deux exports de [workshop-walls](../scripts/studio3d/workshop_walls.py) passent de 22 998 à 22 943 triangles, avec trois maillages et le pivot du manomètre. Sur le Web, le [tri avant compression](../scripts/studio3d/package.py) rapproche les triangles d’un même mur. Sur les 23 vues comparées à la PR #131, 22 restent identiques. Au départ du garage, la vue pilote soumet 5 005 triangles de moins, avec les mêmes 79 appels de dessin.

```sh
STUDIO_WIDTH=960 node scripts/studio3d/inspect.mjs grilleEnvol cielDuGarage avionDuJour fuseeDuSoir reliefDuCiel
```

**Ombre des pneus.** Sur Apple, la taille repart de l’empreinte au sol à chaque image, comme sur le Web. Au sommet du saut, elle augmente de 38 % en longueur et en largeur. Le secours seul modifie l’opacité. Les [tests Swift](../Tests/TurboMietteCoreTests/TireSurfacesTests.swift) et les [tests Web](../web/scripts/test-contact.mjs) contrôlent le saut et la reprise. Le navigateur évite aussi les mises à jour de matrices des ombres cachées hors des rafraîchissements forcés. Vérifier le rendu sur appareil, notamment en vue pilote et sur Apple TV.

**Garage à sept modes.** Dans la grille à deux colonnes, la flèche bas depuis « Tours libres » mène à « Duel express ». La flèche haut revient dans la bonne colonne. Le raccourci des spéciales indique « Duel express » quand il ramène à ce mode. Le [test de navigation](../web/scripts/qualify-mode-menu.mjs) couvre le clavier, la manette simulée et le retour des spéciales.

## Pelle Position et Seau express · les moulins du square

En regardant le square depuis le bac, on retrouve le jour et la nuit des volets du garage. Au nord-ouest, un soleil sourit au milieu du moulin. Au sud-est, la lune dort sous trois étoiles. Chaque [médaillon](../scripts/studio3d/pinwheel_faces.py) est fixé à l’axe incliné. Les cinq pales tournent autour du visage. Un revers clair souligne le pli et une étoile découpe le papier sans surface superposée. Les [sondes du GLB](../web/scripts/check-scenery-motion.mjs) contrôlent le relief sur la partie fixe, le dégagement des plis et le retour au repos avec les animations réduites.

Le [pourtour du square](../scripts/studio3d/park_edge.py) garde les mêmes pivots et les cinq appels de dessin. Les petites buttes sous les massifs passent de douze à huit points de contour. Les plantes conservent leurs positions. Le GLB et l’USDZ passent de 23 494 à 23 422 triangles. La carte d’éclairage du square est recalculée.

Sur le Web, les faces fixes sont regroupées d’ouest en est avant compression. Par rapport à la PR #132, les vues de référence à 960 × 620 de Pelle Position soumettent 5 226 triangles de moins en vue aérienne et 2 732 de moins en vue pilote. Pour Seau express, le gain est de 2 280 et 3 253 triangles sur ces deux vues. Le nombre d’appels reste identique. Ces mesures portent sur les cadrages du test, la cadence sur appareil reste à vérifier.

```sh
STUDIO_WIDTH=1200 node scripts/studio3d/inspect.mjs moulinDuNord moulinDuSud ventDuSquare ventDuSeau ailesDePapier
```

**Contact des roues sur Apple.** Les feuilles, fibres et copeaux emportent le cap du bolide au moment de la projection. Leur taille varie avec l’effort du pneu comme sur le Web. Le [contrôle RealityKit](../scripts/check-art-pass.swift) compare l’orientation et la taille d’une feuille à 65 et 215 ms dans Le grand détour. Lancer `bash scripts/check-art-pass.sh` sur Mac et vérifier sur appareil les deux caméras et le mode de réduction des animations.

**Rotation de l’écran en duel Web.** Si le passage en portrait désactive le bouton de départ sélectionné, le focus rejoint le mode en Duel express ou la case du deuxième joueur en duel facultatif. Le message de taille est associé à cette commande. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie la rotation dans les deux sens à 200 % de texte, au clavier et à la manette simulée, sans déplacer le focus du réglage de J2.

## Miettes en sous-bois et Le grand détour · la ronde des fleurs

Huit bouquets bordent la clairière. Dans chaque bouquet, une grande [fleur à six pétales en cœur](../scripts/studio3d/meadow.py) se tourne vers la piste entre deux petites à cinq pétales. Les trois expressions brodées occupent la bande libre à droite de la palette, dans la même texture de 256 × 256 pour les deux plateformes. L’export vérifie l’espacement des corolles. Les tests lisent les yeux et le sourire dans la texture livrée et vérifient les 288 triangles imprimés après compression.

Le modèle de la lisière passe de 23 878 à 23 782 triangles, toujours en deux appels de dessin. Les petits buissons ont six côtés et les fougères gardent trois paires de feuilles au-dessus du talus. Les triangles fixes sont regroupés d’ouest en est avant compression pour écarter les pans de forêt hors champ. La carte d’ombres est recalculée. Le GLB et l’USDZ gagnent respectivement 12 428 et 38 007 octets.

Sur les 23 vues de référence WebGL 2 à 960 × 620, seules quatre images changent par rapport à la PR 133, toutes en forêt. À nombre d’appels identique, le moteur soumet 9 192 triangles de moins en vue aérienne et 362 de moins au volant dans Miettes en sous-bois. Dans Le grand détour, les gains sont de 978 sur la carte et de 2 308 au volant. Ces relevés logiciels ne mesurent pas la fluidité sur appareil.

```sh
STUDIO_WIDTH=1120 node scripts/studio3d/inspect.mjs boutonDor roseDesBois finDeBal pervenches rondeFleurie parterre
node web/scripts/check-assets.mjs
```

**Garage Web.** Pendant le téléchargement du moteur, le choix d’un mode solo retire immédiatement le second siège et Duel express réserve les deux sièges. Le classement attend le circuit sélectionné. La [suite du garage](../web/scripts/qualify-collection.mjs) retarde volontairement le chargement sur une page isolée et contrôle la Coupe en promenade jusqu’à l’ouverture du classement de Pelle Position.

**Vue pilote Apple.** [Les projections et les jets](../Sources/TurboMiette/RacingVFX.swift) du bolide masqué laissent la place aux effets des adversaires et aux récompenses. Une bascule aller-retour en pause retrouve les poses d’origine. Le [contrôle sur Mac](../scripts/check-art-pass.swift) couvre le double turbo dans Le grand détour, le passage à 20 particules et un atterrissage en cuisine. Le rendu RealityKit et le changement de vue sur appareils, dont Apple TV, restent à contrôler.

## À bord des trois coupés

À côté de Bob dans la **Bulle Express**, le baleineau de la chambre s’est endormi. Sur le tableau de bord de la **Panique RS**, Prune a plié un plan de raccourci en carton. Le **Baron Beurre** a installé un majordome en biscuit dans la **Motte GT**, avec couronne, nœud papillon et moustache en sucre. Ces [miniatures](../scripts/studio3d/cabin.py) se voient de l’extérieur, derrière le pare-brise. Le cadre et la casquette des instruments suivent la pente propre à chaque voiture. Les mains, le volant, la tête et son pivot restent en place. La caméra à la première personne conserve son propre habillage.

| Équipage | Triangles avant | Triangles après | GLB en octets | USDZ en octets |
| --- | ---: | ---: | ---: | ---: |
| Bob | 14 844 | 16 006 | 124 168 | 394 900 |
| Prune | 14 832 | 15 810 | 117 472 | 402 198 |
| Baron | 14 211 | 15 511 | 117 192 | 374 553 |

Deux exports Blender indépendants ont produit les mêmes six fichiers. Chaque équipage garde ses sept groupes de rendu et sa palette. Le [test des GLB décodés](../web/scripts/check-model-uv.mjs) vise la casquette des instruments et les trois silhouettes à travers le vitrage. Sur les 23 vues WebGL 2 à 960 × 620, les appels de dessin restent identiques à ceux de la PR 134. Trois vues soumettent 2 278 triangles supplémentaires chacune. Les maximums mesurés sont de 405 397 triangles et de 186 appels, sur des vues différentes. Ces mesures logicielles ne donnent pas la cadence sur appareil.

```sh
STUDIO_WIDTH=1024 node scripts/studio3d/inspect.mjs bulleExpress paniqueRS motteGT siesteDeBob raccourciDePrune majordomeDuBaron
node web/scripts/check-assets.mjs
```

**Garage Web à la manette.** Le menu répond dès son affichage, y compris sur « Réessayer » si le moteur n’a pas pu démarrer. Les profils et l’atelier attendent le catalogue. Le [test du garage](../web/scripts/qualify-garage-loading.mjs) simule la panne, la relance à la manette puis la sélection de la Coupe en promenade pendant le téléchargement.

**Traces de pneus sur Apple.** Dans Seau express, passer en vue pilote en pause masquait les empreintes et les effaçait au retour en vue aérienne. [Le changement de vue](../Sources/TurboMiette/RacingVFX.swift) masque désormais le maillage sans le vider tant que la course est en pause. La reprise au volant, la réduction des animations et le mode économe effacent les anciennes traces. La [vérification de scène](../scripts/check-art-pass.swift) couvre le retour en pause et le passage en économie. Le rendu RealityKit et les commandes physiques restent à vérifier sur appareil, y compris sur Apple TV.

## Les huit équipages en gros plan

Dans le garage, ouvrir le portrait du pilote, puis **Voir en 3D** et **Gros plan**. Sur un petit écran, la loupe garde son nom accessible. Malia et Pampy partagent le cadre. La caméra suit le siège excentré de Papi pendant la rotation de la camionnette. Les vitres, les montants et le toit restent en place, y compris quand ils cachent le pilote de dos.

La [caméra Web](../web/src/showroom.js) et le [plateau Apple](../Sources/TurboMiette/RaceWorld.swift) passent de 80 à 34 cm de champ vertical en 4:3 et visent chaque siège depuis 15° à droite du capot. Le côté annoncé tient compte de cet angle. Changer de pilote conserve le cadrage et l’angle du plateau. Le bouton de recentrage ramène le plateau à 0° et garde le zoom. Revenir à l’illustration termine la visite. Sur Apple, la loupe arrête aussi le tour automatique.

**Un regard vers la caméra sur le Web.** En gros plan, faire pivoter la voiture à la main ou par pas de 45°. Le pilote tourne légèrement la tête vers le visiteur et Pampy penche la sienne du côté opposé au casque de Malia. En passant derrière le siège, les têtes reviennent progressivement dans l’axe. Le cadrage voiture et les options de réduction des animations du jeu ou du système rétablissent la pose du modèle. Le garage ne dessine aucune image supplémentaire au repos.

Le [test des maillages](../web/scripts/test-showroom.mjs) vérifie la marge des têtes et de Pampy sur un tour complet. Sur le Web, la bascule réutilise la scène et la résolution existantes. Le [contrôle mémoire](../web/scripts/qualify-showroom-memory.mjs) compte les images rendues et les ressources après fermeture. Pour tester les deux joueurs et la manette simulée, lancer les commandes suivantes avec l’adresse du jeu compilé dans `URL`.

```sh
node web/scripts/test-showroom.mjs
node web/scripts/qualify-showroom-memory.mjs
node web/scripts/qualify-showroom.mjs "$URL" /tmp/galerie --all
node web/scripts/qualify-showroom.mjs "$URL" /tmp/galerie-wk --all --webkit
```

Dans la collection tvOS, la carte 4:3 centrée de 560 × 420 pt laisse 212 pt entre les deux rangées de commandes au repos. Dans l’ancienne bande de 200 pt de haut, deux boutons de 80 pt et les marges de 24 pt se chevauchaient de 8 pt. La carte occupe 235 200 pt², contre 274 400 pt² pour la bande à pleine largeur.

Les [tests Swift](../Tests/TurboMietteCoreTests/ShowcaseRotationTests.swift) couvrent l’arrêt du tour, les proportions des cartes et les annonces. Le rendu RealityKit, le focus de la Siri Remote et les commandes physiques restent à contrôler sur appareil.

## Huit fanions dans le garage

Dans la galerie 3D et l’atelier de peinture, chaque équipage retrouve sa couleur et son fanion, même en changeant de carrosserie ou de peinture. La patte de Pampy se découpe dans un cœur, le baleineau de Bob souffle un jet et Papi garde sa moustache. Rita a son piment, Gigi son engrenage, Prune son avion en papier, le Baron sa couronne et Lola son étoile. Le damier courbe passe derrière les voitures. Le sol et l’ombre du plateau restent au même niveau pour les huit équipages.

Le [dessin commun](../Sources/TurboMiette/GarageBackdrop.json) contient les huit palettes et les tracés dans un cadre de 512 × 384. Les [pochoirs](../web/scripts/bake-garage-backdrop.mjs) utilisent le remplissage pair-impair pour les découpes. Sur le [Web](../web/src/showroom.js), les treize couches sont peintes à l’ouverture dans la texture de fond existante de 384 × 288 pixels. Elles ne demandent aucun téléchargement à la sélection ni redessin pendant la rotation. Sur [Apple](../Sources/TurboMiette/GarageBackdrop.swift), SwiftUI conserve les tracés préparés et le fond bleu prend le relais si la fiche manque. Les commandes, les matériaux des voitures et la lumière sur les pilotes restent indépendants du fanion.

Le [plateau Web](../web/src/garage-plinth.js) reprend le motif découpé du fanion entre deux filets de couleur. Une légère teinte sur le dessus s’estompe avant le damier. Les liserés des finitions Série, Raid et Sprint restent distincts. Chaque variante garde une texture de 128 × 128 pixels et 1 440 triangles.

Les 24 aperçus de l’atelier Web reprennent le plateau et le fanion de chaque équipage. Deux exports locaux ont produit huit planches identiques octet par octet. La plus lourde occupe 20 518 octets sur les 32 Kio disponibles.

**Manette Web.** Dans la galerie 3D des deux joueurs, L1 et R1 ou LB et RB font tourner le plateau de 45° sans déplacer la sélection. La croix sert toujours à parcourir les portraits. Les raccourcis apparaissent sur les cartes assez larges pendant la navigation à la manette. Un maintien, les deux boutons pressés ensemble ou une commande déjà enfoncée pendant le chargement ne déclenchent pas de pas supplémentaire.

Une fois le moteur Web compilé, les deux premières commandes régénèrent les pochoirs puis les planches. Les tests en navigateur utilisent l’adresse du jeu dans `URL`.

```sh
node web/scripts/bake-garage-backdrop.mjs
node web/scripts/bake-kit-previews.mjs
node web/scripts/test-showroom.mjs
node web/scripts/qualify-showroom.mjs "$URL" /tmp/garage --all
node web/scripts/qualify-showroom.mjs "$URL" /tmp/garage-wk --all --webkit
node web/scripts/qualify-showroom-memory.mjs
```

Le test en navigateur compare séparément les fanions et le centre de l’image. Il vérifie aussi que Malia conserve le même fanion en série et en Raid. Les essais avec une manette simulée ne couvrent pas la prise en main sur matériel PlayStation. Le rendu et le focus sur les appareils Apple restent à vérifier.

## Du fanion au volant

Le volant que tient chaque pilote dans le garage et celui que l’on voit en course reprennent le dessin de son fanion. On reconnaît la patte de Pampy dans un cœur, le baleineau de Bob, le piment de Rita, les moustaches de Papi, la roue dentée de Gigi, l’avion en papier de Prune, la couronne du Baron et l’étoile de Lola.

Le [générateur des fanions](../web/scripts/bake-garage-backdrop.mjs) découpe les ouvertures et prépare les triangles une seule fois. Dans [Blender](../scripts/studio3d/steering.py), les mêmes faces suivent l’inclinaison de la colonne miniature. En [vue pilote](../Sources/TurboMiette/CockpitGeometry.swift), le relief de 0,7 mm rejoint le fond sombre par un biseau. Les trois inserts de couleur affleurent sur les branches. Les peintures Série, Raid et Sprint conservent leurs couleurs.

Les huit tableaux de bord Web passent de 33 240 à 32 509 triangles et de 297 572 à 294 096 octets. Les huit équipages extérieurs passent de 123 572 à 123 677 triangles. Le plus chargé, Malia et Pampy, reste à 17 993 sur 18 000. Le nombre de groupes de rendu de chaque GLB reste inchangé.

Après une modification des motifs, générer le JSON avant les modèles. Relancer ensuite les planches de carrosseries et les vérifications.

```sh
node web/scripts/bake-garage-backdrop.mjs
bash scripts/studio3d/build.sh
bash scripts/export-cockpits.sh
node web/scripts/bake-kit-previews.mjs
node web/scripts/test-race-camera.mjs
node web/scripts/test-vehicle-motion.mjs
```

Le [test Web](../web/scripts/test-race-camera.mjs) lit les contours du fanion indépendamment du découpage en triangles. Il sonde le relief et les creux des deux modèles compressés. Le [contrôle Swift](../scripts/check-cockpit-geometry.swift) vérifie le numéro et les instruments des huit postes à 27 angles chacun. Sur le Web, la caméra évite de calculer la vue avant d’avoir reçu la nouvelle orientation. Le [test de mouvement](../web/scripts/test-vehicle-motion.mjs) compare les matrices sur 360 poses avec et sans réduction des animations. Contrôler encore sur appareil Apple le reflet sur les biseaux et la visibilité des petits ajours, notamment à distance du téléviseur.

## Retrouver le garage après un échec de chargement

Lors du [contrôle public après les volants](https://github.com/nclsppr/turbomiette/actions/runs/50022858289), Edge a reçu un HTTP 404 pour le script d’entrée. Le bouton restait sur « Chargement… ». Le même fichier a ensuite répondu et les trois tours sont passés à la relance sur la même révision. La cause du 404 reste indéterminée.

Le [document du garage](../web/index.html) écoute l’échec du module d’entrée avant le démarrage du jeu. À la première ouverture en ligne, il recharge la même adresse une fois après 1,2 seconde. Une seconde URL pour le module lancerait deux moteurs car le jeu importe aussi ce module. Si le navigateur se dit hors ligne, si la page vient déjà d’être rechargée ou si le type de navigation est inconnu, le garage propose directement « Réessayer ». Le bouton a le focus et reprend la langue de l’adresse ou du profil local.

Le [test de démarrage](../web/scripts/qualify-startup.mjs) s’exécute avec les essais de résistance sur la version compilée. Il simule un logo manquant, une ou deux réponses 404 et un navigateur qui se signale hors ligne. Il vérifie le retour au même lien, la reprise au clavier ou au clic en français et en anglais, les huit portraits et une seule demande du moteur compressé. Les pannes ultérieures du moteur conservent leur traitement en jeu.

### Garder la coupe en vue après une rotation

Avec le texte à 200 %, deux changements de format entre deux images peuvent rendre à la liste sa taille initiale. Le navigateur ne signale alors aucun redimensionnement, même si la navigation au clavier ou à la manette a déplacé le focus pendant la transition. Chaque changement de focus dans la [liste des modes et coupes](../web/src/mode-menu.js) réactive l’observation de cette liste pour vérifier la position au prochain affichage.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) conserve la rotation réelle de la fenêtre et simule aussi deux tailles de texte dans la même image. La dernière coupe et les 5 px du contour doivent rester visibles, sans changer la coupe choisie.

## Retrouver son bolide dans la galerie et à l’arrivée

Dans la [galerie Web](../web/src/studio.js), la miniature indique la peinture choisie à côté de l’illustration d’origine. En duel, chaque joueur garde sa couleur et son liseré, même si les deux choisissent Malia et Pampy. La miniature s’efface pendant la visite en 3D.

Si l’illustration manque, le garage assemble une carte avec le portrait et le bolide peint. Les initiales remplacent un portrait absent. Choisir de nouveau le même pilote permet de retrouver son illustration dès que la connexion revient. À l’arrivée, la carte du vainqueur et les boutons du ralenti reprennent la configuration de la course. Les médailles manquantes laissent place à des médaillons numérotés.

Les essais du [menu](../web/scripts/qualify-mode-menu.mjs) bloquent séparément les images et les modèles puis changent de profil. Le [test du podium](../web/scripts/qualify-resilience.mjs) vérifie le vainqueur, les rangs et le chrono, y compris en couleurs forcées.

## Lire les parcours dans le garage Web

Ouvre l’illustration du circuit et active **Mini-carte** avec le bouton en forme de plan plié. Les flèches indiquent le sens de la course. Les portes portent leurs numéros et leurs couleurs de piste. Le damier marque l’arrivée. En Duel express, le plan s’arrête à la porte 1. Le zoom et les flèches de navigation restent disponibles. Seul **Choisir** modifie le départ, et les itinéraires de coupe restent fixes.

Le [dessin du plan](../web/src/route-preview.js) utilise les points du moteur et les centres des portes pour les six circuits et les trois spéciales. Une illustration indisponible déclenche ce dessin pour le seul parcours concerné, y compris sur les vignettes des coupes et la grille de départ. Les décors 3D et la simulation restent inchangés.

Les [contrôles des cartes](../web/scripts/test-minimap.mjs) distinguent neuf boucles et le tronçon du Sprint. Les essais du [garage](../web/scripts/qualify-collection.mjs) parcourent les plans au clavier. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) coupe le chargement de l’image d’Étoile polaire et vérifie que la spéciale conserve son propre parcours dans la Coupe des flocons.

### Repérer les matières avant le départ

Dans **Mini-carte**, la fraise, la tasse, la tartine, la goutte d’huile et le patin indiquent où les retrouver sur la piste. Les deux règles, le tapis étoilé, la planche, la nappe à carreaux et la racine servent de repères. Les indications de glisse ou de ralentissement sont reprises dans la description accessible du plan, y compris si l’illustration manque. Le Duel express montre uniquement la première règle et la tartine.

Le [catalogue Web](../web/Bridge/RaceBridge.swift) transmet les positions, dimensions et rotations des surfaces du moteur une fois au chargement. Le [dessin](../web/src/route-surfaces.js) reprend les mêmes sols pour les spéciales et les projette sur leur propre tracé. Il ne crée aucun objet dans la scène de course. Un ancien moteur sans ces données conserve le plan simple.

### Reconnaître les sols au volant

En vue pilote sur le Web, la mini-carte reprend les repères du garage. Une fraise signale la confiture qui ralentit. La tasse, la goutte et le flocon indiquent le café, l’huile et la glace qui font glisser. Un trait court relie chaque symbole à la zone, même quand la porte 1 masque presque toute la flaque du garage. La description accessible reprend ces effets en français et en anglais. Les annonces de passage restent celles du tableau de bord.

Le tapis étoilé, les deux bandes du pont, la nappe à carreaux et la racine permettent aussi de reconnaître les lieux. Les [motifs](../web/src/minimap-ground.js) utilisent les dimensions et rotations de Core, avec le cadrage de chaque circuit, spéciale ou séance de tours libres. Le fond existant les garde en mémoire sous le tracé, les portes et les bolides. Aucun dessin supplémentaire à chaque image. Un moteur en cache sans données de sol conserve le plan simple.

Le [test de projection](../web/scripts/test-minimap.mjs) contrôle les positions, les marges des symboles et la réutilisation du fond. Le [test Chromium](../web/scripts/qualify-race-effects.mjs) compare les pixels avec et sans ces repères sur les quatre tronçons de chacun des neuf parcours.

### Retrouver la prochaine porte pendant la pause

En solo sur le Web, **Pause** affiche le nom du parcours et son plan en vue aérienne comme en vue pilote. La flèche cyan situe le bolide sur le plan. La consigne de virage se lit depuis le volant. La couronne reprend la peinture du concurrent en tête et son nom figure sous la consigne. En contre-la-montre, un petit fantôme identifie le record ou le défi reçu. Les tours libres conservent les portes sans imposer de trajectoire.

En **duel**, chaque joueur retrouve son plan à côté de sa consigne. Une flèche cyan pour J1 et jaune pour J2 indique le cap, même avec deux bolides identiques. Chaque plan suit sa propre porte et son propre retour en piste. En **Duel express**, le damier marque la porte 1. Le tracé s’y arrête, y compris quand le premier joueur a fini et que le second roule encore.

**Repérer l’autre joueur.** Sur chaque plan, un losange cerclé de blanc porte un point pour J1 ou deux pour J2, comme dans le garage. Les bolides pilotés par l’ordinateur gardent leurs pastilles rondes. On peut ainsi distinguer J2 de Baron Beurre même si les deux repères sont jaunes. Si le losange risque de masquer une voiture, une porte ou un panneau, un trait le relie à la position du bolide. Le jeu privilégie alors un emplacement hors du tracé.

Le [plan en pause](../web/src/minimap.js) utilise les positions de l’image arrêtée. Le tableau de bord en course peut avoir jusqu’à 75 ms de retard. Chaque plan se dessine directement sur un canevas réutilisable de 256 × 176 pixels. Le premier sert aussi en solo et le second apparaît au premier duel. La reprise conserve la caméra et le rendu 3D ne change pas.

Le [test de projection](../web/scripts/test-minimap.mjs) couvre le départ avec deux Lola, les quatre coins du plan, le retour au solo et la disparition du repère à l’arrivée. Le [test du duel](../web/scripts/qualify-duel.mjs) vérifie les deux plans sur un écran de 560 × 320 pixels et la navigation à la manette avec le texte agrandi. Le [test du Duel express](../web/scripts/qualify-sprint.mjs) contrôle les libellés en français et en anglais.

Le [contrôle graphique](../web/scripts/qualify-race-effects.mjs) compare les pixels des 36 tronçons aux plans du cockpit. Les [essais tactiles](../web/scripts/qualify-input.mjs) vérifient les commandes à 200 % et les couleurs forcées. Le [test bilingue](../web/scripts/qualify-language.mjs) repasse par l’aide entre deux courses pour vérifier la traduction des avertissements du sol même lorsque le plan est détaché du dialogue.

**Reconnaître son équipage.** La [fiche de pause](../web/src/gate-cue.js) associe le portrait du garage au modèle et à la peinture de la course. Quand la hauteur disponible dépasse 540 px, le nom de l’équipage et celui du bolide apparaissent aussi à côté de la miniature. Les lecteurs d’écran disposent de ces indications à toutes les tailles, avec le numéro du joueur. Le [test du Duel express](../web/scripts/qualify-sprint.mjs) distingue les deux Bricabrac de Malia et Pampy en Framboise et en Menthe jusque dans les pixels des vignettes.

**Voir qui mène.** Sur le plan de pause en solo, une porte pouvait recouvrir entièrement la peinture du premier rival. La [mini-carte](../web/src/minimap.js) décale maintenant la couronne en cas de conflit et la relie à la position du bolide par un trait. Le calcul se fait à l’ouverture de la pause. Le [test](../web/scripts/test-minimap.mjs) place le leader sur les trois portes, le damier puis la flèche du joueur pour chacun des six circuits et des trois spéciales.

### Le fantôme du contre-la-montre

Dans le garage Web, un [petit fantôme bleu](../web/src/ghost-marker.js) accompagne **Fantôme du record**. Pour un défi reçu, le même dessin figure à côté du pilote et du circuit. Un cartouche garde le temps et son unité sur une ligne. Le défi affiche son propre fantôme même si le record personnel est masqué. Retirer le défi rend la main au réglage du joueur.

En vue pilote, le fantôme suit la trajectoire enregistrée sur la mini-carte. Il s’efface près de la flèche du joueur, en l’absence de position et à l’arrivée. Les numéros des portes et le damier restent lisibles. La description accessible précise l’origine du fantôme sans répéter l’annonce de la porte. Le déplacement réutilise le fond du plan et les positions déjà calculées par le moteur.

Le [test de projection](../web/scripts/test-minimap.mjs) enregistre et rejoue un chrono sur chacun des six circuits. Dans Chromium, les contrôles vérifient les [portes et le damier](../web/scripts/qualify-race-effects.mjs) et le [défi reçu](../web/scripts/qualify-sharing.mjs) avec le record personnel masqué.

### Suivre son bolide sur le plan

Dans le garage Web, agrandir le circuit, choisir **Mini-carte**, puis lancer **Aperçu**. En solo, le bolide choisi suit les miettes jusqu’à la porte entourée de vert. Un liseré sombre détache cet anneau du décor. À chaque changement de tronçon, une coche remplace le numéro de la porte franchie, comme sur la mini-carte en course. Les numéros reviennent à la fin de l’aperçu. La lecture fait un tour, ou s’arrête à la première porte en Sprint et en Duel express. Un zoom met le trajet en pause. **Reprendre** revient au plan entier. Changer de carte arrête la lecture et conserve le départ choisi. Si l’aperçu démarre dès la sélection d’une coupe, la fermeture différée du menu précédent laisse le nouvel aperçu en marche.

En duel, les deux voitures roulent côte à côte. Un point cyan derrière J1 et deux points jaunes derrière J2 permettent de distinguer les places, même avec la même peinture. Le bouton annonce les deux équipages et leurs peintures. La carrosserie de J1 et la carrosserie de série de J2 reprennent la configuration de la grille. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie deux Bricabrac avec Malia et Pampy, l’une framboise et l’autre menthe, même sans les illustrations. Les deux voitures partagent une image de 192 × 192 pixels et un seul mouvement, dans le budget de la miniature solo de 224 × 168 pixels.

Avec **Réduire les animations** dans le jeu ou dans le système, chaque appui montre le tronçon suivant à l’arrêt. Le lecteur d’écran annonce la porte ou l’arrivée. **Retour** retire les miettes, les coches et le bolide.

Si une affiche manque, le plan la remplace. En feuilletant les circuits, le focus passe alors du bouton **Mini-carte** au bouton de lecture et revient sur **Mini-carte** quand l’affiche suivante apparaît. Le [test du garage](../web/scripts/qualify-mode-menu.mjs) vérifie les deux sens au clavier et à la manette simulée, ainsi que la position de chaque coche sur Étoile polaire.

Le [parcours](../web/src/map-tour.js) utilise les tronçons de la mini-carte de course et la projection du [plan](../web/src/route-preview.js). Les [tests](../web/scripts/test-minimap.mjs) vérifient les 37 tronçons des neuf boucles et du sprint court. Aucun moteur de course ne démarre pour cet aperçu. Seule la transformation de la miniature change à chaque image.

## Du choix de la coupe à la grille

Dans **Modes de jeu → Coupes**, les trois vignettes de la Coupe des flocons portent chacune un écusson bleu avec le tracé de la spéciale. Il reprend la ligne de la mini-carte pour distinguer les courses dans les mêmes décors que la Coupe en promenade. Si une image manque, le plan complet remplace la photo et son écusson.

Les sept modes du [garage Web](../web/index.html) partagent les mêmes reflets et contours. Le trophée étoilé ouvre « Coupes ». Une fois le choix validé, la maison dorée, la feuille verte ou le flocon bleu reste sur le bouton du garage. Les trois étapes sont numérotées dans le menu et sur les vignettes du garage. Les deux étapes suivantes restent en couleur. La flèche marque le départ et la coche indique une spéciale déjà terminée.

**Reconnaître chaque manche.** Dans le garage, toucher une vignette numérotée ouvre directement la mini-carte de la manche. On peut suivre les portes avec son bolide et feuilleter les autres plans. À la fermeture, le focus revient à la vignette qui a ouvert l’aperçu. La loupe ouvre toujours l’affiche. Le [test des neuf plans](../web/scripts/qualify-collection.mjs) vérifie chaque tracé, la première manche et les choix de circuit mémorisés.

Le [menu des coupes](../web/src/mode-menu.js) tire les images et les noms du catalogue de course, y compris quand celui-ci arrive après l’ouverture du menu. Le lecteur d’écran reçoit l’ordre des trois courses en français ou en anglais. Sur les écrans courts, le son et le départ partagent une ligne au-dessus du barème de la Coupe des flocons. Une reprise disponible, un défi ou un avertissement de profil conserve sa place avant le départ.

Le [contrôle du menu](../web/scripts/qualify-mode-menu.mjs) vérifie les icônes, l’ordre des neuf illustrations et le retour à la coupe enregistrée. Il mesure aussi la place du bouton de départ et de son contour de focus, du téléphone en paysage au 1280 × 720. Le [test de démarrage différé](../web/scripts/qualify-garage-loading.mjs) vérifie que les noms arrivent avec les illustrations.

### Vue aérienne, feuilles et neige

La [caméra aérienne](../web/src/race-camera.js) oriente la vue à partir de la position et de la hauteur du plateau. Elle évite une première inversion de la matrice pendant laquelle la caméra avait encore son orientation précédente. Quand le moteur a déjà calculé la visibilité des bolides, les [particules](../web/src/scenery-motion.js) réutilisent cette projection pour la même image. Elles appliquent ensuite le repère propre au décor sans modifier la matrice partagée.

Le [test de visibilité](../web/scripts/test-track-culling.mjs) compare les matrices à celles de Three.js sur 120 positions aériennes par tracé, soit 1 080 comparaisons sur les six circuits et les trois spéciales. Il teste aussi le déplacement du décor à caméra fixe, les changements de vue en pause et les deux niveaux de densité. Ces contrôles mesurent les calculs évités et la fidélité des poses. La cadence sur appareil reste à mesurer.

## Du podium à la manche suivante

Au podium Web, le trophée du garage accompagne le numéro de manche. Le bouton jaune montre le décor et le nom de la course suivante. La grille annonce à son tour le circuit, le numéro de manche et les équipages. Le [parcours](../web/src/cup-route.js) utilise les identifiants du catalogue, y compris pour les trois spéciales qui partagent leurs décors avec les circuits extérieurs. Le Championnat et les spéciales jouées séparément gardent leurs règles.

À la finale, le bandeau doré montre qui remporte la coupe. Le bandeau bleu reste celui de la dernière course. Si le même équipage gagne les deux, la carte du circuit remplace son deuxième portrait. Le [test des Flocons](../web/scripts/test-season.mjs) rejoue notamment la graine 2 avec Lola. Papi finit premier sur Étoile polaire et Lola gagne la coupe avec dix points contre neuf.

Le [test de reprise](../web/scripts/qualify-grand-prix.mjs) ouvre Étoile polaire avec Rita puis essaie une grille remplacée dans un autre onglet et une grille dont le score est incohérent. Le garage vérifie la version du profil et la validité de la grille auprès du moteur avant de toucher au pilote. La reprise valide retrouve Lola dans la chambre et retire le lien de la spéciale. La Coupe des flocons reste une épreuve en une session.

Quand l’équipage a changé de peinture ou de carrosserie, le bandeau de victoire associe son portrait du garage à son bolide de course. En duel, le numéro et les points de couleur distinguent les deux places, même avec deux équipages identiques. La [vignette](../web/src/studio.js) de 192 × 144 pixels est dessinée une fois à l’arrivée, sans nouvelle scène 3D. En solo, un bolide de série conserve son illustration d’origine.

Le [test du duel](../web/scripts/qualify-duel.mjs) compare la peinture et le numéro du vainqueur avec la première ligne du podium et vérifie que le bolide laisse le visage visible. Le [test de la Coupe en promenade](../web/scripts/qualify-outdoor-cup.mjs) suit Lola en Framboise du square au jardin de Noël. Quand elle gagne aussi la coupe, son équipage apparaît une seule fois dans le bandeau doré.

### Retrouver son bolide au classement

Sur le Web, chaque ligne du podium associe le rang, le bolide et le temps officiel. La [miniature](../web/src/studio.js) reprend le modèle et la peinture de la course. Le [classement](../web/src/ui.js) retrouve le bolide par son identifiant de course, même si les deux joueurs ont choisi Malia et Pampy. Le turquoise à un point de J1 et le jaune à deux points de J2 restent visibles au classement général, même quand les points de la coupe changent l’ordre des joueurs.

À 560 × 320, les temps passent sous les noms. Quand la largeur du classement descend sous 17 em, les miniatures s’effacent pour laisser la place au texte agrandi. Les lecteurs d’écran disposent du nom du bolide et de la peinture choisie dans la description de la ligne. Les quatre dessins fixes de 96 × 72 pixels utilisent le tracé du garage sans charger de modèle ni ajouter de rendu 3D.

Le [test en duel](../web/scripts/qualify-duel.mjs) vérifie les peintures Framboise et Menthe dans les pixels et les descriptions en anglais, les deux repères sur les deux classements et les quatre chronos à 560 × 320 puis à 200 %. Le [test en solo](../web/scripts/qualify-browser.mjs) vérifie les quatre miniatures sans badge de joueur et les médailles officielles.

### Retrouver ses trois tours au contre-la-montre

Sur le Web, le [chrono d’arrivée](../web/src/race-finish.js) affiche et annonce les centièmes à partir des millisecondes officielles. Avec Malia au jardin de Noël, le dernier passage à 66 200 ms donne 1:06.20. Convertir d’abord 32 050 ms en secondes pouvait aussi faire afficher 0:32.04 au classement. À l’arrivée, l’[écart au fantôme](../web/src/trial-gap.js) compare les deux temps arrondis séparément à la milliseconde, comme le moteur le fait pour les secteurs. Les enregistrements et le classement restent inchangés.

La [fiche](../web/src/trial-results.js) montre le bolide de la course, le total et chaque tour au millième. Le texte « Meilleur tour » accompagne la couleur et reprend le choix du moteur, y compris le premier des deux tours à 21,900 s en cas d’égalité. Le [test de course](../web/scripts/qualify-time-trial.mjs) utilise la démonstration, vérifie les durées lues en français et en anglais, puis parcourt la fiche agrandie à 200 % à la manette simulée. Depuis `web`, lancer `node scripts/qualify-time-trial.mjs http://127.0.0.1:8080/ chrome` puis la même commande avec `webkit` sur la version construite et servie localement.

### Distinguer les chronos du top 10

Le [classement Web](../web/src/trial-results.js) reprend les portraits du garage à côté des pseudonymes. Quand la largeur disponible passe sous 16,5 em, le portrait s’efface pour laisser les noms et le temps lisibles. Le serveur classe les courses à la milliseconde. Dès qu’une ligne a besoin de cette précision, les dix temps s’affichent et se lisent au millième. L’ordre reçu reste intact, y compris lors d’une égalité exacte.

Le [test du garage](../web/scripts/qualify-collection.mjs) simule un classement avec les huit pilotes, 32 050 ms, 32 051 ms et deux temps de 32 059 ms. Il vérifie les portraits, les temps et les libellés accessibles, puis rouvre le même classement avec le réseau coupé. Les scores de production restent hors de cet essai.

### Empreintes dans le sable, la terre et la neige

Les [empreintes Web](../web/src/tire-prints.js) partagent le calcul de l’orientation de l’essieu arrière. En ligne droite, chaque nouvelle marque réutilise ce calcul. Les deux pneus gardent leur propre contact, notamment sur le bord de la glace. Le [test de contact](../web/scripts/test-contact.mjs) couvre aussi un virage qui traverse la limite entre +π et −π en duel. Les textures, la capacité du tampon de marques et la physique restent inchangées.

```sh
node web/scripts/test-contact.mjs
node web/scripts/test-progression.mjs
node web/scripts/test-season.mjs
node web/scripts/qualify-grand-prix.mjs 'http://localhost:8080/?renderer=webgl2'
node web/scripts/qualify-resilience.mjs 'http://localhost:8080/?renderer=webgl2'
node web/scripts/qualify-outdoor-cup.mjs 'http://localhost:8080/?renderer=webgl2' .build/coupe
```

## Le dernier virage au podium Web

Dans « Revoir mon arrivée », le [plan du dernier virage](../web/src/finish-art.js) utilise la route et les quatre portes de l’épreuve courue. Pour les Flocons, le plan suit la spéciale, même quand elle emprunte le décor d’un circuit classique. Le centre, l’angle et la largeur du damier viennent de la porte d’arrivée. Un drapeau sur un montant reste visible quand le bolide recouvre la ligne. En solo, le tracé du joueur reste jaune. La carrosserie reprend la peinture de l’atelier ou celle du modèle de série.

Le [ralenti](../web/src/last-corner.js) conserve au plus 95 poses sur 4,5 secondes. Une chute interrompt le trait, aussi bien dans la partie déjà parcourue que dans le pointillé à venir. Le fond est dessiné une seule fois à l’ouverture. En mouvement réduit, le curseur permet de parcourir l’extrait à la main. Le [test des arrivées](../web/scripts/test-last-corner.mjs) couvre les neuf tracés et une chute plus courte que l’intervalle normal entre deux poses.

### Visibilité des décors animés

Pour chaque axe du monde, les signes des coefficients de la matrice indiquent quels coins donnent le minimum et le maximum. Le [calcul des limites](../web/src/track-culling.js) évalue directement ces six valeurs et conserve la marge d’origine. Les matrices non affines gardent le calcul des huit coins. Le [test de visibilité](../web/scripts/test-track-culling.mjs) compare les limites à celles de Three.js pour les caméras de course et d’ombre, y compris après rotation et changement d’échelle. Il ne mesure pas la cadence sur appareil.

```sh
node web/scripts/test-last-corner.mjs
node web/scripts/test-track-culling.mjs
node web/scripts/qualify-resilience.mjs 'http://localhost:8080/?renderer=webgl2'
```

## Deux arrivées dans le même duel

Au podium Web, « Revoir le duel » permet de retrouver le dernier virage de chaque joueur. Les deux boutons montrent les équipages et les temps officiels. Le numéro relié au bolide suivi complète les [couleurs de la course](../web/src/duel-colours.js), cyan pour J1 et jaune pour J2. Le curseur et le plan annoncent le joueur et son pilote. En mouvement réduit, changer de joueur affiche directement sa dernière image.

À la première ouverture, chaque bouton associe le portrait du garage à la miniature peinte de la grille. Même avec deux pilotes identiques, on retrouve sa peinture et le repère du podium, un point pour J1 ou deux pour J2. Le lecteur d’écran dispose aussi du nom du bolide et de sa peinture. Les deux miniatures de 128 × 96 pixels sont réutilisées à chaque changement de joueur et à la réouverture. Les deux extraits partagent un seul canevas de lecture de 700 × 352 pixels.

Le [ralenti](../web/src/last-corner.js) partage les poses entre les deux extraits. À chaque arrivée ou abandon, il garde les 4,5 dernières secondes de ce joueur, dans la limite de 95 poses par extrait. Un seul plan est affiché à la fois. Le [test du garage](../web/scripts/test-last-corner.mjs) inverse les places de Malia et Lola avec plus de cinq secondes d’écart, puis vérifie deux Lola au coude-à-coude dans la cuisine. Le [test du podium](../web/scripts/qualify-duel.mjs) change de pilote au clavier et au toucher avec les animations réduites. Il contrôle les peintures Framboise et Menthe sur le podium et dans le ralenti, ainsi que les deux chronos sur une ligne à 320 pixels de large avec le texte à 200 %.

En **Duel express**, la première porte termine chaque manche. Les deux tableaux de bord affichent un damier sous son numéro. Une alerte d’adhérence reste prioritaire à cet endroit. La pause et les [annonces vocales](../web/src/gate-cue.js) précisent « Arrivée à la porte 1 ». La revanche, le changement de côté et la somme des deux chronos restent inchangés.

```sh
node web/scripts/test-last-corner.mjs
node web/scripts/test-duel-markers.mjs
node web/scripts/test-gate-cue.mjs
node web/scripts/qualify-duel.mjs 'http://localhost:8080/?renderer=webgl2'
node web/scripts/qualify-sprint.mjs 'http://localhost:8080/?renderer=webgl2' chrome
node web/scripts/qualify-sprint.mjs 'http://localhost:8080/?renderer=webgl2' webkit
```

## Les miniatures du ralenti Web

Les [huit bolides vus de dessus](../web/src/replay-cars.js) reprennent les formes et les couleurs de WorldArt et MaliaCarArt. On reconnaît le toit crème du bus de Papi, la bulle de Bob, le casque de Lola et les deux places de Malia et Pampy. La peinture choisie reste visible sous la rampe de phares Raid ou l’aileron Sprint. Le contour indique toujours le siège. Le [test du dernier virage](../web/scripts/test-last-corner.mjs) compare les dessins des huit modèles à peinture identique et contrôle les trois carrosseries pour chaque pilote.

À l’ouverture du ralenti, le lecteur prépare une planche de 96 × 72 pixels par voiture, partagée entre les deux points de vue. Il ne charge aucun modèle supplémentaire. Chaque image reprend une vignette par voiture visible. Le [fond du plan](../web/src/finish-art.js) est peint une fois par cadrage. Chaque spéciale garde le motif de son décor et les coordonnées de son propre parcours.

Pendant la lecture automatique, les miniatures se déplacent entre deux relevés selon le temps réellement écoulé. Leur cap suit le plus petit angle, y compris au passage de ±π. Le trait de couleur et le pointillé se rejoignent sous le bolide. Le numéro du duel garde ses distances avec les montants et le rival sur le segment parcouru. Une chute coupe le trait et suspend l’interpolation du bolide concerné.

Le lecteur vise au plus 30 dessins par seconde, saute les images en retard et montre toujours la dernière position enregistrée. La pause conserve l’instant intermédiaire. Le curseur, le temps et sa lecture en français ou en anglais avancent par relevé. Avec la réduction des animations, l’extrait reste manuel. Le nombre de poses enregistrées et le rendu pendant la course restent inchangés.

Le focus rejoint le pilote suivi ou le curseur en solo. Depuis le lecteur, Échap et le bouton B de la manette ramènent au titre de l’extrait. Le classement reste ouvert. Les essais [duel](../web/scripts/qualify-duel.mjs) et [solo](../web/scripts/qualify-resilience.mjs) vérifient ce retour. Le [contrôle des instruments](../web/scripts/qualify-input.mjs) vérifie aussi le damier du Duel express dans les palettes système claire et sombre en contraste forcé, avec priorité aux alertes d’adhérence.

## Du garage à la ligne de départ

La grille Web associe le portrait de chaque équipage à une miniature peinte de son bolide. Le nom de la voiture et sa teinte personnalisée suivent le pilote dans le texte visible et dans l’annonce de départ. Le dessin réutilise celui du [ralenti](../web/src/replay-cars.js) pendant la préparation, sans charger un autre modèle 3D.

Dans le [Duel express](../web/scripts/qualify-sprint.mjs), les deux classements conservent ce repère quand les joueurs échangent leurs places sur la piste. Le test choisit deux fois Malia et Pampy, vérifie la peinture Framboise pour J1 et Menthe pour J2 sur la grille et après les deux manches, puis lance la revanche. À 560 × 320, les temps cumulés, les deux chronos et la légende tiennent au-dessus des boutons.

Un point sur fond cyan signale J1 et deux points sur fond jaune signalent J2, même après l’échange des places. Au clavier, le classement reçoit le focus pour permettre le défilement. Quand la place manque, chaque nom occupe sa propre ligne et le détail des manches passe sous le total. Comme sur Apple, le [calcul des temps](../web/src/race-finish.js) arrondit le cumul une seule fois en millisecondes et en déduit la part de la seconde manche. Le test contrôle les deux formats à 200 % de taille de texte (560 × 320 et 320 × 650) et vérifie que les deux temps affichés s’additionnent au millième près.

## Peintures du garage et de l’atelier Web

En duel, le liseré cyan ou jaune et le titre du nuancier indiquent qui repeint son bolide. La teinte suit le profil même si les deux joueurs ont choisi Malia et Pampy. La pastille du bouton 3D et sa description reprennent la peinture personnalisée. La finition « Série » rétablit la couleur du constructeur.

Les boutons de l’atelier réutilisent les [huit miniatures du ralenti](../web/src/replay-cars.js). Si la vue 3D échoue, le nuancier montre la miniature dans la couleur choisie sans charger de deuxième modèle. En mode de contraste élevé, les noms des peintures remplacent les pastilles du nuancier.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) coupe le chargement des modèles pour vérifier le rendu des teintes Framboise et Menthe, inverse les profils, rétablit la finition de série au clavier et vérifie les modes invité et solo. Chromium vérifie aussi les couleurs système claires et sombres.

## Repères de course et d’arrivée sur le Web

Une tasse pour le café, une goutte pour l’huile, un flocon pour la glace et une fraise pour la confiture apparaissent sous la flèche de direction. La pause reprend la même forme avec le nom de la matière. Le [guide de course](../web/src/gate-cue.js) actualise le pictogramme même quand « Ça glisse » reste à l’écran. Les [essais du duel](../web/scripts/qualify-duel.mjs) vérifient les quatre formes, le contraste et la stabilité de la flèche. Le [test des commandes](../web/scripts/qualify-input.mjs) contrôle aussi les couleurs système.

Au ralenti, un trait relie le numéro au bolide suivi. Le [plan](../web/src/finish-art.js) choisit une direction fixe pour tout l’extrait en tenant compte du rival, des montants et du damier. Ce calcul a lieu à l’affichage du duel et laisse le rendu 3D inchangé. Le [test des arrivées](../web/scripts/test-last-corner.mjs) suit les deux points de vue sur les six circuits avec deux Lola en version Sprint. Il vérifie aussi que le nom accessible du plan reprend le titre de chaque spéciale en français et en anglais.

## Relief de la confiture sur Apple

Dans **Tartines en cavale**, la roue arrière peut quitter la flaque pendant que sa projection remonte vers la pulpe. [LiquidSurfaces](../Sources/TurboMiette/LiquidSurfaces.swift) partage le profil du maillage avec le calcul de hauteur. Le centre de la goutte part au moins 0,026 unité au-dessus du film. [RacingVFX](../Sources/TurboMiette/RacingVFX.swift) calcule une pente positive si le point de chute est plus haut, puis oriente la goutte sur sa trajectoire. Le nombre de particules, les portes et la conduite restent identiques.

Sur Mac, `bash scripts/check-art-pass.sh` vérifie les hauteurs au centre, sur le bord et en dehors de la flaque. Il contrôle aussi la descente et l’orientation en trois points du vol. Le calcul isolé sous Linux vérifie les hauteurs et la pente, le contrôle RealityKit demande un Mac.

## Sous les roues du square et de la forêt sur Apple

**Après la ligne.** Les empreintes du sable, de la terre et de la neige s’effacent pendant la décélération sans en tracer de nouvelles. La pause fige le fondu. Le contrôle RealityKit suit Baron Beurre dans Mon beau dérapage avec la graine 2 et vérifie les traces à la ligne, pendant la pause et avant le podium. Le maillage partagé conserve sa limite de 48 empreintes.

Dans la cuisine, chaque roue projette les miettes depuis la table ou la tartine, même si les deux matières partagent leur couleur. Dans **Dodo Rodéo**, les copeaux suivent chaque rampe au passage sur le lit et les fibres partent du matelas à la descente. Le contrôle des hauteurs couvre les deux sens au bord de la croûte, les deux pentes et le passage sous la rampe.

Sur les deux flancs de la racine de **Miettes en sous-bois** et du **Grand détour**, une roue peut déjà toucher la terre pendant que l’autre roule encore sur le bois. Les feuilles partent du sol et les copeaux restent sur la pente. Le contrôle des hauteurs dans `scripts/check-art-pass.swift` couvre les deux côtés sur les deux tracés.

Dans [RacingVFX](../Sources/TurboMiette/RacingVFX.swift), le sable de Pelle Position et de Seau express reste au niveau du sol quand une roue monte sur la planche. Les copeaux épousent le relief de la planche et de la racine, y compris dans Le grand détour. Le calcul utilise l’altitude du circuit au départ et à la fin du trajet prévu. Il se fait une seule fois par projection et garde les limites de 72 et 20 particules.

Au sommet de la planche ou de la racine, le châssis se redresse avant le passage des roues arrière. Le copeau part à 0,026 unité au-dessus du bois sous la roue, même si le châssis est déjà plus haut. Le contrôle compare les hauteurs sur les deux circuits et les deux spéciales.

Sur Mac, `bash scripts/check-art-pass.sh` rejoue le passage de Lola sur la planche dans Seau express avec la graine 42. Le [contrôle RealityKit](../scripts/check-art-pass.swift) vérifie que le premier grain côté sable rebondit à 0,012 unité du sol aux trois quarts de sa durée de vie. Il vérifie aussi la montée et la descente des copeaux sur les deux spéciales et les deux rampes de la chambre.

**Lecture du départ en promenade et en duel.** En [CI sur iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/50710238454/job/156500423665), XCTest a commencé à chercher « PELLE POSITION » à 841,78 s. Il avait déjà reçu le signal de première mise à jour. Le titre fait partie du tableau de bord, qui disparaît au podium. La trace ne dit pas sur quel écran se trouvait le jeu au moment de la recherche.

Dans le [duel en cuisine](https://github.com/nclsppr/turbomiette/actions/runs/50723404184/job/156591668597), le [rapport](https://github.com/nclsppr/turbomiette/actions/runs/50723404184/artifacts/17416647335) confirme la première mise à jour de la scène. Le délai a expiré sans confirmation de la lecture de « COUPE 1/3 ». Sur le [chrono](https://github.com/nclsppr/turbomiette/actions/runs/50723404184/job/156591668497), le dernier jalon était la création du rapport Xcode, avant tout départ confirmé de XCTest. Le lanceur écrit désormais chaque ligne immédiatement dans la console et le journal local. Seuls les jalons filtrés passent dans le fichier de suivi.

Sur simulateur iOS 27.0 en mode débogage, les deux tests de coupe sur circuits demandent à la démonstration de garder la première image du tableau de bord du square ou de la cuisine. Le jeu s’inscrit avant d’annoncer cette image. Le test libère la grille après vérification du numéro de manche et, pour la promenade, du titre et du second pilote. Le fil principal reste libre pendant l’attente. Le signal est propre à la session, à la manche et au test. Les deux manches suivantes, les délais, le moteur, les contrôles des podiums et les versions distribuées restent inchangés.

**Passage du square à la forêt sur le simulateur iOS.** Au [deuxième essai sous iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/50243995585/job/154988308261), le premier podium a été enregistré. Le test n’a pas reçu le signal de fin de la forêt. Les avertissements de rendu apparaissent aussi sur le [parcours réussi sous iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/50243995585/job/154963089902). Ils ne suffisent donc pas à expliquer le blocage.

Sur le simulateur iOS, [RealityView](../Sources/TurboMiette/RaceWorld.swift) peut commencer à mettre à jour la scène sous les lumières directes pendant le chargement du panorama. Une mise à jour tardive de la salle précédente ne peut plus faire avancer la nouvelle manche. Le [test de promenade](../Tests/TurboMietteUITests/TurboMietteUITests.swift) attend la première mise à jour du monde et du tableau de bord avant de demander le titre. Les deux vérifications se partagent les 45 secondes initiales. Les trois signaux de fin et les trois captures de podium restent obligatoires sur ce simulateur. Les jalons du [journal](../scripts/check-ios-journey.py) distinguent l’ouverture, la première mise à jour, la lecture du tableau de bord et la capture.

**Coupe en duel sur simulateur iOS.** Pendant la cuisine, les recherches répétées du bouton de manche suivante demandaient des instantanés de la scène en mouvement. Le duel utilise désormais les mêmes signaux de première mise à jour et de fin de course que la promenade. La vérification du bouton partage les 210 secondes d’origine avec le signal de fin. Le test lit toujours les médailles, touche le bouton et vérifie dans la chambre les commandes des deux joueurs et le rendu 3D. Les signaux restent réservés aux démonstrations de test en mode Debug.

**Avant la première caméra sur iOS 27.0.** Sur la [reprise du 18 décembre](https://github.com/nclsppr/turbomiette/actions/runs/50272890702/job/155091437786), XCTest commence sa préparation à 233,01 s et demande l’ouverture du jeu à 283,46 s. Le [parcours précédent réussi](https://github.com/nclsppr/turbomiette/actions/runs/50256971906/job/155034809380) signale lui aussi un délai Instruments dépassé. Ce message ne permet donc ni de diagnostiquer une panne du jeu ni d’autoriser une reprise.

La commande `python3 scripts/check-ios-journey.py --boot` vérifie sur 27.0 que l’écran livre un PNG après le démarrage. Les deux étapes se partagent les cinq minutes prévues. Le contrôle interroge directement l’écran depuis que la liste des applications a pris 185 s sur le [contre-la-montre](https://github.com/nclsppr/turbomiette/actions/runs/50289621474/job/155150616037). Seules les durées et l’étape atteinte sont conservées dans `simulator.json`. La capture de préparation, commune avec tvOS, reste temporaire. Le fichier `progress.txt` distingue ensuite le menu, la première mise à jour et le changement de caméra pour chaque circuit. Il indique aussi les cas où le contrôle du volant a eu besoin d’une deuxième ou troisième image. Les six circuits et les critères de lisibilité restent obligatoires.

**Du départ à la première image du chrono.** Sur [iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/50301739307/artifacts/17239301745), le dernier repère indiquait seulement « Départ demandé ». Le journal distingue désormais l’envoi du toucher, l’attente de stabilité et le retour de la commande. Le test Debug sur simulateur attend ensuite le signal de mise à jour du monde et du tableau de bord, comme le contrôle des caméras. La durée enregistrée mesure l’attente après le retour de la commande. Elle peut être nulle si la scène a déjà avancé. Le signal et la lecture du titre CHRONO partagent toujours 45 secondes. Le test vérifie ensuite le pilote unique, la direction, la pause et la reprise.

Sur le [duel interrompu](https://github.com/nclsppr/turbomiette/actions/runs/50301739307/artifacts/17232833296), le dernier jalon suit la capture dans la chambre et précède la fin de la collecte. Le résumé XCTest filtré est désormais enregistré avant l’export des diagnostics. Les temps indiqués à partir de la fin de xcodebuild distinguent la lecture du résumé, l’export, la recherche des incidents et la copie des captures. Un résumé favorable ne suffit pas à valider un parcours interrompu. Sur 27.0, le plafond du job passe à 40 minutes pour inclure la compilation séparée, le démarrage et le dépôt des preuves. Le parcours conserve son plafond de 30 minutes. Les délais de jeu, les règles de reprise et les plafonds 27.2 sont inchangés.

**Écran de l’iPhone avant le départ.** Le [chrono iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/50538176659/job/155968412756) a terminé le démarrage en 82,7 s, puis échoué avant XCTest faute d’image. Une seule commande de capture pouvait prendre tout le temps restant. Chaque sonde dispose désormais de 120 s au maximum, dans les 300 s de préparation partagées avec le démarrage. Le test à horloge simulée reproduit une première sonde bloquée après 83 s de démarrage. La seconde peut rendre une image en 89 s, soit 293 s au total avec la seconde d’attente. Si les deux se bloquent, la préparation échoue à 300 s. tvOS conserve ses 60 s et iOS 27.2 ne lance pas cette sonde.

**Caméras des six circuits.** La [relance isolée du 20 décembre](https://github.com/nclsppr/turbomiette/actions/runs/50588255585/job/156114807834) a dépassé la limite après le démarrage du simulateur. L’absence de rapport empêche d’identifier le point d’arrêt. Sous iOS 27.0, deux tests obligatoires couvrent respectivement la maison (circuits 1 à 3) et la promenade (4 à 6). Chaque groupe garde son rapport, son temps maximal et ses propres captures. Les deux utilisent la même boucle XCTest, avec les indices de sélection d’origine, les contrôles du volant, du plan, de la pause et des deux vues. Le test complet reste le seul compilé par défaut et sous iOS 27.2.

**Podium et accessibilité en coupe.** Le [parcours en forêt sur iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/50622526308/job/156203152488) a reçu le signal de fin de manche mais la requête XCTest sur « Manche suivante » a expiré. Le moteur envoie ce signal avant la mise à jour de la scène. En démonstration sur simulateur iOS de débogage, le panneau envoie désormais un second signal lié à la manche après son apparition et le délai du fondu, nul en mode confort. Les deux attentes et la recherche du bouton partagent les 210 s de la maison ou les 240 s de la promenade. Les captures et les pressions restent obligatoires. Le [contrôle sur iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/50640176258/job/156258364120) a encore détecté le deuxième pilote derrière le podium malgré le masquage du conteneur. Les chronos restent visibles pendant la décélération, puis SwiftUI retire le tableau de bord et les messages de course au moment du classement. Le parcours de promenade vérifie la présence du deuxième pilote au départ et son absence du tableau de bord au podium. Le duel vérifie également que seuls les résultats y présentent les pilotes.

**Lancement direct des tests iOS 27.0.** Sur le [duel du 21 décembre](https://github.com/nclsppr/turbomiette/actions/runs/50694141649/job/156448335678), Xcode a résolu le paquet local une seconde fois après le démarrage du simulateur. La [coupe en promenade](https://github.com/nclsppr/turbomiette/actions/runs/50694141649/artifacts/17397644184) a été interrompue avant le premier relevé XCTest. Les traces ne permettent pas d’attribuer l’interruption à cette résolution. Le [lanceur](../scripts/check-ios-journey.py) vérifie désormais avant le démarrage que la compilation a produit un seul fichier `.xctestrun`. Il l’utilise directement sur l’iPhone préparé, sans rouvrir le projet. Une absence ou un doublon bloque le parcours. Les deux groupes de caméras ont toujours leur propre filtre de test. Les délais, la collecte des diagnostics, la reprise sur un simulateur neuf et les exigences de réussite restent inchangés.

**Fin de tâche sur iOS 27.0.** Lors du [duel du 20 décembre](https://github.com/nclsppr/turbomiette/actions/runs/50665751241/job/156338412749), XCTest puis l’envoi des captures ont réussi. La tâche GitHub a dépassé ses 40 minutes pendant le nettoyage. Lors de l’[essai suivant](https://github.com/nclsppr/turbomiette/actions/runs/50684680918/job/156397933668), le chrono a réussi, puis l’étape séparée d’arrêt a elle-même expiré. Le lanceur demande donc cet arrêt dans le même processus après la collecte, si la dernière minute du parcours n’est pas entamée. La commande dispose de 25 secondes. Elle concerne uniquement l’iPhone initialement éteint que la tâche a préparé et démarré. Un arrêt non confirmé signale un avertissement sans remplacer le verdict du test. L’arrêt préalable à une reprise reste obligatoire. Un délai dépassé pendant le jeu reste un échec. Cette mesure vise la fin de tâche, sans présumer de la cause des lenteurs.

**Choix de l’iPhone et contrôles de l’écran.** Le [contre-la-montre sur iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/50644541636/job/156302885264) a terminé le démarrage en 86,4 s puis a épuisé le temps restant sans capture exploitable, avant XCTest. Si plusieurs iPhone 18 Pro sont disponibles sur cette version, le [lanceur](../scripts/check-ios-journey.py) préfère celui qui est déjà démarré. Le même identifiant sert à compiler, vérifier l’écran et jouer. La sélection sous iOS 27.2 reste inchangée. Le rapport local `simulator.json` distingue pour chaque capture le délai, la durée et le résultat. Les images de préparation et leurs chemins restent privés. Les cinq minutes de préparation, la limite de 120 s par capture et les contrôles tvOS sont conservés.

**Du podium au rapport XCTest.** Sur iOS 27.0, le [duel](https://github.com/nclsppr/turbomiette/actions/runs/50886276919/job/157070656390) a enregistré un cas réussi en 221,650 s avant de dépasser le délai du parcours. Le [lanceur](../scripts/check-ios-journey.py) distingue le verdict du cas actif de la sortie de Xcode. Il lit les derniers octets disponibles quand Xcode se termine, même si un auxiliaire garde le journal ouvert. Cette situation est reproduite par un test local, sa présence sur le simulateur reste à établir. Le code de sortie, le rapport, les captures et les diagnostics restent obligatoires.

Après la capture d’un podium, les [tests des trois coupes](../Tests/TurboMietteUITests/TurboMietteUITests.swift) utilisent le bouton déjà attendu. Ils vérifient toujours que le bouton est unique et accessible au toucher, avec défilement si nécessaire. La [première promenade](https://github.com/nclsppr/turbomiette/actions/runs/50886276919/job/157070655810) avait cessé de répondre pendant la seconde attente. Lors de la relance, elle avait atteint la deuxième manche.

**SDK des parcours iPhone.** Le [premier essai à la maison](https://github.com/nclsppr/turbomiette/actions/runs/50839541816/job/156907747570) a attendu près de 20 minutes entre le lancement de Xcode et le début de XCTest. La [relance](https://github.com/nclsppr/turbomiette/actions/runs/50839541816/job/156952878678) a réussi sur la même image. Les deux exécutions utilisaient le SDK 27.2 avec le simulateur 27.0. Pour isoler cette variable, la CI emploie désormais Xcode 27.0 pour iOS 27.0 et Xcode 27.2 pour iOS 27.2. Le lanceur compare la version du SDK à la cible avant de choisir le téléphone. Les parcours, les délais et les vérifications tvOS restent inchangés.

**Détection de l’iPhone 27.0 par Xcode.** Lors du [parcours isolé du 20 décembre](https://github.com/nclsppr/turbomiette/actions/runs/50604272193/job/156198899651), le simulateur avait fourni une capture après 228,6 secondes de préparation. Xcode ne listait ensuite aucune destination iOS concrète et a quitté avec le code 70 avant XCTest. Le [lanceur](../scripts/check-ios-journey.py) accorde jusqu’à 180 secondes à Xcode pour retrouver le même iPhone pendant les 30 minutes du parcours. Les nouveaux jalons distinguent la création du processus, la première sortie, la création du rapport et une éventuelle destination introuvable. Le contrôle échoue si Xcode ne trouve pas le simulateur. Les tests de la version 27.2, la compilation et tvOS conservent leurs délais.

**Avant la connexion XCTest.** Lors de la [promenade du 19 décembre](https://github.com/nclsppr/turbomiette/actions/runs/50513187648/job/155883971406), le processus de test a démarré sans atteindre le premier cas XCTest. La collecte des diagnostics du simulateur a dépassé son délai. Le [suivi iOS](../scripts/check-ios-journey.py) demande une sortie sans mise en mémoire tampon à Xcode et distingue désormais ces étapes dans les avis de la CI et dans `progress.txt`. Ces avis ne valident aucun parcours et ne déclenchent aucune nouvelle tentative. Si le simulateur cesse de répondre avant l’émission des messages, le point d’arrêt peut rester inconnu.

## Sable et copeaux sur les reliefs extérieurs du Web

Dans Pelle Position et Seau express, la roue encore sur le sable projette les grains depuis le sol même si la caisse monte sur la planche. Le [test de contact](../web/scripts/test-contact.mjs) isole un essieu à cheval sur le bois et le sable avec Lola. Au premier rebond, le centre du grain retrouve une hauteur de 0,012 unité de scène. Avant correction, la même pose à 60 Hz donnait 0,147.

Le [rendu](../web/src/race-effects.js) tient aussi compte des pentes de la planche et de la racine de Miettes en sous-bois et du Grand détour. Comme pour les rampes de la chambre, il calcule la hauteur de départ et la montée éventuelle au lancement du copeau. Le test compare le bas des particules aux triangles des décors à 60 et 120 Hz, en qualité normale et allégée. Les textures, le nombre maximal de particules et les règles de conduite restent inchangés.

Sur les deux parcours en forêt, le test reproduit aussi une réception à cheval sur chacun des flancs de la racine, dans les deux sens et les deux qualités de rendu. La roue sur la terre projette les feuilles au ras du sol pendant que celle sur le bois lance ses copeaux depuis la pente.

## Deux équipages dans le garage Web

Quand deux joueurs s’inscrivent, une étiquette cyan désigne le pilote J1 et une jaune le pilote J2. Les deux boutons 3D portent aussi le nom de leur place. En Duel express, la règle commune de vitesse et d’adhérence remplace uniquement les notes. Les portraits conservent le nom du bolide et celui de Pampy pour Malia. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) choisit deux fois Malia, passe de l’anglais au français et vérifie le retour des notes en coupe.

## Départ au turbo et braquage en saut sur le Web

Le jet des buses peut apparaître dès le premier intervalle d’émission avec turbo, même sous 80 cm/s. Ce seuil reste celui des projections des pneus en roulage. Le [test de contact](../web/scripts/test-contact.mjs) distingue le jet seul du jet accompagné de grains dans les deux qualités, et contrôle la cadence entre deux émissions.

Quand un bolide quitte le sol, les roues avant se redressent progressivement et les regards de l’équipage reviennent dans l’axe, comme dans `VehicleMotion.swift`. Les pneus continuent de tourner. Le suivi du cap reste actif, pour que la rotation en vol ne provoque pas un coup de volant à la réception. Le [test des mouvements](../web/scripts/test-vehicle-motion.mjs) vérifie le saut en virage, le passage de ±π, les poses de Malia et Pampy, la compression et la reprise du braquage à 30, 60 et 120 Hz.

## Feux stop et mouvements entre deux images Web

Le moteur met à jour la conduite à 120 Hz et la démonstration à 60 Hz. Sur un écran plus rapide, deux images peuvent donc montrer le même instant. Les feux stop des concurrents gardent alors leur état, les roues et la suspension leur pose. Au prochain changement de vitesse, le calcul utilise le temps de course écoulé. Le frein du joueur reste immédiat et les bolides continuent de rouler après l’arrêt du chronomètre à l’arrivée.

Le [test des feux](../web/scripts/test-car-lights.mjs) compare les matériaux et les mouvements des concurrents pendant vingt secondes dans la cuisine à 120, 144 et 240 Hz simulés, puis la démonstration à 60 et 120 Hz. Il couvre les huit modèles et le changement de phase. Ces fréquences sont des entrées de test. La cadence sur appareil reste à mesurer.

## Jets de turbo des adversaires sur le Web

En vue pilote, le jet bleu à l’arrière du bolide qui précède signale son accélération au turbo. En vue aérienne, les adversaires partagent les 60 particules des joueurs, ou 20 en qualité allégée. Les roues et les buses des joueurs passent en premier. Les rivaux occupent seulement les places libres sans décaler les émissions des roues, même en duel ou au passage en qualité allégée. Les bolides hors champ écartés par le rendu, en chute, en secours ou hors course cessent d’émettre.

Changer de caméra efface les anciennes trajectoires pour garder le pare-brise dégagé. La réduction des animations coupe les jets dans les deux vues. Le [test de contact](../web/scripts/test-contact.mjs) vérifie la position de la buse en pente, le passage entre les vues, la priorité des projections de neige quand la réserve est pleine et le rebond d’un grain de sable à côté d’un jet dans Seau express. Le [test du duel](../web/scripts/test-duel-markers.mjs) compare les positions des particules des deux joueurs avec et sans adversaires au turbo.

## Stabilité des gouttes au milieu du peloton Web

Toutes les particules de contact partagent une géométrie. Sur la confiture, un seul adversaire au turbo pouvait faire passer le total de 24 à 25 puis à 24 particules. Les gouttes du joueur devenaient anguleuses pendant une image. Quand les effets des joueurs tiennent dans les 24 places à 20 triangles, les jets adverses les plus anciens disparaissent en premier. Le lot reste limité à 480 triangles. Les grandes gerbes des joueurs et le profil allégé conservent leur forme à 8 triangles.

Le [test de contact](../web/scripts/test-contact.mjs) compare la position de chaque particule du joueur sur le café, la confiture et l’huile, seul puis avec un et cinq rivaux au turbo. Il vérifie aussi la forme des gouttes et l’âge des jets conservés après plusieurs tours de la réserve.

## Les neuf manches dans le choix des coupes Web

Après « Modes de jeu » puis « Coupes », chaque vignette numérotée porte le nom de la manche. On peut ainsi distinguer les trois spéciales des trois circuits en promenade au toucher, sans survol. Les noms viennent du catalogue, dans l’ordre des courses. Quand le texte agrandi manque de place, les noms passent à côté des images. La description accessible du bouton annonce déjà les trois noms et leur ordre.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie les légendes françaises et anglaises, les plans de repli, les tracés des spéciales et la séparation entre le texte et les images. Le [test de chargement](../web/scripts/qualify-garage-loading.mjs) ouvre le choix avant que le catalogue soit disponible et vérifie les neuf légendes et le maintien du focus à son arrivée.

## Les projections entre deux pas du moteur Web

Pour doser les projections, chaque essieu conserve l’accélération de la dernière mise à jour de la course. Si deux images représentent le même instant, la force du jet reste stable pendant que les particules déjà lancées poursuivent leur vol. Un changement de caméra efface la mesure. Les pneus, les feux et les suspensions utilisent ainsi le même temps de course.

Le [test de contact](../web/scripts/test-contact.mjs) rejoue le départ de Malia dans la cuisine. À 0,4 seconde de course, la troisième miette montait environ 7 % plus haut à 240 Hz simulés qu’à 120 Hz. Le test compare la hauteur de son arc à 120, 144 et 240 Hz, puis compte les grains lors d’un dérapage à accélération constante jusqu’à 360 Hz simulés. Ces essais ne mesurent pas la fréquence d’un écran physique.

## Voir la route en rattrapant le fantôme Web

En contre-la-montre, le fantôme du record ou du défi s’estompe à proximité du bolide. Les seuils de masquage restent à 12 unités en vue haute et 53 en cockpit. Sur les 40 unités suivantes, l’opacité passe progressivement de 0 à 64 % avec une pente nulle aux deux extrémités. À mi-distance, elle vaut 32 %. La distance seule commande le fondu, y compris lors d’un changement de caméra en pause. Les deux passes partagent toujours la même géométrie.

Depuis `web`, `node scripts/test-ghost-art.mjs` vérifie les modèles de base et Studio, les deux niveaux de détail, le rapprochement et l’éloignement dans les deux vues, le masquage et la réactivation. Pour le contrôle visuel, rattraper son propre temps sur la table du petit déjeuner et vérifier que le fantôme se confond progressivement avec la route, puis reprend sa teinte en s’éloignant.

## Retrouver le fantôme sur le plan de pause Web

Lorsqu’un fantôme passe sur une porte, son visage pouvait disparaître sous le numéro. Sur le plan de pause du contre-la-montre, le fantôme du record ou du défi se décale maintenant si un autre repère occupe sa place. Un trait le relie alors à sa position, même quand les deux bolides se superposent. En course, la mini-carte garde la priorité au joueur et aux numéros pour éviter les déplacements brusques.

Le [test de la mini-carte](../web/scripts/test-minimap.mjs) vérifie les trois portes, l’arrivée et la position du joueur sur chacun des six circuits, avec un record personnel puis un défi reçu. Le [parcours de partage](../web/scripts/qualify-sharing.mjs) contrôle aussi les pixels du fantôme sur le plan de pause.

## Le fantôme sous les feuilles et la neige du Web

En contre-la-montre sur **Miettes en sous-bois** et **Mon beau dérapage**, la caméra aérienne peut projeter une feuille ou un flocon sur le bolide du record. Le décor utilise la place libre du second joueur pour réduire les particules devant la silhouette. La surface dégagée suit l’opacité du fantôme. Si on le désactive, les particules retrouvent leur taille sans attendre la reprise de la course.

Le [test des décors](../web/scripts/test-track-culling.mjs) vérifie la projection à deux hauteurs, le fondu, les deux niveaux de détail et la désactivation en pause. Les trajectoires du vent et de la neige, les deux places du duel et les budgets de dessin restent identiques.

## Reprendre la course avec un pare-brise dégagé sur le Web

Après une pause, le temps de la première image vaut zéro. Le changement de caméra conservait alors le dégagement de la vue précédente pendant une image. Les feuilles et les flocons restent à leur position de pause, mais leur taille dépend immédiatement de la nouvelle caméra. Au retour en vue aérienne, la zone dégagée suit à nouveau les bolides. Le mode de réduction des mouvements garde la météo coupée.

Le [test de visibilité](../web/scripts/test-track-culling.mjs) place la caméra à 30 cm d’une particule et vérifie dans les deux profils sa disparition au pare-brise, l’absence de nouvel envoi si la vue reste fixe et le retour exact du champ aérien. Sur deux reprises locales avec Baron, Chromium WebGL 2 logiciel en profil allégé donne avant et après 67 appels et 90 736 triangles en forêt, 105 appels et 171 541 triangles au jardin. Les deux images aériennes restent identiques au pixel près. Ces relevés portent sur deux poses fixes.

## Empreintes et écrans rapides sur le Web

Dans le sable, la terre et la neige, les [empreintes](../web/src/tire-prints.js) vieillissent au rythme des positions de l’essieu. Quand un écran rapide affiche plusieurs fois la même position, le dessin et l’opacité restent fixes. Les grains déjà en vol continuent leur course. Un retard d’affichage supérieur à 150 ms interrompt le tracé et une baisse de qualité limite immédiatement le nombre de marques à 24 au lieu de 48.

Le [test de contact](../web/scripts/test-contact.mjs) compare les sommets et l’opacité à chaque instant de course à 120, 144 et 240 Hz simulés, puis en démonstration à 60 et 120 Hz. Sur un relevé local de 16 secondes avec Malia au square à 240 Hz, 1 118 images répétaient une position avec des traces visibles. Le tampon de couleur demandait 1 048 mises à jour pendant ces répétitions et n’en demande plus aucune. Ce relevé mesure les demandes d’envoi de Three.js, sans chronométrage du GPU.

## Lire une porte sous le bolide en pause sur le Web

Sur le [plan de pause](../web/src/minimap.js), la flèche du pilote pouvait masquer le numéro, la coche ou le damier. En cas de chevauchement, un trait sous les badges relie le bolide à sa flèche décalée, qui conserve son cap. Le losange de l’autre joueur, la couronne et le fantôme tiennent compte de cette nouvelle place. La mini-carte en mouvement garde sa position directe. Le duel réutilise les deux mêmes canevas.

Le [test de projection](../web/scripts/test-minimap.mjs) place le pilote sur les trois portes et la ligne des six circuits et des trois spéciales, puis les deux pilotes sur une même porte. Le [contrôle Chromium](../web/scripts/qualify-race-effects.mjs) compare les pixels des badges à ceux du parcours dégagé et vérifie la concordance des deux cartes loin des portes.

## Choisir un parcours avec le texte agrandi sur le Web

Le garage gardait des libellés de 12 ou 13 pixels sur téléphone même avec le texte à 200 %. Les [choix de parcours](../web/src/studio.css) suivent maintenant la taille de texte du navigateur. Quand trois colonnes deviennent trop étroites, le garage place chaque nom entre sa vignette et son numéro de manche. En paysage étroit, le mode dispose de sa propre ligne pour éviter de couper « Championnat ». La liste peut nécessiter un défilement vertical.

Les flèches haut et bas suivent la colonne. Gauche et droite permettent toujours de revenir de la première spéciale à la dernière et inversement. Le [test du garage](../web/scripts/qualify-mode-menu.mjs) vérifie à 200 % les noms, les numéros de manche, le retour du focus après rotation, la sélection conservée et l’accès au départ. En local sous Chromium et WebKit, les contrôles de taille en français et en anglais donnent au moins 24 pixels à 200 % sur les quatorze formats simulés de 320 × 480 à 1 440 × 900, dont 540 × 320 en paysage.

## Atteindre le dernier circuit en duel sur le Web

À 200 % en paysage, le haut du panneau des parcours restait fixe même quand les six lignes dépassaient la hauteur de l’écran. À 568 × 320 en duel, la touche Fin plaçait alors le focus sur le dernier circuit hors champ. Le [garage](../web/src/ui.js) garde désormais le panneau fixe seulement quand il tient entre les deux marges de six pixels. Sinon, la page défile avec le choix en cours. Le pilote peut parcourir les circuits sans changer sa sélection.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie en duel le dernier bouton et son contour de focus après la touche Fin. En local, le parcours du menu passe dans Chromium et WebKit. Sur huit formats simulés en français dans Chromium, à 100 et 200 % avec et sans les réglages ouverts, les douze cas de choix hors écran ou de contour rogné disparaissent.

## Miettes sur le bord de la tartine et des règles sur le Web

La table et le pain utilisent les mêmes couleurs de miettes. À l’approche du pain ou d’une règle, le bolide se soulève avant le passage de l’essieu arrière. Les [projections](../web/src/race-effects.js) partent désormais du niveau de chaque pneu quand le moteur indique la table ou la tartine. Sans cette information, les anciens moteurs gardent la hauteur du châssis. La trajectoire du bolide, la caméra et les jets de turbo restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) couvre une réception à cheval sur la croûte dans les deux sens et les approches de Lola à 60 et 120 Hz simulés. Dans une course locale avec la graine 42 à 120 Hz en qualité normale, 14 des 682 miettes émises sur la table partaient plus de 0,02 unité trop haut. Après correction, toutes partent au ras de la table avec la garde prévue de 0,026 unité. Le maximum de particules visibles reste de 16 dans ce relevé et de 8 en qualité allégée.

## Roues sur les rampes et après la ligne d’arrivée sur le Web

Dans **Dodo Rodéo**, les roues arrière sont encore sur la pente quand l’avant du bolide atteint le lit. Les [copeaux](../web/src/race-effects.js) partent de cette pente et les fibres du matelas restent à sa hauteur quand le nez plonge dans la descente. Le passage sous la rampe conserve sa garde. Le [test de contact](../web/scripts/test-contact.mjs) compare les départs de particules aux deux reliefs du modèle 3D pendant une course de Lola à 60 et 120 Hz simulés, en qualité normale et légère. Il couvre aussi les anciens moteurs sans information par roue.

Après la ligne, le chrono de course se fige. Le [mouvement des bolides](../web/src/vehicle-motion.js) suit alors le temps de décélération fourni par le moteur. Les roues, le freinage et les suspensions restent synchronisés quand plusieurs images affichent la même position. Le [test des feux et des poses](../web/scripts/test-car-lights.mjs) compare les adversaires en démo à 60, 120 et 240 Hz simulés jusqu’au podium. Les limites de particules, les temps de course et la physique restent inchangés.

## Lire le nom de la coupe en remontant la liste

Sur un écran très court avec le texte à 200 %, la carte d’une coupe peut dépasser la hauteur du menu. En remontant depuis **Coupe des flocons**, on voyait les trois manches de **Coupe en promenade** sans toujours voir le nom de la coupe. Le [sélecteur](../web/src/mode-menu.js) aligne le haut des cartes trop grandes avec la liste. Pour les autres, il conserve le défilement minimal.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie que le nom complet de la coupe qui reçoit le focus est visible à 320 × 320, au clavier puis avec une manette simulée. La liste reste défilable pour consulter chaque manche.

## Empreintes après la ligne sur le Web

Dans **Mon beau dérapage**, les traces de pneus disparaissaient toutes à la première image de décélération. Les [empreintes](../web/src/tire-prints.js) déjà au sol continuent désormais de pâlir dans la neige, la terre et le sable. Pendant la décélération, aucune nouvelle empreinte ne se forme. La pause conserve les empreintes, le podium les efface. Le budget reste de 48 empreintes en qualité normale et 24 en qualité légère, à partager entre les deux joueurs en duel.

Le [test des contacts](../web/scripts/test-contact.mjs) franchit la ligne avec Baron Beurre sur la neige et dans les spéciales **Seau express** et **Le grand détour**. Il suit aussi les quatre pneus arrière en duel pendant la pause et la décélération, dans les deux profils.

**Premier tableau de bord des coupes sur simulateur.** Lors du [parcours de promenade sous iOS 27.2](https://github.com/nclsppr/turbomiette/actions/runs/50962752781/job/157336372169), XCTest a commencé à chercher « Pelle Position » à 351,86 s. La scène avait déjà signalé une première mise à jour. Le titre est resté introuvable pendant les 45 s prévues. Aucune capture ne permet de déterminer quel écran avait pris sa place.

Les tests de la maison et de la promenade utilisent désormais sur les deux versions d’iOS la synchronisation auparavant réservée à 27.0. En démonstration sur simulateur de débogage, la première manche attend la lecture du tableau de bord. Le test autorise alors le départ par la notification propre à cette ouverture. Dans **Coupe en promenade**, la forêt et le jardin attendent aussi la lecture de leur propre tableau de bord. La commande qui charge la manche suivante peut rendre la main après le début de la course. Chaque départ utilise le numéro de la manche et l’identifiant du test. Dans la maison, la chambre reste libre, car le contrôle se termine en course.

Le journal distingue chaque autorisation de départ. Pour reconnaître une coupure Metal en forêt, le test exige désormais aussi le signal de départ de la deuxième manche après lecture du tableau de bord. Les délais, les captures et les vérifications de podium restent inchangés. Cette synchronisation est réservée au simulateur iOS en débogage. Le [dernier dépassement de délai](https://github.com/nclsppr/turbomiette/actions/runs/51232594185/job/158333814858) n’a pas livré de rapport permettant d’en déterminer la cause.

**Lire l’état du turbo à pleine charge sur iPhone.**

La [capture de la cuisine sur simulateur iOS 27.0](https://github.com/nclsppr/turbomiette/actions/runs/50972934653/artifacts/17519073063) montre « En atte… » devant 100 % sur la jauge de 70 points. Sur les commandes compactes, l’état et le pourcentage occupent une seule ligne quand les deux tiennent à leur taille naturelle. Sinon, l’état passe au-dessus du pourcentage. La barre et les touches restent ancrées en bas. Le panneau tvOS garde sa présentation.

Le contrôle des traductions compare séparément l’état affiché et la lecture VoiceOver. Il couvre le turbo indisponible à 100 % en français et en anglais ainsi que « Aspiration ×2 » en duel. En dérapage, le texte d’aide Apple s’affiche séparément de l’état de la jauge.

**Première manche de la Coupe en promenade sur simulateur.** Sous iOS 27.0, le pilote Metal a perdu sa connexion après l’affichage de Pelle Position. Le test attend désormais le signal du moteur et le journal ne contient plus les interrogations de l’ancien bouton de podium. La reprise exige les quatre jalons de la première manche dans l’ordre, son titre, « COUPE 1/3 », le tableau de bord du joueur et le retour en portrait. Le rapport Metal doit toujours correspondre au processus de l’application identifié dans le résultat Xcode et dater de l’intervalle entre le tableau de bord et le retour en portrait. Un seul nouvel essai complet sur simulateur neuf avec la même compilation reste possible. Un deuxième échec reste bloquant. Les tests Python vérifient ces conditions localement. Seul un parcours réussi dans Xcode valide la coupe.

**Caméra après reprise sur iPhone simulé.** Pendant le [retour en vue pilote dans la cuisine](https://github.com/nclsppr/turbomiette/actions/runs/51269908369/job/158387699505), XCTest a perdu le bouton au moment de traiter les interruptions. Il cherche toujours un bouton unique et utilisable, contrôle que ses 44 × 44 points sont à l’écran puis touche une seule fois son centre mesuré dans le repère de l’app. Le test vérifie la valeur de la caméra et la présence de la mini-carte avant et après le toucher.

**Ouverture de Promenade et du contre-la-montre.** Les rapports de la [deuxième tentative](https://github.com/nclsppr/turbomiette/actions/runs/51269908369/attempts/2) passaient de la demande d’ouverture au délai épuisé. Le journal distingue désormais le lancement, la connexion de XCTest et l’attente de stabilité initiale. Les attentes des commandes en course restent séparées. Le contre-la-montre s’appuie sur le contrôle de présence de Jouer déjà effectué par le menu. Les délais et les critères de réussite restent inchangés.

**Caméras en promenade sous iOS 27.0.** Le test de retour en vue pilote a déjà vérifié la présence du bouton de caméra, sa valeur et la disparition de la mini-carte. Il utilise maintenant le bouton sans répéter l’attente de présence. Le contrôle de cible unique, le toucher, les deux vues, les six circuits et les délais sont conservés. Le rapport distingue l’ouverture de la pause, la bascule, la reprise en vue aérienne et le retour en vue pilote avant la fermeture de l’app.

## Revoir une manche de coupe sur iPhone

Sur le podium compact, la fin de la zone défilante coupait le bouton **Revoir le temps fort**. La commande rejoint **Retour au garage** sous le bouton principal. En mode confort, elle propose toujours les trajectoires fixes. Les tailles de texte d’accessibilité conservent la liste défilante et tvOS utilise son propre panneau.

La ligne d’arrivée pouvait encore occuper l’écran quand le test de la Coupe des flocons détectait déjà les commandes. Sur simulateur iOS, le test examine le panneau bleu et l’action jaune dans l’image redressée. Il conserve la première image lisible, avec deux nouvelles lectures possibles pendant le fondu de 0,55 s dans le délai initial. Si la dernière échoue, il joint l’image au diagnostic et signale l’échec. Le premier podium vérifie aussi que le bouton de relecture répond.

Le contrôle Swift `scripts/check-cockpit-geometry.swift` distingue un panneau complet d’un fond bleu seul, d’une bande jaune seule et d’une image tronquée. Les essais locaux sur les captures de la CI précédente reconnaissent cinq podiums et écartent la vue sur la neige. La présentation réelle de la nouvelle version reste à contrôler sur simulateur et sur appareil.

## Temps du cockpit partagé par Apple et le Web

Le [cockpit Swift](../Sources/TurboMietteCore/RaceCockpitCamera.swift) calcule le temps écoulé entre deux positions du moteur. Sur Apple, la démonstration à 60 Hz pouvait redresser le volant entre deux pas sur un écran à 120 Hz. Le rendu de la même position conserve maintenant le volant, l’inclinaison et le champ de vision. Le [monde RealityKit](../Sources/TurboMiette/RaceWorld.swift) et le [pont Web](../web/Bridge/RaceBridge.swift) appellent le même calcul. Après la ligne, le temps de décélération prolonge le mouvement du volant.

Les [tests Swift](../Tests/TurboMietteCoreTests/RaceCockpitCameraTests.swift) comparent les poses de Malia sur **Dodo Rodéo** en conduite manuelle et en démonstration jusqu’à 240 Hz. Sur **Mon beau dérapage**, ils vérifient avec Baron Beurre que le volant reste immobile pendant la pause et reprend son mouvement au prochain pas du moteur. Le [test WebAssembly](../web/scripts/test-race-camera.mjs) rejoue ces deux situations.

## Volant du cockpit sur les écrans rapides du Web

À 144 ou 240 Hz, le navigateur peut dessiner plusieurs fois la même position. Entre deux pas du moteur, le volant se redressait et la caméra poursuivait son mouvement. Le [pont Web](../web/Bridge/RaceBridge.swift) avance désormais le cockpit du temps simulé par le moteur. Après la ligne, il inclut le temps de décélération. Le cadrage du duel et la conduite restent inchangés.

Le [test du cockpit](../web/scripts/test-race-camera.mjs) compare les positions, le cap, le volant, le compteur, le champ de vision et la direction du regard dans **Dodo Rodéo** à 120, 144 et 240 Hz. En démonstration, la référence est à 60 Hz. Dans **Mon beau dérapage**, le test vérifie aussi que le volant revient après la ligne au pas suivant, sans bouger pendant une pause.

## Flèches et noms du duel sur écran tactile large

Sur **Dodo Rodéo** à 1 024 × 320, la flèche de Lola pouvait passer sous une touche de Malia quand les deux bolides s’éloignaient. La [caméra du duel](../web/src/race-camera.js) tient compte des 81 pixels du tableau de bord et des 96 pixels des touches mesurés dans cette configuration. Elle réserve 25 pixels de chaque côté pour les flèches. Si les commandes laissent trop peu de place, elle limite le recul et centre la vue entre elles. Les boutons conservent leurs dimensions et le cadrage du moteur reste inchangé.

Le [test des repères](../web/scripts/test-duel-markers.mjs) rejoue la séparation des pilotes sur les six circuits à 320 pixels de haut, en largeurs 560, 1 024 et 1 200, avec une variante qui réserve 34 pixels au bord inférieur. Il vérifie les noms et les flèches, le cadrage au départ et le retour en solo.

## Reprendre la vue pilote sur petit écran

Si le chargement du cockpit échoue, « Réessayer » remplace « Vue ». Dans la Coupe Maison à 320 × 568 et à 200 % de texte, le bord droit de « Pause » atteignait 410 px. La [rangée d’actions](../web/style.css) peut maintenant se répartir sur deux lignes pendant cette erreur. Après la reprise, les deux boutons retrouvent leur place côte à côte.

En portrait à partir de 480 px de haut, sur les écrans de 510 px de large au maximum dont la largeur ne dépasse pas les trois quarts de la hauteur, la jauge de turbo, le guide et la mini-carte se placent au-dessus des touches. Le numéro et la plaque de la porte restent dégagés. Le [parcours de reprise](../web/scripts/qualify-resilience.mjs) simule l’échec de chargement, vérifie la cible de chaque bouton à 200 % puis contrôle le retour du cockpit. Les essais de visibilité des portes couvrent aussi 320 × 480 et 360 × 540.

## Lire les objectifs du Grand Prix en vue pilote

À 320 × 480 avec le texte à 200 %, la première consigne de Lola recouvrait « Partez ! » puis la flèche de la première porte. Sans les repères de porte, elle descendait sur la jauge de turbo et la mini-carte. En paysage à 480 × 320, elle atteignait les touches de conduite.

Sur les écrans de 640 px de large au maximum, la [consigne](../web/style.css) dispose de plus de largeur et conserve sa taille de texte. Elle utilise la police condensée du jeu jusqu’à 360 px de haut. En portrait court, « Partez ! » occupe temporairement la place du guide. À 320 × 480, le bas de la consigne passe de 329 à 235 px dans Chromium avec les repères activés. La flèche commence à 270 px.

Le [test du Grand Prix](../web/scripts/qualify-grand-prix.mjs) vérifie le départ à 200 % puis les rotations sur six formats tactiles simulés, avec et sans repères. Il contrôle la position de la consigne, du chrono, des boutons, de la carte et de la jauge.

## Retrouver ses objectifs en pause sur le Web

Dans le Grand Prix en solo, la [pause](../web/src/grand-prix.js) permet de relire la consigne du pilote et les trois objectifs du chapitre sans laisser courir le chrono. Si la consigne reprend un objectif, elle le met en évidence dans la liste. Les étoiles indiquent les réussites de la tentative en cours. Le palmarès reste mis à jour au podium.

La carte et les objectifs se partagent la largeur disponible ou passent sur une colonne quand le texte grandit. La manette permet de parcourir les longues listes et les actions restent accessibles. Le jeu ne reconstruit cette liste qu’à l’ouverture de la pause, à partir des informations déjà transmises par le moteur.

Le [test du Grand Prix](../web/scripts/qualify-grand-prix.mjs) vérifie la lecture à la manette à 200 % dans la cuisine, la première étoile de la forêt et la consigne suivante en anglais, puis l’absence de ces objectifs lors de la reprise d’une coupe.

## Étoiles du Grand Prix dans le garage Web

Les six vignettes indiquent les étoiles déjà gagnées par le profil actif. Le même calcul alimente la fiche du profil et la rangée de circuits. Les étoiles pleines se distinguent des contours même en couleurs forcées. Quand les vignettes passent en liste, les étoiles se placent à droite du nom. Le lecteur d’écran conserve le nom de la piste et annonce le score avant le repère des portes.

Seul le palmarès enregistré compte dans le garage. La pause garde les objectifs de la tentative en cours. Les icônes sont dessinées en SVG dans les boutons, sans nouvelle texture ni modification de la scène 3D.

Le [parcours Grand Prix](../web/scripts/qualify-grand-prix.mjs) restaure six scores depuis la sauvegarde secondaire, passe de J2 à Invité puis à J2, vérifie les deux langues et le texte à 200 %, et contrôle que les étoiles disparaissent en coupe.

## Garder ses repères sur les cartes Web

En pause, la flèche du pilote laisse visibles le numéro de la porte, le chevron de direction et les panneaux de sol. Un trait relie la flèche à sa position réelle quand elle doit s’écarter. La carte de course garde son placement direct. Le [test des mini-cartes](../web/scripts/test-minimap.mjs) place le pilote sur les repères de chacun des neuf tracés et contrôle l’écart, le cap et l’ancrage. Le masque des panneaux utilise le fond de carte existant.

Dans le garage, les affiches et plans agrandis du [Grand Prix](../web/scripts/qualify-grand-prix.mjs) indiquent les étoiles du profil actif. Pour les [spéciales et la Coupe des flocons](../web/scripts/qualify-collection.mjs), le bandeau sous la carte donne le nombre de tours, la consigne et la mention « Terminé » pour les manches déjà réussies. Les flèches permettent de lire les trois consignes sans changer le départ. Lorsque le texte grandit sur un téléphone en paysage, les commandes se répartissent sur deux rangées à côté du plan.

Ces éléments restent en dehors de la surface de zoom. Ils réutilisent les informations du garage sans nouvelle texture, sans modifier les portes, les tracés ni la simulation.

## Cartes compactes et vue pilote sur le Web

Quand les commandes prendraient trop de place à côté du titre, le garage lui réserve toute la largeur. Sur les cartes empilées, la consigne vient entre la carte et les boutons. Le joueur peut toucher de nouveau la flèche au même endroit quand la consigne change de longueur. Sur les écrans larges de faible hauteur, les commandes restent à côté de la carte.

Les essais du [garage](../web/scripts/qualify-collection.mjs) passent les trois spéciales en revue en français et en anglais, à 200 %, de part et d’autre du seuil de 450 × 414 pixels. Ils vérifient la cible du prochain appui, la place du titre et l’absence de défilement avant zoom. Le [Grand Prix](../web/scripts/qualify-grand-prix.mjs) contrôle aussi le plan avec les étoiles du profil à 451 × 415 pixels.

En vue pilote, la gerbe d’étincelles du bolide masqué s’arrête même si le changement de caméra intervient en pause. Le [test des contacts](../web/scripts/test-contact.mjs) suit la version du tampon de positions sur 30 images à 120 Hz dans les deux profils de rendu. Il vérifie que la gerbe ne réapparaît en vue haute qu’au dérapage suivant. Cette vérification porte sur les données préparées par le jeu, sans mesure du temps GPU.

## Portes lisibles dans l’aperçu pas à pas sur le Web

Avec les mouvements réduits ou le mode calme, chaque appui place la miniature sur le tronçon en cours. Le calcul réserve la place des numéros, des coches, du halo de la cible, du damier, des flèches et des étiquettes de surface. Sur les six tronçons trop serrés de la cuisine, de la chambre et du garage, un trait bicolore relie le bolide au point du tracé dont il garde le cap. Ce calcul se fait au changement d’étape. La lecture animée suit toujours les points du moteur.

Au clavier ou à la manette, le zoom prend pour centre le bolide visible ou le duo. Sans miniature, il garde le centre du plan. Un clic ou un appui tactile conserve le point visé.

Le [test du plan](../web/scripts/test-minimap.mjs) vérifie les 37 arrêts des six circuits, des trois spéciales et du sprint. Le [parcours du menu](../web/scripts/qualify-mode-menu.mjs) contrôle le zoom à l’arrivée de la cuisine à 320 × 480, puis le raccord du trait au duo dans la chambre après le changement de carte.

## Pause sur un repère du plan Web

En lecture animée, la pause et le zoom peuvent tomber exactement sur un numéro de porte, une flèche ou un damier. Dans ce cas, la miniature se décale et son trait s’arrête au bord du repère, y compris au départ et à l’arrivée du sprint. L’agrandissement au clavier vise la miniature après ce déplacement. La reprise retire le trait et rétablit immédiatement la position et le cap d’origine.

Le placement se calcule uniquement à l’arrêt, sans nouvelle texture ni travail supplémentaire par image. Le [test de géométrie](../web/scripts/test-minimap.mjs) vérifie le tracé par pas de deux unités du dessin ainsi qu’à chaque extrémité des 37 tronçons. Le [parcours du garage](../web/scripts/qualify-collection.mjs) interrompt aussi la lecture avant sa première image, par le bouton de pause ou le zoom, puis vérifie la reprise.

## Les copeaux suivent la roue arrière au sommet des bosses

Dans le square et la forêt, le châssis peut déjà être à plat alors que la roue arrière roule encore sur la pente. Le [rendu Web](../web/src/race-effects.js) fait partir les copeaux à 0,026 unité au-dessus de la planche ou de la racine mesurée sous cette roue. Le calcul réutilise la hauteur déjà lue, sans nouvelle particule ni modification de la conduite. Si le moteur indique seulement le matériau central, les projections gardent leur hauteur d’origine.

Le [test de contact](../web/scripts/test-contact.mjs) compare le point de départ au maillage 3D à 60 et 120 Hz, en qualité normale et allégée, sur les deux circuits ainsi que dans **Seau express** et **Le grand détour**.

## Retrouver sa prochaine manche dans le menu Web

Dans **Modes de jeu**, une indication de reprise sur **Coupes** signale qu’une série est en cours pour le profil actif. Ouvre **Coupes** pour voir les trois itinéraires. Sur chaque coupe commencée, une coche remplace le numéro des manches courues. La prochaine vignette est encadrée et son titre souligné. Le nom du circuit et la manche figurent aussi dans le texte du bouton, lisible au lecteur d’écran. La reprise du championnat reste sur sa propre carte.

Choisir la carte place le focus sur **Reprendre** dans le garage. Il faut encore valider ce bouton pour retrouver les pilotes sauvegardés et lancer la manche. L’autre départ reste disponible. Les repères suivent les sauvegardes des autres onglets et restent absents en démonstration et pour l’invité.

Le [parcours des profils](../web/scripts/qualify-grand-prix.mjs) vérifie la reprise de J2 depuis la copie de secours, la confidentialité entre profils, un score refusé par le moteur et la mise à jour de la carte sans perte du focus. Il couvre aussi le français et l’anglais avec du texte agrandi.

## Avancement de la préparation du circuit Web

Sous l’affiche de départ, une jauge indique les étapes terminées pendant le chargement. Le jeu compte le circuit, chaque bolide, le cockpit s’il est demandé, les deux groupes de marquages et l’assemblage de la scène. La longueur de la barre représente le nombre d’étapes traitées. Leur durée varie selon les fichiers et l’appareil. La jauge reste immobile pendant une attente et disparaît avant le compte à rebours. Elle n’ajoute ni texture ni travail à chaque image de course.

Le [test de reprise](../web/scripts/qualify-resilience.mjs) retient le modèle de la chambre entre les manches. Il vérifie que les deux dernières étapes restent en attente, que la jauge ne masque pas le texte et qu’elle revient à zéro. En cas d’échec, le [test public](../web/scripts/qualify-browser.mjs) relève aussi les étapes terminées et le nombre de ressources graphiques encore en transfert. Il consigne les chemins sans paramètres et les durées des douze plus anciennes requêtes en cours.

Lors du [premier essai Chrome de la PR nº 202](https://github.com/nclsppr/turbomiette/actions/runs/50852770443/job/156953865855), le délai a expiré sur l’affiche de la cuisine. La relance sur la même version et les trois tours en local avec les fichiers publics ont réussi. Ce premier rapport ne permet pas d’isoler la cause.

## Retour au garage pendant la préparation Web

Pendant le chargement du circuit, **Pause**, **Échap**, **P** ou **Menu** à la manette donnent accès à **Reprendre** et à **Retour au garage**. Si le circuit arrive pendant la pause, les commandes habituelles et la carte deviennent disponibles. Le compte à rebours reste arrêté et le choix de retour garde le focus. Une perte de visibilité continue de suspendre la course au départ.

Quitter libère la reprise de coupe même si le modèle reste en attente. Le moteur ignore les réponses tardives d’une session quittée. Le [parcours Grand Prix](../web/scripts/qualify-grand-prix.mjs) retient la chambre, quitte puis reprend depuis la copie de secours de J2. Le lien de spéciale reste intact jusqu’au départ réussi. Le [parcours de résilience](../web/scripts/qualify-resilience.mjs) couvre le clavier, la manette et le passage du menu de chargement à la pause en course.

## Gouttes de confiture sur Tartines en cavale (Web)

La roue arrière peut déjà quitter la flaque alors qu’une goutte repart vers la partie la plus épaisse. Le jeu évalue le relief de la pulpe au départ et à la fin du vol. Il relève la trajectoire si nécessaire et oriente la goutte selon sa pente. Le calcul se fait à l’émission dans la réserve existante, sans lancer de rayon en course. La surface de conduite et la physique restent inchangées.

Le [test de contact](../web/scripts/test-contact.mjs) compare les centres des gouttes au maillage décodé de la cuisine à 60 et 120 Hz, en rendu normal et allégé. Lors de la comparaison locale avec Lola et la graine 42, 149 des 1 739 positions échantillonnées se trouvaient sous la surface avant correction. Aucune ne la traverse après correction. Le test suit aussi la forme et l’orientation d’une goutte qui remonte vers la pulpe alors que l’autre roue roule sur la table.

## Suivre la préparation dans le menu Pause du Web

En ouvrant **Pause** pendant le chargement, le joueur retrouve le nom du circuit, la jauge et le nombre d’étapes terminées. Le dialogue modal rend l’affiche derrière lui inaccessible. Sa propre barre de progression reprend les étapes du chargement réel. Le compteur visuel reste silencieux pour que le lecteur d’écran ne lise pas deux fois la même valeur. À la fin du chargement, le menu de course remplace la jauge et garde le choix de retour au garage.

Le [parcours de résilience](../web/scripts/qualify-resilience.mjs) retient séparément le modèle de Lola et celui de la cuisine. Il libère Lola pendant la pause et vérifie l’avancement et le maintien du focus. À 200 % de taille de texte, les deux actions restent accessibles en 560 × 320 et se placent l’une sous l’autre en 320 × 480.

## Repères du duel quand les commandes occupent les deux bords du Web

À 320 pixels de haut, si le bandeau et les touches laissent seulement 92 pixels libres, le recul de la caméra atteint sa limite. Dans **Boucan au garage**, le bas de J2 entrait alors de près de 24 pixels dans la zone réservée aux touches. Quand le nom ne tient ni au-dessus ni au-dessous du bolide, le [rendu du duel](../web/src/race-effects.js) le place sur le côté et ramène ses bords dans la bande libre.

La flèche réutilise sa texture et se réduit au bord des commandes. L’anneau d’origine prend le relais si la pointe risque de recouvrir le nez du bolide. La caméra, les dimensions des boutons et le nombre de dessins restent inchangés.

Le [test des repères](../web/scripts/test-duel-markers.mjs) rejoue les six circuits avec Lola et Malia, en 1 200 × 320 et en 560 × 320 avec les animations réduites. Il simule 102 pixels en haut et 126 en bas, vérifie les deux noms, leur séparation et la pointe de chaque flèche. Les contrôles des dimensions habituelles restent actifs. Ces marges sont simulées, sans mesure sur téléphone physique.

## Choisir une coupe au clavier sur le Web

Maintenir Entrée sur **Coupes** ouvrait la liste puis validait la première carte dès la répétition de la touche. Le [menu Web](../web/src/ui.js) ignore cette répétition sur le choix du mode, les deux listes et le bouton de reprise du garage. Un nouvel appui confirme la sélection. Une manche sauvegardée reste prête sur **Reprendre** jusqu’à une nouvelle validation.

Les [essais du sélecteur](../web/scripts/qualify-mode-menu.mjs) maintiennent la touche à l’ouverture, à l’entrée dans les coupes et au retour aux modes. Ils vérifient aussi le choix déjà enregistré en anglais. Le [parcours de sauvegarde](../web/scripts/qualify-grand-prix.mjs) vérifie le pilote, le focus sur la reprise et l’absence de départ involontaire avant le second appui.

## Position des bolides dans la mini-carte du Web

À la deuxième porte de **Dodo Rodéo**, WebKit arrondissait la largeur du petit canevas avant de calculer la position du duo. Le décalage entre le trait et le centre des bolides atteignait environ 2,7 pixels sur un écran simulé de 393 × 860. L’[aperçu](../web/src/map-tour.js) utilise désormais la largeur du plan sur les deux axes. Le canevas reste unique et garde sa taille. Le déplacement ne nécessite aucune mesure de mise en page par image.

Le [test Web](../web/scripts/qualify-mode-menu.mjs) conserve le seuil d’un pixel, vérifie que l’aperçu ne rétrécit pas le plan et suit le même arrêt en 320 × 480, 393 × 860 puis 844 × 390.

## Ombres sur les flaques et copeaux du pont sur le Web

Dans Tartines en cavale et Boucan au garage, la confiture, le café et l’huile pouvaient recouvrir l’ombre de contact. Le plan de deux triangles passe au-dessus de chaque flaque dès qu’une roue atteint le bord. Il redescend progressivement sur le sol sec. En saut, seule la taille de l’empreinte élargit la zone à couvrir.

Au garage, le moteur renvoie la même matière sur le béton et sur le pont de bois. Chaque roue arrière choisit désormais ses éclats à partir de sa position sur le pont. Leur trajectoire tient compte des deux rampes et des traits de craie en relief. Les matériaux du moteur, les hauteurs des bolides et les réserves de particules restent inchangés.

Depuis `web`, `node scripts/test-contact.mjs` décode les modèles GLB, mesure les sommets des trois flaques et vérifie le contact au bord, en saut et sur sol sec. Les essais du pont contrôlent la couleur et le bas des projections à 60 et 120 Hz, dans les deux profils de rendu.

## Lire les surfaces quand un rival passe sur la mini-carte Web

Sur Étoile polaire, une pointe de la couronne de tête pouvait recouvrir le flocon. En course, les concurrents et le fantôme passent désormais derrière les pastilles de confiture, de café, d’huile et de glace. La flèche du joueur reste à sa position réelle, au premier plan. Les pastilles utilisent le masque des portes, calculé une seule fois par tracé et par projection, sans canevas supplémentaire.

Dans `web`, `node scripts/test-minimap.mjs` vérifie les neuf parcours, les six cartes de tours libres, l’écart entre les pastilles et la réutilisation du masque après chaque porte. `node scripts/qualify-race-effects.mjs` compare les pixels des pictogrammes avec et sans couronne, et avec un fantôme sur les circuits de contre-la-montre.

## Garder le damier visible dans la relecture Web

Dans **Boucan au garage**, la route revient au-dessus de la ligne. La miniature du bolide pouvait alors recouvrir le drapeau au début de la relecture. À l’ouverture, le jeu compare les deux poteaux sur tout l’extrait, y compris les mouvements entre deux échantillons. Il conserve le poteau supérieur à dégagement égal et ignore les traversées fictives lors d’un sauvetage. Le drapeau reste fixe jusqu’au changement de point de vue. Le numéro du joueur en duel tient compte de sa position.

Dans `web`, `node scripts/test-last-corner.mjs` contrôle les neuf tracés, un passage entre deux images et une interruption de trajectoire. `node scripts/qualify-race-effects.mjs` compare les pixels du damier au fond de carte pendant les deux arrivées du garage. La relecture réutilise le même fond, les mêmes miniatures et les mêmes échantillons.

## Garder les traces de pneus visibles sur les motifs extérieurs du Web

Sur le sable, la terre et la neige, des flèches et des motifs opaques recouvraient des empreintes. En vue de dessus, chaque empreinte avance vers la caméra le long de son axe. Ses quatre coins restent aux mêmes pixels. Si un bord approche de la planche, de la racine, de la nappe ou de la glace, le relief conserve la priorité. Le choix tient dans un octet déjà disponible par empreinte. Les deux pneus de chaque joueur gardent leur propre historique, dans la limite commune de 48 empreintes et d’un seul appel de dessin.

Au chargement de chaque décor extérieur, une grille de 12 Kio relève la hauteur des encres et des coutures. Les ombres des roues tiennent compte de cette hauteur et de la pente au pied des rampes. Le dessin reste attaché au sol pendant un saut.

Dans `web`, `node scripts/test-contact.mjs` lit les trois modèles GLB. Il contrôle une roue décentrée sur les motifs, le bas de la racine, les deux pneus sur les quatre limites de surface et la projection des quatre coins. La réduction des animations et la vue embarquée conservent leurs règles.

## Une pression par choix au clavier sur le Web

Entrée sur **Spéciales** affiche les trois épreuves. Il faut relâcher la touche et appuyer à nouveau pour revenir au choix précédent. Dans **Coupes**, maintenir Échap revient aux modes et laisse le focus sur **Coupes**. La pause attend une nouvelle pression pour reprendre, et un appui prolongé sur la caméra ne fait plus défiler les vues. Les flèches et les commandes de conduite conservent leur fonctionnement.

Dans `web`, `scripts/qualify-mode-menu.mjs` vérifie les touches maintenues, le retour au duel et les trois spéciales. `scripts/qualify-input.mjs` ouvre la pause au clavier après la conduite tactile et vérifie que la carte et **Reprendre** restent affichés.

## Lire les trois étapes d’une coupe en grand sur le Web

Quand une fiche dépasse la hauteur de la liste, les flèches haut et bas du clavier ou de la manette font défiler son contenu avant de changer de choix. Deux vues successives gardent une partie commune pour suivre les légendes. Une fois le bord atteint, la pression suivante rejoint la fiche voisine. Les boutons qui tiennent dans la liste gardent leur navigation directe. Le défilement conserve la sélection confirmée.

À 320 × 320 avec le texte à 200 %, `web/scripts/qualify-mode-menu.mjs` vérifie le titre, les trois légendes de la Coupe en promenade, le retour en haut, les deux bords et deux flèches envoyées avant la même image. Le contrôle inclut la rotation et le changement de taille du texte.

## Garder les feux stop visibles au-dessus des kits Raid et Sprint sur le Web

En vue aérienne, la valise et l’aileron pouvaient cacher les deux feux arrière, notamment sur Papi et Prune. Un troisième feu à pans coupés suit maintenant le dessus de la valise Raid ou le bord de l’aileron Sprint. Il s’allume et s’éteint avec les feux de son propre bolide, indépendamment du turbo et de l’autre joueur.

En course, [le montage des feux](../web/src/car-lights.js) ajoute huit sommets et six triangles au maillage existant de chaque bolide équipé. La matière, l’appel de rendu et la commande de freinage sont réutilisés. Le modèle classique reste intact. Sur les huit GLB, [le contrôle des feux](../web/scripts/test-car-lights.mjs) vérifie le centre et les deux extrémités du rappel depuis la caméra aérienne, son écart avec le support et la conservation du maillage d’origine.

## Retrouver le garage pendant une mise en ligne Web

Pendant une bascule entre deux versions, le navigateur peut recevoir la page avant le module JavaScript correspondant. La règle générale `/assets/*` permettait de mémoriser la réponse 404 pendant un an. Même la seconde tentative du garage pouvait alors échouer sans nouvelle requête.

Après la compilation, [le script de cache](../web/scripts/asset-headers.mjs) réserve cette durée aux noms exacts produits par Vite pour les modules, les styles et les polices. Les fichiers absents ne reçoivent plus cette consigne. Le fichier `revision.txt` conserve `no-store`. Les [tests des en-têtes](../web/scripts/test-asset-headers.mjs) couvrent deux versions successives et la limite de règles Cloudflare. Les [tests de démarrage](../web/scripts/qualify-startup.mjs) vérifient la reprise du garage et le bouton de nouvel essai.

## L’arrivée du Duel express dans le garage Web

Les deux manches s’arrêtent à la première porte de **Tartines en cavale**. Dans le garage, l’agrandissement et la grille de départ, le [plan illustré](../web/src/route-preview.js) reprend le premier tronçon du moteur. Deux flèches marquent le départ et le damier surmonte le numéro 1. La tartine souriante et le chocolat sur la serviette restent en dehors de la ligne de course.

Dans l’agrandissement, **Aperçu** suit les deux bolides jusqu’à la porte 1. Le retour au championnat rétablit l’affiche du tour complet. Les essais [des menus](../web/scripts/qualify-mode-menu.mjs) et [des deux manches](../web/scripts/qualify-sprint.mjs) vérifient ces transitions avec et sans l’illustration classique de la cuisine. Le [contrôle des plans](../web/scripts/test-minimap.mjs) vérifie les neuf boucles et le tracé ouvert du duel.

## L’ombre des roues sur les marquages intérieurs du Web

Les pointillés de craie du garage, les rubans de la chambre et les flèches de la cuisine masquaient les taches sombres sous certaines roues. Au chargement, [la projection des ombres](../web/src/tire-contact.js) relève les marquages visibles dans une grille de 12 à 18,5 Kio. Entre les cases, la hauteur varie progressivement. Elle suit la pente du pont et des rampes arc-en-ciel. La flèche sur la tartine reste au-dessus de l’ombre tant que le bolide est sur la table.

Le [test de contact](../web/scripts/test-contact.mjs) compare les quatre centres de roue au relief des modèles décodés pendant la course de Lola à 60 et 120 Hz. Les rayons servent uniquement au test. En course, chaque bolide conserve les deux triangles et le masque d’origine. Les tracés, la physique, les empreintes au sol et les versions Apple restent inchangés.

## Les neuf plans du garage Web

En agrandissant l’affiche d’un circuit, **Mini-carte** montre le plan et **Aperçu** suit le tour. Dans **Coupes**, chaque étape ouvre directement son plan. Les [flèches de direction](../web/src/route-preview.js) laissent les revêtements visibles, notamment la glace, la racine et le pont du square. L’aperçu emploie les mêmes positions pour garer les deux petites voitures pendant une pause.

Les [six illustrations en papier](../web/src/route-souvenirs.js) reprennent l’abeille, la lune, le robot, le baleineau, le champignon et le manchot. Chaque spéciale retrouve le motif de son décor à un autre emplacement. Le Duel express conserve son petit-déjeuner et sa porte unique. Les dessins font partie du SVG du plan, sans fichier à télécharger en plus ni modification de la scène 3D.

Le [test des mini-cartes](../web/scripts/test-minimap.mjs) vérifie les distances aux segments, aux portes et aux surfaces orientées pour les neuf tracés. Il contrôle également les pauses de l’aperçu. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie le repli sur le plan quand une affiche manque.

## Les arrêts de l’aperçu Web

En pause ou avec les animations réduites, la petite voiture pouvait masquer la glace, le pont ou les règles de la cuisine. Les points orange recouvraient aussi certaines bandes. [L’aperçu](../web/src/map-tour.js) utilise les mêmes distances aux surfaces que les flèches. Il laisse les bandes colorées visibles et garde la voiture à l’écart des six illustrations. La nappe et le tapis restent sous la route.

Si la voiture ne tient pas à l’endroit exact de la pause, un trait court indique la position. Dans les passages étroits, le calcul affine la recherche au moment de l’arrêt. Le déplacement et la reprise suivent toujours le trajet du moteur. Le [test des plans](../web/scripts/test-minimap.mjs) vérifie les points, les arrêts et les traits de rappel sur les 37 tronçons, Duel express compris.

## Au pied des rampes sur le Web

Quand un essieu était déjà sur la pente et l’autre encore à plat, l’ombre pouvait disparaître sous le sol ou les bandes peintes. Au pied des deux rampes arc-en-ciel, du pont de câbles, de la racine et de la planche du square, [le plan de contact](../web/src/tire-contact.js) s’incline progressivement selon la position des roues. Il tient compte de l’angle d’approche et de l’élargissement de l’ombre en saut. La pose du châssis, les deux triangles du plan, la physique et les tracés restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) rejoue les quatre circuits en duel et les spéciales Seau express et Le grand détour en solo à 60 et 120 Hz. Il compare chaque centre de roue au sol, aux modèles décodés et aux marquages. Sur ces passages avec la graine 42, 270 points sur 15 432 passaient sous la surface avant correction, aucun après. Un franchissement simulé dans les deux sens vérifie aussi le retour à plat, au sol et en saut. Ces mesures géométriques portent sur le rendu Web.

## Ombres des roues et des socles dans les trois pièces du Web

Dans la cuisine, l’ombre des roues se perdait sous les graduations des deux règles avant que le centre du bolide atteigne le bois. [Le plan de contact](../web/src/tire-contact.js) monte dès qu’une roue approche du bord, tient compte de la hauteur déjà fournie par le moteur puis redescend progressivement sur la table. Le [test des contacts](../web/scripts/test-contact.mjs) rejoue le duel de deux Lola avec la graine 42 et contrôle les quatre extrémités sur les modèles décodés. À 60 et 120 Hz, 375 centres d’ombre sur 6 039 se trouvaient sous le bois ou l’encre. Tous passent désormais au-dessus dans cet essai.

En vue aérienne, la chambre, le garage et la cuisine partagent en solo et en duel [le fond bleu nuit des maquettes](../web/src/floor-light.js). Sur les côtés, quelques étoiles reprennent les jouets de la chambre, les bandes rappellent l’atelier et les carreaux la cuisine. Ces motifs et l’ombre du socle utilisent les couleurs des sommets d’un seul maillage, sans texture supplémentaire. Le contour coûte un appel de dessin et au plus 384 triangles quand la caméra approche du bord. Il disparaît quand le cadrage revient au centre ou au volant. La vue pilote retrouve sa couleur de ciel d’origine. Les trois extérieurs gardent leur terrain et leur éclairage.

Le [contrôle des socles](../web/scripts/test-duel-markers.mjs) compare la géométrie aux trois planchers et vérifie les changements de caméra. Le [test de course WebGL](../web/scripts/qualify-race-effects.mjs) lit le dégradé au bord de la chambre après un retour de la vue pilote. Les versions Apple, les tracés et la physique restent inchangés.

## Leçon de Lola au départ en vue pilote sur le Web

Sur un petit écran sans flèche de guidage, le mot de départ pouvait masquer la première consigne. [Le tableau de bord](../web/style.css) réserve une ligne au signal entre le turbo et la leçon. Dans une fenêtre courte presque carrée, le mot puis la flèche occupent la gauche. La consigne reste sous la carte à droite, hors des commandes tactiles, même si le guide est coupé. La position des boutons et le déroulement de la leçon restent inchangés.

Le [parcours Grand Prix](../web/scripts/qualify-grand-prix.mjs) revient au garage et lance aussi la leçon avec le texte à 200 %. Il relève les positions pendant « Partez ! » et après sa disparition en 320 × 320 avec le guide et en 320 × 450 sans le guide. Dans ce dernier cas, le contrôle réduit aussi la hauteur à 320 pixels en cours de leçon. Ces vérifications utilisent Chromium avec émulation tactile. Les applications Apple restent inchangées.

## Les miettes au bord des règles et de la confiture sur le Web

Dans **Tartines en cavale**, une miette soulevée sur la table peut revenir vers le bois ou la pulpe en retombant. [Le rendu](../web/src/race-effects.js) évalue le relief aux deux extrémités du vol à l’émission. La miette garde sa couleur, sa hauteur d’arc et sa durée de vie. La transition au bord des deux règles s’étale sur un rayon de miette. Les ombres et les projections partagent [les dimensions du bois](../web/src/tire-contact.js). Les limites de 20 ou 60 particules et l’unique appel de dessin restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) compare les positions aux deux règles, graduations comprises, et à la confiture du modèle décodé. Sur trois tours de Lola avec la graine 42, en qualité normale et légère à 60 et 120 Hz, 30 centres de miettes sur 398 passaient sous ces surfaces. Aucun dans les mêmes essais après correction. Les données de conduite et les applications Apple restent inchangées.

## Duels et objectifs sur les petits écrans Web

Quand les deux pilotes s’éloignent, la [caméra aérienne](../web/src/race-camera.js) recule juste assez pour éviter de couper le bas du décor. La neige et le socle du garage restent visibles. Le [test de profondeur](../web/scripts/test-race-camera.mjs) reproduit le problème avec J2 au frein et un écran de 844 × 320. Il vérifie les deux conventions de projection WebGL et WebGPU, la position des pilotes à l’écran, la limite lointaine et le retour en solo.

En duel léger, quand la vue couvre au moins 12 unités en largeur et 16 en hauteur, [les trois pièces](../web/src/studio-models.js) regroupent les objets fixes de même géométrie et de même matériau. Seuls les blocs arrondis et les sphères utilisent moins de faces. Dès que la largeur passe sous 10 unités ou la hauteur sous 14, les maillages de proximité reprennent le relais. [Le test des modèles](../web/scripts/test-bake-paint.mjs) compare les positions, les matériaux et les sommets partagés à chaque changement.

[Le test de rendu](../web/scripts/qualify-studio.mjs) en poses fixes ajoute une vue de 80 unités de haut après la capture du duel de chaque circuit. Avec Chromium, WebGL 2 et SwiftShader en local à 960 × 620, le maximum sur les six vues est de 279 appels et 475 402 triangles, dans la cuisine. La même vue sans regroupement demandait 377 appels et 718 746 triangles. Les limites restent de 300 appels et 500 000 triangles. La cadence sur appareil reste à mesurer.

En portrait, la caméra peut déjà montrer toute la longueur de la pièce avec moins de 24 unités en largeur. Le même test rejoue en 320 × 844 un duel avec Malia au frein et Lola guidée vers les portes, graine 42 et mouvements réduits. Les trois mesures locales restent dans le budget de rendu. Le test sur les modèles vérifie le retour aux détails de proximité sur chaque axe.

| Pièce | Pas de 125 ms depuis le départ, premier pas numéroté 0 | Appels de dessin | Triangles |
| --- | ---: | ---: | ---: |
| Cuisine | 177 | 332 → 260 | 656 105 → 468 713 |
| Chambre | 124 | 318 → 225 | 500 120 → 462 094 |
| Garage | 385 | 272 → 210 | 676 848 → 391 770 |

En Grand Prix au volant, [le tableau de bord](../web/style.css) place « Partez ! » puis la flèche à gauche de l’objectif quand l’écran est court et presque carré. [Le parcours tactile](../web/scripts/qualify-grand-prix.mjs) vérifie à 200 % que le texte reste entre la carte et les commandes en 320 × 320, avec et sans guidage. Les objectifs complets restent disponibles en pause. Aucun changement de conduite, de géométrie de piste ni de version Apple.

## Miettes et ombres au freinage sur la tartine Web

Freiner avant la tartine fait apparaître deux situations absentes de la démonstration. Une miette que la roue a soulevée sur la table peut retomber sur la croûte. Quand la voiture saute, une partie de son ombre peut passer sous le beurre.

[Les miettes](../web/src/race-effects.js) tiennent compte de l’orientation de la tranche et de la hauteur de la flèche déjà mesurée pour les ombres. Les deux extrémités du vol sont calculées à l’émission. La partie de la flèche qui dépasse du pain peut toujours masquer une miette partie de la table, comme la roue qui l’a soulevée. [L’ombre](../web/src/tire-contact.js) suit le dessus du beurre uniquement si la voiture est au niveau du pain. La hauteur du châssis et le saut restent ceux du moteur.

Le [test de contact](../web/scripts/test-contact.mjs) guide Lola vers les portes avec la graine 42 et compare chaque position au décor décodé. À 60 et 120 Hz, en freinant à partir de X = 1 500, 17 centres de miettes sur 438 passaient sous la tranche ou son marquage en cumulant les deux qualités. En freinant à partir de X = 1 600, 4 centres d’ombre sur 23 passaient sous le beurre. Aucune de ces intersections ne subsiste dans les mêmes essais locaux. Les capacités de 20 et 60 particules, l’appel de dessin commun et les versions Apple restent inchangés.

## Sable sur les flèches du square Web

Dans **Pelle Position** et **Seau express**, un grain retombe à 0,012 unité au premier rebond et finit sa course à 0,006. Les flèches peintes culminent à environ 0,013. La [grille des ombres](../web/src/tire-contact.js) de 12 Kio du square inclut maintenant les couches minces du sable et les dessins actifs du parcours. Le [grain](../web/src/race-effects.js) prélève la hauteur au départ. Les deux arcs tiennent dans la marge de la même cellule, sans lecture supplémentaire pendant le vol. Sur le sable nu, le rebond reste à sa hauteur d’origine.

Le [test de contact](../web/scripts/test-contact.mjs) suit Lola en pilotage automatique avec la graine 42, les deux profils et des pas de 1/60 et 1/120 s. Il compare la limite basse de chaque grain aux triangles des flèches et des cartes. Sur 2 958 positions au-dessus de ces marquages, 282 centres passaient sous la peinture avant correction. Aucun ne passe dessous dans les mêmes essais locaux, même en tenant compte du volume du grain. La planche, les trajectoires et le nombre de particules restent inchangés.

## Plans du garage au clavier sur le Web

Maintenir **Entrée** sur une étape de coupe ou sur **Agrandir le circuit** laisse le plan ouvert. Chaque pression suivante zoome, réduit ou ferme le plan selon le bouton actif. Une fois le plan fermé, le focus revient à l’étape consultée. Les flèches peuvent toujours défiler en continu et la grille de départ reste inchangée. La même protection s’applique aux boutons et aux volets de réglages.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) simule deux appuis avant un seul relâchement. Il parcourt le plan de la troisième spéciale de la coupe, le championnat et les spéciales à la carte. Il contrôle aussi les deux sens du zoom, le passage de la dernière carte à la première, les réglages et le retour du focus avec le texte agrandi.

## Des points de guidage lisibles entre les portes sur le Web

Les points orange suivent le même tracé dans l’aperçu animé et le parcours pas à pas du garage. Leur emplacement tient compte du centre réel de chaque porte, de son ombre et du contour arrondi de l’arrivée. Le franchissement peut être décalé par rapport au centre du dessin. Le deuxième tronçon de la chambre garde ainsi son unique point en amont du halo. Dans le dernier virage de la cuisine, le point se décale de deux unités dans le ruban blanc de dix unités. Le calcul se fait à la préparation du plan et ne change ni le trajet du bolide ni les portes.

Le [test des plans](../web/scripts/test-minimap.mjs) vérifie que chaque tronçon reste guidé, que le point entier tient sur la route et que son centre reste à deux unités au moins des repères. Sur les 37 tronçons des six circuits, des trois spéciales et du sprint, 12 points touchaient le halo et deux autres recouvraient une ombre. Les 348 points retenus dégagent les deux. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) mesure aussi le contour SVG et son épaisseur dans le navigateur, y compris pour les deux passages étroits.

## Garder les quatre bolides visibles dans la relecture d’un duel Web

Le numéro du joueur est dessiné au premier plan. Au square et au jardin, il pouvait recouvrir l’avant d’un bolide qui revenait dans le dernier virage. Son placement tient maintenant compte des trois autres pilotes pendant tout l’extrait, y compris entre deux images. Chaque pilote garde son indice quand un autre disparaît pendant un sauvetage. Si aucune direction courte ne convient, deux longueurs de trait supplémentaires permettent de dégager le numéro dans les arrivées serrées en forêt. La direction reste fixe jusqu’au changement de joueur.

Le [test de la relecture](../web/scripts/test-last-corner.mjs) vérifie les deux points de vue sur les six circuits, avec deux arrivées différentes en forêt. Il contrôle la distance à chaque bolide visible par huitième d’intervalle et conserve les contrôles de la ligne, des poteaux, du drapeau et du cadre. La recherche se fait une fois par point de vue. Les poses, la planche de miniatures et le fond de carte restent inchangés.

## Feuilles et flocons au ras des flèches sur le Web

Une feuille pouvait tourner sous une flèche alors que son centre restait bien au-dessus. En forêt et au jardin, le jeu mesure désormais la pointe la plus basse de chaque feuille, motte ou flocon à partir des trois axes déjà envoyés au rendu. Il ne remonte le grain que si cette pointe traverse le sol ou un marquage. La hauteur se lit à l’émission dans la même grille que celle des ombres. Elle inclut les flèches fines et les marquages de remplacement de Grand Détour et d’Étoile polaire.

Le [test de contact](../web/scripts/test-contact.mjs) projette un rayon à la position de cette pointe sur les quatre parcours, en qualité normale et légère, à 60 et 120 Hz. Avec Lola et la graine 42, 235 des 10 535 passages mesurés au-dessus des marquages traversaient la peinture avant la correction. Aucun ne la traverse après. Les rayons restent réservés au test. Le nombre de particules, la taille de la grille, les transferts GPU et la conduite restent inchangés.

## Choisir une spéciale avec le texte à 200 % sur le Web

À 320 × 320 pixels, le conseil de conduite pouvait repousser « Choisir » et « Fermer » sous le bord inférieur du dialogue. Sur les écrans courts et étroits à gros caractères, il passe après les commandes. La carte reste entière et la taille du texte ne change pas. À la manette, une pression vers le bas depuis « Fermer » permet de lire la fin du conseil. En passant à la carte suivante, le titre revient en haut. Une étape consultée dans le mode Coupes reste un aperçu.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) parcourt les trois cartes de la Coupe des flocons puis les spéciales à la carte. Il contrôle le titre, le plan, les boutons et la lecture du conseil à la manette à 200 %. Il vérifie toujours le zoom et la conservation du choix de départ.

## Jets de turbo et étincelles au pied des rampes de Dodo Rodéo sur le Web

À la sortie de l’arc-en-ciel, un jet de turbo pouvait entrer dans la pente alors que le bolide roulait déjà à plat. En remontant vers le lit, les étincelles pouvaient disparaître sous le parquet. Les deux effets conservent la direction de la voiture au départ. Près des deux raccords, le jeu remonte chaque particule juste assez pour que ses six pointes dégagent le sol. Les rampes gardent leur largeur réelle. Le même lot de particules et les mêmes données envoyées à la carte graphique suffisent.

Le [test de contact](../web/scripts/test-contact.mjs) suit une impulsion du joueur et d’un rival, puis les huit étincelles du joueur sur la maquette décodée à 60 et 120 Hz, en qualité normale et légère. Sur ces deux positions de départ, 312 jets et 292 étincelles comptés image par image traversaient la surface avant la correction. Aucun ne la traverse après. Le test contrôle également la position horizontale des jets et les limites de visibilité des étincelles. Les rayons de mesure sont réservés au test.

## Les huit pilotes dans le garage Web en portrait

Sur un téléphone d’au moins 700 pixels de haut où les huit portraits ne tiennent pas de front, le garage les répartit sur deux rangées de quatre. Les flèches gauche et droite bouclent sur la rangée en cours. Haut et bas changent de rangée dans la même colonne. Les réglages partagent la ligne du mode aux hauteurs intermédiaires. Les écrans courts et le paysage étroit gardent le défilement horizontal avec recentrage du portrait actif.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie en français et en anglais les huit cibles d’au moins 44 pixels, la place du départ dans la Coupe des flocons à 320 × 700 et 390 × 844, puis le passage en paysage à 568 × 320. Il distingue le déplacement du focus au clavier et à la manette de la validation tactile du huitième pilote. Le changement reste dans la feuille de style du garage, sans nouvelle image ni modification du rendu en course.

## Étincelles sur le pont, la planche et la racine du Web

Au pied d’une pente, les roues peuvent déjà rouler à plat alors que les étincelles retombent encore sur le bois. Chaque gerbe conserve le relief du lieu de départ pendant ses 0,30 s. Les six pointes de chaque éclat déterminent le déplacement vertical minimal. La même grille que celle des ombres tient compte de la craie du garage et des rubans, y compris au retour dans Le Grand Détour. Les huit éclats restent dans le même lot de rendu par joueur.

Le [test des contacts](../web/scripts/test-contact.mjs) lance une impulsion aux deux extrémités des reliefs, en qualité légère et normale, à 60, 120 et 144 Hz. Il confronte aussi les pointes aux marquages des modèles GLB sur des positions de duel et de spéciale, à la naissance de la gerbe et juste avant son extinction. Seul le rendu Web change, sans modifier la trajectoire ni les portes.

## Lire les objectifs du Grand Prix dans le garage Web

La fiche du chapitre reprend les étoiles du circuit sélectionné à côté du portrait du rival. En gros caractères, elles passent sous le titre. Le [test du Grand Prix](../web/scripts/qualify-grand-prix.mjs) compare les étoiles aux objectifs gagnés du profil actif, y compris après un changement de langue, un aperçu du circuit voisin et un passage en invité.

À la manette, une pression vers le bas depuis « Son » donne le focus à la fiche du chapitre. Un contour bleu entoure la présentation du rival, les trois objectifs et, le cas échéant, la consigne pour gagner son autocollant. Les pressions suivantes avancent d’un demi-écran au maximum avant d’atteindre « Réglages ». Le chemin inverse permet de relire le chapitre. La touche Tab donne accès à la même région, nommée d’après le titre du chapitre.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie la lecture dans les deux sens à 320 × 320, texte à 200 %, en français et en anglais. Il vérifie aussi que ce point de navigation disparaît en revenant à la Coupe des flocons.

## Turbo et étincelles au bord de la tartine Web

En sortant de la tartine, le bolide retrouve la table avant que les dernières projections aient franchi la croûte. La gerbe et les jets conservent désormais ce relief à leur point de départ. Les six pointes de chaque éclat suivent le contour tourné de la tranche, le beurre et la flèche posée sur le pain. Sous la partie de la flèche qui dépasse, un jet au ras de la table conserve sa hauteur. Le calcul réutilise la grille des marquages et les lots de particules existants.

Le [test de contact](../web/scripts/test-contact.mjs) simule une impulsion sur chacun des quatre côtés de la tartine, à 60 et 120 Hz, en qualité normale et légère. Il confronte les pointes au modèle GLB jusqu’à extinction, puis vérifie séparément le passage sous la flèche. La physique des roues et du saut reste inchangée.

## Titres des coupes en grands caractères sur le Web

Le choix reste en deux temps. Les trois coupes apparaissent après « Coupes ». La place disponible dans la fenêtre de sélection et la taille du texte déterminent maintenant si les trois illustrations viennent sous le titre. À 540 pixels de large et 200 %, « Promenade » et « Snowflake » restent entiers. Les cartes conservent les noms, l’ordre des manches et les plans des trois spéciales.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie chaque mot des titres et des neuf légendes en français et en anglais, de part et d’autre du changement de mise en page, à 539, 540 et 600 pixels de large ainsi qu’au format paysage 568 × 320. Il contrôle également la place des plans dans les illustrations et l’absence de défilement horizontal des cartes. À taille normale, les trois coupes restent visibles sans défilement à 540 × 530.

## Reprendre le chargement de la course pendant une mise à jour Web

Lors des [courses publiques après la correction de la tartine](https://github.com/nclsppr/turbomiette/actions/runs/51345173886), Firefox a reçu une 404 sur le module d’entrée de la version précédente et Edge sur le module de course de la version courante. Les deux courses ont réussi à la relance sur la même révision. Les journaux ne permettent pas d’attribuer ces erreurs à un cache précis.

Le [document du garage](../web/public/_headers) demande désormais aux caches de ne pas le conserver. Les fichiers nommés par leur empreinte restent en cache un an. Si [l’import du jeu](../web/src/ui.js) échoue à la première ouverture en ligne, le garage recharge la même adresse après 1,2 seconde. La reprise automatique est commune aux deux modules et limitée à un seul rechargement. Une précharge manquée suivie d’un import réussi laisse la partie démarrer. Hors ligne ou après une seconde panne, le bouton « Réessayer » reprend la main. Une panne du moteur WebAssembly conserve la reprise manuelle.

Le [test du garage](../web/scripts/qualify-startup.mjs) interrompt les modules avant le lancement du moteur. Il vérifie le choix de la coupe Promenade pendant l’attente, deux pannes successives sur des modules différents, la reprise au clavier ou au clic, les deux langues et un seul chargement du moteur. Le [test du cache](../web/scripts/test-asset-headers.mjs) vérifie aussi les 100 règles exactes autorisées et le refus de la 101ᵉ.

## Garder les deux joueurs pendant la reprise du garage Web

Pendant le chargement, choisir « Coupes », « Promenade » puis « À deux sur cet écran » pouvait conduire à un départ en solo après une erreur du module de course. Le [garage](../web/src/ui.js) reprend le choix des joueurs et le chemin de retour depuis les spéciales au prochain rechargement de cet onglet. Le choix temporaire est retiré de l’historique dès sa lecture. L’adresse et les préférences permanentes des joueurs restent inchangées.

Le [test de démarrage](../web/scripts/qualify-startup.mjs) vérifie la reprise automatique, puis une seconde panne suivie d’un essai manuel depuis les spéciales. Il contrôle la coupe, les deux places, la vue aérienne imposée en duel et la restitution de l’état de l’historique. Le contre-la-montre repasse ensuite en solo et rend le choix de caméra.

## Jets et étincelles au-dessus de la confiture et des règles sur le Web

Dans la cuisine, une impulsion au-dessus de la confiture pouvait disparaître dès la première image. À la sortie d’une règle, le bolide était déjà sur la table alors que les étincelles traversaient encore les graduations. Les [effets de contact](../web/src/tire-contact.js) choisissent le relief à la naissance du jet ou de la gerbe. Une ellipse englobe la pulpe et les pépins. Chaque règle garde sa propre limite, et les pointes tiennent compte des flèches imprimées. La correction ne change que la hauteur des particules. Elle réutilise la grille des marquages, la géométrie et les lots de rendu existants.

Le [test de contact](../web/scripts/test-contact.mjs) vérifie les six pointes sur le modèle GLB décodé à 60, 120 et 144 Hz, en qualité normale et légère. Il couvre la confiture dans les deux sens, les quatre extrémités et les deux flèches des règles avec le jet du joueur, celui d’un rival et les huit étincelles. Le bolide s’éloigne après la première image pour vérifier que la gerbe garde son point de départ.

## Ombres et fibres sur la bordure brodée de Dodo Rodéo sur le Web

Quand une seule roue effleurait le tapis, l’ombre pouvait disparaître sous le fil rose. Le [calcul du contact](../web/src/tire-contact.js) tient compte de la largeur de l’ombre, même en saut, puis la fait redescendre progressivement vers le parquet ou le tissu. Les segments de la broderie simplifiée du GLB s’avancent un peu plus vers le centre que le modèle d’origine. Les [fibres et les éclats de bois](../web/src/race-effects.js) ainsi que les étincelles ne remontent que si une pointe frôle le relief. La pose du bolide, la physique, les lots de rendu et le nombre de particules restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) retrouve la bordure sur le modèle décodé. À 60 et 120 Hz, il suit les roues des deux joueurs en duel et les pointes des débris en solo. Il vérifie aussi les gerbes au centre et au bord du tapis jusqu’à 144 Hz, en qualité normale et légère.

## Garder la main sur la relecture quand les animations sont réduites sur le Web

Si le système activait la réduction des mouvements sur le podium, le bouton « Pause » ou « Reprendre » disparaissait et le clavier perdait sa position. La [relecture](../web/src/last-corner.js) fige l’image et transfère le focus au curseur avant de masquer ce bouton. À la manette, le contour de sélection suit le curseur. Le choix du joueur reste intact. Quand le réglage revient à la normale, le bouton redevient disponible sans relancer la lecture. L’option calme du jeu garde la priorité.

Le [test de relecture](../web/scripts/test-last-corner.mjs) couvre les bascules en cours de lecture et à l’arrêt, puis le retrait de l’écouteur à la fermeture ou au remplacement du podium. Le [parcours Chromium](../web/scripts/qualify-resilience.mjs) change la préférence système au clavier et à la manette simulée et vérifie qu’on peut avancer d’une image sans devoir retrouver le curseur. Le [test en duel](../web/scripts/qualify-duel.mjs) vérifie que le deuxième joueur reste sélectionné sur l’image qu’il avait choisie.

## Fibres sur la nappe et éclats sur la glace du Web

En forêt, les fibres soulevées par les roues pouvaient traverser le coton ou son ourlet. Au jardin de Noël, la transparence de la plaque de glace l’excluait du [calcul des hauteurs](../web/src/tire-contact.js). Les [projections](../web/src/race-effects.js) réutilisent maintenant la hauteur relevée au départ sur ces deux surfaces. Seule la pointe la plus basse peut faire remonter la particule. Les [étincelles](../web/src/drift-effect.js) des trois circuits extérieurs et des trois spéciales vérifient aussi le relief au début de leur envol sur le plat. Les lots de rendu, les plafonds de particules et l’adhérence restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) repère la nappe, ses deux ourlets et la plaque de glace par lancer de rayons sur les modèles décodés. Il suit les six pointes des fibres et des éclats à 60 et 120 Hz en qualité normale et légère, dans les deux sens de course. Les deux côtés de la gerbe frôlent aussi l’ourlet à 144 et 240 Hz.

## Lire le mode sélectionné dans le garage Web à 200 %

Sur un téléphone de 375 pixels de large, le bouton du garage affichait de nouveau le libellé « Game mode » alors que la dernière lettre de « Championship » ne tenait plus sur la ligne. Le [menu](../web/src/mode-menu.css) tient désormais compte de la taille du texte pour choisir sa présentation compacte. Le titre garde sa taille agrandie et le libellé reste disponible pour le lecteur d’écran.

Le [parcours du garage](../web/scripts/qualify-mode-menu.mjs) choisit le championnat puis les spéciales et vérifie le titre à 375 × 812 avant de revenir au petit format et de passer en paysage. Il conserve les deux niveaux de choix, avec les trois coupes derrière « Coupes ».

## Copeaux sur les rampes de Dodo Rodéo et éclats sur les dalles de Boucan au garage

Dans la chambre, les [débris des roues](../web/src/race-effects.js) lancés près du ruban suivent sa hauteur au-dessus du parquet, de la rampe ou du matelas. Les six pointes restent libres de passer sous la rampe quand elles viennent de l’étage inférieur. Dans le garage, les éclats métalliques restent au-dessus des dalles et de leurs flèches, y compris quand des gouttes d’huile arrondissent la géométrie du lot. En tours libres, le sol nu suffit. La correction réutilise la grille des ombres et les lots de 20 ou 60 particules. Aucun changement du pilotage ni des versions Apple.

Le [test de contact](../web/scripts/test-contact.mjs) rejoue les deux démonstrations avec Lola, graine 42, à 60 et 120 Hz dans les deux qualités. Entre les secondes 4 et 13, 165 des 1 427 positions échantillonnées au-dessus d’un marquage avaient au moins une pointe sous ses triangles avant correction. Aucune dans le même essai local après correction. Le contrôle vérifie aussi la hauteur des éclats sur le sol nu et une roue dans l’huile à 240 Hz sans grille en tours libres.

## Sept modes sur téléphone et choix du pilote après rotation

Sur le Web, « Duel express » tient avec les six autres [modes](../web/src/mode-menu.css) dès 320 × 480 à taille de texte normale, avec des boutons hauts d’au moins 44 pixels. Sur un téléphone en paysage à partir de 760 × 360, la règle se lit sous le nom et le nombre de joueurs. Les trois coupes apparaissent seulement en ouvrant « Coupes ». Les petits écrans conservent les descriptions pour les lecteurs d’écran.

À 200 %, le dernier portrait du [garage](../web/src/ui.js) pouvait garder le focus sous le bord de l’écran. Le même contrôle que pour les circuits garde désormais le contour du pilote visible après rotation, sans valider le choix. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) couvre les deux langues, les sept boutons et le passage de 568 × 320 à 320 × 320 puis 320 × 480 et retour au clavier et à la manette simulée. Sur téléphone, vérifier aussi le changement d’orientation avec le réglage de taille de texte du système.

## Gouttes étirées et miettes de la cuisine sur le Web

Au départ de la roue, une goutte de café, d’huile ou de confiture peut être plus longue que l’espace entre son centre et la flaque. Les [projections](../web/src/race-effects.js) tiennent compte de cet étirement dès le lancement. La goutte suit la tangente du nouvel arc et s’arrondit au sommet. Dans la cuisine, les miettes tournent au-dessus de la table et des marquages, même quand une goutte arrondit tout le lot. La flèche de la tartine laisse toujours passer une miette au niveau de la table. Le moteur de conduite et les versions Apple restent inchangés. Les roues partagent toujours un seul dessin de 20 ou 60 particules au maximum.

Le [test des contacts](../web/scripts/test-contact.mjs) compare les sommets dessinés aux triangles des flaques et des marquages. Sur les démonstrations Web de Lola, graine 42, à 60 et 120 Hz dans les deux qualités, le relevé local couvre 8 247 positions de gouttes. Avant correction, 60 positions de café, 16 de confiture et 99 d’huile avaient au moins un sommet sous la surface du liquide. Après correction, aucune sur les mêmes courses. Vérifier sur appareil le bord de la confiture et le reflet des gouttes d’huile.

## Duel express en portrait sur le Web

En quittant « Coupes » pour « Duel express » avec le texte à 200 %, on pouvait retrouver le bouton de mode sans voir pourquoi le départ était désactivé. Le [garage](../web/src/ui.js) garde désormais le bouton et le conseil de rotation ensemble dès la sélection et quand la fenêtre rétrécit encore. Le [message](../web/src/studio.css) suit la taille du texte, de 14 à 28 pixels à 200 %. Le seuil pour jouer à deux reste de 560 × 320.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) part de la Coupe des flocons en français et en anglais, au clavier puis à la manette simulée. Il vérifie le focus, le lien entre le bouton et son explication, la lecture à 320 × 568 puis 320 × 320 et le retour aux coupes au premier clic. Le geste de rotation et les annonces vocales restent à vérifier sur téléphone.

## Lire une coupe sans perdre la manche sur le Web

Avec le texte à 200 %, une flèche latérale pouvait ramener la [carte de la coupe](../web/src/mode-menu.js) à son titre pendant la lecture des trois manches. Sur une ligne sans voisin, la carte garde maintenant sa position. Les flèches horizontales continuent de changer de mode quand deux choix sont côte à côte.

Le menu réserve les deux marges du contour de focus pour décider si une carte tient à l’écran. À la limite, on voit d’abord le titre entier en remontant depuis la Coupe des flocons. Bas montre la fin du parcours avant de passer à la coupe suivante. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie la lecture à 320 × 320 au clavier et à la manette simulée, puis le cas où la hauteur de la carte égale celle de la liste.

En Grand Prix, une rotation qui franchissait le seuil du jeu à deux pouvait retirer la section des objectifs pendant la lecture et faire perdre le focus. Le [garage](../web/src/ui.js) ajuste maintenant le départ et le conseil de rotation sans reconstruire le chapitre. Le test passe de 320 à 568 pixels de large et revient sur les objectifs, à 200 % en français et en anglais.

## Le feu des kits Raid et Sprint dans la galerie Web

En tournant la miniature, on retrouve le feu central monté sur le coffre Raid ou l’aileron Sprint pendant la course. La [galerie](../web/src/showroom.js) utilise le même verre à coins biseautés que la [voiture en piste](../web/src/car-lights.js). Au garage, le feu garde la teinte au repos des deux optiques arrière, même après le regroupement des peintures. Le modèle de série reste intact.

Le [test des miniatures](../web/scripts/test-showroom.mjs) regarde le centre et les deux extrémités du feu depuis l’arrière puis les deux trois-quarts. Il contrôle le premier triangle visible et la teinte de ses trois sommets après assemblage, soit 288 visées sur les huit équipages, deux kits et deux qualités. Le feu partage le maillage des optiques et ajoute six triangles à la miniature exposée. Le nombre d’appels de dessin et les ressources de la course restent inchangés.

## Étincelles sur les flaques et les flèches à l’intérieur sur le Web

En dérapant sur la table de la cuisine, une pointe d’étincelle pouvait disparaître sous le café dès la première image. À 120 Hz, la flèche sur le café et le ruban de la chambre pouvaient déjà masquer une partie de la gerbe. Sur le plat, les [étincelles](../web/src/drift-effect.js) suivent maintenant les hauteurs des marquages, du café et de l’huile pendant les 21 premières millisecondes. Les gouttes et les étincelles partagent la même hauteur de liquide. Le nombre de particules et les lots de rendu restent identiques.

Le [test de contact](../web/scripts/test-contact.mjs) compare les six pointes des étincelles extérieures des deux roues arrière aux modèles décodés de la cuisine, de la chambre et du garage. Il simule des pas de 120, 144, 240 et 360 Hz, isole les flaques de la grille de peinture et vérifie la trajectoire sur sol nu. Ce contrôle géométrique ne mesure pas le débit d’un écran.

## Garder le bolide en vue dans la galerie Web

Sur une petite fenêtre avec le texte à 200 %, le nom du pilote et les notes pouvaient repousser le portrait actif sous le bord de la galerie. Dans la [fiche compacte](../web/src/studio.css), les huit portraits se trouvent juste sous la voiture. Quand la place le permet, le bolide et les deux rangées restent ensemble à l’écran. Une rotation du téléphone conserve le portrait parcouru sans valider le choix.

Depuis la dernière rangée, la flèche du bas ou la croix de la manette révèle les notes si elles sont plus bas. En 3D, les flèches latérales, la touche Début ou les boutons d’épaule ramènent la voiture dans le cadre sans changer de pilote. Le [contrôle de la galerie](../web/scripts/qualify-showroom.mjs) passe de 640 × 360 à 320 × 320 au clavier et à la manette simulée. Il vérifie le contour du portrait, la voiture, la grille, les notes et le retour à **Fermer**.

## Étincelles sur les rampes et le pont du garage Web

Sur les rampes de Dodo Rodéo, le matelas et le pont de Boucan au garage, la hauteur de peinture est relative à la piste. Les [étincelles](../web/src/drift-effect.js) retiennent le niveau de départ et suivent le relief sous chaque pointe pendant les 21 premières millisecondes. Les raccords au pied des pentes conservent leur suivi sur toute la trajectoire. Le nombre de particules et de lots reste identique.

Le [test de contact](../web/scripts/test-contact.mjs) rejoue les poses du moteur avec les deux pilotes et simule une première image à 240 Hz. Il compare les six pointes de chaque étincelle extérieure aux marquages décodés et vérifie qu’une gerbe sous la rampe reste au niveau du parquet.

## Retrouver le départ d’une coupe après rotation sur le Web

Quand la carte passe au-dessus du pilote, le [garage](../web/src/ui.js) garde dans le cadre la commande active au clavier ou à la manette. Le conseil de rotation du duel reste prioritaire si le départ est bloqué. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie les contours de **Mode de jeu** et **Prendre le départ** en passant de 568 × 320 à 320 × 568 puis en revenant en paysage. Le texte est à 200 % en français et en anglais, le pilote et la Coupe des flocons restent sélectionnés.

## Bolides hors champ après une baisse de qualité sur le Web

Le [rendu de course](../web/src/scene.js) mesure une fois les bolides au repos dans les courses à plusieurs, y compris quand les ombres dynamiques sont présentes au chargement. Dès la première image qui commence sans ces ombres, le [test de visibilité](../web/src/vehicle-motion.js) écarte les modèles entièrement hors champ. Les appuis au sol et le mouvement continuent. Les bolides à trois unités ou moins de la caméra et les animations sans limite connue gardent leur traitement habituel.

Le [test de mouvement](../web/scripts/test-vehicle-motion.mjs) simule une baisse de qualité à 20 Hz, conserve les bolides qui projettent une ombre et vérifie le retour d’un adversaire à la rotation de la caméra. Il couvre aussi la course en solitaire et le retour des ombres à la course suivante. La cadence réelle reste à mesurer sur appareil.

## Distinguer la sélection de l’ouverture des coupes sur le Web

Dans le [menu des modes](../web/src/mode-menu.css), la coche de la coupe sélectionnée et le chevron qui ouvre les trois coupes ont chacun leur place après le texte. Sur une ligne de 44 px, les deux signes se superposaient. Le [parcours du menu](../web/scripts/qualify-mode-menu.mjs) vérifie leur séparation dans cinq formats de 320 × 480 à 840 × 415, à 100 % et 200 % en français et en anglais.

## Fibres de la couette de Dodo Rodéo sur le Web

Sur le lit, une longue fibre en rotation pouvait traverser le tissu au départ de la roue. Les [projections](../web/src/race-effects.js) distinguent les panneaux rembourrés, le matelas et les deux ouvertures où la couette est rentrée sous les rampes. La roue arrière détermine le support à l’émission. Le dessin existant tient ensuite compte de la pointe la plus basse, sans changer les mouvements des voitures, la trajectoire sur le tapis ni les limites de 20 et 60 particules.

Le [test de contact](../web/scripts/test-contact.mjs) maintient une pose de dérapage au-dessus d’un panneau sans ruban et compare les six pointes au modèle décodé, à 60 et 120 Hz dans les deux qualités. Dans un relevé local étendu à deux secondes au même emplacement, 50 des 2 176 poses proches du tissu traversaient le panneau avant correction et aucune après. Ce relevé ne mesure pas la cadence sur appareil.

## Garder les commandes de course visibles en grands caractères sur le Web

En Tours libres à 320 × 568 px avec le texte à 200 %, le bord droit de **Pause** dépassait l’écran de 12 px en français et de 18 px en anglais sous Chromium. Jusqu’à 380 px de large en solo, [Vue et Pause](../web/style.css) utilisent la même police condensée que les pédales. Les boutons conservent une cible d’au moins 44 × 44 px et peuvent passer sur deux lignes si la police de remplacement est plus large.

Le [test des commandes](../web/scripts/qualify-resilience.mjs) vérifie que la zone tactile de chaque bouton reste dans les marges, à droite du chronomètre et au-dessus de la carte. Il couvre la vue aérienne, la vue pilote et la nouvelle tentative après un échec de chargement de l’habitacle.

## Contours des surfaces sur les plans du garage Web

Les bandes de couleur et les pointillés dépassaient des flaques, surtout à l’entrée du virage du café. Le [plan illustré](../web/src/route-surfaces.js) réutilise maintenant le contour et la rotation de chaque surface pour découper la portion de route correspondante. La tartine reprend la forme rectangulaire de la mini-carte avec une bordure de croûte dorée. Le tracé, les portes et les contacts en course restent inchangés.

Le [test des plans](../web/scripts/test-minimap.mjs) compare chaque découpe au dessin des six circuits, des trois spéciales et du sprint. Il vérifie aussi que le tapis et la nappe restent sous la route.

## Garder le focus dans le garage Web entre deux sauvegardes

Quand un autre onglet enregistre la progression, le [garage](../web/src/grand-prix.js) redessine les objectifs et la reprise de coupe. Le focus clavier ou manette revient sur le chapitre consulté ou sur la même grille de départ. Si la manche change ou que la reprise disparaît, le bouton de choix du mode reprend le focus.

Le [parcours Grand Prix](../web/scripts/qualify-grand-prix.mjs) simule les notifications de stockage pendant que J2 consulte ses objectifs avec une manette virtuelle. Il vérifie aussi au clavier la restauration de la même grille, le passage de la manche 2 à la manche 3 et la disparition de la sauvegarde sans départ automatique.

## Lire la dernière manche d’une coupe pendant une sauvegarde Web

À 320 × 320 px avec le texte à 200 %, une notification de sauvegarde dans un autre onglet remontait la Coupe en promenade de 119 px sous Chromium. Son titre remplaçait le nom de la troisième manche à l’écran. Le [menu des modes](../web/src/mode-menu.js) conserve la position de lecture si la carte et la zone visible gardent les mêmes dimensions et que la carte reste à la même place dans la liste. Un changement de format peut toujours recadrer le choix.

Le [parcours du menu](../web/scripts/qualify-mode-menu.mjs) vérifie au clavier et à la manette virtuelle le défilement, le focus et la visibilité de la dernière manche après une notification de sauvegarde. La coupe n’est validée qu’à la demande du joueur.

## Miettes sur le beurre en Tours libres sur le Web

En cuisine, les Tours libres retirent les flèches peintes. Sans la flèche au-dessus du beurre, une partie des [miettes](../web/src/race-effects.js) s’enfonçait dans la garniture. Pour une roue sur la tartine, le calcul reprend la hauteur du beurre utilisée par les [ombres et les étincelles](../web/src/tire-contact.js). Il tient compte de la taille de la miette en rotation, y compris si des gouttes arrondissent sa forme. Les roues côté table gardent leur propre hauteur. Les limites de 20 et 60 particules et le dessin en un seul lot restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) compare les sommets des miettes au modèle de la cuisine en lançant les rayons sous la flèche. Sur une seconde de dérapage fixe à 60 et 120 Hz simulés, les deux qualités réunies, 64 des 271 poses proches du beurre traversaient la garniture avant correction et aucune après. Un cas supplémentaire mélange les gouttes de café et les miettes dans le même lot.

## Reprendre la main au podium sur le Web

Si la seule manette se déconnectait pendant les résultats, même sa remplaçante ne pouvait plus parcourir le classement. Le [podium](../web/src/ui.js) indique maintenant le siège libre. Le joueur relâche les commandes puis appuie sur Options ou Menu. Cette pression réassocie la manette sans valider de bouton. Le classement et la rediffusion restent ouverts. La grille suivante conserve sa pause de sécurité.

Le [duel](../web/scripts/qualify-duel.mjs) vérifie en anglais qu’une autre manette ne prend pas une place occupée et que la commande de rediffusion garde le focus à la déconnexion. En solo, lancer le [test de reprise](../web/scripts/qualify-resilience.mjs) avec `DISCONNECT_AT_PODIUM=1` pour contrôler en français le changement de manette, les boutons de coupe à 200 % et la pause de la manche suivante. Dans une coupe sur écran court avec peu de place, le raccourci remplace temporairement le titre à l’écran. Le dialogue garde son nom et la région de statut conserve la consigne complète.

## Lire le départ du Grand Prix en vue du dessus sur le Web

À 320 × 480 px avec le texte à 200 %, la première consigne de Lola recouvrait entièrement « Partez ! ». Dans la [vue du dessus](../web/src/grand-prix.css), la hauteur du chrono et de la consigne détermine maintenant la position du signal. Quand il disparaît, l’objectif garde sa place. Le décompte et la vue pilote conservent leur disposition.

Le [parcours Grand Prix](../web/scripts/qualify-grand-prix.mjs) mesure les rectangles dès l’apparition du signal en course, en portrait à 320 × 480 et en paysage à 568 × 320. À 200 %, la consigne, le signal, la jauge de turbo et les commandes tactiles doivent rester séparés.

## Garder la consigne de Lola en place au départ sur le Web

En vue du dessus, la leçon remplace l’objectif du Grand Prix. Sur un écran de 320 × 320 px, son texte remontait de 37 px à la disparition de « Partez ! ». La [consigne](../web/src/grand-prix.css) occupe maintenant la même ligne que l’objectif, au-dessus du signal, et suit le réglage de taille du texte.

Le [test de la leçon](../web/scripts/qualify-grand-prix.mjs) contrôle la position du texte au départ à 200 %, en 320 × 480 et 320 × 320 px. Il vérifie aussi que la consigne suivante, déclenchée en tournant, reste au-dessus de la jauge de turbo.

## Suivre les réglages à la manette sur le Web

Dans « Son et confort », le titre « Effets et moteurs » peut occuper tout l’espace disponible et masquer le curseur sous les boutons de pause. La [navigation à la manette](../web/src/pad-menu.js) montre le réglage entier quand il tient dans le panneau. Sinon, elle fait défiler le panneau juste assez pour afficher la commande sélectionnée.

Le [test des commandes](../web/scripts/qualify-input.mjs) parcourt les sept réglages dans les deux sens en 320 × 320 px à 200 %. Il vérifie le focus et la visibilité de chaque commande, y compris au centre de sa zone tactile.

## Garder les miettes au-dessus des règles, de la confiture et du café sur le Web

Même quand les deux roues arrière roulent sur le bois sec, une miette peut pivoter et toucher un relief avant que son centre ne le survole. Les [effets de contact](../web/src/race-effects.js) repèrent à l’émission les miettes à portée d’un obstacle. Pour celles qui volent assez bas, la [hauteur du décor](../web/src/tire-contact.js) tient compte de leur axe le plus long. La physique des roues, le nombre de particules et le lot de dessin restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) compare les sommets des miettes au modèle 3D aux quatre extrémités des règles et au bord des deux flaques. Il couvre les deux qualités à 60 et 120 Hz ainsi que la forme arrondie du lot en présence de gouttes de café. Sur 17 129 positions au-dessus de ces reliefs dans les essais locaux, 93 traversaient le décor avant la correction et aucune après.

## Lire les feux du contre-la-montre sur le Web

À 320 × 320 px avec le texte à 200 %, le bandeau « Chrono » empiétait de 8 px sur les feux puis sur « Partez ! ». En vue aérienne, le [bandeau](../web/style.css) resserre ses marges pour laisser le décompte en place. Quand la caméra propose « Réessayer », les boutons peuvent se ranger l’un sous l’autre pour laisser au chrono sa largeur.

Le [test des commandes](../web/scripts/qualify-input.mjs) relève les dimensions du bandeau, des feux, du signal de départ et du turbo pendant un vrai départ en contre-la-montre. L’essai Chromium local laisse 4 px entre le bandeau et les feux.

## Copeaux au bord de la flaque d’huile sur le Web

Dans Boucan au garage, une roue qui retrouve le sol sec peut encore projeter un copeau au-dessus de l’huile. Les [effets de contact](../web/src/race-effects.js) utilisent le [contour de la flaque](../web/src/tire-contact.js) et la longueur du copeau pour garder sa pointe au-dessus du liquide. Le même contrôle couvre le lot arrondi quand l’autre roue roule encore dans l’huile.

Le [test de contact](../web/scripts/test-contact.mjs) vérifie le sol et les sommets des copeaux contre le modèle de la flaque en Tours libres. Les quatre positions couvrent les deux sens de passage avec une ou deux roues arrière sur le sec, en qualité normale et allégée à 60, 120 et 240 Hz.

## Repérer les modes et les coupes jouables à deux sur le Web

Le [choix du mode](../web/src/mode-menu.js) indique le nombre de joueurs dès le premier écran, y compris pour « Coupes ». Les trois itinéraires apparaissent seulement à l’ouverture de ce choix. Deux casques signalent les épreuves jouables à deux et le libellé précise si le duel est obligatoire. La Coupe des flocons reste en solo.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) compare les sept modes puis les trois coupes. Les casques décoratifs restent muets pour le lecteur d’écran. Quand le texte agrandi laisse trop peu de place, le menu conserve les libellés et masque les casques.

## Noms des modes et guidage sur les plans Web

En paysage à 200 %, les deux casques pouvaient couper « Championnat » au milieu du mot si la police du jeu manquait. Le [menu](../web/src/mode-menu.css) place le nombre de joueurs sous le nom dès que les deux ne tiennent plus côte à côte. Les trois coupes restent accessibles après le choix « Coupes ».

Sur les neuf [plans](../web/src/map-tour.js), un filet bleu marine sépare les points dorés de la route claire. L’ensemble tient dans les deux unités déjà réservées autour de chaque point. Activer la réduction des animations arrête la voiture sur le tronçon en cours et conserve les coches précédentes. La désactiver laisse la voiture en pause jusqu’à « Reprendre ». Le lecteur d’écran ne garde plus de cible une fois le trajet animé terminé.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie les libellés français et anglais à 640 × 320 px avec des polices de secours, le contour des points et les deux transitions de mouvement à la deuxième porte. Le [test des plans](../web/scripts/test-minimap.mjs) contrôle les dégagements sur les six circuits et les trois spéciales.

## Sable et feuilles au pied des pentes sur le Web

Au sortir de la planche ou de la racine, un dérapage pouvait renvoyer un grain de sable ou une feuille dans le bois. Les [projections](../web/src/race-effects.js) contrôlent les six pointes des particules dont le trajet peut atteindre le pied de la pente. En forêt, les feuilles gardent aussi une marge au-dessus de la terre du modèle 3D, légèrement surélevée.

Le [test de contact](../web/scripts/test-contact.mjs) compare les pointes aux triangles du bois à chaque extrémité, en qualité normale et allégée à 60 et 120 Hz. Six des seize cas traversaient le bois avant correction. La hauteur du sol est vérifiée séparément. Les lots de particules et la physique des bolides restent inchangés.

## Neige et feuilles à temps arrêté sur le Web

En vue aérienne, quand le temps et la caméra restent fixes, la [météo](../web/src/scenery-motion.js) vérifie aussi la position à l’écran des pilotes et du fantôme avant de réutiliser les positions précédentes. Si un bolide se déplace ou disparaît, les flocons ou les feuilles redeviennent visibles à son ancienne place sans avancer l’animation.

Le [test du rendu](../web/scripts/test-track-culling.mjs) déplace le fantôme à opacité constante puis déplace et élimine un pilote dans les deux niveaux de qualité. À projection identique, le tampon graphique reste intact, même si le moteur fournit un nouvel objet pour le pilote.

## Empreintes au bord de la glace sur le Web

Sur *Mon beau dérapage* et *Étoile polaire*, la glace translucide laissait apparaître les coins des [empreintes de neige](../web/src/tire-prints.js). À la pose, le dessin du pneu s’arrête maintenant à la tangente du bord arrondi de la plaque. Les deux triangles réutilisent leurs sommets. La conduite, le rythme de pose et les appels de rendu restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) contrôle aussi les quatre coins des empreintes. Lors de huit essais locaux de 28 secondes à 10, 30, 60 et 120 Hz sur les deux tracés, 1 128 observations montraient un débordement avant correction et aucune après. Une même empreinte peut être observée sur plusieurs images.

## Ouvrir la mini-carte depuis le garage Web

À côté du sélecteur des spéciales, un [bouton](../web/src/ui.js) dessine le tracé choisi et situe son arrivée au damier. Il ouvre directement la mini-carte. On peut feuilleter les étapes d’une coupe sans changer la manche en cours. En sprint, le plan est déjà affiché. Sur les écrans les plus courts, le plan reste accessible en agrandissant l’affiche.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie les six circuits et les trois spéciales, le retour du focus après rotation et le verrouillage de la manche. En français et en anglais, il vérifie aussi que les polices de secours laissent les mots entiers à l’entrée du menu à deux colonnes et dans les légendes des coupes.

## Repères du garage Web sur petit écran

Avec une police de secours à 320 px de large, le sélecteur des spéciales pouvait pousser la loupe hors de l’affiche. La [grille du garage](../web/src/studio.css) réserve la place des boutons avant de dimensionner l’image. L’en-tête garde le changement de langue à portée. Si une rotation masque le raccourci de la mini-carte pendant la navigation au clavier ou à la manette, la loupe prend le relais. Après un choix de circuit en anglais, le passage au français rétablit aussi le titre et le nom accessible du raccourci.

## Se repérer dans le plan agrandi sur le Web

En passant d’une grande fenêtre au format téléphone, le zoom conservait un décalage en pixels et pouvait perdre le bolide. Le [zoom](../web/src/map-zoom.js) conserve maintenant la position relative du point choisi au toucher, de l’équipage visé au clavier ou de la zone explorée après déplacement. Si le titre laisse assez de place, une vue d’ensemble y montre la zone visible dans un cadre jaune. Elle réutilise l’affiche ou le plan courant et disparaît à la reprise de la visite.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie les changements de langue, les polices de secours, le focus pendant une rotation, le cadrage de l’équipage et les quatre bords du repère avant et après déplacement. Le plan garde ses portes, son tracé et le sens de la visite.

## Éclats métalliques au pied du pont sur le Web

Sur *Boucan au garage* en Tours libres, les roues qui viennent de quitter le pont peuvent rejeter des copeaux sur la pente. Le [contrôle de hauteur](../web/src/tire-contact.js) vérifie les pointes des éclats assez proches de l’une des deux sorties pour atteindre le bois. La physique et les lots de particules restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) compare les six pointes au modèle décodé dans les deux qualités à 60, 120 et 240 Hz. Un relevé local à cinq distances de chaque sortie a compté 76 pénétrations avant correction et aucune après, sur 45 434 observations au-dessus du pont.

## Empreintes au pied des pentes sur le Web

Sur *Pelle Position* et *Miettes en sous-bois*, le bois commence sous le niveau des traces. Le [dessin des pneus](../web/src/tire-prints.js) s’arrête maintenant au bord de la planche et de la racine, y compris dans les spéciales qui les empruntent. Les deux triangles de chaque empreinte servent aussi au découpage. La cadence des traces, les appels de rendu et la physique restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) sonde les deux extrémités des modèles décodés et vérifie les quatre coins de la marque de face et de biais. Sur 128 simulations locales à 10, 30, 60 et 120 Hz, le relevé géométrique passe de 1 147 observations au-dessus du bois à zéro. Une même empreinte peut être observée sur plusieurs images.

## Essayer une peinture dans le garage Web

Dans **Atelier → Peinture**, les cinq miniatures reprennent le bolide, sa carrosserie et le repère de joueur. Le survol ou les flèches du clavier et de la manette permettent d’essayer une teinte. La coche indique la peinture enregistrée. Un clic, un toucher ou une validation l’applique au profil concerné. Quitter sans valider conserve le choix précédent.

Le [test du garage 3D](../web/scripts/qualify-showroom.mjs) compare les pixels avant, pendant et après l’essai sur le même modèle. Les cinq dessins fixes de 96 × 72 pixels réutilisent les miniatures du ralenti. Le [test du menu](../web/scripts/qualify-mode-menu.mjs) vérifie le repli 2D, les deux profils, la rotation de l’écran et les couleurs forcées. Il contrôle aussi que la vue d’ensemble du plan de *Mon beau dérapage* laisse les commandes accessibles en paysage à 200 %.

## Examiner une peinture sous tous les angles sur le Web

Après un survol, Entrée ou le bouton A pouvait valider l’ancienne teinte. Dans le [nuancier](../web/src/studio.js), la validation et les flèches partent maintenant de la miniature survolée. Si la souris repart sans autre action, le clavier ou la manette retrouve son choix précédent.

L’atelier partage les commandes de rotation de la galerie. Les deux flèches à l’écran et les boutons L1/R1 ou LB/RB tournent le bolide par pas de 45°. Un glissement règle l’angle librement. La teinte à l’essai reste visible pendant ces gestes et au retour à l’angle initial. La coche reste sur le choix enregistré. Le plateau réutilise le même modèle et le même canevas, sans boucle de rendu supplémentaire. Les commandes de rotation disparaissent en vue de secours.

Le [test du menu](../web/scripts/qualify-mode-menu.mjs) alterne souris, clavier, manette et toucher sur les deux profils en duel. Le [test 3D](../web/scripts/qualify-showroom.mjs) compare les pixels avant et après rotation, vérifie le maintien du focus et contrôle les trois cibles tactiles de 44 pixels au minimum.

## Étincelles aux sorties latérales sur le Web

Sur *Dodo Rodéo*, une gerbe de dérapage peut revenir au coin d’une rampe arc-en-ciel alors que le centre du bolide est déjà sur le parquet. Le [calcul du support](../web/src/tire-contact.js) tient compte de la portée latérale des pointes au pied des deux rampes, y compris pour les jets de turbo. Un bolide qui passe dessous reste au niveau du parquet. Sur *Seau express*, les étincelles gardent l’inclinaison du châssis au bord de la planche et remontent juste assez pour dégager le sable.

Le [test de contact](../web/scripts/test-contact.mjs) rejoue deux positions de Malia avec la graine 42 et y déclenche une gerbe. Il compare les six pointes de chacune des huit étincelles aux modèles décodés à 60 et 120 Hz, avec et sans marquages, et vérifie que les étincelles restent dans le volume de rendu existant. Le changement conserve la géométrie, le nombre de particules et la physique.

## Comparer les teintes au doigt sur le Web

Dans **Atelier → Peinture**, glisser sur les miniatures permet de comparer les teintes sur le bolide. Lever le doigt conserve l’essai, toucher une miniature enregistre la teinte. Un geste interrompu ou relâché hors du nuancier rétablit l’essai précédent. Le défilement vertical reste disponible. Les pictogrammes « Aperçu » et « Choisir » illustrent les deux gestes avec les libellés bilingues du jeu.

À 480 × 220, les flèches de rotation recouvraient le bouton central de 20 pixels. En paysage, à partir de 480 pixels de large et jusqu’à 290 pixels de haut, le titre et le bouton de fermeture passent au-dessus des teintes. Le plateau conserve son format 4:3 et les trois commandes gardent chacune au moins 44 × 44 pixels. Les contrôles vérifient aussi l’espace entre les commandes à 480 × 240, 480 × 320 et 568 × 220.

Après une rotation, survoler une miniature puis appuyer sur Entrée ou A valide la teinte affichée. En quittant le nuancier sans agir, le joueur retrouve le bouton de rotation et l’essai précédents. Les touches Début et Fin, la tabulation vers le plateau et les boutons d’épaule conservent la teinte à l’essai.

Le [contrôle 3D](../web/scripts/qualify-showroom.mjs) compare les pixels avant et après glissement, teste une interruption et vérifie le profil ainsi que les chargements de modèles. Le [contrôle du menu](../web/scripts/qualify-mode-menu.mjs) couvre le repli 2D, le petit écran en paysage et les consignes en français et en anglais.

## Peinture des roues et finitions des miniatures Web

Sur le Boulon Buggy de Gigi, les moyeux et les inscriptions des pneus partagent le vert citron de la coque. La [peinture personnalisée](../web/src/studio-models.js) les laissait changer de couleur dans le garage et en course. Les pièces sous les quatre pivots de roue conservent maintenant leurs matériaux d’origine, comme sur Apple. Le [test des modèles](../web/scripts/test-showroom.mjs) contrôle les huit bolides de base, puis les huit équipages Studio avec deux teintes distinctes.

La galerie montre la carrosserie équipée dès l’illustration, même avec la couleur d’origine. Les [miniatures](../web/src/replay-cars.js) reprennent les quatre optiques et la valise du Raid, la lame et l’aileron du Sprint et le feu central de chacun. Le contour du joueur suit les accessoires. La carte, le podium et le ralenti partagent ce dessin. Le ralenti conserve une seule planche précalculée.

Si la planche d’atelier manque, trois miniatures de 96 × 72 pixels montrent le bolide et sa peinture, y compris pour comparer les carrosseries verrouillées. Le [contrôle du menu](../web/scripts/qualify-mode-menu.mjs) coupe la requête pour les huit équipages. Il compte les optiques séparées, vérifie le feu central, la couleur et le contour du premier joueur, puis rétablit la planche à la réouverture.

## Étincelles aux coins du pont, de la planche et de la racine sur le Web

Quand le bolide longeait le pied d’une pente par le côté, la gerbe pouvait traverser le bois. Le [choix du support](../web/src/tire-contact.js) tient compte de la portée de la gerbe dans les deux axes de la pente. Seules les pointes au-dessus du bois suivent le relief. La physique, le nombre de particules et le volume de rendu restent inchangés.

Le [test de contact](../web/scripts/test-contact.mjs) place le bolide à plat aux quatre coins du pont du garage, près de la racine en forêt et au bord de la planche du square. Il mesure les six pointes des huit étincelles sur les modèles décodés, à 60 et 120 Hz, avec et sans marquages, y compris ceux du Grand détour et de Seau express. Ces positions sont imposées pour reproduire les sorties latérales.

## Casques et optiques des bolides Web

En l’absence des équipages Studio, la peinture de la carrosserie changeait aussi onze pièces de Rita, Gigi, Lola et Malia. Les [modèles de secours](../web/src/studio-models.js) conservent les couleurs des casques et des tenues. Le [test des huit bolides](../web/scripts/test-showroom.mjs) vérifie aussi que le toit de Baron et la carrosserie de Papi restent personnalisables.

Sur les [miniatures](../web/src/replay-cars.js) du plan, du podium, du ralenti et de l’atelier, les quatre phares de Gigi forment une rampe droite. Les deux optiques extérieures de Rita sont en retrait. Le [contrôle du menu](../web/scripts/qualify-mode-menu.mjs) distingue ces phares des quatre projecteurs supplémentaires du Raid pour les trois carrosseries, même quand les illustrations manquent.

## Jets de turbo et étincelles le long du bois sur le Web

Quand le bolide roule à plat juste à côté du pont du garage, de la planche du square ou de la racine en forêt, les jets et les étincelles peuvent atteindre le flanc du bois. Le [calcul du support](../web/src/tire-contact.js) tient compte de la portée de chaque effet au départ. Seules les pointes qui atteignent la surface du bois imposent de relever la particule. Les copeaux et les grains suivent toujours leurs propres points de contact.

Le [test de contact](../web/scripts/test-contact.mjs) ajoute cinq positions imposées le long des flancs et aux coins des trois obstacles. Il examine les pointes des jets et des étincelles sur les modèles décodés à 60, 120 et 144 Hz dans les deux qualités de rendu. Ces fréquences sont des pas de simulation. Les lots de dessin et la physique restent identiques.

## Progression du profil dans le choix des modes Web

Dès le premier résultat, **Grand Prix** affiche les étoiles gagnées sur 18 et **Épreuve spéciale** le nombre de tracés terminés sur trois. Le [menu](../web/src/mode-menu.js) compte chaque tracé actuel une seule fois. Les trois coupes apparaissent après le choix de **Coupes**. Sur la Coupe des flocons, « Saison terminée » et « Champion de saison » indiquent le résultat de la série. Finir les trois spéciales séparément ne décerne aucun de ces titres.

Le [contrôle du Grand Prix](../web/scripts/qualify-grand-prix.mjs) vérifie les libellés en français et en anglais, le profil invité, la restauration de J2 et une mise à jour depuis un autre onglet. Les compteurs restent indépendants de la reprise d’une grille et suivent le profil sans déplacer le focus.

## Effets de turbo au bord des rampes de Dodo Rodéo sur le Web

Au pied des deux rampes arc-en-ciel, un bolide sur le parquet peut frôler le bord surélevé. Le [calcul de contact](../web/src/tire-contact.js) tient compte de la hauteur du flanc lorsque les jets ou les étincelles atteignent la pente par le côté. Sous le tablier, les effets restent sur le parquet. Les [essais](../web/scripts/test-contact.mjs) vérifient les deux orientations à 60, 120 et 144 Hz simulés dans les deux qualités. Les quantités de particules et la physique restent inchangées.

## Résultats des chapitres et kits entre onglets sur le Web

Dans **Profils et options**, les six chapitres reprennent les affiches et les étoiles du garage. Un portrait indique le rival battu. À grande taille de texte, le nom dispose de toute la largeur sur petit écran. Lorsqu’un autre onglet enregistre une course, les [résultats du profil](../web/src/grand-prix.js) et les choix de [carrosserie](../web/src/studio.js) suivent la nouvelle sauvegarde. Les grilles de reprise gardent leur contrôle d’identité au lancement.

Les [essais Grand Prix](../web/scripts/qualify-grand-prix.mjs) passent de la sauvegarde de secours de J2 à un palmarès complet, puis reviennent au profil initial. Ils vérifient le focus, les succès ouverts, les autocollants, la lecture à 320 pixels et 200 %, le verrouillage du kit Raid et la conservation d’une teinte en cours d’essai.

## Déplacer la carte agrandie sur le Web

Sur le plan et l’affiche, un [glissement à la souris](../web/src/map-zoom.js) déplace la vue agrandie. Un clic simple revient à la vue entière. Pendant une visite, le point bleu clair repère le bolide arrêté et le cadre jaune suit la zone visible. Le défilement tactile reste natif.

Les [essais du menu](../web/scripts/qualify-mode-menu.mjs) vérifient le glissement, son annulation, le clic suivant et la position du bolide dans la miniature après un changement de taille ou de cadrage.

## Sable et feuilles sur les côtés du bois sur le Web

Sur **Pelle Position**, **Miettes en sous-bois** et leurs spéciales **Seau express** et **Le grand détour**, une gerbe projetée par une roue sur le sol peut passer au-dessus du bord de la planche ou de la racine. Dès le départ, le [rendu des particules](../web/src/race-effects.js) estime la hauteur du centre à l’entrée sur le bois à partir du vol qui sera affiché. Il tient compte du rebond du grain et du mouvement latéral de la feuille, qui peut changer de sens. Le choix du niveau reste ainsi le même à 30 et à 240 Hz. Les débris qui franchissent le flanc retombent sur le bois. Ceux qui passent plus bas gardent leur niveau. Les réglages de conduite, les portes et les lots de dessin restent identiques.

Le [test de contact](../web/scripts/test-contact.mjs) vérifie les deux côtés, près du pied et du sommet, dans les deux qualités et à 60, 120 et 144 Hz simulés. Il compare les pointes des débris aux surfaces des modèles décodés. Pour chacun des deux décors, trois positions latérales supplémentaires couvrent le passage au-dessus, le passage en dessous et un départ sous le bord. À âge égal, la hauteur du premier débris doit rester identique à 30, 60, 120 et 240 Hz dans les deux qualités et des deux côtés.

## Suivre sa progression sur les cartes Web

Le [profil](../web/src/grand-prix.js) réunit les six chapitres et les trois épreuves spéciales. Les spéciales reprennent l’affiche et le contour du tracé utilisés dans le menu **Coupes**. Une coche et le mot « Terminé » identifient les arrivées du profil actif. Choisir une spéciale prépare le départ en solo. Le raccourci du garage retrouve le circuit ou la coupe quittée et rétablit les deux sièges du duel.

Si une autre fenêtre enregistre une course, l’[aperçu agrandi](../web/src/ui.js) actualise les étoiles ou la mention « Terminé » du tracé consulté. La sélection de départ, le zoom et la visite restent en place. À 320 × 320 pixels et 200 % de texte, le titre et les étoiles du Grand Prix partagent une ligne pour laisser les commandes accessibles.

Les essais de [collection](../web/scripts/qualify-collection.mjs) et du [Grand Prix](../web/scripts/qualify-grand-prix.mjs) couvrent le changement de profil, les cartes et leurs descriptions en français et en anglais, le retour au duel, la mise à jour d’une autre manche que celle du départ et les six plans avant et après zoom.

## Retrouver sa coupe et ses pilotes sur le Web

Depuis la Coupe des flocons, on peut choisir une spéciale dans le profil ou le menu des modes. Le raccourci **Ma coupe** revient à la première manche de la série. Une fois dans la coupe, le raccourci **6 circuits** reste disponible. L’[essai de collection](../web/scripts/qualify-collection.mjs) parcourt les deux chemins depuis la coupe et vérifie le retour au championnat.

Au garage et dans le [profil](../web/src/grand-prix.js), chaque reprise indique la prochaine manche et montre le circuit ainsi que les portraits des pilotes de la sauvegarde, dans l’ordre des volants. Les noms restent lisibles lorsque l’écran est trop étroit pour l’affiche. Un changement dans un autre onglet actualise uniquement les reprises concernées. Si le bouton actif change de manche ou disparaît, le focus revient au profil sélectionné. Il faut alors choisir à nouveau la course.

Les [essais du Grand Prix](../web/scripts/qualify-grand-prix.mjs) utilisent les grilles produites par le moteur pour la Coupe de la maison et la Coupe en promenade. Ils vérifient les reprises solo et duel, le remplacement et le retrait d’une grille, le maintien du focus sur une autre grille, les deux langues et le texte à 200 %. Les contrôles de validité et d’identité au départ restent en place.

## Copeaux sur les flancs du pont du garage sur le Web

Dans **Boucan au garage**, une roue sur le béton peut projeter des copeaux de métal au-dessus du bord de la rampe. Le [calcul de contact](../web/src/tire-contact.js) fournit la pente du pont au même calcul de vol que pour le sable et les feuilles. Dès l’émission, celui-ci estime la hauteur du copeau au franchissement du flanc. Ainsi, deux images espacées de part et d’autre du sommet de l’arc donnent la même décision qu’une série d’images plus rapprochées. Si le copeau passe au-dessus du bois, le [rendu](../web/src/race-effects.js) protège ses pointes dès qu’elles atteignent la pente, même avant le centre du copeau. Les copeaux trop bas poursuivent leur trajet sous le tablier.

Le [test de contact](../web/scripts/test-contact.mjs) croise quatre positions de départ, les deux côtés du pont, les deux qualités et cinq fréquences simulées (30, 60, 120, 144 et 240 Hz). Sur le modèle décodé, deux départs distants de 0,01 unité placent les copeaux de part et d’autre du tablier. Le nombre de particules, les lots de dessin et la conduite restent inchangés.

## Du profil au podium sur le Web

Si une sauvegarde apparaît ou disparaît dans un autre onglet, le [profil](../web/src/grand-prix.js) garde la reprise ou le chapitre actif à la même hauteur dans la fenêtre, dans la limite du défilement disponible. Un défilement volontaire vers une autre partie du profil reste possible. Si la grille active change, la sélection revient à l’onglet du joueur.

Les [miniatures](../web/src/replay-cars.js) reprennent les motifs des [huit modèles](../scripts/studio3d/bonnet_art.py), dont l’étoile de Lola et la cocarde de Papi. Le dessin tient entre le pare-brise, les phares et les accessoires de chaque carrosserie. Les modèles 3D et les palettes de peinture restent inchangés.

Au [podium](../web/src/mode-menu.js), un segment plein sous le numéro de manche représente une course disputée. Dans la Coupe des flocons, l’affiche de la manche suivante reprend le contour de la spéciale. Sur les petits écrans, les noms et les commandes restent prioritaires. Le classement défile entre le titre et les deux boutons. En cas de déconnexion de la manette, le raccourci Options / Menu reste visible et le lecteur d’écran conserve la consigne complète.

Les essais du [Grand Prix](../web/scripts/qualify-grand-prix.mjs) suivent la sélection à la manette pendant les mises à jour. Les essais du [garage](../web/scripts/qualify-mode-menu.mjs) vérifient les motifs sur les trois carrosseries. Les [essais de podium](../web/scripts/qualify-resilience.mjs) contrôlent la place du classement et les deux boutons à 200 % de texte jusqu’à 320 × 320 pixels. La variable `DISCONNECT_AT_PODIUM=1` rejoue ce contrôle après la perte d’une manette.

## Comparer les coupes et reprendre une partie sur le Web

Le [menu des modes](../web/src/mode-menu.js) attend le choix **Coupes** pour détailler les trois itinéraires. Dès que le moteur fournit le catalogue, chaque carte indique le nombre de manches et de tours par manche. La Maison et la Promenade proposent trois manches de trois tours. Les Flocons proposent trois spéciales de deux tours.

Le championnat et les coupes avec une sauvegarde validée affichent les portraits des pilotes dans l’ordre des sièges, le numéro de manche et le nom de la prochaine piste. Si un portrait manque, les initiales prennent sa place et le nom reste accessible au lecteur d’écran. Choisir l’épreuve place le focus sur la commande de reprise du garage. Une seconde action lance la course.

Sur un podium de duel, le numéro du siège rallonge le nom du vainqueur. En grands caractères, le trophée et le portrait se resserrent pour laisser les deux commandes visibles. Le [test du podium](../web/scripts/qualify-resilience.mjs) simule un long bandeau de victoire sur une arrivée du moteur Web. Les essais de [chargement](../web/scripts/qualify-garage-loading.mjs), de [sélection](../web/scripts/qualify-mode-menu.mjs) et du [Grand Prix](../web/scripts/qualify-grand-prix.mjs) couvrent les deux langues, les changements de sauvegarde et la perte d’un portrait.

## Miettes au bord de la tartine sur le Web

Dans **Tartines en cavale**, une roue posée sur la table peut renvoyer une miette vers la croûte. Le [calcul de contact](../web/src/tire-contact.js) suit le contour de la tranche tournée et prend en compte la longueur de la miette. La pointe peut ainsi atteindre le pain avant le centre. Le [rendu](../web/src/race-effects.js) lit la hauteur du marquage une seule fois au départ de la miette. Il ne l’applique que sur le pain. Les miettes sur la table peuvent encore passer sous la partie de la flèche qui dépasse.

Le [test de contact](../web/scripts/test-contact.mjs) compare les pointes au modèle décodé des quatre côtés, dans les deux qualités et en présence de gouttes de café. Un départ oblique vérifie aussi la flèche au même instant à 60, 120 et 240 Hz simulés. Les emplacements des roues, la conduite, le nombre de particules et les lots de dessin restent inchangés.

## Choisir une épreuve spéciale sur le Web

Le [menu des modes](../web/src/mode-menu.js) garde les sept choix au premier niveau. **Épreuve spéciale** ouvre les trois affiches de **Seau express**, **Le grand détour** et **Étoile polaire** dès que le catalogue est disponible. Chaque carte montre le tracé, le nombre de tours et les arrivées du profil. Les conseils de pilotage restent accessibles en paysage court et les descriptions des portes sont disponibles pour les lecteurs d’écran. Si une affiche manque, le plan du bon parcours la remplace.

Le bouton **Modes de jeu**, Échap ou le bouton de retour de la manette replacent le focus sur **Épreuve spéciale** sans modifier le départ prévu. Valider une spéciale la prépare au garage en solo. Le raccourci du garage permet de retrouver le circuit ou la coupe et les deux sièges du duel précédent. Pendant le chargement du catalogue, le mode solo reste accessible directement.

Les [essais de sélection](../web/scripts/qualify-mode-menu.mjs) couvrent les deux langues, la manette, le tactile, le clavier, les images manquantes et les grands caractères. Les [essais du Grand Prix](../web/scripts/qualify-grand-prix.mjs) vérifient que les arrivées se mettent à jour sans déplacer le focus. À 200 % de texte, les affiches passent sous les noms de reprise avant que les mots ne se coupent. Si la sauvegarde d’une autre coupe change, la ligne qu’on lit reste en place.

## Copeaux sur la craie du pont du garage Web

Dans **Boucan au garage**, les traits de craie horizontaux dépassent légèrement de la pente du pont. Les [copeaux](../web/src/race-effects.js) lancés par les roues en dérapage tiennent compte du relief du trait, lu une fois au départ dans la grille existante. En vol, la hauteur du tablier sous le copeau et la pente jusqu’à sa pointe la plus éloignée déterminent la hauteur minimale. En tours libres, sans craie, la trajectoire reste inchangée.

Le [test de contact](../web/scripts/test-contact.mjs) compare les pointes au maillage des traits sur les deux pentes à 60, 120 et 240 Hz simulés, en qualité normale et allégée. La simulation de conduite et le nombre de particules ne changent pas.

## Reprendre la lecture et choisir son chapitre sur le Web

Dans le [menu des modes](../web/src/mode-menu.js), **Grand Prix** ouvre les six chapitres. Chaque affiche associe le nom du circuit au titre du chapitre, au portrait du rival et aux trois [étoiles](../web/src/chapter-stars.js) du profil. Le plan du circuit remplace une photo indisponible. La description accessible indique les étoiles gagnées, le nom du rival et les portes à franchir. Le bouton de retour, Échap et la manette permettent de retrouver le choix des modes sans modifier les sièges du duel. Valider un chapitre prépare ses trois objectifs au garage. Le départ reste une action séparée.

Quand une sauvegarde change dans un autre onglet, le menu tient compte de la carte visible après un défilement tactile. Par exemple, l’arrivée de **Seau express** peut ajouter une ligne au-dessus d’**Étoile polaire**. La mise à jour conserve la position de lecture, même quand le premier bouton garde le focus hors écran.

Les [essais des menus](../web/scripts/qualify-mode-menu.mjs) couvrent le français et l’anglais, les six affiches, la navigation à deux colonnes, le plan de secours et le retour au duel. Les [essais du Grand Prix](../web/scripts/qualify-grand-prix.mjs) contrôlent la sélection et l’actualisation des étoiles, le profil invité et la lecture à 200 % dans les spéciales.

## Copeaux au pied des rampes de Dodo Rodéo sur le Web

En dérapant sur le parquet à côté d’une rampe, une pointe de copeau pouvait traverser une latte alors que son centre restait en dehors du tablier. Le [rendu des roues](../web/src/race-effects.js) vérifie les pointes à proximité des bords des deux rampes. La [surface de contact](../web/src/tire-contact.js) tient compte des bords du modèle décodé. Les copeaux soulevés au sol sous la partie haute restent sous la rampe.

Les [tests de contact](../web/scripts/test-contact.mjs) comparent les pointes au modèle 3D sur chaque rampe et lors d’un passage en dessous. Les 24 cas croisent ces trois positions, les deux niveaux de détail, la présence ou l’absence de fléchage et les fréquences de 60 et 120 Hz. Le nombre de particules, les passes de rendu et la physique restent inchangés.

## Choisir son circuit de contre-la-montre sur le Web

Le [menu des modes](../web/src/mode-menu.js) affiche les six circuits quand on ouvre **Contre-la-montre**. Chaque carte associe l’affiche, le tracé et les trois tours. Le fantôme indique le meilleur temps local à la milliseconde pour le pilote et la difficulté affichés. Le lecteur d’écran annonce la durée avec ses unités. Le choix prépare le circuit au garage. Le départ reste séparé.

Le [jeu](../web/src/game.js) lit les fantômes un à un, vérifie la clé de la course et fait valider les données par le moteur. Le choix reste disponible pendant la lecture ou si le stockage est indisponible. Les modes Invité et démo ne consultent pas les records. Le [test de partage](../web/scripts/qualify-sharing.mjs) couvre le changement de pilote et de difficulté, un fantôme corrompu, un autre mal classé et la confidentialité du mode Invité.

Après plusieurs visites de sous-menus dans le même dialogue, Chromium et WebKit peuvent imposer la fermeture du dialogue au deuxième appui sur Échap. Le [garage](../web/src/ui.js) intercepte cette touche dans les sous-menus et rend le focus au mode correspondant. Un nouvel appui au niveau des modes referme le dialogue.

En paysage court, la grille du **Grand Prix** garde aussi sa disposition compacte au passage du seuil de 39 rem. Les [essais de navigation](../web/scripts/qualify-mode-menu.mjs) vérifient la visibilité de la dernière rangée et de ses étoiles, le retour à la manette sans modifier un duel et la lecture en français et en anglais jusqu’à 200 %.

## Garder les copeaux au-dessus du bois au départ

Sur la planche de **Pelle Position** et la racine de **Miettes en sous-bois**, une pointe de copeau pouvait traverser la pente dès la première rotation, alors que son centre suivait bien le relief. Les [effets de roue](../web/src/race-effects.js) vérifient les six pointes pendant les 8 % initiaux du vol sur ces deux supports. Seule la hauteur visuelle du copeau change en cas de contact. La réserve de particules et le nombre de passes restent identiques.

Les [tests de contact](../web/scripts/test-contact.mjs) mesurent la distance minimale au maillage des deux supports à 120, 240 et 360 Hz simulés, dans les deux niveaux de détail. Ils vérifient que les copeaux frôlent le bois sans passer au travers.

## Choisir le lieu du championnat ou des tours libres sur le Web

Dans le [menu des modes](../web/src/mode-menu.js), **Championnat** et **Tours libres** ouvrent chacun les six circuits. Les cartes associent l’affiche, le plan du tracé, le nombre de tours et un pictogramme du lieu accompagné de son nom. Si une affiche manque, le plan prend sa place. **Duel express** garde son accès direct à la cuisine.

La validation prépare le circuit dans le garage. La course attend le bouton de départ. Échap ou B ramène au mode consulté et conserve le choix précédent, y compris les deux pilotes en duel. Tant que le catalogue charge, le garage accepte encore un choix de mode seul.

Avec un texte agrandi à 200 %, remonter depuis la carte suivante permet de lire d’abord le bas d’une grande carte, puis de revenir au titre. Cela rend de nouveau accessibles au clavier et à la manette les records du contre-la-montre que le haut de la carte pouvait repousser hors du cadre.

Les [essais du menu](../web/scripts/qualify-mode-menu.mjs) couvrent les deux langues, la police de secours, les pictogrammes, les plans, la sélection et le retour. Les [essais de partage](../web/scripts/qualify-sharing.mjs) vérifient aussi la remontée vers le record sur un écran de 320 × 320.

## Garder les copeaux au-dessus des joints du parquet sur le Web

Dans **Dodo Rodéo**, les lames reposent sous le niveau de référence, tandis que leurs joints le dépassent légèrement. À fréquence élevée, une pointe pouvait traverser un joint pendant la première rotation du copeau. Les [effets de roue](../web/src/race-effects.js) vérifient maintenant les joints longitudinaux et les raccords décalés en bout de lame pendant les 8 % initiaux du vol, uniquement si une pointe peut atteindre le parquet.

Les [tests de contact](../web/scripts/test-contact.mjs) comparent la garde au maillage des deux types de joints, en qualité normale et allégée à 120, 240 et 360 Hz simulés. La correction ne modifie ni la trajectoire des bolides ni le nombre de particules ou de passes de rendu.

## Lire les neuf tracés des coupes et remonter les grandes cartes sur le Web

Les trois itinéraires du [menu Coupes](../web/src/mode-menu.js) montrent chacun les trois tracés dans l’ordre des manches. Le liseré reprend la couleur du trophée. Un petit damier se place sur la ligne d’arrivée. Cela permet en particulier de distinguer la Coupe en promenade de la Coupe des flocons, qui traverse les mêmes décors avec d’autres portes. Si une affiche manque, seul le plan de remplacement apparaît. Le bouton **Manche suivante** reprend le même tracé sur le podium.

En remontant avec le clavier ou la manette dans **Grand Prix** et **Épreuve spéciale**, on peut lire le bas des grandes cartes avant de revenir au titre. Les étoiles, les tours et les marques de progression restent ainsi accessibles quand le texte est agrandi. Le bouton de retour laisse aussi davantage de largeur à **Championnat** et **Tours libres** entre 150 et 200 %.

Les [essais du menu](../web/scripts/qualify-mode-menu.mjs) vérifient l’ordre, les dimensions et le secours en cas d’image absente dans les deux familles de circuits. Le [test des plans](../web/scripts/test-minimap.mjs) compare sur les neuf tracés le premier point de la boucle à la porte d’arrivée. La [Coupe en promenade](../web/scripts/qualify-outdoor-cup.mjs) compare les deux annonces de manche aux vignettes du menu.

## Voir les quatre pilotes sur un écran large de faible hauteur

À 960 × 620, le portrait du vainqueur au-dessus des résultats repoussait le quatrième pilote presque entièrement hors de la partie visible du podium. La [mise en page en paysage](../web/src/studio.css) place maintenant le vainqueur à côté des quatre temps jusqu’à 720 pixels de hauteur à partir de 760 pixels de large. Le classement général suit sur toute la largeur. Dans une coupe, les actions se placent côte à côte quand la taille du texte le permet.

La [Coupe en promenade](../web/scripts/qualify-outdoor-cup.mjs) vérifie les quatre lignes et les actions sur les trois podiums à 760 × 541, 960 × 620 et 1 280 × 720. Le [test en duel](../web/scripts/qualify-duel.mjs) couvre aussi l’écart entre les pilotes et les commandes à 760 × 541 et 960 × 620.

## Éviter les calculs inutiles au sommet des gerbes d’étincelles

Pour une gerbe lancée à plat, la hauteur de la pointe la plus basse se déduit des trois axes de la particule. Si cette pointe dépasse déjà le sommet possible du décor, [le contrôle de contact](../web/src/tire-contact.js) peut ignorer les six transformations vers les coordonnées du circuit. Ce raccourci s’applique aux règles et à la confiture de **Tartines en cavale** et au tapis de **Dodo Rodéo**. Sur un dévers ou près du sol, chaque pointe garde son contrôle habituel.

Le [test de contact](../web/scripts/test-contact.mjs) vérifie le cas à plat et la garde de 0,001 unité de scène après inclinaison. Une comparaison locale de 23 904 poses entre 60 et 240 Hz simulés a compté 124 524 transformations au lieu de 143 424, à positions identiques. Cette mesure concerne uniquement les pointes des particules.

## Relire les deux manches du Duel express à la manette

À 560 × 320 et 640 × 360 avec le texte à 200 %, le défilement s’arrêtait au dernier chrono et la consigne de permutation restait sous les boutons. La [navigation à la manette](../web/src/pad-menu.js) inclut désormais le texte sous les temps et permet de remonter au vainqueur. Le [test de Duel express](../web/scripts/qualify-sprint.mjs) parcourt le récapitulatif dans les deux sens, sur les deux manches, en paysage et en portrait.

## Comparer les points et garder les quatre temps à l’écran

Sur le [podium Web](../web/src/ui.js), le classement général associe le rang, le portrait du garage et le total de chaque pilote. Un segment correspond à un point. Le premier total remplit la barre et des scores égaux occupent la même longueur, dans l’ordre décidé par le moteur. Lorsque la place manque, les chiffres et les noms restent prioritaires. En [duel](../web/scripts/qualify-duel.mjs), chaque joueur conserve son numéro et son repère de siège.

À 200 % de texte, le passage de 540 à 541 pixels de hauteur empilait les actions et masquait deux temps à 760 pixels de large. Les [commandes de coupe](../web/src/mode-menu.css) restent désormais côte à côte sur ces écrans. La [Coupe en promenade](../web/scripts/qualify-outdoor-cup.mjs) vérifie les trois podiums à 560 × 320 en texte normal, puis à 760 × 541 et 960 × 620 en texte normal et doublé. Elle recalcule les points à partir de chaque arrivée et contrôle les barres du classement final.

Sur la finale à 960 × 620, le nom du vainqueur et **Classement général** partagent une ligne. Le message de sauvegarde reste alors lisible sous les points. Sur les écrans plus petits, la [manette](../web/scripts/qualify-resilience.mjs) permet de lire les indications sous le dernier score avant de passer à la rediffusion.

## Revenir à l’écart du duel et suivre les portes du tour

À 1 024 × 768 avec le texte à 200 %, la [manette](../web/src/pad-menu.js) quittait le podium alors que le portrait et l’écart du duel restaient au-dessus de l’écran. La flèche Haut remonte jusqu’au début du panneau avant de passer aux actions. À 760 × 541, les deux actions tiennent côte à côte en championnat comme en coupe. L’espacement des lignes laisse la place au quatrième temps malgré les deux écussons de joueur. Le [test du duel](../web/scripts/qualify-duel.mjs) repart du classement général aux deux tailles et vérifie qu’on peut ensuite quitter le podium.

Sous le numéro de porte, chaque pilote dispose de trois repères et d’un damier. Une coche indique une porte validée, un chevron reprend la couleur de la prochaine arche et les contours vides indiquent les suivantes. Le damier s’encadre quand il reste la ligne à franchir. Les alertes de surface, de retour et de secours gardent la priorité. Le Duel express conserve son propre drapeau. Le [décompte](../web/src/gate-cue.js) partage les valeurs de la pause et se lit en français et en anglais hors des annonces automatiques. Le [test du guidage](../web/scripts/test-gate-cue.mjs) fait manquer puis retrouver une porte sur les six circuits et les trois spéciales.

## Réduire les calculs au sommet des gerbes d’étincelles

Sur le pont du garage, la planche du square et la racine en forêt, le [contact](../web/src/tire-contact.js) vérifie d’abord si la distance au bois suffit pour toute l’étincelle. Le calcul tient compte de son plus long axe, de la pente et de la hauteur de peinture. Si une pointe peut encore toucher le sol, les six restent vérifiées, y compris au bord du bois. Le [test de contact](../web/scripts/test-contact.mjs) contrôle le départ et le sommet de chaque gerbe.

Comparaison locale avec la #282 sur les trajectoires de démonstration de Lola Pop, graine 42. Pour 71 gerbes déclenchées sur le bois et rejouées à 60, 120, 144 et 240 Hz, les 94 288 poses concordent bit à bit. Le nombre de transformations de coordonnées pour ces contacts passe de 565 728 à 147 760, centres compris. La mesure porte uniquement sur ces calculs.

## Suivre les trois victoires et relire la finale à la manette

En championnat, trois emplacements près du chrono se remplissent d’étoiles au fil des victoires. Le [podium](../web/src/ui.js) suit l’identifiant du pilote, même quand les deux joueurs choisissent le même personnage. Le classement indique le total sur trois. Le lecteur d’écran précise « 1 manche gagnée sur 3 » ou son équivalent anglais. Les deux langues distinguent le singulier du pluriel. La jauge atteint son maximum à la troisième victoire. Le bandeau doré montre alors le gagnant et son bolide. Les coupes à itinéraire conservent leurs points et leurs étapes.

Le [test de progression](../web/scripts/test-progression.mjs) suit deux Rita Piment pendant cinq manches et contrôle la reprise. Le [duel](../web/scripts/qualify-duel.mjs) vérifie que les trois repères laissent le chrono libre dès 560 × 320. Si le texte agrandi laisse trop peu de largeur, le total reste dans le classement.

En finale de coupe, la manette pouvait passer du dernier chrono aux scores en sautant le nom du champion. Au retour depuis le replay, elle pouvait aussi masquer le début du message de sauvegarde. Ces textes suivent maintenant la taille choisie et font partie de la [zone parcourue avec les scores](../web/src/pad-menu.js). À 200 %, le [parcours en promenade](../web/scripts/qualify-outdoor-cup.mjs) vérifie la lecture du nom dans les deux sens. Le test du duel contrôle le retour depuis le replay à 320 × 568.

## Alléger le contact des étincelles sur les rampes de Dodo Rodéo

Le [calcul de contact](../web/src/tire-contact.js) prolonge les deux pentes au-delà de leurs bords et tient compte de l’épaisseur maximale du ruban. Si l’étincelle entière passe au-dessus, une transformation du centre suffit. Au moindre doute, les six pointes restent contrôlées. Le [test](../web/scripts/test-contact.mjs) place une pointe au ras du ruban puis dégage la gerbe sur chacune des deux pentes.

Comparaison locale avec la #283 sur le trajet de démonstration de Lola Pop, graine 42. Pour 28 départs de gerbes imposés au pied des rampes et rejoués à 60, 120, 144 et 240 Hz, les 37 184 poses concordent bit à bit. Sur cet échantillon, les transformations de coordonnées passent de 223 104 à 75 068, centres compris, et les lectures du marquage de 223 104 à 38 940.

## Garder le bolide et le temps de lecture à l’écran

À 560 × 320, le curseur du [ralenti solo](../web/src/last-corner.js) prenait le focus alors que le haut du plan et le temps de lecture restaient cachés. Sur la coupe de la maison, le nom du circuit suivant laisse encore moins de hauteur. Le [lecteur](../web/src/grand-prix.css) place le tracé à côté des commandes en paysage court et sur les très petits écrans. Quand le texte s’agrandit, le bouton de lecture garde son nom accessible et son symbole tient à côté du curseur. Le défilement suit le focus sans recalculer la disposition à chaque image.

Le cartouche solo rappelle le pilote, son bolide peint et le résultat officiel pendant la relecture. Il se construit à la première ouverture et se réutilise ensuite. Le [parcours de coupe](../web/scripts/qualify-resilience.mjs) contrôle le résultat après rembobinage, la carte et les commandes jusqu’à 320 × 320 avec le texte à 200 %. Les deux points de vue du duel partagent toujours un seul plan.

À la [manette](../web/src/pad-menu.js), le début du classement inclut son titre dès la première manche. La [qualification du duel](../web/scripts/qualify-duel.mjs) parcourt le classement dans les deux sens à 200 % et simule l’abandon de Prune Panique en quatrième position. À 320 px de haut, les quatre résultats du championnat tiennent au-dessus des boutons grâce à un interligne plus serré, sans réduire les caractères.

## Écarter les étincelles qui passent loin de la tartine

Le [calcul de contact](../web/src/tire-contact.js) retient la hauteur maximale de la flèche peinte. Il peut écarter une étincelle entière au-dessus de cette limite ou au-delà de la croûte inclinée en tenant compte de son plus long axe. Près du bord et au ras de la table, il vérifie encore les six pointes. Le [test du modèle](../web/scripts/test-contact.mjs) couvre aussi un marquage de hauteur inconnue.

Comparaison locale avec la #284 dans Tartines en cavale. Huit gerbes imposées à partir de la démo de Lola Pop, graine 42, et quatre dirigées vers les côtés de la tartine à 60, 120, 144 et 240 Hz donnent 15 936 poses identiques bit à bit. Sur cet échantillon, les transformations de coordonnées passent de 95 616 à 13 662, centres compris, et les lectures du marquage de 18 672 à 6 176. Ces compteurs ne mesurent pas la cadence sur appareil.

## Revoir le sol sous chaque roue

Sur les six circuits et les trois spéciales, le [plan du ralenti](../web/src/finish-art.js) reprend les matières de la minicarte et les couleurs des décors sur les vibreurs. Les motifs du tapis, du bois et de la glace passent sous le tracé, le pointillé et les portes. Le fond reste en cache pendant la lecture et le rembobinage.

L’[enregistrement](../web/src/last-corner.js) retient les contacts arrière des joueurs aux instants déjà échantillonnés, dans la limite de 95 poses. Le ralenti dessine au plus un grain ou une goutte par roue et par pose pour le pilote suivi. Le déplacement et le fondu dépendent du temps de l’extrait. Les deux roues peuvent ainsi rouler sur des matières différentes, y compris à cheval sur le pont du garage. La [palette et le seuil de vitesse](../web/src/tire-materials.js) sont communs avec la course. Le plan décrit une seule fois les surfaces glissantes ou collantes rencontrées par le pilote, même à faible vitesse.

Les [tests du ralenti](../web/scripts/test-last-corner.mjs) vérifient les neuf projections, les essieux à cheval sur deux matières, les sauts, les secours, les changements de point de vue et le retour à la même image. Le [test de course](../web/scripts/qualify-race-effects.mjs) compte aussi les pictogrammes de danger avant de contrôler leur lisibilité sur la minicarte.

## Garder le podium ouvert et le ralenti lisible

À 680 × 541 dans la Coupe de la maison, le titre et le bouton de la manche suivante pouvaient rogner le plan et le temps de lecture. Le [lecteur](../web/src/grand-prix.css) mesure désormais la place entre ces deux éléments pour disposer la carte et les commandes. Après plusieurs ouvertures, Chromium pouvait aussi fermer le podium malgré l’annulation de la fermeture native. Le jeu traite Échap dès l’appui et rend le focus au titre du ralenti. Le [parcours de coupe](../web/scripts/qualify-resilience.mjs) vérifie ces retours successifs au clavier et la navigation à la manette jusqu’à 200 %.

## Éviter les lectures de relief au-dessus des rampes

Le [calcul de contact](../web/src/tire-contact.js) compare la hauteur des jets au prolongement de la pente en tenant compte du marquage et de la taille des éclats. Il garde le contrôle des six pointes lorsque la marge est insuffisante ou le relief inconnu.

Comparaison locale avec la #285 sur 71 départs de jets imposés au pied des deux rampes de Dodo Rodéo, du pont du garage, de la planche du square et de la racine en forêt. Les points de départ proviennent de la démo de Lola Pop, graine 42, une image sur huit à 60 Hz hors chute, saut et secours. À 60, 120, 144 et 240 Hz, les 8 662 poses concordent bit à bit. Sur cet échantillon, les lectures du marquage passent de 51 972 à 15 216. Cette comparaison ne mesure pas la cadence sur appareil.

## Tourner l’écran en gardant le ralenti ouvert

Le [lecteur](../web/src/last-corner.js) suivait le focus à l’ouverture. Quand la fenêtre changeait de taille avec le lecteur déjà ouvert, le focus restait au même endroit dans le document. Sur la première manche de la Coupe de la maison en passant de 560 × 320 à 320 × 560, le bas du chrono pouvait ainsi dépasser de 116 px.

Le lecteur observe les dimensions du panneau et de son contenu pendant l’ouverture. Il ramène à l’écran le pilote sélectionné ou le bloc de lecture selon le contrôle actif. L’image, le temps et le focus sont conservés. Le défilement manuel reste libre. Les [essais en coupe](../web/scripts/qualify-resilience.mjs) et [en duel](../web/scripts/qualify-duel.mjs) changent l’orientation et la taille du texte sans refermer le ralenti. La fermeture et le remplacement du podium libèrent les observateurs, même en mode calme.

## Freins, turbo et réception des miniatures sur le Web

Les [huit miniatures](../web/src/replay-cars.js) ont un liseré de lumière sur la carrosserie et des rainures sur les pneus. La même planche sert au ralenti pour toutes les positions. Les lampes classiques s’allument par paire. Sur les kits raid et sprint, le feu central reste visible sur la malle ou l’aileron. Les deux jets de turbo suivent le châssis.

À chaque pose retenue, le lecteur récupère les feux réellement allumés dans la [vue de course](../web/src/scene.js), un bit par place sur la grille. Un ralentissement sur une flaque ne suffit donc pas à allumer le frein du joueur. En saut, l’ombre se décale selon la hauteur du moteur. La trajectoire reste centrée sur la position enregistrée. La réception peut projeter un grain par roue en contact même à faible vitesse. Le curseur indique aussi le frein, le turbo, le saut et la réception dans sa valeur accessible en français et en anglais.

Les [tests du ralenti](../web/scripts/test-last-corner.mjs) couvrent deux bolides identiques, la lecture en sens inverse, les trois carrosseries, un saut entre deux échantillons et les secours. Les limites restent de 95 poses et de 30 dessins par seconde pendant la lecture automatique. Les [tests des feux](../web/scripts/test-car-lights.mjs) comparent les bits aux lampes de la scène de 60 à 240 Hz.

## Limiter les lectures de marquage au contact

Le [calcul des pointes](../web/src/tire-contact.js) utilise aussi la hauteur maximale quand le marquage constitue le sol. Une pointe déjà dégagée par la correction d’une autre peut éviter la lecture du motif. Les [tests de contact](../web/scripts/test-contact.mjs) couvrent les pentes, les étincelles inclinées et le cas d’un marquage sans hauteur maximale connue.

Comparaison locale avec la #286, démo WASM de Lola Pop, graine 42, à 60 Hz et rendu simulé à 60, 120, 144 et 240 Hz. Sur les mêmes 71 départs de jets que précédemment, les 8 662 poses sont identiques bit à bit et les lectures passent de 15 216 à 1 177. Sur les neuf tracés, une gerbe d’étincelles imposée toutes les 30 images de course au sol donne 989 gerbes et 1 313 392 poses identiques bit à bit. Les lectures passent de 548 964 à 81 893. Ces compteurs ne mesurent pas la cadence sur appareil.

## Garder les contacts au-dessus des cartes en papier

Les 19 cartes de la cuisine, de la chambre et du garage restent sur le sol, y compris en Tours libres quand les guides disparaissent. Le [calcul du contact](../web/src/tire-contact.js) relève leurs triangles visibles au chargement. Il utilise les deux diagonales de chaque triangle pour éviter qu’une carte inclinée ne soulève l’ombre à côté de la tartine. Sous la flèche de la tartine, le papier sur la table et le marquage en hauteur occupent deux plans de 48 lignes dans les mêmes 12 Kio. Le lit conserve sa propre hauteur.

Les [tests de contact](../web/scripts/test-contact.mjs) vérifient les ombres et les projections à la réception, avec et sans guides, sur les deux profils de rendu. En Tours libres, les trois pièces utilisent désormais la grille de contact de 12 à 18,5 Kio. Le dessin et la physique restent inchangés. Dans une démo WASM locale du garage avec Lola, graine 42 à 60 Hz, 104 points sur 175 142 étaient masqués par les cartes avant la correction. Aucun de ces points ne l’est après.

## Découper les neuf motifs du ralenti

Chaque tracé a son [motif en papier](../web/src/replay-landmarks.js). Le croissant, le train, la clé, le bateau, la coccinelle et le bonhomme de neige identifient les six circuits. Le seau étoilé, le gland et l’étoile distinguent les trois spéciales. Une ombre sous le ruban et un reflet sur chaque tête d’épingle soulignent le parcours.

À la création du [plan du ralenti](../web/src/finish-art.js), le lecteur cherche une marge libre sur tout l’extrait. Il tient compte des surfaces inclinées, des portes, du drapeau, des déplacements entre poses et du numéro de place en duel. Si les marges sont trop étroites, il laisse le plan libre. Le motif est imprimé dans le fond existant de 700 × 352 pixels. Les [tests du ralenti](../web/scripts/test-last-corner.mjs) vérifient les neuf silhouettes, le passage d’un rival entre deux images, la rupture de sa trace après un secours et la réutilisation du fond au rembobinage.

## Regrouper les lampes du turbo en qualité haute

Dans les huit [habitacles Web](../web/src/race-camera.js), la jauge utilise aussi en qualité haute le groupe de six lampes du profil léger. Les optiques incompatibles restent indépendantes. Les [tests de caméra](../web/scripts/test-race-camera.mjs) comparent les couleurs, le remplissage et les limites de visibilité des deux versions, y compris après un changement d’orientation en pause.

Sur les tableaux de bord isolés, à pleine charge en paysage, la mesure locale passe de 16 à 11 appels de dessin. Les 40 comparaisons par moteur de rendu, WebGL 2 et WebGPU dans Chromium en rendu logiciel, conservent les pixels de la zone contrôlée et les nombres de triangles. La cadence sur appareil reste à mesurer.

## Suivre le réglage actif quand l’écran tourne

Un changement d’orientation ou un agrandissement du texte pouvait cacher le curseur actif sous les boutons de pause. Le [panneau de réglages](../web/src/race-settings.js) suit la taille de son contenu et de sa fenêtre pendant la navigation au clavier ou à la manette. Il garde le libellé entier à l’écran quand la place le permet et donne la priorité à la commande sur les écrans courts. Quitter le réglage déconnecte l’observateur.

Les essais du [profil](../web/scripts/qualify-collection.mjs) et de la [pause](../web/scripts/qualify-input.mjs) vérifient le maintien du focus, la rotation et le texte agrandi à 200 %, jusqu’à 320 × 320 en pause.

## Garder les ombres et les projections sur les damiers

La [grille de contact](../web/src/tire-contact.js) relève les cases et chevrons au sol des trois pièces, y compris en Tours libres. Elle prend aussi en compte le damier de départ des six sprints. Sur les trois spéciales, chaque portique transmet les dimensions de ses 24 cases avant leur regroupement avec l’arche. La grille projette douze paires de cases au chargement. Elle écarte les montants et conserve les deux niveaux de la table et de la tartine. Les dimensions des grilles restent inchangées.

Les [tests de contact](../web/scripts/test-contact.mjs) placent un pneu et une miette sur les marquages des pièces avec et sans les guides. Les [tests des portes](../web/scripts/test-gate-art.mjs) sondent le départ des sprints et les douze damiers des spéciales avant la première image. Dans la démo locale de Lola en cuisine à 60 Hz, graine 42, les chevrons recouvraient 18 points d’ombre sur les 116 860 points contrôlés avec la #288. Ils n’en recouvrent plus sur cette séquence.

## Distinguer l’arrivée depuis le volant

Sur les neuf tracés, les [panneaux en émail](../web/src/course-art.js) portent un bord clair et deux vis en creux autour des numéros. Deux bandes à damier distinguent l’arrivée de la première porte jaune. Le lettrage de « FIN » ou « FINISH » est centré selon la hauteur réelle des caractères. Le dos et la tige prélèvent toujours la même teinte bleu nuit. Les plaques et les repères en vue haute des spéciales partagent la même texture.

Le [test des panneaux](../web/scripts/test-gate-art.mjs) contrôle les dimensions des textures, les couleurs, le contraste, le dégagement autour des lettres et la face visible depuis le siège. Les positions, les ouvertures et les 72 triangles de chaque panneau sont conservés.

## Retrouver les décors visibles à chaque changement de caméra

Pour les décors répétés, le [tri des objets visibles](../web/src/track-culling.js) vérifie d’abord le dernier exemplaire vu. Si celui-ci sort du champ, le plan de la caméra qui vient de l’exclure sert à tester les exemplaires suivants. La vue pilote, la vue haute et les ombres refont le contrôle avec leurs propres plans. Le [test de visibilité](../web/scripts/test-track-culling.mjs) passe d’une extrémité d’un lot à l’autre, puis cherche un lot entièrement hors champ.

Mesure locale avec Baron, graine 42, 120 poses par tracé espacées de 0,2 s. En alternant les deux vues sur chaque pose, le nombre de tests de boîtes pour la visibilité des lots d’instances passe de 140 540 à 128 521 sur 2 160 vues. En parcourant chaque série de caméras séparément, il descend à 124 281. Les mêmes objets et plages de triangles sont soumis au rendu. La fréquence d’affichage sur appareil reste à mesurer.

## Garder le pilote visible en relisant une arrivée

À 560 × 320 et 200 % de taille de texte, le nom pouvait passer sous le bandeau de la coupe. Le [ralenti solo](../web/src/grand-prix.css) place le temps de lecture à côté du curseur dans les fenêtres courtes et larges. Il reprend la police du titre de la coupe en conservant la taille demandée. Après rotation, le [lecteur](../web/src/last-corner.js) ramène toute la fiche dans la zone visible quand elle y tient, puis laisse le joueur défiler librement.

Le [parcours du podium](../web/scripts/qualify-resilience.mjs) contrôle la carte, le nom, le temps officiel et les commandes à l’ouverture et après rotation. Il vérifie également le maintien de l’image sélectionnée et le passage en mouvement réduit.

## Reproduire les exports

Pour les seuls habitacles, exécuter `bash scripts/export-cockpits.sh` sous Linux ou macOS avec Swift 6 et npm. Le [générateur](../scripts/export-cockpits.swift) lit les pilotes et la géométrie Swift. Il utilise les neuf textures existantes et appelle gltfpack 1.3.0 via npm. Pour employer une installation locale, définir `GLTFPACK` avec le chemin du binaire. Un répertoire de sortie facultatif permet de comparer les fichiers avant de remplacer ceux du jeu. L’export complet macOS appelle la même commande.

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

Le script de placement produit aussi `garage-plan.json` pour l’ardoise, en unités de Core. Si le tracé, les portes ou les positions changent, reconstruire le WASM, exécuter `node scripts/studio3d/placements.mjs`, vérifier les contacts et relancer la génération. Le contrôle des ressources bloque un catalogue obsolète. La [préparation des circuits](../scripts/studio3d/prepare-tracks.mjs) est intégrée à l'export macOS. Elle identifie les groupes à remplacer dans les GLB existants. Un changement de leur structure doit être inspecté si les nombres de pièces ne correspondent plus. Le script de migration des voitures ne sert qu'aux anciennes bases de la révision 485273b.

## Contrôle continu

Une fois le moteur web construit, les commandes ci-dessous vérifient les empreintes des fichiers, le plafond de 4 Mio par décor avec ses dépendances et 400 Kio par voiture avec son équipage. Le navigateur doit être disponible localement, par exemple via `CHROME_BIN`.

```bash
npm --prefix web run build
node web/scripts/qualify-studio.mjs .build/controle-course --race
node web/scripts/qualify-studio.mjs .build/mesures
node scripts/studio3d/inspect.mjs collectionGarage raccord virageGarage radiateur ecusson lustreurs
node scripts/studio3d/inspect.mjs guirlande rameau etoile enBas
node scripts/studio3d/inspect.mjs panneau ardoise cles pince empeigne cuir lacets caisse
node scripts/studio3d/inspect.mjs malia train virage etang
node scripts/studio3d/inspect.mjs locomotive poupee soeur sapin branches ecorce bosquet lisiere poudreuse
node scripts/studio3d/snow.mjs --check
python3 -B scripts/test-safari-frames.py
node scripts/studio3d/inspect.mjs --before malia train virage etang
```

Le test de course croise les deux caméras, les six circuits et les huit pilotes. Il rejoue chaque départ en forçant une réponse 404 pour le répertoire Studio. Il vérifie le graphe d'origine et compare les positions des voitures au même instant. Les images du test sont les vues de jeu. Le script d'inspection emploie la scène du jeu avec cadrage, lumière et ombres de présentation. Son option `--before` nécessite la révision 485273b dans l'historique local.

Le contrôle des exports valide chaque glTF avant compression, puis chaque paquet avec OpenUSD. Le test Chromium décode la version Meshopt. La livraison Apple reste à vérifier avec Xcode et sur appareil pour le chargement RealityKit, les couleurs des palettes, le vitrage, la mémoire et le temps de rendu. La mesure sur un rasteriseur logiciel sert à comparer les géométries. Pour les seuils matériels et les niveaux de détail envisagés, voir le [plan 3D](PLAN-3D-STUDIO.md).

## Lumière en course

Les six réglages de lumière se trouvent dans `web/src/light-rig.js` et dans `StudioLighting.Room` pour RealityKit. Les couleurs du soleil, du remplissage et de la fenêtre sont communes aux deux moteurs. Le panorama de réflexion suit la direction du soleil. Le Web le calcule sur 256 × 128 pixels. Apple emploie 512 × 256 pixels ou 256 × 128 sur le profil allégé. Les intensités de Three.js et les lux de RealityKit se règlent séparément.

L’export complet `scripts/studio3d/build.sh` recalcule les ombres une fois les GLB installés. Pour un export partiel ou une modification de la lumière, exécuter aussi les deux commandes suivantes depuis la racine du dépôt avec Node 24, après `npm ci --prefix web`.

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
