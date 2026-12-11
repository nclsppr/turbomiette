# Transfert de profils entre deux navigateurs

Les deux profils et les coupes en cours se transfèrent ensemble. Les fantômes,
les identifiants de publication, les tickets, les reçus et les réglages restent
sur le premier appareil. Le transfert remplace les deux profils après aperçu
et confirmation. Il ne fusionne pas les sauvegardes. Une copie locale permet
de revenir à l’état précédent.

## Sans service en ligne

Dans **Profils et options**, ouvre **Transférer mes profils**, puis choisis
**Exporter un fichier chiffré**. Garde le code séparé du fichier
`.tmprofiles`. Sur le second appareil, saisis le code, choisis le fichier
et utilise **Lire le fichier hors ligne**. La perte du code rend le fichier
illisible. Le jeu doit être chargé dans un contexte sécurisé (HTTPS ou boucle
locale) pour accéder à Web Crypto.

Pour un défi, utilise **Défier un ami** au podium de contre-la-montre puis
**Télécharger mon fantôme**. Le destinataire ouvre **Courir contre un ami**
dans son profil. Le fichier `.tmghost` est une trajectoire en clair, un
`RaceGhost` JSON Swift de 2 Mio au maximum. Il comprend les temps de passage,
les positions et le choix de véhicule, de piste et de difficulté. Il ne
contient aucune clé de publication. Le défi utilise le fantôme en mémoire
et reste hors classement. Il ne remplace jamais le record personnel.

## Relais temporaire facultatif

Le déploiement habituel n’applique pas le schéma de ce répertoire. L’absence
de la table désactive le relais et conserve le transfert par fichier.
L’activation sur un environnement autorisé demande d’appliquer
`worker/optional/transfers.sql` à la base liée à `SCORES` et de configurer
un déclencheur Cron, par exemple `*/5 * * * *`, pour purger les envois
expirés même sans trafic. Les migrations des classements restent indépendantes.
Pour tester sur une base locale isolée, lance `node worker/test-scores.mjs`.

Le bouton **Créer un code en ligne** génère un secret aléatoire de 128 bits.
HKDF-SHA-256 produit séparément une adresse de récupération et une clé AES-256-GCM.
Le navigateur chiffre la sauvegarde avec un nouvel IV de 96 bits. Le Worker
reçoit l’adresse et le contenu chiffré par POST, sans cookies. La clé reste
sur les appareils. Le code est confidentiel et n’apparaît ni dans une URL
ni dans la base. Le relais utilise la limite des écritures existante et
accepte au plus 2 048 envois simultanés.

**Recevoir en ligne** consomme le code dès la première lecture, avant même
la confirmation de remplacement. Une interruption après lecture demande de
créer un nouveau code. La durée de validité est de 15 minutes. Chaque accès
au relais purge aussi les entrées expirées. Sans déclencheur planifié, une
entrée expirée reste illisible par le relais et ses octets chiffrés restent
en base jusqu’au prochain accès.
