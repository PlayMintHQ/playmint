# Consolidation du moteur PlayMint

La qualification initiale ci-dessous correspond à la consolidation jusqu’au commit `2b80384`. Le parcours génératif ajouté ensuite, sa configuration de préproduction et ses tests sont documentés dans le [rapport de génération de la bêta](generation-beta.md).

La préproduction utilise désormais Gemini et son cache exact pour les trois styles. Les essais et les limites du jeu cinématique sont consignés dans le [rapport des trois styles](trois-styles.md).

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

## Composants effectivement appelés

| Domaine | Intégration dans le parcours invité Advanced |
|---|---|
| Smart Cache | Le créateur cherche la partie dans IndexedDB, puis ses composants par SHA-256. Les téléchargements concurrents d’une même texture sont mutualisés. Le cache décodé de l’expérience Library First contrôle les dimensions et borne sa mémoire à 32 Mio et 96 entrées. Le terrain, les éléments de décor et la sortie font partie de la clé de composition. |
| Universal Asset Library et recherche | Le catalogue Advanced et 23 ressources historiques distribuables sont consultés par le même chargeur. Le sélecteur issu de `engine/universal-assets-v2-current` vérifie le rôle, la vue et les droits des composants restaurés. La recherche reprend le score de pertinence historique. La qualification des sources importées vaut pour cette préproduction. |
| Hybrid Creator et Library First | La soumission normale de « Créer » et les changements de monde de Quick Edit passent par `generateOrRestoreAssets`, puis par `generateHybridCreator`. Ce dernier choisit la restauration exacte ou la composition par rôle. Il vérifie le mode, la description et les dimensions avant de publier le résultat dans le cache. Une ressource manquante produit une demande ciblée et un message au joueur. |
| Compositeur et moteur visuel | Les ruines récupèrent leurs composants latéraux et de dessus. Le donjon, la ville futuriste et la forêt enneigée réutilisent leurs décors de profil. Le sol, la plateforme, la distribution, les cristaux, les pins et la porte peuvent être choisis séparément. Le compositeur contextuel place les pins sur un plan de parallaxe. La porte en pierre et le sas spatial peuvent habiller la sortie fonctionnelle d’Action Quest. En arène, Phaser affiche la tuile du sol des ruines et ses véritables couvertures. |
| Acteurs et animation | L’interprétation du sujet et du rôle vient en partie de `sourceActorLibrary`. Le moteur contrôle la grille et les séquences natives des deux atlas rétablis, le mage et le voleur squelettes de profil. Les animations, héros, robots adaptés au décor et boss Advanced existants continuent d’utiliser leurs clips et leur direction d’origine. |
| Quick Edit | Changement de héros ou d’ennemis en jeu, position et collisions conservées, chargement annulable et reprise après défaite. Une modification de collectible dans un monde composé conserve le terrain, la distribution, le décor et la sortie explicitement choisis. |
| Gameplay et progression | Même runtime Phaser pour Runner, Action Quest et Shooter Arena. Sont conservés les vagues, objectifs, transitions de niveau, tir, mêlée, dégâts, récompenses et phases de boss. Les scripts de validation accélèrent certaines transitions et éliminations pour atteindre les situations testées. |
| Audio | Musique contextuelle, mixage, sourdine, victoire et banque d’effets Advanced conservés. Si un effet local est absent ou si sa banque ne se décode pas, le synthétiseur PCM de la branche contextuelle peut en prendre le relais sur Advanced. Les préférences du joueur et la pause restent applicables. |
| Coûts et invité | La préproduction reconnaît son propre nom de branche au build et côté API. Les fonctions de génération, d’animation et de stockage distant sont bloquées avant leurs fournisseurs. Le parcours invité garde le cache local. Le lien de qualification ouvre le créateur sur Advanced. L’ouverture ordinaire de `/create` garde Standard comme sélection initiale. |

Les six chemins historiques sont présents sur la branche unifiée. `librarySearch` et `sourceActorLibrary` reprennent les parties de recherche et d’identification nécessaires. `libraryFirstResolver`, `hybridCreator`, `nativeAnimationLibrary` et `unifiedSourceLibrary` adaptent leurs responsabilités aux formats d’assets et de scène d’Advanced. Les branches amont conservent leurs implémentations complètes. [Matrice des contenus Git aux chemins comparés](composants.md) · [Provenance des images importées](../../public/assets/advanced/restored/sources.json)

## Qualification des démonstrations préparées

