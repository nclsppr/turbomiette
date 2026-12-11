# TestFlight — suivi de la phase 1

Le projet déclare **0.2.0 (5)**. Le prototype tvOS utilise le même identifiant `fr.pieper.turbomiette`. Cette révision n’a pas été archivée, signée ou téléversée dans le cadre de la phase 1. L’archive 4 plus bas documente uniquement la version précédente.

Avant de préparer le prochain candidat, contrôler les rôles App Store Connect, le numéro de build disponible, les profils et les certificats pour chaque app. Vérifier les fiches de confidentialité avec le manifeste courant, qui déclare un identifiant et des données de jeu liés pour le classement, sans suivi publicitaire. Actualiser les captures des six pistes, les instructions d’assistance et les assets Apple TV. Refaire la validation d’archive et le parcours sur boîtier décrits dans [la grille de validation](PHASE-1.md).

## Historique du 8 septembre 2026

Le candidat de septembre était le build **0.1.0 (4)** de `fr.pieper.turbomiette`, archivé et signé localement pour iPhone et iPad. Il corrige le retard des commandes tactiles : les boutons reçoivent le toucher dès l’appui avec un contrôle UIKit natif. Il conserve les grandes touches iPad, la musique originale de Dodo Rodéo, le correctif de conduite C, les trois circuits et l’icône native Icon Composer 2. **Il n’est pas disponible dans TestFlight.** Aucun export ni upload du build 4 n’a été lancé ; l’accès App Store Connect reste à établir après le refus rencontré avec le build 2.

## Archive vérifiée

- Archive : `.build/testflight/TurboMiette-0.1.0-4.xcarchive`.
- Xcode 27 beta 6, SDK iOS 27, minimum iOS 18, iPhone et iPad ARM64.
- `PrivacyInfo.xcprivacy` inclus : préférences locales `UserDefaults`, raison `CA92.1`, aucun tracking ni collecte applicative déclarée.
- `ITSAppUsesNonExemptEncryption = false` : aucune cryptographie applicative ni SDK réseau tiers dans le code audité.
- Numéro de build 4. Le moteur Core est identique à celui du build 3. Le correctif concerne la réception tactile et le retour visuel immédiat des boutons. Les trois tests instrumentés en Release sur l’iPad physique ont reçu 18 appuis sur 18, contre 11 appuis perdus sur 12 avec les anciens boutons. Les sources finales et le binaire de cette archive ne contiennent plus la sonde temporaire. [Protocole, mesures et limites](qa/touch-latency/README.md).
- Signature Apple Development vérifiée avec `codesign --verify --deep --strict` ; version, identifiant, icône, manifeste et empreintes contrôlés. Le binaire et son dSYM portent le même UUID. Cette signature locale conserve `get-task-allow = true` : un export de distribution sera nécessaire pour TestFlight.
- Les 84 fichiers d’entrée de l’app, de Core, des assets et de sa configuration n’ont pas changé pendant l’archivage. Le manifeste exclut les tests, qui ne sont pas des entrées de cette archive.
- [Preuve d’archive 4](qa/testflight/archive-0.1.0-4.json), [manifeste des sources 4](qa/testflight/source-manifest-0.1.0-4.json). Journal local : `.build/testflight-archive-4/archive.log`.

