# Jouer en français ou en anglais

Le français est utilisé au premier démarrage. Sur le web, le bouton **English** du garage change la langue sans recharger la page. Pour revenir au français, utiliser **Français**. La sélection du circuit, la configuration du duel, les profils et les transferts en attente sont conservés. Une URL avec `?lang=en` ou `?lang=fr` permet de tester une langue sans modifier la préférence enregistrée.

Sur iPhone, iPad, Mac et Apple TV, ouvrir **Réglages** et choisir **Langue · English**. Dans l’interface anglaise, **Settings** puis **Language · Français** ramène au français. Le choix reste local à l’appareil. Les noms des pilotes et des voitures restent identiques. Les panneaux 3D de la ligne d’arrivée prennent la langue sélectionnée à la construction du circuit. Si la langue change pendant une pause, ces panneaux se mettent à jour au prochain chargement du circuit.

## Ajouter du texte

Le [catalogue](../Sources/TurboMiette/Translations.json) est intégré aux deux cibles Xcode et au paquet web de Vite. Les entrées françaises servent de clés. Les traductions sont rédigées pour le jeu. Aucun service de traduction ne reçoit de données.

- Utiliser `exact` pour une phrase ou un libellé complet. Réserver `phrases` aux fragments nécessaires dans les lignes composites, par exemple un nom de circuit entre un joueur et un numéro de tour. Le moteur recherche d’abord la ligne entière, puis les fragments les plus longs délimités par des frontières de mots.
- Sur Apple, appeler `L(texte)` dans la vue, y compris pour les libellés accessibles. Conserver les clés de sauvegarde et les identifiants de test indépendants du texte affiché.
- Dans le garage web, conserver le texte source en français. Le module `web/src/i18n.js` traduit les nœuds de texte, les attributs accessibles et les contenus ajoutés après chargement. Utiliser `translate="no"` pour les listes de pseudonymes. Pour un élément mis à jour en continu ou dessiné sur un canevas, appeler `tr(texte)` avant le rendu.
- Vérifier les inscriptions contenant des valeurs variables dans `web/scripts/test-translations.mjs`, puis ajouter un exemple si la phrase est nouvelle.

## Vérifier

À la racine du dépôt, après installation des dépendances web et compilation du moteur WebAssembly, lancer les commandes suivantes.

```sh
node web/scripts/test-translations.mjs --swift
node web/scripts/qualify-language.mjs
python3 scripts/test-apple-release.py
```

La première commande compare Swift et JavaScript sur le catalogue et les messages dynamiques. Elle contrôle également les libellés HTML, les chaînes littérales directement passées à `L` et les contenus du moteur. Omettre `--swift` pour un contrôle web seul. La deuxième construit un paquet temporaire, ouvre le jeu sur une boucle locale et parcourt les menus puis une course sous Chrome. Pour choisir un autre exécutable Chromium, renseigner `CHROME_BIN`. Le test d’archive détecte notamment un catalogue absent.

Sur appareil Apple, vérifier les deux langues avec VoiceOver et en grand affichage, y compris en duel. Sur Apple TV, parcourir les réglages à la Siri Remote et à la manette. Les arguments de lancement `-ui.language en` ou `-ui.language fr` forcent la langue pour un scénario automatisé.
