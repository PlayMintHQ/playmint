# Consolidation du moteur PlayMint

## Généalogie vérifiée sur GitHub

La base de la branche unifiée est `preview/advanced-world-art` au commit `c83678c`. Les compteurs ci-dessous correspondent aux références récupérées ensemble. Chaque branche contient le commit de `main` observé pendant l’audit. Les compteurs mesurent l’historique Git, pas les fonctionnalités.

| Branche | Révision | Commits devant main | Apport et divergence |
|---|---|---:|---|
| preview/advanced-world-art | c83678c4510e | 68 | Phaser, mondes Advanced, cache de composants vérifiés, héros et ennemis modifiables en jeu, sept boss, butin, progression et exemples invités. Les six chemins historiques sont absents. |
| feat/contextual-world-details | 7d034b794eb7 | 727 | Les six modules historiques coexistent. Recherche par sujet et rôle, sélection des acteurs natifs, catalogues, audio de secours et composition de décors. Certains index référencés ne sont pas distribués dans Git. |
| experiment/visual-engine-library-first | 859b42a34d4c | 728 | Cache décodé borné, résolution par composant lors d’une demande inconnue et compositeur de marché. Dix-sept commits sont propres à la branche contextuelle, dix-huit à l’expérience. Le module sourceActorLibrary est absent de cette dernière. |
| engine/universal-assets-v2-current | a59de1193370 | 113 | Sélecteur de ressources par licence, rôle, vue, style et animations. Première architecture hybride et catalogues de récompenses. Ancêtre direct de la branche contextuelle. |
| release/guarded-beta-candidate | 7a181b9de3e9 | 93 | Référence de production de Bogdan. Admission serveur, budget partagé, cache, audio, qualité visuelle et progression. Ancêtre du moteur universel, vingt commits les séparent. |
| integration/public-beta | d3f030bcb0ea | 55 | Ancêtre de la branche de production, trente-huit commits les séparent. Parcours invité, bibliothèque audio, premiers modes et admission. |

Le cache de parties et le cache de textures répondent à deux besoins distincts. En revanche, les deux caches décodés, les deux sélections d’acteurs et les deux créateurs de marché faisaient double emploi. La branche unifiée utilise un point d’entrée pour la génération Advanced, le même moteur Phaser pour jouer et les commandes Quick Edit déjà livrées. Le bouton Quick Start reste une action explicite du joueur.
