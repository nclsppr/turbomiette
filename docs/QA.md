# Validation actuelle

Le bilan de décembre 2026 réunit les essais et les captures partageables du jeu publié. Les chemins sous `qa/` dans cette archive renvoient aux journaux conservés localement. [Essais Apple et web](proofs/VALIDATION.md) · [Galerie avant/après](proofs/README.md)

La **passe artistique des 5–6 octobre 2026** enrichit les trois maps, les huit voitures et les effets de course dans les deux vues. Le [rapport artistique](qa/art-pass/README.md) identifie la source finale, les comparaisons natives, les arrivées réelles et les checks de cette révision.

La révision des **4–5 octobre 2026** prépare la **Vue pilote à la première personne**, en solo sur les trois circuits : cockpit 3D, caméra perspective stable, panneaux et mini-carte. Les **83 tests Core** passent, ainsi que les builds Debug Mac/iOS Simulator et les parcours UI ciblés iPhone/iPad. Le [rapport première personne](qa/first-person/README.md) conserve les résultats exacts, les captures et les limites de qualification matérielle.

Les paragraphes suivants concernent les révisions de septembre 2026.

Le correctif de **braquage manuel** rend les petits appuis plus francs et réduit l’inertie sur sol sec. Les 69 tests Core passent, y compris la réponse des huit pilotes, les trois tours et le duel local. Les [mesures, le test tactile iPad et les preuves de livraison](qa/manual-steering/README.md) détaillent la révision actuelle.

Le rendu des trois pièces a été enrichi : matériaux texturés, éclairage HDR, ombres, liquides et contexte, avec une nouvelle icône native créée dans **Icon Composer 2**. Voir les [preuves de rendu et de livraison du 8 septembre 2026](qa/render-upgrade/README.md), qui distinguent mesures natives Mac, simulateurs et installation iPad physique.

La correction **trois portes, trois tours** reste inchangée : elle remplace la validation des points invisibles, préserve les tours gagnés après chute et compte les passages dus aux contacts. Voir les [preuves de cette révision](qa/checkpoints/README.md).

Les éléments ci-dessous décrivent la livraison précédente, conservée comme historique.

# Vérification de TurboMiette — trois pièces à échelle humaine

Révision locale du 8 septembre 2026 : **Tartines en cavale**, **Dodo Rodéo** et **Boucan au garage** partagent des proportions humaines et des matériaux texturés. Les voitures mesurent 6,11 à 7,35 cm ; le lit fait 90 × 200 cm, la table 240 × 110 cm et l’établi 220 × 70 cm. Les [preuves actuelles](qa/human-scale/README.md) réunissent dimensions des maillages, vues natives, illustrations, captures de sélection et journaux.

Les trois illustrations ont été régénérées à partir des scènes finales et intégrées dans le sélecteur. Le [manifeste artistique](../Resources/Art/Tracks/Archive/2026-09-08-checkpoints/generation-manifest.json) conserve les références, prompts et empreintes ; les [sources livrées](qa/source-manifest.json) correspondent à cette révision.

- **53 tests Core réussis**, compilations Debug macOS et iOS réussies.
- **18 duels ciblés dans la chambre**, 36 arrivées humaines en quatre tours, zéro récupération ou abandon.
- **3 XCUITests iPhone 17 Pro / iOS 26.5 Simulator réussis** : sélection des trois illustrations, départs, HUD, pause et retour avec choix conservé. Captures inspectées.
- **3 compositions SwiftUI Mac** rendues hors écran et inspectées ; aucune preuve de clic dans une fenêtre Mac n’est déduite de ces images.
- **Paquet Mac Release universel** reconstruit, signature ad hoc vérifiée ; [détails](qa/human-scale/package.json).

Le paquet est local, sans notarisation ni publication App Store. La passe suivante installe la version Mac dans Applications et valide quatre tests iPad Simulator ; voir le [dossier de livraison](qa/device-delivery/README.md). Aucune installation physique iPhone/iPad ni mesure de fluidité sur appareil n’est encore validée. Les historiques sont conservés dans [QA-TRACK-ILLUSTRATIONS.md](QA-TRACK-ILLUSTRATIONS.md), [QA-MALIA.md](QA-MALIA.md) et [QA-TWO-MAPS.md](QA-TWO-MAPS.md). L’[étude Apple TV](APPLE-TV.md) reste distincte.
