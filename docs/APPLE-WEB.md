# Une simulation, deux rendus

Turbo Miette tourne nativement sur iPhone, iPad et Mac. Le site statique turbomiette.com, hébergé par Cloudflare, exécute le même paquet Swift dans le navigateur. Les entrées, la conduite des rivaux, les portes, la remise en piste et l’attribution des points vivent dans `TurboMietteCore`. La simulation accumule des pas de 1/120 s. Une course enregistrée avec les mêmes commandes et la même graine permet de vérifier les deux cibles.

## Choix techniques

| Technologie étudiée | Décision pour Turbo Miette |
| --- | --- |
| RealityKit et SwiftUI | Garder les modèles de production, le cockpit et la caméra du duel. Regrouper les décors fixes, réutiliser les matériaux et mesurer les temps de présentation dans Instruments. Les éclairages, ombres et effets conditionnels sont sélectionnés selon la version Apple. |
| Metal et MetalFX | Metal donne un contrôle direct sur les commandes GPU. Un moteur maison devrait reprendre le chargement, l’éclairage, les matériaux et les ombres. Les captures de référence ont orienté cette révision vers la forme du pain, les plis du lit et les contacts avec la piste. |
| Godot | Un choix envisageable pour un projet neuf qui cible Apple et le navigateur. Le mode Compatibility utilise WebGL 2 sur le web. Une migration de ce projet impliquerait de convertir les scènes construites par RealityKit et de réintégrer la conduite Swift. |
| Swift WebAssembly et Three.js | Compiler les règles de production avec le SDK WASI Swift. Three.js affiche les maillages exportés par le jeu, avec WebGPU ou WebGL 2. Les données de course passent par une mémoire numérique partagée avec l’hôte JavaScript. Le catalogue et les résultats utilisent JSON. |

