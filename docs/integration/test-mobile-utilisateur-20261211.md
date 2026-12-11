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

## Confirmation complémentaire de l'utilisateur

Le 11 décembre, l'utilisateur confirme avoir déjà effectué avec succès la suite demandée : retouche à cinq vies et rechargement de la partie. Ces deux contrôles sont donc enregistrés comme **réussis sur déclaration de l'utilisateur**, distincte des observations de la vidéo. Il n'est pas nécessaire de lui demander de les répéter.

Son retour suivant signale des collectibles étranges dont l'apparence ne correspond pas à l'objet ou à son effet. La lecture du code et l'inspection de la démo confirment que les deux chemins de bonus Gemini utilisent tous la même texture `dyn_collectible` pour des effets différents. Ce raccord visuel devient la correction ciblée suivante.

La mort et Restart ne sont pas démontrés dans cet extrait. Ils restent un contrôle distinct ; les déplacements, le passage au niveau 2, la retouche des vies et le rechargement n'ont pas besoin d'être répétés pour cette correction visuelle.
