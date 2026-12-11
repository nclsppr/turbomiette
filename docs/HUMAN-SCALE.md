# Petites voitures, vraie maison

La référence est une voiture miniature de poche d’environ **7 à 8 cm**, circulant dans une pièce de taille humaine. Les meubles ne sont pas ceux d’une maison de poupées. Les pilotes, les pneus, les expressions et la couleur peuvent être caricaturaux ; les dimensions d’un meuble, d’un aliment ou d’un outil restent reconnaissables.

## Contrat de coordonnées

`HouseholdScale` est la source commune aux circuits, aux décors et aux tests :

- **1 unité de rendu = 0,125 mètre** ;
- **100 unités du moteur = 1 unité de rendu** ;
- **800 unités du moteur = 1 mètre** ;
- une miniature longue de `0.60` unité de rendu représente **7,5 cm**. Les carrosseries et accessoires des huit véhicules existants gardent leurs proportions propres ; on ne les agrandit pas pour compenser une caméra trop éloignée.

Les dimensions physiques sont exprimées en mètres dans les layouts, puis converties par `HouseholdScale`. Le rendu et les obstacles de collision utilisent les mêmes centres et empreintes. Une modification d’une map entraîne un nouveau rendu natif de référence, une vérification de l’échelle, puis une nouvelle illustration de sélection. Un dessin généré n’est jamais la preuve de la géométrie jouable.

## Dimensions vérifiées auprès des fabricants

Ces produits sont des repères de dimensions, pas des objets de marque à reproduire. Sources consultées le 8 septembre 2026.

