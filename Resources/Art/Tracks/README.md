# Six décors, neuf tracés

Les PNG montrent la scène sans bolides, portes ou parcours. Les cartes du jeu ajoutent le tracé en pointillés, trois portes numérotées et le damier d’arrivée. Les spéciales utilisent le même lieu avec leurs propres points de passage.

| Décor source | Carte en jeu | Spéciale de la Coupe des flocons |
| --- | --- | --- |
| [Cuisine](tartines-en-cavale.png) | [Tartines en cavale](../../../web/public/art/breakfast.webp) | — |
| [Chambre](dodo-rodeo.png) | [Dodo Rodéo](../../../web/public/art/unicorn-bedroom.webp) | — |
| [Garage](boucan-au-garage.png) | [Boucan au garage](../../../web/public/art/garage-workshop.webp) | — |
| [Square](sandbox-square.png) | [Pelle Position](../../../web/public/art/sandbox-square.webp) | [Seau express](../../../web/public/art/seau-express.webp) |
| [Sous-bois](forest-picnic.png) | [Miettes en sous-bois](../../../web/public/art/forest-picnic.webp) | [Le grand détour](../../../web/public/art/grand-detour.webp) |
| [Jardin](christmas-garden.png) | [Mon beau dérapage](../../../web/public/art/christmas-garden.webp) | [Étoile polaire](../../../web/public/art/etoile-polaire.webp) |

## Fabrication des décors

Vue plongeante, lumière latérale, matières de jouets, fond bleu nuit. Conserver les objets qui permettent de situer le parcours et de comprendre son échelle. Les trois intérieurs reprennent les [illustrations de septembre](Archive/2026-09-08-checkpoints/README.md). Les extérieurs prennent pour références les [modèles du jeu](../../../web/public/models/tracks) rendus sans les repères de course et le garage pour la finition. Les [instructions de génération](prompts.json) décrivent les retouches avec `image_gen`.

## Projection des parcours

Le [manifeste](generation-manifest.json) associe chaque parcours au décor, à son image Xcode et à ses empreintes. La caméra de chaque illustration est ajustée sur une toile de 1 600 × 1 000. Les quatre points de `corners` délimitent la surface jouable en partant du fond à gauche, dans le sens horaire. En cuisine, c’est la table, pas le carrelage. Le vecteur `rise` exprime le décalage en pixels pour un mètre de hauteur. Dans la chambre, chaque entrée de `anchors` associe une position en mètres (x, y, z) à un point de l’image (u, v), notamment aux extrémités des rampes. Les masques `occlusion` cachent les pointillés derrière les objets.

Le [générateur Swift](../../../scripts/track-art.swift) échantillonne les parcours avec leur altitude. Les positions, directions et largeurs des portes proviennent du même moteur, via le catalogue WebAssembly. Le [projecteur](../../../scripts/track-projection.mjs) transforme les deux pieds et le centre de chaque passage. Aucun numéro de porte ne possède de coordonnées dessinées à la main. La perspective du décor reste une interprétation artistique. Si la géométrie d’un lieu évolue, vérifier son cadrage et ses points de calage avant de régénérer les cartes.

## Régénérer depuis la racine du dépôt

Utiliser Node 24, Swift 6.4.3 et le SDK WebAssembly correspondant, comme pour la [compilation web](../../../.github/workflows/web.yml). Sharp ne sert qu’à l’export et peut rester dans un dossier temporaire.

```sh
npm ci --prefix web
outils="$(mktemp -d)"
npm install --prefix "$outils" sharp@0.35.5
NODE_PATH="$outils/node_modules" bash scripts/export-track-art.sh
node web/scripts/check-track-art.mjs
```

L’export produit neuf JPEG de 1 536 × 960 pour Apple et neuf WebP de 1 280 × 800 pour le navigateur. La compilation du site contrôle les empreintes, le catalogue, les points de calage et la visibilité des repères. Vérifier aussi le rendu en [sélection et en spéciale](../../../docs/QA-TRACK-ILLUSTRATIONS.md).