Le build Release 4 a aussi été installé et ouvert directement sur l’iPad physique ; la version macOS universelle 4 est installée dans `/Applications`. Ces livraisons et leurs empreintes sont [documentées séparément](qa/touch-latency/README.md#livraison-vérifiée) et ne prouvent pas une disponibilité TestFlight.

Apple accepte Xcode 27 beta 6 pour TestFlight depuis le 25 août 2026. [Notes officielles](https://developer.apple.com/help/app-store-connect/release-notes/).

## Historique et blocage observé

| Build | Résultat local | Résultat TestFlight |
| --- | --- | --- |
| 0.1.0 (4) | Archive et signature vérifiées ; commandes tactiles natives dès l’appui, sans diagnostic | Aucun export ni upload tenté |
| 0.1.0 (3) | Archive et signature vérifiées ; grandes commandes iPad et musique de Dodo Rodéo | Aucun export ni upload tenté |
| 0.1.0 (2) | Archive et signature vérifiées ; conduite C et nouvelle icône | Export refusé avant upload, code 70 |

L’[archive 3](qa/testflight/archive-0.1.0-3.json) et son [manifeste](qa/testflight/source-manifest-0.1.0-3.json), ainsi que l’[archive 2](qa/testflight/archive-0.1.0-2.json), son [manifeste des sources](qa/testflight/source-manifest-0.1.0-2.json) et la [preuve du refus d’export](qa/testflight/upload-attempt-0.1.0-2.json), sont conservés.

L’export automatique du build 2 a terminé avec le code 70 et ces deux diagnostics :

```text
No provider associated with App Store Connect user
No Accounts with App Store Connect Access
```

Le compte associé à l’équipe actuellement sélectionnée ne fournit donc pas d’accès App Store Connect utilisable par Xcode. La signature de développement et l’installation directe sur un iPad n’établissent pas une adhésion au programme de distribution. TestFlight exige une adhésion Apple Developer Program et un rôle App Store Connect autorisé. [Prérequis Apple](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases).

Lors de cette tentative, l’interface native d’automatisation signalait à tort ou de façon persistante « Mac verrouillé » malgré le retour utilisateur et un maintien éveillé macOS actif. Les commandes terminal restaient accessibles. Le navigateur intégré atteignait la page de connexion App Store Connect, sans session authentifiée. Aucun achat, aucune inscription payante, aucun accord juridique et aucun compte supplémentaire n’ont été créés pour préparer ces archives.

Après validation de l’adhésion et de l’équipe, il reste à vérifier/créer la fiche `TurboMiette` dans App Store Connect, vérifier que le numéro de build 4 est disponible, exporter avec l’équipe autorisée, confirmer le traitement Apple, puis ajouter le titulaire comme testeur interne. L’autorisation de publier dans TestFlight a déjà été donnée ; aucun renouvellement de cette autorisation n’est nécessaire pour ces étapes.

## Notes de test préparées

> Petites voitures, grand bazar ! Trois circuits miniatures : Tartines en cavale, Dodo Rodéo et Boucan au garage. Huit pilotes, solo et duel local. Cette version corrige les appuis courts parfois ignorés et le retard des boutons de conduite. Elle conserve les grandes commandes sur iPad, le braquage plus franc, l’adhérence améliorée sur sol sec et la musique originale de la chambre des licornes. La nouvelle icône de TurboMiette accompagne le tout.

> À tester sur iPhone et iPad : les appuis brefs, répétés et maintenus sur Gauche/Droite, le retour visuel dès l’appui, le relâchement, Frein et Turbo, ainsi qu’une direction et Turbo avec deux doigts. Vérifier que la pause, une interruption et le retour au menu relâchent les commandes. Essayer les trois portes obligatoires et les trois tours, le suivi de la voiture par la caméra, l’arrivée et le classement. Sur iPad, vérifier le confort des grandes touches en plein écran et dans une fenêtre plus étroite. En duel local, vérifier les commandes des deux joueurs et l’attente des deux arrivées. Sur Dodo Rodéo, écouter la nouvelle musique, essayer la pause/reprise et désactiver puis réactiver le son ; vérifier aussi le changement d’ambiance en revenant aux autres circuits.

## Maintien éveillé pendant les livraisons

Le script `scripts/keep-mac-awake.sh start 4` utilise l’outil Apple `caffeinate` pendant quatre heures. `status` affiche le processus et `stop` l’arrête. L’expiration est automatique ; le script ne modifie pas durablement les préférences d’authentification du Mac.