Les références techniques sont [RealityKit à la WWDC26](https://developer.apple.com/videos/play/wwdc2026/279/), les [mesures du HUD Metal](https://developer.apple.com/documentation/xcode/understanding-metal-performance-hud-metrics), [MetalFX](https://developer.apple.com/metal/MetalFX/), [l’export web de Godot](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html), le [SDK Swift pour WebAssembly](https://www.swift.org/documentation/articles/wasm-getting-started.html) et le [rendu Three.js](https://threejs.org/docs/pages/WebGPURenderer.html).

## Du modèle Apple au navigateur

Sur macOS, `scripts/export-web-models.sh` construit les trois pièces, les huit châssis et les huit cockpits avec les fabriques de production. L’exporteur conserve les transformations, les points de pivot des roues, les UV métriques et les parties animées. Le navigateur charge les ressources du circuit choisi. Les textures domestiques scannées ont un [manifeste de provenance](TEXTURE-SOURCES.json). Les décors, le casting et le titre ont leurs sources dans [Resources/Art](../Resources/Art).

### Provenance des ressources distribuées

| Ressource | Origine et transformation |
| --- | --- |
| Titre | L’affiche approuvée a été fournie par le créateur du jeu. Le catalogue Apple reprend le PNG RGBA original à l’identique. Le site en utilise une version WebP transparente de 640 × 480 pixels. [Fichier de référence et empreinte](../Resources/Art/Title/README.md) |
| Portraits et illustrations | Les huit portraits, les huit illustrations de bolides du garage Apple et les trois illustrations de circuits ont été créés pour Turbo Miette avec `image_gen`. Les douze WebP du site réunissent le titre, les huit portraits et les trois illustrations de circuits. Les manifestes conservent les instructions et les empreintes des originaux. [Pilotes](../Resources/Art/Avatars/README.md) · [Bolides](../Resources/Art/Vehicles/README.md) · [Circuits](../Resources/Art/Tracks/README.md) |
| Personnages et pièces jouables | Les dix-neuf GLB proviennent des mêmes constructions RealityKit que l’app. `WorldArt` fournit les huit véhicules et les trois pièces, `FirstPersonTrackArt` complète les décors en vue pilote et `CockpitArt` construit les huit tableaux de bord. [Export de la géométrie](../scripts/export-web-models.swift) |
| Surfaces | Parmi les cinquante textures partagées du site, sept JPEG dérivent de trois matières Poly Haven sous CC0. Le chêne provient de Jenelle van Heerden, le jersey de colormass (photographie) et Rico Cilliers (traitement), le plâtre de Rob Tuytel. Les quarante-trois autres cartes sont dessinées ou calculées dans les sources du jeu. La couette associe la normale et la rugosité du jersey photographié à une teinture originale qui suit les panneaux et les coutures. [Fichiers source et empreintes](TEXTURE-SOURCES.json) · [Licence de Poly Haven](https://polyhaven.com/license) · [Matières domestiques](../Sources/TurboMiette/HouseholdMaterials.swift) · [Surfaces des jouets](../Sources/TurboMiette/ToySurfaceArt.swift) |
| Musique et bruitages | Les deux boucles AAC du site sont encodées à partir des compositions synthétisées du jeu. `arcade.m4a` reprend la boucle de la cuisine et du garage, `bedroom.m4a` le thème de la chambre. Les bruitages de conduite et de portes sont synthétisés en temps réel sur chaque plateforme. [Audio natif](../Sources/TurboMiette/ArcadeAudio.swift) · [Composition de la chambre](../Sources/TurboMiette/ArcadeMusic.swift) · [Export AAC](../web/scripts/export-audio.sh) · [Audio du navigateur](../web/src/audio.js) |

## Reproduire le site

Utiliser Node 24, le compilateur Swift 6.4.3 distribué par Swift.org et le SDK WebAssembly correspondant. La [procédure CI](../.github/workflows/web.yml) fixe le téléchargement et son empreinte. Les GLB issus de l’export macOS sont versionnés pour permettre la construction du site sur Linux. Le build produit aussi un module WebAssembly compressé avec gzip, chargé en flux continu dans les navigateurs compatibles. La passerelle encode le catalogue et les chronos avec FoundationEssentials. Une transaction IndexedDB conserve le meilleur fantôme si deux onglets terminent la même épreuve.

```sh
npm ci --prefix web
npm --prefix web run build:wasm
npm --prefix web test
npm --prefix web run build
python3 -m http.server 8080 --directory web/dist
```

Ouvrir [le site local](http://localhost:8080). La version publique sert ces fichiers statiques à la racine de turbomiette.com. Le paramètre `?renderer=webgl2` permet d’exercer le rendu de repli. Avec `?quality=low`, les ombres de contact situent les voitures au sol et la définition commence à un pixel par point CSS au maximum. Le profil automatique réduit la définition, puis les ombres dynamiques si le rendu reste lent. Le paramètre `?demo=1` laisse l’IA conduire le bolide sélectionné avec les commandes normales du moteur et une graine fixe. Une démonstration garde ses temps hors du tableau des records personnels.

## Publier sur turbomiette.com

Chaque push sur `main` lance la [construction et la livraison](../.github/workflows/web.yml). La chaîne compile le moteur WebAssembly, compare les replays avec Swift natif, construit le jeu puis joue une manche sur cet artefact. Elle envoie les mêmes fichiers à Cloudflare Workers Static Assets. La vérification finale lit `https://turbomiette.com/revision.txt` et compare son contenu au commit livré. Les navigateurs testent ensuite le jeu depuis le domaine public.

Le [fichier Wrangler](../wrangler.jsonc) relie le domaine au dossier `web/dist`. GitHub Actions utilise la variable `CLOUDFLARE_ACCOUNT_ID` et le secret de déploiement `CLOUDFLARE_API_TOKEN`. La première livraison avec Wrangler crée le Worker et rattache le domaine. Pour les pushs suivants, un jeton de compte limité au Worker `turbomiette`, rôle `Editor`, suffit pour téléverser une version et lui attribuer le trafic. Le domaine reste géré séparément. [Rôle de déploiement et autorisations de domaine](https://developers.cloudflare.com/workers/authorization/workers/) · [Configuration des identifiants pour GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)

## Vérifier une manche

Après `npx --prefix web playwright install`, lancer le parcours du garage au classement. Le contrôle utilise Lola et le pilote de démonstration, vérifie pause, reprise et caméra, puis conserve les images et les temps effectivement obtenus.

```sh
node web/scripts/qualify-browser.mjs http://localhost:8080 chrome .build/browser-qa breakfast
```

Le banc accepte aussi `firefox` et `webkit`. Ce dernier exerce la version WebKit fournie par Playwright. Le mode `chrome` utilise Google Chrome installé. Pour les mesures Apple, construire l’app en Release et lancer le collecteur pendant une Coupe de la maison. Il mesure les mises à jour de la scène, la mémoire physique et l’état thermique. Sur Mac, il désactive la surimpression Metal pour toute la session. Pour observer les présentations à l’écran, attacher Instruments avec le modèle **Metal System Trace** à l’app déjà ouverte.

```sh
python3 scripts/profile-release.py /chemin/TurboMiette.app .build/profil-mac
```
