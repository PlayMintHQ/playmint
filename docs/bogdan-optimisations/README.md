# Reprise PlayMint du 10 décembre 2026

**Branche de travail** `codex/bogdan-optimisations` dans [PlayMintHQ/playmint](https://github.com/PlayMintHQ/playmint). Le lot de code et ses tests sont à `9a1267034dd3278de57b2ac8b23ee0221c41afec`. Le commit de suivi ajoute cette page. Pour retrouver sa révision publiée, exécuter `git rev-parse origin/codex/bogdan-optimisations` après un fetch.

**Base** [c84b52d](https://github.com/PlayMintHQ/playmint/commit/c84b52d6653917be623f7cdeb2c7b0f2babe115b), « enforcing message on guest rate limit », DrPepper05, 23 novembre à 15 h 33 UTC. Après fetch, `main` et `archive/bogdan-stable` désignent ce SHA. `develop/bogdan-baseline-ux` a 25 commits de plus. L’historique récupéré et les 19 PR actualisées depuis le 23 novembre ne confirment aucune autre livraison de Bogdan. La dernière production listée avant intervention venait de `release/guarded-beta-candidate` à `7a181b9`.

## Comparer dans le jeu

| Scène | Base de Bogdan | Lot livré |
| --- | --- | --- |
| Action Quest en forêt | [Avant](avant-forest.png) | [Après](apres-forest.png) |
| Runner en hiver | [Avant](avant-winter.png) | [Après](apres-winter.png) |

Les captures Chromium mesurent 1024 × 640 pixels, DPR 1. Chaque paire utilise la même configuration partagée, la même graine et le même point de capture. En forêt, le décor reste identique. Les plateformes et le sol utilisent les tuiles de la carte Sunny Land incluse. La limace lit les quatre poses de sa planche et patrouille sur le bloc. Auparavant, le faux ennemi jouait des poses du héros et tombait au sol. En hiver, le sapin de 47 × 99 passe de 64 × 64 à 30,4 × 64 en jeu. Sa base et la neige rejoignent la ligne de collision.

| Chargement à froid | Référence | Lot |
| --- | --- | --- |
| Forêt | 82 ressources, 20 776 974 octets | 51 ressources, 1 536 272 octets |
| Hiver | 82 ressources, 20 776 974 octets | 49 ressources, 1 561 754 octets |

Mesure des entrées Resource Timing portant le chemin `/assets/`, hors `/src/`, avec un contexte neuf. Les chiffres comptent les chargements observés par Chromium, doublons compris. Ils excluent le JavaScript et ne mesurent pas la durée totale de démarrage.

## Chaîne de création

Le mode sélectionné entre dans `generateGameConfig` avant la construction du niveau. Le cache exact réutilise les images décodées et leurs métadonnées. Le nouveau prompt garde sa physique, son nom et son tracé. Une demande simple comme « forest runner » utilise les images internes après la recherche exacte locale. Un univers personnalisé garde le parcours normal du moteur avec recherche locale et distante et, si elle est activée, génération des éléments manquants.

La version des sauvegardes reste lisible par identifiant pour les schémas 1 et 2. Les fichiers de terrain corrigés ont de nouvelles URL. Le chargement Phaser ne parcourt plus tous les mondes au démarrage. Aucun changement de consigne de génération ou de résolution IA. La qualité de nouvelles images Gemini ou PixelLab reste à évaluer avec une dépense autorisée. Un refus de facturation/quota observé côté client bloque les tentatives automatiques suivantes des deux fournisseurs.

## Lancer et vérifier

Depuis la branche, utiliser Node 24, `npm ci`, puis `npm run dev -- --host 127.0.0.1 --port 4173 --strictPort`. `npm run build` produit le frontend. Vite seul sert le frontend et les assets internes. Le cache IndexedDB fonctionne dans le navigateur. Les routes de génération, d’animation, de partage social et de Blob sont des fonctions Vercel. Pour les comptes, renseigner uniquement les deux variables publiques de staging `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans un fichier local ignoré. Les clés serveur Gemini, PixelLab et Blob ne doivent pas entrer dans le bundle frontend.

- Avec Chromium et Python Playwright, `python3 scripts/test-bogdan-browser.py` vérifie le parcours invité, les trois modes, les commandes clavier et tactiles, le plein écran, la demande de connexion pour sauvegarder et My Games avec l’auth configurée, IndexedDB et les refus simulés. `--captures /tmp/playmint-apres` exporte les deux scènes. Pour la base, utiliser le même script depuis la branche en ciblant un serveur du commit de référence avec `--baseline --captures /tmp/playmint-avant`.
- Exécuter avec Node les scripts `test-arena.mjs`, `test-arena-art.mjs`, `test-matcher.mjs`, `test-public-share.mjs` et `test-generation-refusal.mjs` dans `scripts/`. Lancer `env -i PATH="$PATH" node scripts/test-api-generate.mjs` sans identifiants fournisseur pour le test de quota invité.
- Le build et les contrôles ci-dessus passent. ESLint relève 41 erreurs et 2 avertissements, contre 43 et 2 sur la base, sans nouveau diagnostic. Mobile testé en émulation tactile Chromium 390 × 844. La sauvegarde avec un compte connecté et le rendu des deux entrées Blob « Snowfall Chronicle » ne sont pas validés. Dépense IA de la mission : 0 $.

**Preview** Le projet Vercel est `playmint`. La branche dispose de variables Preview dédiées pour `PlayMint-Staging` et de `VITE_PM_CACHE_ONLY=1`. Ce réglage coupe les appels IA et les écritures vers Blob. L’auto-déploiement Git est désactivé pour cette branche. Sélectionner la cible Preview et le commit de la branche pour un déploiement explicite. [Déploiements Vercel](https://vercel.com/floriandjondo-7216s-projects/playmint/deployments)
