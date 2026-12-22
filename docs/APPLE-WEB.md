# Une simulation, deux rendus

Turbo Miette tourne nativement sur iPhone, iPad et Mac. Le site turbomiette.com, hébergé par Cloudflare Workers, exécute le même paquet Swift dans le navigateur. Les entrées, la conduite des rivaux, les portes, la remise en piste et l’attribution des points vivent dans `TurboMietteCore`. La simulation accumule des pas de 1/120 s. Une course enregistrée avec les mêmes commandes et la même graine permet de vérifier les deux cibles.

## Choix techniques

| Technologie étudiée | Décision pour Turbo Miette |
| --- | --- |
| RealityKit et SwiftUI | Garder les modèles de production, le cockpit et la caméra du duel. Regrouper les décors fixes, réutiliser les matériaux et mesurer les temps de présentation dans Instruments. Les éclairages, ombres et effets conditionnels sont sélectionnés selon la version Apple. |
| Metal et MetalFX | Metal donne un contrôle direct sur les commandes GPU. Un moteur maison devrait reprendre le chargement, l’éclairage, les matériaux et les ombres. Les captures de référence ont orienté cette révision vers la forme du pain, les plis du lit et les contacts avec la piste. |
| Godot | Un choix envisageable pour un projet neuf qui cible Apple et le navigateur. Le mode Compatibility utilise WebGL 2 sur le web. Une migration de ce projet impliquerait de convertir les scènes construites par RealityKit et de réintégrer la conduite Swift. |
| Swift WebAssembly et Three.js | Compiler les règles de production avec le SDK WASI Swift. Three.js affiche les maillages exportés par le jeu, avec WebGPU ou WebGL 2. Les données de course passent par une mémoire numérique partagée avec l’hôte JavaScript. Le catalogue et les résultats utilisent JSON. |

