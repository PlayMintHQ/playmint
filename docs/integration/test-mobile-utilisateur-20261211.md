# Contrôle utilisateur sur téléphone — 11 décembre 2026

## Source et portée

Lecture visuelle de l'enregistrement utilisateur `Screen_Recording_20261211_165411_Chrome.mp4`, durée 56,29 secondes, résolution 720 × 1560. Le navigateur mobile affiche la démo samouraï et le badge « Gemini · Cache ». Le lien fourni à l'utilisateur correspond à la prévisualisation protégée du commit applicatif `96067b296fd863db58cd3daa65321ad5275b0bbb` ; le SHA n'est pas affiché dans l'enregistrement.

Cette preuve concerne la jouabilité d'une démonstration existante sur le téléphone de l'utilisateur. Elle est distincte des huit tentatives de création réelle Gemini et n'en change ni les coûts ni le résultat. Aucun nouvel appel de génération n'a été lancé pour analyser cette vidéo ; le trafic réseau du téléphone n'est pas contenu dans l'enregistrement.

## Observations visibles

| Point | Observation | Statut |
|---|---|---|
| Démarrage | Le créateur laisse place à la scène de jeu. Aucun écran de connexion PlayMint n'interrompt ce passage. | Observé |
| Déplacements et sauts | Les commandes tactiles sont utilisées et le personnage se déplace entre le sol et les plateformes. | Observé |
| Combat | Des projectiles/effets d'attaque et des éliminations apparaissent ; le score augmente et le compteur des ennemis du niveau 1 descend de cinq à zéro. | Observé |
| Sortie | L'indication « Exit » et le portail deviennent disponibles après l'élimination des ennemis. | Observé |
| Progression | Vers 52–54 secondes, « Level 1/3 · Complete » est suivi de « Level 2/3 » ; la partie continue avec de nouveaux ennemis. | Observé |
| Retouche à cinq vies | Aucun écran Quick Edit n'est ouvert dans l'extrait. Le compteur visible reste à 3/3. | Non montré |
| Actualisation après retouche | Aucun rechargement du navigateur n'est montré. | Non montré |
| Perte de vies, mort et Restart | Pas de mort ni de redémarrage visible ; la gestion des dégâts ne peut pas être validée à partir du compteur 3/3 seul. | Non montré |
| Fidélité graphique au prompt | Le personnage et les éléments sont visibles, mais cette séquence ne suffit pas à valider tous les détails d'un samouraï conforme à la demande. | À apprécier séparément |

Aucun blocage certain n'est visible sur cette séquence. La transition du niveau 1 au niveau 2 fonctionne ; l'état bref « Complete » ne doit pas être enregistré comme un blocage de progression. L'enregistrement ne montre pas la fin de la campagne entière.

## Prochaine vérification utilisateur utile

Dans la même démo, ouvrir **Quick Edit**, saisir « Points de vie du joueur : cinq, garde les personnages et le décor. », puis **Apply**. Vérifier la capacité de cinq vies et les graphismes inchangés. Actualiser ensuite l'onglet actuel, qui conserve l'adresse de la partie modifiée, pour vérifier la réouverture avec le même réglage. Rouvrir le lien initial ne testerait pas cette conservation.

Les déplacements et le passage au niveau 2 n'ont pas besoin d'être répétés pour terminer ce retour utilisateur. Une mort et Restart pourront être vérifiés séparément ; aucune nouvelle génération n'est nécessaire pour ces contrôles.
