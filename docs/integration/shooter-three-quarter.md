# Shooter Arena — vue trois-quarts

La vidéo utilisateur de Cyborg war montre une arène jouable mais des personnages de profil qui pivotent avec la visée, et des covers visuellement peu cohérents. La nouvelle direction est une vue 2D trois-quarts fixe (environ 60° vers le sol), sans rotation de la caméra ni projection isométrique réelle. Le moteur conserve ses coordonnées, son déplacement à 360°, ses zones de contact et son tir sur appui.

Le nouveau contrat s'applique à la planification, au dessin, à la revue et aux différents rôles. Les sprites restent droits, la visée utilise un angle indépendant; ils sont retournés horizontalement selon la direction, et ordonnés avec les covers selon leur profondeur. Pas encore de sprites à huit directions. Le sol reste une texture praticable sans obstacle peint. La nouvelle version artistique utilise une clé de cache distincte; les anciens reçus et jeux sauvegardés ne sont pas invalidés. Une nouvelle création Shooter peut nécessiter de nouveaux dessins.

Les tests utilisent des fournisseurs simulés, sans dépense Gemini. La qualité réelle du rendu, les contrôles tactiles et la campagne Shooter restent à vérifier avec un nouveau jeu généré. Aucun changement de production, de budget ou de seuils de QA.
