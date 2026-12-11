# Reprise PlayMint du 10 décembre 2026

**Branche de travail** `codex/bogdan-optimisations` dans [PlayMintHQ/playmint](https://github.com/PlayMintHQ/playmint). Le premier lot et ses preuves sont à `294a5e06d2b3f90fa0b63fbbdcd7acf5ae1113d4`. Pour retrouver la livraison suivante en local, utiliser `git log -1 -- docs/bogdan-optimisations/apres-reouverture.png`.

**Base** [c84b52d](https://github.com/PlayMintHQ/playmint/commit/c84b52d6653917be623f7cdeb2c7b0f2babe115b), « enforcing message on guest rate limit », DrPepper05, 23 novembre à 15 h 33 UTC. Après fetch, `main` et `archive/bogdan-stable` désignent ce SHA. `develop/bogdan-baseline-ux` a 25 commits de plus. L’historique récupéré et les 19 PR actualisées depuis le 23 novembre ne confirment aucune autre livraison de Bogdan. La dernière production listée avant intervention venait de `release/guarded-beta-candidate` à `7a181b9`.

## Le Gué des brumes et le choix automatique 16 bits

Ce lot part de `b37588b` sur la même branche. Ouvrir `/#quest=gue` pour traverser le pont, récolter les gemmes et rejoindre le fanion. `/#quest=braises` ouvre la rencontre du dragon. Ces deux liens utilisent les quatre mêmes plateformes, les mêmes déplacements et le même point de sortie. Changer de décor avec les boutons en jeu conserve l’objectif et les objets restants de la partie commencée.

Dans le créateur invité, sélectionner **Action Quest** et laisser **Auto**. « Un pont suspendu dans la brume » propose le Gué. « Un dragon de feu garde la forêt » propose la Porte. Le nom proposé apparaît dans le sélecteur avant de lancer la partie. Le rapprochement se fait localement avec des expressions françaises et anglaises. Une scène lunaire seule peut utiliser la forêt nocturne sans ajouter de dragon. Un choix manuel est prioritaire. Les descriptions non reconnues suivent le parcours d’assets habituel.

[Planche source du Gué](etudes-16bits/gue-des-brumes.png) · [Comparaison des deux décors à caméra fixe](gue-et-braises.webp) · [Traversée au clavier en vidéo](gue-des-brumes.mp4). Les captures viennent du build local en 1024 × 640. La vidéo enregistre l’image du canvas. Le test vérifie les gemmes et le score, l’arrivée au fanion, les commandes tactiles en émulation 390 × 844, la réouverture et le choix depuis le créateur. Rejouer avec `VITE_PM_CACHE_ONLY=1 npm run build`, `npm run preview -- --host 127.0.0.1 --port 4195 --strictPort` puis `python3 scripts/test-mist-ford.py`. `python3 scripts/build-mist-ford.py` reproduit les PNG depuis le ZIP vérifié. Retrouver la révision livrée avec `git log -1 -- docs/bogdan-optimisations/gue-des-brumes.mp4`.

## La porte des braises jouable

Le point de départ de ce lot est la planche du commit `4d627ef`. Le jeu se lance à `/#quest=braises` ou depuis le créateur invité en choisissant **Action Quest → Porte des braises**. Le parcours de comparaison conserve ses quatre plateformes. Le dragon garde une porte au sol après la dernière plateforme. Il lève la tête pendant 680 ms, oriente son souffle vers le joueur puis laisse une ouverture pour riposter. Flèches ou A/D pour marcher, Espace pour sauter et E pour frapper. Les boutons tactiles offrent les mêmes actions. Une lame de givre ramassée sur la route double les dégâts.

[Planche de départ](etudes-16bits/porte-des-braises.png) · [Capture du saut dans Phaser](porte-des-braises.webp) · [Vidéo du combat jusqu’à la porte](porte-des-braises.mp4). Les deux captures en jeu proviennent du canvas local en 1024 × 640. La vidéo capture uniquement l’image.

Les sprites du samouraï, des lézards et du dragon viennent du ZIP documenté dans les études. `python3 scripts/build-ember-quest.py` reproduit le décor, les feuilles d’animation et les masques de feu depuis ces sources. Sur chacune des quatre poses enflammées, les pixels du feu déterminent si le corps du héros est touché, y compris vers la droite. Un souffle peut coûter un seul cœur. Le paramètre de rencontre accompagne le lien de partie. Changer de décor en cours de jeu conserve le dragon et ses points de vie lorsqu’on a démarré cette rencontre.

Pour rejouer la vérification, compiler avec `VITE_PM_CACHE_ONLY=1 npm run build`, lancer `npm run preview -- --host 127.0.0.1 --port 4194 --strictPort`, puis `python3 scripts/test-ember-quest.py`. Le test utilise Chromium, bloque le réseau externe et contrôle le combat au clavier du départ à la victoire. En émulation tactile 390 × 844, il vérifie les commandes, place le joueur dans la porte verrouillée pour tester le souffle opposé puis recharge le lien. Le créateur et la désactivation explicite du boss disposent de contrôles séparés. Le commit de ce lot se retrouve avec `git log -1 -- docs/bogdan-optimisations/porte-des-braises.mp4`.

## Études graphiques 16 bits

Depuis `58b93f8`, trois assemblages explorent les sprites natifs du catalogue expérimental `native-mist-forest-v1` en 256 × 224 pixels. Le Gué des brumes et la Porte des braises ont depuis été intégrés au moteur Action Quest. [Huit pièces sources](etudes-16bits/huit-extraits.png) · [Trois assemblages](etudes-16bits/trois-assemblages.png) · [Attaque animée](etudes-16bits/attaque-du-dragon.webp)

Les couches forestières et les monstres viennent de *Sideview Fantasy Patreon Collection* d’Ansimuz. Les graphismes en vue de dessus viennent de *Tiny RPG Forest* du même auteur. Le samouraï est attribué à DezrasDragons et Jason-Em. Le coffre est un dessin de PlayMint. Ces ressources proviennent du catalogue natif de la branche graphique, distinct de la collection de 1,4 million de petits sprites. La prévisualisation d’archive a fourni 54 PNG dont les empreintes correspondent au manifeste. Les 17 retenus pour ces assemblages sont inclus avec leurs empreintes, leurs découpages et les crédits. [Sources retenues](etudes-16bits/sources.zip) · [Registre du dépôt](https://github.com/PlayMintHQ/playmint/blob/859b42a34d4cccf740a597bc82fc943f797747c8/scripts/import_native_pixel_sources.py)

| Étude | Pièces du catalogue | Travail de composition |
| --- | --- | --- |
| [Le gué des brumes](etudes-16bits/gue-des-brumes.png) | Forêt à brume, terrain moussu, samouraï, lézard, serpent et gemmes | Pont suspendu, rives, reflets, placement des acteurs. |
| [La porte des braises](etudes-16bits/porte-des-braises.png) | Route forestière, coffre, samouraï et dragon | Palette nocturne de la forêt, lune, porte de pierre et torches. Le souffle est présent dans les poses originales du dragon. |
| [Le sanctuaire d’ambre](etudes-16bits/sanctuaire-ambre.png) | Sol ocre, stèle, arbres, rochers, souche et deux acteurs directionnels | Clairière, sentier, ruisseau et ordre d’affichage des sprites. |

`python3 scripts/build-snes-studies.py` reproduit les images hors ligne avec Pillow et les polices DejaVu Sans. Le script vérifie les empreintes du ZIP avant composition. Les PNG individuels conservent chaque pixel de la scène en blocs de 3 × 3. La séquence animée montre neuf images composées à partir des poses d’attaque. Aucun appel IA. Pour retrouver le commit de livraison, utiliser `git log -1 -- scripts/build-snes-studies.py`.

## Diorama boréal jouable

Ce lot repart de `03f362c`. Retrouver son commit avec `git log -1 -- docs/bogdan-optimisations/diorama-boreal.mp4`. La prévisualisation de branche ouvre directement le nouveau décor à `/#quest=boreal`. Depuis l’accueil, sélectionner **Action Quest**, choisir **Diorama boréal** dans **Décor d’Action Quest**, puis lancer **Generate**. Le choix manuel utilise les images embarquées et le prompt continue de définir le gameplay. Auto conserve le parcours habituel.

Le diorama combine une aurore, des crêtes et un poste de guet composés pour ce lot avec les sapins et rochers du pack d’hiver. Le chevalier a six poses de course, trois de repos, trois de saut et quatre d’attaque. Les gardes patrouillent. Le cristal ambré donne la boule de feu, le cœur soigne et l’épée donne la lame de givre. La même scène conserve sa géométrie quand on passe d’un décor à l’autre. [Comparaison à l’identique](comparaison-diorama.webp) · [Capture sur ordinateur](diorama-boreal.webp) · [Émulation tactile](diorama-boreal-mobile.webp) · [Séquence de jeu](diorama-boreal.mp4)

Pour reproduire les images, lancer `python3 scripts/build-boreal-quest.py` avec Pillow et le commit d’archive `859b42a` disponible dans Git. Le script contrôle les empreintes des planches. Kitbitz fournit le décor hivernal indiqué CC0 dans le manifeste. Les poses proviennent des deux planches latérales du catalogue illustré. Les sept fichiers sont servis avec le jeu. [Manifeste du décor](https://github.com/PlayMintHQ/playmint/blob/859b42a34d4cccf740a597bc82fc943f797747c8/public/assets/expanded-worlds/illustrated-winter.json) · [Archives des acteurs et objets](https://github.com/PlayMintHQ/playmint/tree/859b42a34d4cccf740a597bc82fc943f797747c8/public/assets/catalog-offline/illustrated)

Sur le build cache seul, `python3 scripts/test-quest-looks.py --origin http://127.0.0.1:4192 --captures /tmp/quest --clip /tmp/quest.webm` contrôle les trois décors au même instant de simulation, les textures et les collisions, l’animation d’épée, le saut, le rechargement et le créateur invité. La vidéo capture le canvas pendant le changement et les commandes. Écrans testés sous Chromium à 1024 × 640 et en émulation tactile à 390 × 844. Coût IA de ce lot : 0 $.

## Audio en jeu

Le lot repart de `3517c89`. La commande `git log -1 -- scripts/test-game-audio-browser.py` retrouve le commit livré. Les trois modes partagent 11 musiques locales, 14 bruitages Kenney et la fanfare de victoire de Beatscribe. Le moteur lit la consigne musicale du prompt puis le décor, les métadonnées et le thème disponibles. Une demande de calme ou d’intensité module la lecture. Les réglages de volume et de sourdine sont propres à l’appareil.

Dans la comparaison Action Quest, ouvrir `/#quest=village`, sauter, puis choisir la forêt et attaquer avec E. Le premier geste active l’audio. Le passage de *Peaceful Theme* à *Peaceful Days* et les bruitages s’entendent dans cet extrait de sept secondes capturé sur la sortie audio effective de Chromium. [Écouter le jeu](comparaison-audio.mp3) · [Sources](credits-audio.md)

Après un build cache seul et le lancement de Vite Preview, exécuter `node scripts/test-game-audio.mjs`, puis `python3 scripts/test-game-audio-browser.py --origin http://127.0.0.1:4188`. Ce test vérifie les échantillons audio des trois modes, le changement de décor, les commandes, les réglages, la pause, la reprise, la fin de partie et le tir tactile en émulation. Aucun fournisseur IA n’intervient.

## Bibliothèque et proposition de sélecteur

Le manifeste expérimental de Pixel Art Atlas référence 1 409 404 sprites 16 × 16, 6 194 sujets et 128 blocs. Ces entrées sont des candidats à examiner par sujet, licence, rôle et vue. L’audio du jeu provient des fichiers embarqués. Un autre manifeste de l’ancienne preview inventorie 772 entrées audio. [Manifeste graphique de la preview protégée](https://playmint-h7gsj9or8-floriandjondo-7216s-projects.vercel.app/assets/full-pixel-atlas/manifest.json) · [Manifeste audio](https://playmint-h7gsj9or8-floriandjondo-7216s-projects.vercel.app/assets/audio-library/manifest.json)

**Proposition de produit à examiner.** Auto choisirait parmi les styles compatibles avec l’univers et le mode. Pixel art et Encre & papier ont un exemple jouable sur Action Quest. Illustration peinte dispose d’un décor d’hiver archivé et Cinéma d’ambiance d’une ville futuriste archivée. Ces deux derniers nécessitent une validation du décor, des acteurs et de leurs animations ensemble. Le sélecteur de familles reste une proposition. Le créateur d’Action Quest propose désormais trois décors concrets, dont le Diorama boréal. [Archives des décors](https://github.com/PlayMintHQ/playmint/tree/859b42a34d4cccf740a597bc82fc943f797747c8/public/assets/expanded-worlds)

## Shooter Arena — Relais orbital

Ce lot part de `3607d53`. Le rendu et le combat sont à `b1972b1`. Retrouver la révision de vérification avec `git log -1 -- scripts/test-arena-cast.py`. Dans Relais orbital, une vague réunit le pilote, un drone rapide, un blindé plus lent et la Sentinelle. Dans une partie à plusieurs vagues, la Sentinelle prend une place dans la dernière vague si le jeu autorise les boss et si une position accessible offre assez de recul. Son cercle orange annonce l’impulsion une seconde à l’avance. Sortir du cercle ou se mettre derrière une couverture évite ses dégâts. Le tir du joueur conserve son bouton et son assistance à la visée.

Les animations de marche et de tir du pilote, les propulseurs du drone et les chenilles du blindé viennent du lot PlayMint `41eef3b`. Les couleurs des armures ont été adaptées pour distinguer les trois silhouettes. La Sentinelle joue les poses de préparation, d’attaque et de récupération de la planche `arena-lava.webp` de `3a8ddb3`. Le sol de la scène spatiale réutilise la plateforme orbitale du projet. Les quatre planches et le sol représentent 86 380 octets de fichiers locaux. Les jeux qui possèdent leur propre pilote ou ennemi le conservent. Pour reconstruire les fichiers, utiliser `python3 scripts/build-arena-cast.py` (Pillow).

[Avant / après dans la même scène](arene-comparaison.webp) · [Combat enregistré avec les commandes du jeu](arene-combat.webp). La comparaison utilise le même lien, la graine `orbital-17`, les mêmes positions imposées et le même cadrage 1024 × 640. La seconde ligne est un détail à taille native. L’animation montre une partie distincte sur la même carte, depuis les positions attribuées par le jeu.

Vérification locale du bundle cache seul avec `python3 scripts/test-arena-cast.py --origin http://127.0.0.1:4187 --captures /tmp/arena-cast-evidence`. Pour la référence, servir le bundle de `3607d53` et ajouter `--baseline`. Le test couvre le tir volontaire, les dégâts et l’esquive du boss, la victoire, son apparition en deuxième vague, le redémarrage, la restauration IndexedDB complète et partielle, et l’option qui désactive le boss. Le test tactile utilise Chromium en émulation 390 × 844. Aucun appel de génération ni dépense IA.

## Essayer les objets à ramasser

Ce lot prolonge le comparateur livré à `b024086`. Retrouver son commit avec `git log -1 -- docs/bogdan-optimisations/collectibles.webp`. Les sept pictogrammes sont livrés dans une planche PNG transparente. Le script Pillow `scripts/build-pickup-art.py` reprend des silhouettes du projet. Les objets fonctionnent aussi en invité et avec les jeux ouverts par lien. [Captures des trois modes](collectibles.webp)

| Mode | Où regarder | Effet |
| --- | --- | --- |
| Action Quest | Avancer à droite dans le village ou la forêt à l’encre. | Un cœur rend une vie sur trois. La boule de feu donne une attaque à distance pendant 12 s (F). La lame de givre augmente la portée du coup pendant 15 s (E). Les deux armes infligent deux dégâts. |
| Runner | Suivre les pièces en arc. Le premier aimant arrive avant le premier obstacle. | L’aimant attire les pièces proches pendant 8 s. Le bouclier absorbe le prochain obstacle. Les deux effets peuvent coexister. |
| Shooter Arena | Chercher les trois objets autour du point de départ. Chaque vague remplace les objets utilisés. | Le cœur soigne. Le tir triple ouvre un éventail pendant 12 s. Le plasma inflige deux dégâts pendant 10 s. Appuyer sur F ou sur le bouton de tir. Maintenir la commande répète le tir à la cadence de l’arme. |

Le compte à rebours utilise le temps de jeu. Mettre la partie en pause suspend l’effet. Ramasser une autre arme remplace celle en cours. Les cœurs à pleine santé restent disponibles. Les effets et les points de vie recommencent à neuf en rejouant.

Sur le bundle local en mode cache seul, lancer `python3 scripts/test-pickups.py --origin http://127.0.0.1:4175 --captures /tmp/playmint-pickups` (serveur et dépendances ci-dessous). Le test traverse naturellement les premiers bonus d’Action Quest et de Runner. Pour vérifier séparément armes, soins et impacts, il rapproche ensuite des objets ou ennemis existants et laisse les collisions Phaser s’exécuter. Les captures montrent Action Quest en émulation tactile 390 × 844, Runner et Shooter Arena sur ordinateur 1024 × 640. Aucun appel de génération ni dépense IA.

## Comparer le village enneigé et la forêt à l’encre

Sur la prévisualisation de la branche, ouvrir `/#quest=village` ou `/#quest=encre`. Les boutons en haut de l’écran habillent la partie en cours. Les quatre plateformes du parcours de référence, les trois patrouilles, la vitesse de marche de 240, le saut de 600 et la gravité de 1500 sont communs. F5 reprend le rendu sélectionné et redémarre la partie. [Captures au même instant de jeu](action-quest-comparaison.webp)

Le village réutilise le ciel, les montagnes, la neige, le chalet et les sapins du dépôt. La forêt utilise les plans Sunny Land, un papier ivoire et des hachures calculées sur les textures. Les poses du héros et les animations des ennemis gardent leurs dimensions d’origine. Les images sont servies avec le jeu. Aucun appel de génération, aucun identifiant de jeu distant et aucune entrée de cache à préparer.

Depuis `4d780ca`, la révision du comparateur se retrouve avec `git log -1 -- docs/bogdan-optimisations/action-quest-comparaison.webp`. Pour reconstruire les textures, utiliser `python3 scripts/build-quest-looks.py` avec Pillow. Pour vérifier le bundle, lancer `VITE_PM_CACHE_ONLY=1 npm run build`, puis `npm run preview -- --host 127.0.0.1 --port 4175 --strictPort`. Avec Python Playwright et Chromium, `python3 scripts/test-quest-looks.py --origin http://127.0.0.1:4175 --captures /tmp/quest-looks` contrôle les deux liens, les poses, la permutation sans déplacement, les commandes et F5, sur ordinateur et en émulation tactile 390 × 844.

## Reprendre la vérification des sauvegardes

Dans une scène Action Quest locale, un cache de schéma 1 contient la planche `dude.png` du dépôt et le lien partagé porte son découpage. Avant correction, Phaser affichait les neuf poses sur un seul sprite de 288 × 48 pixels. Le sol portait la texture d'erreur et le décor restait vide. Après correction, le héros affiche une pose de 32 × 48, court et saute au clavier. Le sol et les trois couches d'hiver du thème complètent le cache. F5 conserve l'animation et la vitesse demandée de 240. Les deux captures utilisent le même cache initial, le même lien, la même graine et le personnage à l'arrêt au sol sous Chromium 1024 × 640. [Avant](avant-reouverture.png) · [Après](apres-reouverture.png)

Le découpage complémentaire provient du lien ou de la ligne sauvegardée. La restauration vérifie les dimensions de l'image et les indices avant l'audit des poses. Un découpage déjà présent dans le cache reste prioritaire. Le contrôle utilise une copie en mémoire. Si toute l'illustration est inaccessible, le jeu partagé affiche une explication et ouvre son thème intégré. Pour rejouer la comparaison, lancer Vite sur le port 4173, puis `python3 scripts/test-bogdan-browser.py --saved-sheet --captures /tmp/reouverture`. Pour la capture avant, servir le commit `294a5e0` et exécuter le même script avec `--baseline`.

**Partage invité.** Dans Chromium, un invité a généré une Action Quest avec les assets intégrés, puis utilisé « Copy Link » dans le Creator Panel et confirmé le partage. Un second profil vierge a ouvert le lien, retrouvé le titre et le mode, puis sauté au clavier. Le partage d'une ligne publique `/g/…` après connexion reste à vérifier sur staging.

**Snowfall Chronicle.** Le catalogue Blob énumère deux entrées Action Quest sur le thème glace, chacune avec neuf emplacements d'images. La version de schéma 1 porte l'identifiant `a08cafae-7166-45d7-b773-867a2c866dc9`. La version de schéma 2, `ee206e67-9bb5-4271-8192-74d7eb446ce0`, indique la première comme origine. La recherche de ces identifiants ou du titre parmi les jeux publics de PlayMint-Staging renvoie zéro ligne. Le proxy Cloud a refusé la connexion aux PNG de `mj5sigghqbu2wbaw.public.blob.vercel-storage.com` et au domaine d'authentification `fcvohqfyoxdwunqdsthc.supabase.co` (HTTP 403). La comparaison ci-dessus porte sur la scène locale. La vérification visuelle de Snowfall et le parcours connecté de staging restent ouverts. Pour poursuivre, il faut l'accès aux hôtes ou un export des images pour Snowfall, et une session de test autorisée pour la sauvegarde et le partage public.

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
