# Création bloquée au contrôle visuel — 11 décembre 2026

Le prompt utilisateur Castle adventure night a franchi le budget mais une image a été refusée pour son style. Le changement est circonscrit au pipeline de revue et à la reprise : il ne modifie ni le plafond de 10 USD ni les limites par visiteur/run, ni la production.

- Les petits composants statiques (projectiles, récompenses, terrain, obstacles, etc.) sont jugés selon leur lisibilité en jeu et la cohérence artistique, sans exiger la même richesse de texture qu'un décor. Le sujet, la vue, la lisibilité et la cohérence matérielle restent obligatoires. Les personnages, boss et références privées ne bénéficient pas de ce rubric secondaire.
- Les petites textures pixel art sont présentées au modèle de revue en agrandissement nearest-neighbor, sans altérer leur PNG de jeu.
- Un ancien rejet uniquement de style sur un petit composant statique peut être revu une fois à partir du PNG déjà payé et vérifié par empreinte. Seul un nouveau verdict complet positif permet l'admission. Aucun drapeau QA n'est forcé.
- En cas de rejet confirmé, le client peut reprendre le composant seul une fois, deux reprises maximum par création. Le serveur distingue les réservations de chaque tentative. Les images validées restent en cache. Pas de reprise automatique en cas de budget insuffisant, transport, références privées, boss ou mode cache-only. Les coûts des tentatives refusées qui précèdent une reprise sont conservés dans le total de la session lorsque le jeu aboutit.
- Les rejets structurels, la fidélité essentielle au sujet, la perspective et les animations restent contrôlés. Aucun remplacement silencieux par un actif générique. Il faudra qualifier le comportement réel avec les mêmes prompts ; les tests simulés ne prouvent pas qu'un nouveau jeu Gemini démarre.

Test dédié : node scripts/test-art-review-recovery.mjs. Aucun appel fournisseur dans les tests simulés.
