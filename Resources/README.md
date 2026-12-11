# Ressources originales

`AppIcon-master.png` est une illustration originale générée pour Turbo Miette le 8 septembre 2026 : une petite voiture jaune sur une tartine, sur fond bleu. Aucun logo ni modèle de personnage tiers n’a été fourni en référence pour cette première icône. Le master et `Sources/TurboMiette/Assets.xcassets/AppIcon.appiconset` sont conservés comme sources historiques.

L’icône active est le paquet natif **`Sources/TurboMiette/TurboMiette.icon`**, sélectionné par `ASSETCATALOG_COMPILER_APPICON_NAME = TurboMiette`. Il représente Lola et sa voiture cyan, rose et jaune sur une tartine, d’après le titre illustré approuvé. Xcode génère ses rendus de compatibilité pour les systèmes minimums ; ils ne reprennent pas automatiquement l’ancienne voiture jaune. Le projet éditable, les calques, la provenance et les preuves d’intégration sont dans [Art/IconComposer](Art/IconComposer/README.md).

Les sons et la musique sont composés et synthétisés dans `ArcadeAudio.swift` et `ArcadeMusic.swift`, dont le thème propre à Dodo Rodéo. Le moteur utilise des oscillateurs, les percussions un bruit déterministe et la mélodie une séquence originale. Aucun fichier audio externe, échantillon sous licence, microphone ou appel réseau n’est utilisé.