Les références techniques sont [RealityKit à la WWDC26](https://developer.apple.com/videos/play/wwdc2026/279/), les [mesures du HUD Metal](https://developer.apple.com/documentation/xcode/understanding-metal-performance-hud-metrics), [MetalFX](https://developer.apple.com/metal/MetalFX/), [l’export web de Godot](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html), le [SDK Swift pour WebAssembly](https://www.swift.org/documentation/articles/wasm-getting-started.html) et le [rendu Three.js](https://threejs.org/docs/pages/WebGPURenderer.html).

## Du modèle Apple au navigateur

Sur macOS, `scripts/export-web-models.sh` construit les six pistes, les huit châssis et les huit cockpits avec les fabriques de production. L’exporteur conserve les transformations, les points de pivot des roues, les UV métriques et les parties animées. Le navigateur charge les ressources du circuit choisi. Les textures domestiques scannées ont un [manifeste de provenance](TEXTURE-SOURCES.json). Les décors, le casting et le titre ont leurs sources dans [Resources/Art](../Resources/Art).

### Provenance des ressources distribuées

| Ressource | Origine et transformation |
| --- | --- |
| Titre | L’affiche approuvée a été fournie par le créateur du jeu. Le catalogue Apple reprend le PNG RGBA original à l’identique. Le site en utilise une version WebP transparente de 640 × 480 pixels. [Fichier de référence et empreinte](../Resources/Art/Title/README.md) |
| Portraits et illustrations | Les huit portraits, les huit illustrations des pilotes au volant de leurs bolides et les six décors ont été créés avec `image_gen`. Les neuf cartes de sélection, dont trois spéciales, ajoutent les portes et les tracés du moteur aux décors. Les manifestes conservent les instructions et les empreintes. [Pilotes](../Resources/Art/Avatars/README.md) · [Bolides](../Resources/Art/Vehicles/README.md) · [Circuits](../Resources/Art/Tracks/README.md) |
| Personnages et pièces jouables | Les vingt-deux GLB proviennent des mêmes constructions RealityKit que l’app. `WorldArt` fournit les huit véhicules et les trois pièces, `OutdoorArt` fournit les trois pistes extérieures, `FirstPersonTrackArt` complète les décors en vue pilote et `CockpitArt` construit les huit tableaux de bord. [Export de la géométrie](../scripts/export-web-models.swift) |
| Surfaces | Parmi les textures partagées du site, sept JPEG dérivent de trois matières Poly Haven sous CC0. Le chêne provient de Jenelle van Heerden, le jersey de colormass (photographie) et Rico Cilliers (traitement), le plâtre de Rob Tuytel. Les autres cartes sont dessinées ou calculées dans les sources du jeu. La couette associe la normale et la rugosité du jersey photographié à une teinture originale qui suit les panneaux et les coutures. [Fichiers source et empreintes](TEXTURE-SOURCES.json) · [Licence de Poly Haven](https://polyhaven.com/license) · [Matières domestiques](../Sources/TurboMiette/HouseholdMaterials.swift) · [Surfaces des jouets](../Sources/TurboMiette/ToySurfaceArt.swift) |
| Musique et bruitages | Chaque circuit possède une partition originale de seize mesures et un arrangement de dernier tour. Les deux plateformes lisent les mêmes boucles AAC, alignées pour entrer au même endroit dans la mesure. La vitesse, le matériau sous les roues et les sauts pilotent le bruit de roulement. [Audio natif](../Sources/TurboMiette/ArcadeAudio.swift) · [Composition de la chambre](../Sources/TurboMiette/ArcadeMusic.swift) · [Export AAC](../web/scripts/export-audio.sh) · [Audio du navigateur](../web/src/audio.js) |

## Reproduire le site

Utiliser Node 24, le compilateur Swift 6.4.3 distribué par Swift.org et le SDK WebAssembly correspondant. La [procédure CI](../.github/workflows/web.yml) fixe le téléchargement et son empreinte. Les GLB issus de l’export macOS sont versionnés pour permettre la construction du site sur Linux. Le build produit aussi un module WebAssembly compressé avec gzip, chargé en flux continu dans les navigateurs compatibles. La passerelle encode le catalogue et les chronos avec FoundationEssentials. Une transaction IndexedDB conserve le meilleur fantôme si deux onglets terminent la même épreuve.

```sh
npm ci --prefix web
npm --prefix web run build:wasm
npm --prefix web test
npm --prefix web run build
python3 -m http.server 8080 --directory web/dist
```

Ouvrir [le site local](http://localhost:8080). La version publique sert ces fichiers statiques à la racine de turbomiette.com. Le paramètre `?renderer=webgl2` permet d’exercer le rendu de repli. Lorsqu’un navigateur signale un moteur de rendu logiciel comme SwiftShader, les modèles gardent leurs textures de couleur et utilisent un éclairage diffus. Le tampon 3D démarre à 60 % de la résolution CSS et les commandes gardent leur définition. Avec `?quality=low`, les ombres de contact situent les voitures au sol et la définition commence à un pixel par point CSS au maximum. Le profil automatique réduit la définition, puis les ombres dynamiques si le rendu reste lent. Le paramètre `?demo=1` laisse l’IA conduire le bolide sélectionné avec les commandes normales du moteur et une graine fixe. Une démonstration garde ses temps hors du tableau des records personnels.

## Vérifier les classements et les incidents

Le garage passe de la V3 à la V4 et les cinq autres circuits de la V2 à la V3. Le Worker conserve les anciens tableaux et traite chaque ticket selon ses règles d’origine. La clé D1 inclut déjà la version. Publier le Worker avec le web avant de distribuer les clients Apple. Après la bascule, vérifier les tableaux de la cuisine en V2 et V3 et ceux du garage en V2, V3 et V4.

## Publier sur turbomiette.com

Chaque push sur `main` lance la [construction et la livraison](../.github/workflows/web.yml). La chaîne compile le moteur WebAssembly, compare les replays avec Swift natif, construit le jeu puis joue une manche sur cet artefact. Elle envoie les mêmes fichiers à Cloudflare Workers Static Assets. La vérification finale lit `https://turbomiette.com/revision.txt` et compare son contenu au commit livré. Les navigateurs testent ensuite le jeu depuis le domaine public.

Le même Worker sert `turbomiette.com` et `turbomiette.nicolaspieper.com`. Le [rattachement du sous-domaine](../.github/workflows/web-domain.yml) s’exécute sur `main` quand sa configuration change. Il peut aussi être relancé depuis Actions. Il demande au compte de production l’accès à la zone `nicolaspieper.com` et refuse de remplacer un domaine ou un enregistrement DNS existant. Le contrôle HTTPS compare la révision du jeu et la version du Worker sur les deux adresses. Une fois le nom rattaché, une seule publication met les deux sites à jour.

Les classements sont communs. Chaque adresse a son propre stockage local. Pour copier les profils et les coupes, ouvrir **Profils et options** puis **Transférer mes profils** sur le site d’origine. Les fantômes et les réglages restent locaux.

Le [fichier Wrangler](../wrangler.jsonc) relie le domaine aux fichiers statiques et réserve `/api/*` au Worker de classement. Le contrôle CI utilise un Worker et une base D1 locaux, publie depuis deux navigateurs isolés, coupe le réseau et vérifie la reprise après relance. La publication sur Cloudflare requiert la base D1 **turbomiette-scores**, son UUID dans la variable de production GitHub `CLOUDFLARE_SCORES_DATABASE_ID`, la variable `CLOUDFLARE_ACCOUNT_ID` et le secret `CLOUDFLARE_API_TOKEN` autorisé à publier le Worker avec son binding D1. Créer la base une fois avec `npx wrangler@4.173.1 d1 create turbomiette-scores`. Appliquer les migrations avant de publier, depuis un poste autorisé ou en cochant **Appliquer les migrations D1** au lancement manuel de la CI avec un jeton habilité. Depuis un poste autorisé, renseigner l’UUID dans `CLOUDFLARE_SCORES_DATABASE_ID`, exécuter `node worker/release-config.mjs`, puis `npx wrangler@4.173.1 d1 migrations apply turbomiette-scores --config wrangler.release.json --remote`. Un push normal utilise la base déjà préparée. Après la bascule, `/api/health` lit le registre des migrations, contrôle les tables et les index, et identifie la version du Worker servie. La CI vérifie aussi la révision du jeu et lit le tableau public. Elle restaure le trafic précédent si la nouvelle version échoue à ces contrôles. [Migrations D1](https://developers.cloudflare.com/d1/reference/migrations/)

Le client demande au départ un ticket aléatoire valable sept jours pour le circuit, la difficulté, le pilote et les règles. Le Worker contrôle les douze passages, des durées minimales de secteur et de tour, ainsi que le temps écoulé depuis le départ. Ce sont des contrôles de plausibilité pour un classement communautaire. Une publication identique peut être retentée. La base conserve une meilleure place par identifiant local haché, circuit, difficulté et version. À temps égal, le premier résultat enregistré précède les suivants. Les tickets périmés sont purgés au fil des nouveaux départs.

Le classement affiche le pseudonyme attribué à l’installation, le bolide et le temps. La lecture est publique. Le serveur reçoit les temps intermédiaires et l’identifiant aléatoire de l’installation lors d’une publication volontaire. Les parcours du fantôme restent locaux. Pour la fiche App Store, déclarer l’identifiant utilisateur et le contenu de jeu liés à ce pseudonyme, utilisés pour les fonctionnalités de l’app. Le manifeste fourni déclare ces deux catégories. [Données de confidentialité Apple](https://developer.apple.com/app-store/app-privacy-details/)


## Vérifier une manche

Après `npx --prefix web playwright install`, lancer le parcours du garage au classement. Le contrôle utilise Lola et le pilote de démonstration, vérifie pause, reprise et caméra, puis conserve les images et les temps effectivement obtenus.

```sh
node web/scripts/qualify-browser.mjs http://localhost:8080 chrome .build/browser-qa breakfast
```

Le banc accepte aussi `firefox` et `webkit`. Ce dernier exerce la version WebKit fournie par Playwright. Le mode `chrome` utilise Google Chrome installé. Pour les mesures Apple, construire l’app en Release et lancer le collecteur pendant une Coupe de la maison. Il mesure les mises à jour de la scène, la mémoire physique et l’état thermique. Sur Mac, il désactive la surimpression Metal pour toute la session. Pour observer les présentations à l’écran, attacher Instruments avec le modèle **Metal System Trace** à l’app déjà ouverte.

```sh
python3 scripts/profile-release.py /chemin/TurboMiette.app .build/profil-mac
```