- **Marché sahélien.** Le test ouvre un lien invité préparé. Il conserve la même scène, 520 points, deux cœurs et deux ennemis pendant les remplacements du robot et du chevalier. Il vérifie la position, la vitesse, les collisions, le tir, la mêlée et le rechargement. [Test](../../scripts/test-sahel-quick-edit.py)
- **Sept rencontres de boss.** Les rencontres préparées ont affiché leurs atlas, leurs poses de marche, de préparation et d’attaque. Les tests contrôlent la victoire et, en arène, les projectiles. Le scénario Cinderwing vérifie également le passage des niveaux précédents et le tir sur le boss. [Sept rencontres](../../scripts/test-boss-cast.py) · [Campagne volcanique](../../scripts/test-cinderwing-encounter.py)
- **Combat, édition et Standard.** Les contrôles tactiles ont exercé les armes temporaires, l’énergie, le bouclier et les dégâts dans les deux modes de combat. Le contrôle Quick Edit couvre une demande composée en français, le rechargement, une demande partiellement inconnue, l’annulation du chargement et une nouvelle tentative. Standard a démarré un Runner invité depuis son bouton Quick Start. [Butin](../../scripts/test-combat-drops.py) · [Édition](../../scripts/test-quick-edit-loading.py)

## Qualification de nouvelles descriptions depuis Créer

Les essais ci-dessous utilisent le créateur normal, Chromium tactile émulé en 390 × 844 et un profil invité initialement vierge. Ils saisissent le texte et appuient sur Générer. Aucun lien de partie préparée, bouton Quick Start ou compte PlayMint n’intervient. Les captures montrent les scènes issues de ces saisies.

| Mode et prompt | Résultat observé |
|---|---|
| Action Quest — A knight explores verdant ruins with icy platforms, pine trees, a stone gate and skeletal mages at night | Chevalier, mages squelettes, sol de ruines, plateformes de glace, pins affichés en parallaxe. Après élimination des ennemis, la sortie utilise la porte demandée. 11 composants lus en bibliothèque. |
| Même prompt avec « lava platforms » | Un composant lu en bibliothèque, dix repris du cache. La plateforme devient volcanique. |
| Répétition exacte de la première saisie | Les onze composants sont restaurés depuis la partie en cache. |
| Runner — Un astronaute traverse une ville futuriste avec des ninjas et des cristaux | Décor de ville futuriste, astronaute, ninjas dans le rôle des obstacles et gemmes. |
| Shooter Arena — Ruines antiques avec des robots et des cristaux | Vue de dessus, robots, gemmes et véritables ressources de sol et de couverture des ruines utilisées par Phaser. |
| Action Quest — A knight in a dungeon with skeletal rogues and crystals | Donjon, chevalier, voleurs squelettes et gemmes. |
| Runner — Frozen forest with robots at night | Forêt enneigée, sol de glace, robots de profil, éclairage de nuit. |
| Action Quest — A knight in a dungeon with invisible flying pianos | Le générateur signale l’art manquant, préserve la description et reste dans le créateur. |

![Captures du véritable créateur invité dans les trois modes](creation-verifiee.webp)

Les suites `npm run test:gameplay` et `npm run test:unified` vérifient également les contrats de mouvement, les marqueurs de niveau, les paramètres de campagne, les droits et empreintes des fichiers, le plafond du cache décodé, les demandes incompatibles et le son local. [Essai depuis le formulaire](../../scripts/test-unified-creation.py) · [Contrats du moteur](../../scripts/test-unified-engine.mjs)

## Coût, performances et limites

- **0 USD de génération IA.** Les sept créations jouables de la série ont enregistré zéro appel de génération. Le lot comporte six descriptions distinctes et une répétition. Il ne permet pas de projeter le coût moyen d’un service avec IA active.
- **35 lectures en cache sur 72 affectations de composants, soit 48,6 %.** Trois autres affectations partagent un chargement en cours. Les trente-quatre restantes lisent la bibliothèque. Le changement de seule plateforme atteint 10/11 et la répétition exacte 11/11. L’objectif de 75 à 90 % sur le trafic réel reste à mesurer.
- Les 23 fichiers graphiques repris pèsent au total 454 080 octets. Le navigateur charge les composants de la partie demandée. Vite mesure 514,61 ko gzip pour le JavaScript principal, contre 511,93 ko sur la dernière Advanced. Le temps de résolution mesuré pour les sept essais locaux varie de 49 à 393 ms. Le démarrage complet et la cadence sur téléphone physique restent à mesurer.
- Les quatre environnements repris ont une couverture différente. Seules les ruines ont été retenues également en vue de dessus. Les autres arènes historiques examinées fournissaient une texture qui caractérisait insuffisamment leur univers. Les murs, pouvoirs et mouvements inédits qui nécessitent du code ou des dessins supplémentaires restent signalés.
- Les archives de recherche intégrale, les index externes absents de ces arbres Git, les références sans droits de redistribution établis et les candidats réservés à la revue restent hors de la bibliothèque distribuée. Les familles Premium historiques et la génération IA payante ne sont pas activées. Le fournisseur d’audio externe et l’admission de jeux liée à un backend payant de la branche de production nécessiteraient leur propre qualification avant activation.
- Le test de création a bloqué le réseau externe. La validation porte sur le moteur, le cache local et le parcours invité. La connexion, la publication communautaire, la synchronisation entre appareils, un navigateur iOS natif et la charge multi-utilisateur restent hors du périmètre validé.
