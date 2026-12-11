# Une simulation, deux rendus

Turbo Miette tourne nativement sur iPhone, iPad et Mac. Le site GitHub Pages exécute le même paquet Swift dans le navigateur. Les entrées, la conduite des rivaux, les portes, la remise en piste et l’attribution des points vivent dans `TurboMietteCore`. La simulation accumule des pas de 1/120 s. Une course enregistrée avec les mêmes commandes et la même graine permet de vérifier les deux cibles.

## Choix techniques

| Technologie étudiée | Décision pour Turbo Miette |
| --- | --- |
| RealityKit et SwiftUI | Garder les modèles de production, le cockpit et la caméra du duel. Regrouper les décors fixes, réutiliser les matériaux et mesurer les temps de présentation avec le HUD Metal. Les éclairages, ombres et effets conditionnels sont sélectionnés selon la version Apple. |
| Metal et MetalFX | Metal donne un contrôle direct sur les commandes GPU. Un moteur maison devrait reprendre le chargement, l’éclairage, les matériaux et les ombres. Les captures de référence ont orienté cette révision vers la forme du pain, les plis du lit et les contacts avec la piste. |
| Godot | Un choix envisageable pour un projet neuf qui cible Apple et le navigateur. Le mode Compatibility utilise WebGL 2 sur le web. Une migration de ce projet impliquerait de convertir les scènes construites par RealityKit et de réintégrer la conduite Swift. |
| Swift WebAssembly et Three.js | Compiler les règles de production avec le SDK WASI Swift. Three.js affiche les maillages exportés par le jeu, avec WebGPU ou WebGL 2. Les données de course passent par une mémoire numérique partagée avec l’hôte JavaScript. Le catalogue et les résultats utilisent JSON. |

Les références techniques sont [RealityKit à la WWDC26](https://developer.apple.com/videos/play/wwdc2026/279/), les [mesures du HUD Metal](https://developer.apple.com/documentation/xcode/understanding-metal-performance-hud-metrics), [MetalFX](https://developer.apple.com/metal/MetalFX/), [l’export web de Godot](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html), le [SDK Swift pour WebAssembly](https://www.swift.org/documentation/articles/wasm-getting-started.html) et le [rendu Three.js](https://threejs.org/docs/pages/WebGPURenderer.html).

## Du modèle Apple au navigateur

Sur macOS, `scripts/export-web-models.sh` construit les trois pièces, les huit châssis et les huit cockpits avec les fabriques de production. L’exporteur conserve les transformations, les points de pivot des roues, les UV métriques et les parties animées. Le navigateur charge les ressources du circuit choisi. Les textures domestiques scannées ont un [manifeste de provenance](TEXTURE-SOURCES.json). Les décors, le casting et le titre ont leurs sources dans [Resources/Art](../Resources/Art).

## Reproduire le site

Utiliser Node 24, le compilateur Swift 6.4.3 distribué par Swift.org et le SDK WebAssembly correspondant. La [procédure CI](../.github/workflows/pages.yml) fixe le téléchargement et son empreinte. Les GLB issus de l’export macOS sont versionnés pour permettre la construction du site sur Linux. Le build produit aussi un module WebAssembly compressé avec gzip, chargé en flux continu dans les navigateurs compatibles. La passerelle encode le catalogue et les chronos avec FoundationEssentials. Une transaction IndexedDB conserve le meilleur fantôme si deux onglets terminent la même épreuve.

```sh
npm ci --prefix web
npm --prefix web run build:wasm
npm --prefix web test
npm --prefix web run build
python3 -m http.server 8080 --directory web/dist
```

Ouvrir [le site local](http://localhost:8080). Le build fonctionne aussi sous le préfixe du dépôt GitHub Pages. Le paramètre `?renderer=webgl2` permet d’exercer le rendu de repli. Avec `?quality=low`, les ombres de contact situent les voitures au sol et la définition commence à un pixel par point CSS au maximum. Le profil automatique réduit la définition, puis les ombres dynamiques si le rendu reste lent. Le paramètre `?demo=1` laisse l’IA conduire le bolide sélectionné avec les commandes normales du moteur et une graine fixe. Une démonstration garde ses temps hors du tableau des records personnels.

## Vérifier une manche

Après `npx --prefix web playwright install`, lancer le parcours du garage au classement. Le contrôle utilise Lola et le pilote de démonstration, vérifie pause, reprise et caméra, puis conserve les images et les temps effectivement obtenus.

```sh
node web/scripts/qualify-browser.mjs http://localhost:8080 chrome .build/browser-qa breakfast
```

Le banc accepte aussi `firefox` et `webkit`. Ce dernier exerce la version WebKit fournie par Playwright. Le mode `chrome` utilise Google Chrome installé. Pour les mesures Apple, construire l’app en Release et lancer le collecteur pendant une Coupe de la maison. Les mesures de la boucle de scène, les intervalles de présentation du HUD Metal et la mémoire physique ont chacun leur unité et leur portée.

```sh
python3 scripts/profile-release.py /chemin/TurboMiette.app .build/profil-mac
```