| Objet | Dimensions physiques du repère | Source primaire |
| --- | --- | --- |
| Miniature métallique de poche | Longueur 7,5 cm, échelle annoncée 1:64 | [Majorette DS7](https://www.majorette.com/majorette_en/categories/model-vehicles/cars/premium-cars-ds7-212053052Q40-en.html) |
| Grande table de repas | 220 × 100 cm, hauteur 74 cm | [IKEA MÖRBYLÅNGA](https://www.ikea.com/pt/en/p/moerbylanga-table-oak-veneer-brown-stained-20293766/) |
| Table de repas compacte | 140 × 78 cm, hauteur 74 cm | [IKEA LISABO](https://www.ikea.com/se/en/p/lisabo-table-ash-veneer-70294339/) |
| Chaise de repas | Largeur 42 cm, profondeur 49 cm, hauteur 90 cm ; assise à 45 cm | [IKEA STEFAN](https://www.ikea.com/gb/en/p/stefan-chair-white-90339233/) |
| Réfrigérateur-congélateur | Hauteur 186 cm, largeur 60 cm, profondeur 66 cm | [Fiche Bosch KGN36XI46](https://media3.bosch-home.com/Documents/specsheet/en-SG/KGN36XI46.pdf) |
| Lit enfant une place | Matelas 90 × 200 cm ; cadre 96 × 206 cm ; tête 78 cm, pied 57 cm | [IKEA SLÄKT](https://www.ikea.com/se/en/p/slaekt-bed-frame-white-00362746/) |
| Assiette | Diamètre 26 cm | [IKEA VARDAGEN](https://www.ikea.com.tr/en/product/vardagen-off-white-26-cm-plate-80289182) |
| Mug | Hauteur 9 cm, contenance 30 cl | [IKEA DINERA](https://www.ikea.com/de/en/p/dinera-mug-beige-60350646/) |
| Cuillère | Longueur 17 cm | [IKEA DRAGON](https://www.ikea.com/gb/en/p/dragon-spoon-stainless-steel-30091763/) |

## Règles de composition

Une table garde sa hauteur de repas et un rapport longueur/largeur crédible. Les chaises s’appuient sur le même sol, sont tournées vers les couverts et laissent de la place aux jambes. Le frigo et les meubles de cuisine s’alignent contre un mur ; la mise en scène ne les pose pas arbitrairement à côté d’une tasse. Une assiette mesure seulement trois à quatre longueurs de voiture, pas une dizaine. Le grain du bois, le tissage et les joints suivent une échelle physique, indépendamment du zoom.

Un lit mesure bien 90 × 200 cm. Si le parcours n’utilise que son pied, la partie non jouable continue avec ses vraies proportions hors du cadrage. Les rampes ont une pente continue entre leur départ et leur arrivée. La différence entre le sol, le matelas et le toit d’un jouet est lisible grâce aux pieds, aux ombres et aux passages masqués. Une voiture peut disparaître sous un objet opaque ; un indicateur permet de garder la position du joueur sans rendre tout le meuble transparent.

Les formes familières fournissent des étalons à plusieurs distances : meuble adulte en arrière-plan, chaussure ou livre à proximité, puis grain, vis ou miettes juste à côté des pneus. L’illustration de sélection peut accentuer la lumière et les couleurs, mais elle conserve ces rapports, l’emplacement des éléments et les passages réels.

## Troisième circuit : Boucan au garage

**« Papa avait pourtant tout rangé. »**

Le circuit occupe un sol de garage de **3,8 × 4,6 m**. Un établi de **2,2 × 0,70 m**, haut de **90 cm**, borde le mur du fond. La course passe sous son plateau opaque, entre ses vrais pieds. Un vélo adulte à roues de **68 cm** et une roue de secours de **62 cm** rendent la petitesse des voitures évidente. Les objets au sol restent ordinaires : boîte à outils de **45 cm**, chaussures de **28 cm**, pot de peinture de **16 cm**, tournevis de **24 cm**.

Une rallonge orange traverse le parcours sous une petite passerelle bricolée : deux pentes de 26 cm, un sommet de 12 cm, 30 cm de largeur et seulement **4 cm de hauteur**. Une trace d’huile fait glisser les voitures sur une ligne droite. Le marquage est fait de petits traits de craie et d’un départ à damier posé au sol. L’humour vient du chaos de l’atelier et de ses objets détournés, tout en gardant le garage d’une vraie maison.

Ces dimensions de garage et d’outillage sont les choix physiques du décor original, pas les dimensions d’un produit cité. `GarageLayout` et `GarageScaleTests` contrôlent les rapports, le passage sous l’établi, les dégagements des obstacles, la continuité de la passerelle et quatre tours parcourus par les entrées normales du moteur. Un duel vérifie que le premier joueur arrivé ne coupe pas la course du second.

## Ce que les anciens joueurs retiennent

Il s’agit de quelques témoignages qualitatifs, pas d’un sondage représentatif. Dans une [discussion de joueurs de 2015](https://forums.theregister.com/forum/all/2015/07/30/antique_code_show_retro_gaming_micro_machines/), Mayhem cite les perceuses bloquant un passage, les dragsters autour d’une lunette de toilettes et les poussettes entre rivaux. Chewi et un autre participant se souviennent particulièrement des règles-ponts difficiles. Tom Servo décrit la tension de la caméra partagée. Leurs souvenirs précis suggèrent de faire naître le défi d’un objet quotidien identifiable, avec des obstacles lisibles et des dépassements amusants.

Dans une [discussion Steam de 2017](https://steamcommunity.com/app/535850/discussions/0/1319961868327514358/), Pulsahr explique que son groupe continue de jouer à V3 sur le même écran après plusieurs générations de consoles. Pour TurboMiette, on en retient la priorité donnée aux situations qui font rire ensemble, à la lisibilité de chaque voiture et à l’accès rapide à la course. Les anecdotes peuvent donner de la personnalité aux pilotes ; elles ne doivent pas ralentir le départ.

## Matières

`HouseholdMaterials` fournit des cartes procédurales originales et répétables de couleur, relief et rugosité, partagées entre les trois pièces. Les grandes surfaces utilisent une répétition définie d’après leurs dimensions : béton mat légèrement granuleux, bois avec fibres, textiles avec trame, caoutchouc peu brillant, métal plus réfléchissant, céramique émaillée et plastique moulé. Les couleurs acidulées restent portées par les jouets, les textiles et quelques objets ; les matériaux domestiques donnent de la crédibilité à l’ensemble.
