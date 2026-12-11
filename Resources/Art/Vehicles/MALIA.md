# La Bricabrac

Illustration originale générée le 8 septembre 2026 avec `image_gen`. La photo fournie inspire Malia ; la voiture de Lola sert de référence de lumière studio et de cadrage, sans reprise de sa carrosserie.

Buggy ouvert en briques de construction emboîtables : capot et ailes violet iris, flancs menthe, pare-chocs, jantes et aileron abricot, tenons apparents. Malia conduit avec son casque ouvert violet et abricot, ses cheveux blonds et ses lunettes. Pampy voyage à côté, pattes sur le bord du cockpit et foulard menthe.

- Source : `malia-vehicle.png`, 1448 × 1086, PNG RGB opaque sur fond cobalt.
- Asset : `VehicleMalia`, copie identique sans retouche.
- Prompt : [malia-vehicle-prompt.json](malia-vehicle-prompt.json).
- Empreintes et provenance : [malia-generation-manifest.json](malia-generation-manifest.json).

Contrôle visuel effectué : véhicule entier dans le cadre, perspective cohérente des essieux, deux occupants distincts, tenons et joints de briques visibles, aucun texte ni marque. La quatrième roue est masquée par la carrosserie dans ce trois-quarts.

Cette illustration appartient au garage. Le modèle jouable est une géométrie RealityKit distincte, avec des formes simplifiées pour la course. [Géométrie de Malia et Pampy](../../../Sources/TurboMiette/MaliaCarArt.swift) · [Capture du modèle en course](../../../docs/proofs/after/car-malia-front-three-quarter.webp)

La première palette rose/cyan/jaune a été remplacée à la demande de l’utilisateur pour distinguer Malia de Lola Pop. La [correction de couleur](malia-color-correction.json) conserve les formes, visages et cadrages. Le manifeste initial reste archivé ; les images livrées utilisent violet iris `#8254DE`, menthe `#A7E4BC` et abricot `#FFAA64` comme couleurs de référence. Les nuances des images générées varient avec leur éclairage.

Dernière retouche demandée : Pampy a un pelage mandarine très vif, référence `#FF791A`, avec des ombres orange `#EB5C0B` et un museau abricot `#FFB567`. Le [prompt de cette retouche](pampy-orange-correction.json) cible uniquement son pelage.
