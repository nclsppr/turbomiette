# Vérification de TurboMiette — Malia et Pampy

Révision locale du 8 septembre 2026 : huitième pilote, Malia Doux, son Golden Retriever Pampy et La Bricabrac. Malia possède une palette violet iris, menthe et abricot ; Pampy est orange mandarine vif. Le [manifeste des sources livrées](qa/malia/final-tested-sources.json) complète les [preuves antérieures des deux circuits](QA-TWO-MAPS.md).

## Moteur et intégration

`./scripts/check.sh` a réussi avec **40 tests**, sans échec : `.build-malia-final-check.log`. Les tests incluent quatre tours réellement conduits par Malia sur chacun des deux circuits, un chrono individuel et quatre résultats, ainsi que sa présence possible parmi les rivaux. Les règles d’arrivée, le suivi des humains et les sept pilotes précédents sont conservés. Lola reste sélectionnée par défaut.

Ce contrôle a compilé macOS et iOS/iPadOS avant les dernières retouches visuelles de Pampy et de lisibilité des noms. Aucun code du moteur n’a changé après ces tests. Les compilations de livraison sont consignées ci-dessous.

## Interface iPhone

Les trois parcours de la première intégration passent sur **iPhone 17 Pro, iOS 26.5 Simulator** : [résumé](qa/malia/ui-test-summary.json), résultat local `.build/ui-malia-iphone.xcresult`.

- Chacun des huit pilotes est sélectionnable, avec un seul choix actif pour J1.
- Malia peut être J2 face à Gigi ; les deux HUD et les huit commandes sont accessibles. Direction et turbo J2 fonctionnent, puis la pause s’ouvre.
- Malia peut être J1 dans la chambre, utiliser direction/turbo et revenir au garage avec sa sélection conservée.

Les [captures de ce premier passage](qa/malia/before-pampy-orange/) montrent la palette iris/menthe/abricot avant l’orange vif de Pampy. Leur [état de sources](qa/malia/ui-tested-sources-before-pampy-orange.json) est séparé de la livraison. Un passage supplémentaire du parcours Malia a aussi réussi après la retouche orange (`.build/ui-malia-orange-iphone.xcresult`).

La [série finale de deux parcours](qa/malia/README.md) passe avec l’orange mandarine, les huit noms complets et le défilement réinitialisé au changement de page. Elle vérifie la fiche de Malia après défilement, le choix de la chambre, la course et le retour au garage. Les nouvelles captures et les empreintes exactes des sources testées sont archivées.

## Visuels

Les [trois rendus natifs](qa/malia-car/README.md) montrent la géométrie jouable : deux occupants, lunettes translucides, casque ouvert, briques et 20 tenons, quatre roues dont les pivots restent identiques. Les précédentes palettes sont archivées séparément. Les illustrations du [portrait](../Resources/Art/Avatars/MALIA.md) et du [garage](../Resources/Art/Vehicles/MALIA.md) conservent leurs prompts, corrections et empreintes ; leurs copies Xcode sont identiques aux PNG sources. La photo personnelle fournie n’est pas copiée dans le projet.

Les illustrations sont plus détaillées que les figurines procédurales vues de haut pendant une course. Les rendus fixes ne prouvent ni cadence ni latence sur appareil physique.

## Livraison

La validation finale de l’interface, les captures et l’empreinte du paquet sont consignées dans [qa/malia/README.md](qa/malia/README.md). Le paquet Mac est local et signé ad hoc ; aucune publication App Store, TestFlight ou notarisation n’est effectuée. Les tests UI coupent le son.

L’[étude Apple TV](APPLE-TV.md) reste disponible ; cette révision n’ajoute pas de cible tvOS.
