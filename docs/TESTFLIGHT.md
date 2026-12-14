# Préparer les versions Apple

La branche prépare le jeu pour une bêta privée. Le projet déclare **0.2.0 (5)** et utilise l’identifiant `fr.pieper.turbomiette`. Les commandes ci-dessous ne publient rien. La signature, la validation Apple, la distribution TestFlight et les essais sur appareils restent à effectuer pour le candidat retenu.

| Produit | Schéma partagé | Minimum | Destination de l’archive |
| --- | --- | --- | --- |
| iPhone et iPad | TurboMiette | iOS et iPadOS 18 | ios |
| Mac | TurboMiette | macOS 15 | macos |
| Apple TV | TurboMietteTV | tvOS 26 | tvos |

## 1. Contrôles hors ligne

Depuis la racine du dépôt, avec Python 3.10 ou plus récent, lancer les vérifications suivantes. Elles ne demandent ni compte Apple ni certificat.

```sh
python3 scripts/apple-release.py check
python3 scripts/test-apple-release.py
python3 scripts/apple-release.py plan ios --build 6
python3 scripts/apple-release.py plan macos --build 6
python3 scripts/apple-release.py plan tvos --build 6
```

Le contrôle lit les schémas Release, les profils Game Controller, les dimensions, le canal alpha et les empreintes des [visuels Apple TV](../Resources/README.md), les douze boucles de course et le [manifeste de confidentialité](../Sources/TurboMiette/PrivacyInfo.xcprivacy). Les tests utilisent des répertoires temporaires et simulent les réponses des outils de signature et de symbolication. La commande `plan` affiche les arguments destinés à Xcode. Le numéro 6 est un exemple. Vérifier sa disponibilité dans App Store Connect avant de le retenir.

## 2. Essais avant archivage

- Sur le Mac de développement, choisir l’installation de Xcode 27 et installer les plateformes requises. Exécuter `swift test`, puis `scripts/build.sh macos`, `scripts/build.sh ios`, `scripts/build.sh tvos` et `scripts/build.sh tvos-device`. Ces builds Debug utilisent la signature désactivée.
- Exécuter les [parcours de validation](PHASE-1.md) sur la révision retenue et les essais [Apple TV](APPLE-TV.md) sur boîtier. Regarder l’icône au repos et avec le focus, puis déplacer le jeu au premier rang pour vérifier le visuel Top Shelf. Contrôler le cadrage en HD et 4K.
- Vérifier les deux coupes jusqu’au podium et reprendre une coupe après fermeture. Vérifier le Grand Prix, les profils locaux, la sauvegarde du fantôme et la mise en attente volontaire d’un résultat sans réseau. Utiliser une base de test pour les envois. Comparer les [versions des tableaux](APPLE-WEB.md#vérifier-les-classements-et-les-incidents) sur Apple et sur le web.
- Consigner SHA Git, appareil, version du système, contrôleur, performance, incidents et captures. Une réussite sur simulateur ne suffit pas pour le contrôle final.

## 3. Archive locale signée sur le Mac de distribution

Choisir l’équipe déjà configurée dans Xcode, vérifier les droits et les profils pour les trois plateformes. Définir la variable d’environnement `TURBOMIETTE_TEAM` avec l’identifiant de l’équipe, et `BUILD` avec le numéro disponible. Seules les commandes `archive` ci-dessous lancent la compilation et la signature. Elles utilisent les éléments de signature déjà présents, sans option de mise à jour des profils.

```sh
python3 scripts/apple-release.py archive ios --build "$BUILD"
python3 scripts/apple-release.py archive macos --build "$BUILD"
python3 scripts/apple-release.py archive tvos --build "$BUILD"
```

Les archives vont dans `.build/testflight/`. Le script refuse de remplacer un dossier existant. Il vérifie le produit, le numéro, la famille d’appareils, le SDK, le minimum système, la confidentialité, l’audio, le catalogue compilé et les métadonnées des icônes. Il compare les UUID de l’exécutable et des symboles puis vérifie la signature et son équipe. Le rapport imprimé contient les empreintes du binaire et du catalogue. Conserver ce rapport, le SHA Git et les dSYM ensemble en privé.

Pour recommencer la vérification d’une archive existante depuis la même révision, sans la signer à nouveau, utiliser par exemple la commande suivante.

```sh
python3 scripts/apple-release.py verify tvos ".build/testflight/TurboMietteTV-tvos-0.2.0-$BUILD.xcarchive" --build "$BUILD"
```

Un succès local confirme la cohérence de l’archive. Une signature de développement peut encore nécessiter une nouvelle signature à l’export. La validation App Store Connect constitue une étape distincte.

## 4. Décision de diffusion

Avant tout envoi, vérifier le rôle App Store Connect, le numéro de build, l’éligibilité de la version de Xcode et le traitement des données. Reprendre [les textes français et anglais et les scénarios de bêta](APP-STORE.md), puis confirmer les liens d’assistance et de confidentialité, les captures réelles de chaque plateforme et les déclarations de contenu. Conserver les preuves d’archivage et les profils de signature hors du dépôt.

La validation Apple via Organizer, l’envoi à App Store Connect et l’ouverture du groupe TestFlight interne demandent des opérations réseau distinctes. Les scripts du projet ne les déclenchent pas. Avant de passer d’une vague de test à la suivante, confirmer les modes jouables, les manettes réellement reconnues et l’absence de perte de progression ou de panne bloquante.

## Repères historiques

L’ancien dossier de septembre signalait une archive locale iPhone et iPad **0.1.0 (4)**, sans export. Une tentative d’export du build 2 avait échoué avec le code 70 et le diagnostic « No Accounts with App Store Connect Access ». Aucune conclusion sur les droits actuels de l’équipe ne peut en être tirée. Les déclarations sans collecte de cette ancienne version ont précédé le classement en ligne.

[Distribution pour la bêta et la publication](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases) · [Données de confidentialité](https://developer.apple.com/app-store/app-privacy-details/)
