# Ressources originales

`AppIcon-master.png` est une illustration originale générée pour Turbo Miette le 8 septembre 2026 : une petite voiture jaune sur une tartine, sur fond bleu. Aucun logo ni modèle de personnage tiers n’a été fourni en référence pour cette première icône. Le master et `Sources/TurboMiette/Assets.xcassets/AppIcon.appiconset` sont conservés comme sources historiques.

L’icône active est le paquet natif **`Sources/TurboMiette/TurboMiette.icon`**, sélectionné par `ASSETCATALOG_COMPILER_APPICON_NAME = TurboMiette`. Il représente Lola et sa voiture cyan, rose et jaune sur une tartine, d’après le titre illustré approuvé. Xcode génère ses rendus de compatibilité pour les systèmes minimums ; ils ne reprennent pas automatiquement l’ancienne voiture jaune. Le projet éditable, les calques, la provenance et les preuves d’intégration sont dans [Art/IconComposer](Art/IconComposer/README.md).

Chaque circuit a une composition instrumentale originale et un arrangement de dernier tour. Les partitions du jeu produisent les mêmes douze boucles sur Apple et dans le navigateur. Les signaux de course, les moteurs et le roulement sont synthétisés. Le roulement varie avec le matériau sous les roues. Les illustrations de sélection et les médailles des deux coupes sont conservées dans les dossiers Art/Tracks et Art/Medals.

## Catalogue Apple TV

La cible TurboMietteTV utilise [TV.xcassets](TV.xcassets). Le téléviseur et l’App Store ont chacun trois couches indépendantes, de l’avant vers le fond. Lola bondit sur la tartine, les rubans et les éclairs marquent la vitesse, le damier cobalt opaque couvre toute la surface. Les formats sont 400 × 240 et 800 × 480 pour le foyer, 1280 × 768 pour l’App Store. Les visuels statiques Top Shelf 1920 × 720 et 2320 × 720 sont fournis en 1× et 2× sans transparence.

Le [compilateur de ressources](../scripts/tv-brand.cjs) lit l’illustration transparente originale [Lola](Art/IconComposer/02-lola-toast.png), [l’emblème approuvé](Art/Title/README.md) et les portraits de [Rita, Papi, Malia et Gigi](Art/Avatars/README.md). Il calcule le décor vectoriel et place les illustrations sans toucher aux originaux. Le [manifeste SHA-256](TV-brand-sha256.json) associe les six sources aux treize PNG et aux métadonnées du catalogue.

Xcode utilise les exports versionnés directement. Pour vérifier le manifeste sans outils graphiques, lancer `python3 scripts/apple-release.py check`. Pour régénérer les exports, utiliser Node 24 et le module `sharp` 0.35.5 avec libvips 8.18.7. Ce module de fabrication reste indépendant des dépendances du jeu. Depuis la racine, dans un environnement de création disposant déjà du module, lancer `node scripts/tv-brand.cjs` puis `node scripts/tv-brand.cjs --check`. Le second passage recompose les fichiers en mémoire et compare leurs octets sans écrire. Les différences de bibliothèque de rendu ou de compression peuvent modifier les empreintes.
