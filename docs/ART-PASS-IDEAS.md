# Couleurs et feux d’artifice — 5–6 octobre 2026

Cette passe conserve les personnages et les trois pièces de Turbo Miette. Les nouvelles célébrations utilisent des formes et du son générés nativement, sans ressource empruntée à Mario Kart.

## Spectacle livré

- `Sources/TurboMiette/RaceFireworks.swift` : fusées ascendantes, bouquets sphériques, palmes et couronnes inclinées. Les étoiles suivent une trajectoire balistique avec une légère courbe, deux traînées et une extinction progressive. La couleur du pilote accompagne le jaune, le cyan, le rose, la menthe, l’orange et l’iris.
- Une arrivée déclenche trois fusées, une victoire de coupe cinq. Le monde choisit les positions et déduplique les événements humains et la victoire de manche ; le système d’effets ne modifie ni classement ni temps de course.
- Le pool contient au plus 168 étoiles, deux traînées par étoile et huit fusées. Les maillages sont partagés, les matériaux et leurs huit niveaux d’intensité émissive HDR sont conservés (jusqu’à 5,2). Les quatre niveaux hauts sont opaques ; seuls les quatre niveaux bas deviennent transparents. Aucune entité ni aucun maillage supplémentaire n’est créé pendant l’avancement de l’animation. Les particules ne projettent pas d’ombre.
- Une seule lumière ponctuelle accompagne brièvement le bouquet : rayon de 2,2 unités, intensité plafonnée à 140, extinction en 0,30 seconde, aucune ombre. Le système n’applique pas de flash blanc à l’écran.
- Le mode économie borne les étoiles à 48 et désactive cette lumière ; il prépare deux fusées par arrivée, trois pour le champion. Le changement de limite coupe l’excédent dès la prochaine mise à jour active.
- La pause fige le spectacle. « Réduire les animations » supprime les étoiles et les fusées programmées, puis empêche un nouveau lancement tant que cette préférence reste active. `reset()` termine une séquence au changement de manche.
- `Sources/TurboMiette/Celebration.swift` : le classement repose sur un fond bleu nuit dégradé avec fusées, bouquets colorés et petites étoiles sur les bords. Ce spectacle reste derrière les textes, le pilote et le coquetier. Les confettis passent également derrière le trophée. Les actions restent immédiatement disponibles ; les décors ignorent les interactions et VoiceOver. Avec la réduction des animations, seules les petites étoiles fixes demeurent.
- `Sources/TurboMiette/ArcadeAudio.swift` : effet optionnel `.firework` de 1,2 seconde, sifflement puis éclatement doux et crépitement. Le son respecte le réglage audio existant et n’utilise aucun enregistrement. Il doit être déclenché une fois par spectacle, en évitant les doubles événements d’arrivée et de victoire.

## Vérifications effectuées

Les typechecks de toute l’application macOS et iOS Simulator passent avec `/Applications/Xcode.app/Contents/Developer`, cibles `arm64-apple-macos15.0` et `arm64-apple-ios18.0-simulator`. Les avertissements de cette première qualification ont ensuite été corrigés dans `HouseholdMaterials.swift` et `RaceWorld.swift`. Les preuves de la source finale sont suivies dans [le rapport artistique](qa/art-pass/README.md).

Une vérification native temporaire, compilée contre RealityKit dans `.build/art-pass-firework-check`, confirme : 521 entités fixes dans le groupe, pointe à 168 étoiles après vingt demandes de lancement rapprochées, aucune variation de position ou de taille pendant la pause, limite de 48 en économie, extinction complète, suppression avec réduction des animations, réinitialisation et rejet d’une position non finie. Ce contrôle n’effectue aucun rendu et ne mesure pas les FPS.

La compilation finale, la lisibilité des trois pièces et les captures de course doivent être consignées dans le rapport de validation de la passe artistique par l’agent principal. La consommation CPU/GPU et le comportement thermique sur iPhone et iPad physiques restent à qualifier.

## Finition et suite utile

La finition place les lancements dans la direction du regard, abaisse les bouquets, renforce les couleurs et allonge les traînées ; une exposition de fête graduelle améliore leur contraste devant les murs clairs. Conserver une zone calme derrière les noms et les temps. Si le budget GPU réel le permet, enrichir les détails de peinture et de tissus des pièces avant d’ajouter des lumières ou des effets plein écran.
