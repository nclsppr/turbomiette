# Turbo Miette — règles et pilotage

Choisis ton pilote et ton circuit. En solo, tu affrontes trois rivaux. En duel, vous partagez l’écran et affrontez deux rivaux. Pour courir seul en piste, choisis le contre-la-montre.

## Choisir une épreuve

Ouvre le menu **Épreuve** du garage web. Sur Apple, les tracés spéciaux et le tutoriel sont dans **Saison et collection**.

- **Championnat**. Choisis un circuit. Le premier pilote à gagner trois manches contre les mêmes adversaires remporte la coupe.
- **Grand Prix**. En solo, vise les trois objectifs de chaque chapitre pour [gagner des étoiles](#grand-prix-des-miettes-et-progression).
- **Coupe des flocons**. En solo, enchaîne les trois spéciales dans la même session. Les places valent 5, 3, 2 ou 1 point. Un abandon vaut zéro. La manche la plus récente départage les ex æquo.
- **Épreuve spéciale**. Choisis un seul [tracé de saison](PHASE-6.md#partir-en-piste) pour t’entraîner en solo.
- **Coupe de la maison**. Les quatre mêmes pilotes enchaînent la cuisine, la chambre et le garage, en solo ou en duel. Chaque arrivée rapporte 4, 3, 2 ou 1 point, selon le rang. Un abandon de l’IA rapporte zéro. Le plus grand total remporte la coupe. En cas d’égalité, le classement de la dernière manche départage les pilotes, puis celui de la précédente.
- **Coupe en promenade**. La grille du square enchaîne Pelle Position, Miettes en sous-bois et Mon beau dérapage. Les mêmes règles de points et de départage que dans la Coupe de la maison désignent le vainqueur.
- **Contre-la-montre**. Seul en piste, termine trois tours pour enregistrer ton temps. À la prochaine tentative, chaque porte indique ton avance ou ton retard sur ce record. Le fantôme suit le parcours enregistré, y compris les sauts et les interruptions dues aux chutes. On peut le traverser et le masquer dans le menu Pause. Chaque circuit, pilote, difficulté et version de la physique possède son propre record sur l’appareil.
- **Tours libres**. En solo ou à deux, sur Apple comme sur le web, choisis ton chemin entre les portes. Tu peux couper un virage ou contourner le café. Les bordures au sol et le tracé de la mini-carte disparaissent. La boussole indique la prochaine porte et tu gardes ton cap quand tu relâches le volant, même en difficulté tranquille. Entre deux portes, le classement tient compte de ta distance à la suivante. La manche ne rapporte aucun point de coupe et ne modifie pas ton record du contre-la-montre.

Les grilles de départ montrent le championnat à gauche et les tours libres à droite, avec les mêmes pilotes et le même cadrage. La capture iPhone montre le virage pris dès le départ du garage. [Comparaison des trois pièces](proofs/free-laps/comparaison.webp) · [Capture sur iPhone simulé](proofs/free-laps/iphone-garage.webp) · [Résultats et reproduction](proofs/free-laps/report.json)

## Comparer ses chronos

À l’arrivée du contre-la-montre, tu retrouves ton meilleur tour et les secteurs où tu as gagné ou perdu du temps sur ton fantôme. Le garage et le résultat donnent accès aux dix meilleurs temps publics du circuit pour la difficulté choisie. Le bolide reste libre. Chaque installation dispose d’un pseudo de jeu et peut occuper une place par catégorie.

Le départ et la sauvegarde du fantôme fonctionnent sur l’appareil. Au départ d’une course connectée, le jeu demande un ticket. Tu peux choisir de publier ce chrono après l’arrivée. En cas de coupure, la demande est conservée et réessayée à la reconnexion, y compris si tu quittes le jeu. Le ticket reste valable sept jours. Une course commencée hors ligne compte pour ton record local. Hors connexion, la date indique quand le tableau en mémoire a été consulté pour la dernière fois.

L’adhérence a changé sur les six circuits. Ton ancien record local reste visible à l’arrivée sous « Anciennes règles ». Tu repars avec un nouveau fantôme dès ta première arrivée. Le classement et les défis comparent uniquement les chronos obtenus avec les mêmes règles.

## Franchir l’arrivée

Après trois secondes de décompte, parcours **trois tours sur un circuit classique** ou **deux tours en spéciale**, y compris en Coupe des flocons. Pour valider chaque tour, franchis les portes 1, 2 et 3 puis la ligne, dans le bon sens et au bon niveau.

Deux voitures peuvent franchir la ligne pendant le même pas de 1/120 seconde. Le moteur classe d’abord celle qui a franchi le plan le plus tôt dans ce pas. À fraction exactement égale, l’identifiant stable du pilote départage les voitures. Le contre-la-montre conserve la mesure de fin de pas pour les chronos et les passages.

La course attend **l’arrivée de tous les joueurs locaux**. En duel, J1 garde son chrono pendant que J2 poursuit la course. Quand le dernier joueur franchit la ligne, les rivaux ont encore cinq secondes pour finir. Au-delà, le classement indique **Abandon**, sans rang ni chrono, dans l’ordre de leur progression.

En course, si deux voitures ont la même progression, leurs identifiants de course départagent les positions affichées, même lorsque les joueurs choisissent le même pilote. Sur le Web, le voyant rouge avec un point d’exclamation indique que tu freines. En duel, les jauges ont la même échelle et le trait blanc indique le seuil de redémarrage du turbo.

Les voitures décélèrent pendant 2,5 secondes avant l’affichage des résultats. Les places de départ tournent à chaque manche.

## Rester dans la course

Une chute entraîne une **remise en piste**, même tard dans la manche. Le retour peut commencer après 0,85 seconde en Tartine tranquille et 1,2 seconde en Café serré. Si la place est occupée, la voiture attend un emplacement libre. Elle revient sur une zone soutenue, avant son dernier point de passage validé, avec moins d’élan et une réserve de turbo limitée à 60 %. Ce retour coûte de la distance ; il ne valide aucun point de passage et n’accorde aucun tour. Pendant les 1,5 premières secondes du retour, les autres bolides lui laissent de la place au contact. Si deux voitures reviennent à la suite, la première garde cette priorité.

Le moteur utilise la longueur, la largeur et le cap de chaque bolide pour séparer leurs roues et leurs carrosseries, y compris pendant la décélération après la ligne. Sur une rampe ou en plein saut, le contact dépend aussi de leur hauteur. Une voiture assez haute peut passer au-dessus d’une autre. [Mesures sur les trois circuits](proofs/car-contacts.json)

À la chute, un cercle se resserre au bord et le bolide bascule. Au retour, le même cercle marque la place où la voiture réapparaît et reprend sa taille. Avec « Réduire les animations », le cercle reste fixe et la voiture conserve sa taille.

En vue aérienne solo, la caméra suit la voiture humaine, avec une petite anticipation liée à sa vitesse réelle. En duel, elle suit le centre des joueurs encore en course et dézoome pour les garder visibles. Dès qu’un joueur termine, le cadre accompagne celui qui reste. Les adversaires poursuivent leur course au-delà du champ de vision. On peut les retrouver au virage suivant ou les rattraper sur un tour. En vue pilote comme en vue aérienne, seule une chute entraîne une remise en piste.

## Choisir sa vue

En solo, choisis **Vue aérienne** ou **Vue pilote** dans les réglages du garage web ou dans le choix du circuit sur Apple. La vue pilote place la caméra au ras des roues, avec un capot, un volant animé, un compteur et six voyants de turbo en 3D. Elle est disponible sur les six circuits et pour les huit pilotes. La mini-carte montre les voitures et les portes. La flèche te guide le long du tracé jusqu’à la prochaine porte. En tours libres, elle pointe directement vers la porte à franchir. Si tu reviens à contresens après une porte manquée, **Reviens** te guide vers les chevrons au sol. Quand **Traverse** s’affiche, passe la porte dans le sens des chevrons. Seul le franchissement dans le bon sens compte.

Le bouton de changement de caméra en course, l’action du menu Pause, **C** au clavier ou **Y** à la manette permettent de passer d’une vue à l’autre. Le choix est enregistré pour les prochaines courses. Le duel local conserve la vue aérienne commune aux deux joueurs.

L’horizon ne prend pas le roulis ou la rotation d’une voiture qui chute ; la caméra suit doucement la pente et retrouve sa position à la remise en piste. Le turbo élargit légèrement le champ de vision. **Réduire les animations** conserve le champ de vision normal, supprime cette inclinaison de caméra et les animations secondaires du cockpit. Le décor reçoit des faces complémentaires et les portes des panneaux lisibles depuis le siège. Les surfaces, obstacles, tours et raccourcis restent ceux du même circuit.

Les prises en vue pilote et les essais sur appareils permettent de comparer les trois pièces et la cadence au volant. [Galerie en course](proofs/README.md) · [Mesures sur appareils](proofs/VALIDATION.md)

## Les six circuits

- **Tartines en cavale** — « Ne débarrasse surtout pas. » Une table de cuisine de 2,40 × 1,10 m, à 75 cm du sol, avec des objets de petit-déjeuner à leur taille ordinaire. Deux passages de règles franchissent la fente de la table ; confiture, café et tartine pimentent le tour.
- **Dodo Rodéo** — « Les licornes n’ont pas le permis. » Le parcours utilise le pied d’un vrai lit de 90 × 200 cm, à 50 cm du sol. Une rampe arc-en-ciel descend vers les jouets et la maison de poupées ; une seconde permet de revenir sur le matelas. Les rails, jouets et ailes de la maison sont solides. Son toit opaque masque momentanément la voiture.
- **Boucan au garage** — « Papa avait pourtant tout rangé. » Un sol de garage de 3,8 × 4,6 m, un établi adulte et un vélo contre le mur. Le parcours passe sous le plateau, contourne une roue de secours et franchit une rallonge sur une petite passerelle de bois. Une trace d’huile demande de doser le braquage.
- **Pelle Position** — Dans le bac à sable, évite le râteau et franchis la bosse en bois.
- **Miettes en sous-bois** — Passe de la nappe à la terre et franchis la racine près du panier.
- **Mon beau dérapage** — Dans le jardin de Noël, la glace rend le virage du sapin glissant.

Les [trois spéciales](PHASE-6.md#partir-en-piste) reprennent ces trois décors extérieurs avec de nouvelles portes et une autre ligne de départ.

Les voitures gardent leur taille de miniatures de poche d’une pièce à l’autre. Les dimensions des meubles, objets, passages et rampes sont partagées entre le moteur et le rendu, selon les [règles d’échelle](HUMAN-SCALE.md). La hauteur change progressivement sur les rampes ; sortir directement du lit provoque une chute. En vue aérienne, un indicateur suit la position d’une voiture masquée sous la maison de poupées ou l’établi.

## Commandes

La voiture accélère toute seule. Gauche et droite suivent le point de vue du pilote. Le frein ralentit, resserre le virage et facilite les dérapages.

**Pour recharger, relâche le turbo.** Tu récupères 10,5 points de jauge par seconde. Au-dessus de 20 %, tu peux réappuyer. Si tu vides la réserve, il faut d’abord relâcher le bouton.

**Pour recharger deux fois plus vite**, garde ton élan sans freiner. La jauge indique pourquoi tu gagnes 21 points par seconde.

- **Aspiration ×2** — Suis un autre pilote dans son axe, à une à trois longueurs de voiture. Un fantôme ne donne rien.
- **Pont ×2** — Traverse une règle, une passerelle ou une rampe dans l’axe.
- **Saut ×2** — Prends la tartine à bonne vitesse et garde la voiture droite en vol.

Suivre quelqu’un sur un pont donne le même ×2. Les bonus ne se cumulent pas.

Pour gagner jusqu’à **15 % de charge** dans un virage, freine en braquant, maintiens la dérive jusqu’au signal « Relâche le frein », puis relâche et redresse les roues. La voiture doit retrouver rapidement son adhérence. Un choc, une chute, un saut ou un passage sur la glace, le café, l’huile ou la confiture interrompt la manœuvre. Le bouton Turbo permet ensuite de choisir quand dépenser cette réserve.

| Action | Écran tactile | Clavier Mac J1 | Clavier Mac J2 | Manette |
| --- | --- | --- | --- | --- |
| Tourner | Boutons Gauche / Droite | ← / →, Q / D ou A / D | J / L | Stick gauche |
| Freiner | Frein | Maj | M | B |
| Turbo | Turbo | Espace | N | A |
| Pause | Pause | Échap ou P | Échap ou P | Menu |
| Changer de vue en solo | Bouton caméra ou menu Pause | C | — | Y |

Le duel affiche les commandes tactiles du second joueur. Deux manettes permettent également de jouer ensemble. Les commandes tactiles peuvent être utilisées sur Mac avec la souris ; le clavier ou une manette permettent de tenir plusieurs commandes à la fois.

## Deux façons de courir

- **Tartine tranquille** : une aide légère atténue les petites oscillations sur une ligne droite lorsque la direction est relâchée. Elle n’anticipe pas les virages et ne contourne pas les obstacles. Toute direction manuelle, même faible, prend entièrement la main ; le frein désactive l’aide. Les rivaux roulent un peu moins vite.
- **Café serré** : aucune correction de direction. Les rivaux roulent plus vite et utilisent le turbo dans les lignes droites.

En ligne droite, un rival qui te rattrape cherche une ouverture. S’il arrive trop près, il lève le pied. Quand vous roulez de front, il garde son côté. Sur les règles, il privilégie la traversée. Les rivaux distancés peuvent accélérer légèrement pour maintenir les échanges. Le joueur doit diriger sa voiture dans les deux modes : relâcher toutes les commandes ne permet plus de faire le tour du circuit. La pause fige la course, les chronos, les comptes à rebours, les remises en piste et la transition d’arrivée.

## Objets et surfaces

| Objet | Effet |
| --- | --- |
| Cuisine | Au départ, continue tout droit. Deux règles côte à côte offrent 12 cm de passage à l’aller comme au retour. Un écart peut toujours te faire tomber. La confiture réduit la vitesse de moitié. Le café glisse. |
| Tartine | Avec assez d’élan, tu sautes par-dessus un petit obstacle ou un vide. |
| Chambre | Le tapis freine la voiture, surtout si tu glisses de côté. Réaligne-toi avant la rampe arc-en-ciel. |
| Garage | Sur l’huile, la voiture continue de glisser et perd de la vitesse si tu la mets en travers. Vise la passerelle au-dessus de la rallonge. |
| Bac à sable | Le sable freine davantage quand tu dérapes. La planche en bois préserve ton élan. |
| Sous-bois | Coupe sur la terre ou traverse la nappe bien droit. Les rafales de feuilles indiquent le vent sans pousser la voiture. |
| Jardin de Noël | Prépare ton virage avant la glace. Tu vas plus vite en ligne droite, mais un gros coup de volant fait glisser et perdre de la vitesse. Les flocons sont décoratifs. |
| Vaisselle, aliments, jouets, pieds d’établi et objets du garage | Obstacles solides. Les collisions font perdre de l’élan ; on peut rebondir, frotter et se dégager. |
| Bord de table ou fente sans appui | Chute puis remise en piste, sauf pendant la partie haute d’un saut au-dessus d’un petit vide. |

## Les pilotes

Huit pilotes, huit formes de bolides et huit façons de contester le résultat. Leur humour vient de leur propre mauvaise foi sportive : personne n’assume vraiment son dernier virage. Les noms de voitures et les caractéristiques ci-dessous suivent le modèle `Driver`. L’ajout de Malia conserve les statistiques des sept pilotes précédents.

| Pilote | Bolide et silhouette | Couleur | Vitesse | Adhérence |
| --- | --- | --- | --- | --- |
| Rita Piment | **Piment GT**, hotrod au moteur exposé | Rouge piment `#FF4438` | Rapide | Vive |
| Bob Myrtille | **Bulle Express**, micro-hatch arrondie | Cyan `#00BFEA` | Équilibrée | Stable |
| Papi Biscotte | **Biscotte Bus**, van vintage au toit haut | Tangerine `#FF942E` | Modérée | Très stable |
| Gigi Boulon | **Boulon Buggy**, cockpit ouvert et roues écartées | Lime `#B8ED27` | Équilibrée | Équilibrée |
| Prune Panique | **Panique RS**, carrosserie en coin et grand aileron | Magenta/violet `#D64AF4` | La plus rapide | La plus glissante |
| Baron Beurre | **Motte GT**, coupé dodu aux ailes bombées | Jaune acidulé `#FFE43B` | Modérée | Très stable |
| Lola Pop | **La Popcornette**, roadster ouvert au mégaphone | Rose d’interface `#FF2FA8` ; carrosserie cyan, rose et jaune | Rapide | Équilibrée |
| Malia Doux | **La Bricabrac**, voiture en briques de construction avec Pampy comme copilote | Violet iris `#8254DE`, vert menthe et abricot | Modérée | Très stable |

| Pilote | Personnalité | Réplique |
| --- | --- | --- |
| Rita Piment | Mauvaise foi. Plein gaz. | « Si ça brûle, c’est que je suis devant. » |
| Bob Myrtille | Sang froid. Clim à fond. | « Je te double après ma sieste. » |
| Papi Biscotte | Quarante ans d’excuses. | « À mon époque, les virages étaient droits. » |
| Gigi Boulon | Bricolage. Zéro garantie. | « Cette vis ? C’était du poids en trop. » |
| Prune Panique | Grand talent. Petit plan. | « C’était un raccourci. La table a bougé. » |
| Baron Beurre | Sa Majesté conteste. | « Deuxième ? Je demande un recomptage des miettes. » |
| Lola Pop | Fanfare. Zéro discrétion. | « On recommence. Vous n’avez pas assez applaudi. » |
| Malia Doux | Petites briques. Grandes idées. | « Pampy, le turbo ! Pas le goûter ! » |

Lola Pop est sélectionnée par défaut à l’ouverture du garage. Chaque pilote y possède une biographie, une personnalité et une réplique ; [CHARACTERS.md](CHARACTERS.md) rassemble leurs histoires et leurs petites obsessions. Lola reprend le casque étoilé et le mégaphone du nouveau logo approuvé : elle célèbre la victoire avant le départ et réclame un rappel quand ses passagers en pop-corn n’applaudissent pas assez.

Les avatars et les vues de bolides du garage sont des illustrations générées pour présenter ce casting. La course utilise des modèles 3D RealityKit construits dans le projet. Les silhouettes et les couleurs permettent d’associer chaque illustration à son bolide, sans présenter l’illustration comme une capture du jeu. Les trois pièces partagent des textures de bois, tissu, béton, métal et caoutchouc pour rendre les surfaces reconnaissables. La [direction artistique](ART-DIRECTION.md) décrit ce monde de petites voitures dans une vraie maison ; le [brief créatif](CREATIVE-BRIEF.md) précise sa voix.

## Vérification du moteur

Le moteur Swift est indépendant du rendu et avance par pas fixes de 1/120 seconde. Il ignore les durées invalides et borne une image interrompue à 250 ms, ce qui évite de téléporter les voitures après une interruption de l’application. Le rendu transmet les dimensions visibles en coordonnées de la table ; le moteur choisit les joueurs humains comme sujets de caméra, et le cadre du duel s’adapte à leur séparation.

Depuis le dossier du projet :

```sh
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer swift test --scratch-path .build-xcode-core
```

Les tests couvrent les six circuits, leurs proportions et leurs arrivées réelles, les championnats complets, l’attente du second joueur au-delà de 90 secondes, les DNF des IA, la décélération avant résultats, les pauses, les cadences de simulation 30/120 mises à jour par seconde, les commandes manuelles, les collisions, les surfaces, le pont, les sauts, la continuité des rampes et de la passerelle, les dégagements du garage et les caméras solo/duel. Ils vérifient aussi qu’une voiture sans direction ne termine pas et qu’une remise en piste ne crée pas de progrès gratuit. Les tests de caméra pilote vérifient sa pose, les pentes, les angles, le turbo et les changements d’état ; ils ne mesurent pas la cadence d’affichage ou le confort sur appareil.

[Équilibrage des départs en conduite simulée](BALANCE.md)

## Grand Prix des Miettes et progression

Dans ce mode solo, la trajectoire est libre. Les portes restent obligatoires pour finir les tours. Chaque circuit a trois objectifs. Les conditions propres à un tour, comme éviter les chutes ou réussir un slalom, repartent à zéro à la ligne suivante. Une étoile déjà gagnée reste acquise. Le profil récupère les nouvelles étoiles au podium. L’accès aux six circuits reste libre. Les trois titres s’obtiennent à 3, 9 et 18 étoiles.

En duel, la grille fait tourner les deux joueurs ensemble, avec inversion de couloir et changement de rangée. Une manche attend toujours les deux arrivées. Une perte de manette suspend la conduite. Sur le web, une pression sur Options avec le stick relâché permet de reprendre la place vacante. À deux, les touches de J2 sont J/L, M et N sur clavier. En AZERTY, le jeu accepte aussi la touche physique à droite de L pour le frein.

Dans le championnat et les coupes de la maison et en promenade, une sauvegarde par profil principal et par épreuve conserve la prochaine grille. Le moteur vérifie l’itinéraire, les pilotes, les podiums, la graine et les points. Une manche interrompue repart de sa grille. Le contre-la-montre conserve ses règles et ses fantômes par pilote du jeu, circuit et difficulté sur l’appareil. Les profils locaux ne créent aucun compte réseau.

Dans le navigateur, le défi de la semaine change le lundi à minuit UTC. Un défi reçu par lien propose un temps personnel sur un autre appareil. Ouvre le lien, sélectionne **Défi reçu**, puis prends le départ. Ce temps n’a pas valeur de record vérifié. Seul le bouton de publication du contre-la-montre envoie un résultat au classement.

Sur le web, sur iPhone, iPad ou Mac, tu peux aussi transmettre un fichier `.tmghost` à un ami pour qu’il affronte ta trajectoire, porte après porte. La course qui utilise ce fichier se joue hors classement. Ton record personnel reste intact. [Partage, transferts et limites](PHASE-6.md)
