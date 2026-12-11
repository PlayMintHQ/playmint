# Qualification Gemini — 11 décembre 2026

## Résultat

Le pilote de préproduction a généré un fond inédit pour Action Quest, l'a contrôlé visuellement, puis a relu exactement le même résultat depuis le cache sans nouvel appel au fournisseur.

- Branche : `integration/playmint-unified-engine`.
- Code qualifié : `0035e29326cebbb05e2fa3a831a3b7f3ded675a8`.
- Projet de données : `PlayMint-Staging`.
- Scène source : `Forest with spiders`, mode `platformer`.
- Modification demandée : remplacer uniquement `background_far` par un panorama en pixel art de reliefs d'améthyste violette sous une grande lune turquoise.
- Sortie : PNG de 768 × 432 pixels.
- SHA-256 : `35b4598e6338c47d48f3d5f45724ca9e54ae7783024f063edb1f85c1ade487f2`.
- Contrôles de revue : sujet, style, vue, utilisabilité et image statique acceptés.
- Relecture du même plan et du même rendu : `generated-cache`, zéro nouvel appel, empreinte identique.

Le fichier `public/comparisons/gemini-preview/receipt.json` conserve les résultats du pilote. Le PNG correspondant se trouve dans le même dossier. Le cache de plan est lié au visiteur : ce résultat ne signifie pas que tout nouveau visiteur ou toute nouvelle description sera gratuit.

## Coût du pilote réussi

| Étape | Modèle | Estimation retournée |
| --- | --- | ---: |
| Plan | `gemini-3.1-flash-lite` | 0,000935 USD |
| Image | `gemini-3.1-flash-image` | 0,090792 USD |
| Revue | `gemini-3.1-flash-lite` | 0,000359 USD |
| Total | | **0,092086 USD** |

Ces montants sont les estimations de consommation calculées par PlayMint à partir des réponses du fournisseur. Ce ne sont pas une facture Google en euros, ni un relevé du solde AI Studio.

Un premier essai, avant la correction du contrat de sortie, avait reçu une réponse de plan rejetée avec HTTP 422. Sa mesure détaillée n'a pas été conservée : sa réservation de 0,410010 USD reste donc prudemment comptée dans le registre. Aucun effacement de consommation ni remise à zéro du portefeuille n'a été effectué.

Après le pilote réussi, le portefeuille de préproduction autorise 1,400000 USD et comptabilise 0,502096 USD : 0,092086 USD estimés pour le pilote réussi, plus 0,410010 USD de réservation non résolue pour le premier essai. Aucun rendu n'est encore en cours.

## Corrections livrées avant le pilote réussi

1. La requête d'image transmet maintenant `maxOutputTokens` depuis le même profil qui calcule sa réservation budgétaire : 4 096 tokens actuellement.
2. Les réponses de planification et de revue utilisent des schémas JSON explicites. Les contrôles applicatifs de types, longueurs, compatibilité des assets et couverture de la demande restent actifs.
3. Les longueurs des chaînes sont demandées dans le prompt et contrôlées côté serveur. Les limites de longueur JSON Schema ne sont pas présentées comme une garantie du décodage Google.
4. Une réponse entièrement enregistrée puis rejetée par une validation solde maintenant ses usages connus. Un appel interrompu ou ambigu conserve sa réservation.

## Vérification

- `node scripts/test-gemini-image-budget.mjs` : le véritable SDK sérialise la borne de sortie ; résolution 1K et ratios de décor et de sprite conservés ; requêtes entièrement simulées.
- `node scripts/test-art-structured-output.mjs` : schémas sérialisés, plan/rendu/revue/cache, rejets de types et longueurs, règlement des réponses complètes rejetées, maintien des réservations ambiguës, compatibilité Cloudflare ; HTTP entièrement simulé.
- Pilote réel via l'API du déploiement : un plan, une image et une revue, puis répétition du plan et du rendu sans appel supplémentaire.
- Lecture finale du registre staging : deux entrées de catalogue, aucun verrou de génération actif.

Cette qualification porte sur un fond statique contrôlé. Elle ne constitue pas une validation générale des nouveaux personnages animés, de tous les univers ou de la publication de la bêta.

## Composition jouable après le retour mobile

Le premier lecteur chargeait la forêt standard de la bibliothèque Advanced, puis substituait son seul fond lointain. Le panorama Gemini contenait déjà des arbres, des falaises et des plateformes peintes. Les arbres plats et les plateformes vertes du premier plan masquaient le décor et les couleurs du chevalier et des araignées provenaient de la forêt d’origine.

La démo, la création invitée et Quick Edit utilisent désormais la même composition « Amethyst forest ». Le ciel, les pics et la canopée proviennent du panorama validé. La préparation du décor écarte les fausses plateformes peintes, reprend les strates rocheuses pour les plateformes physiques et ajoute une bande de végétation basse en parallaxe. Le chevalier et les araignées utilisent leurs poses animées existantes avec une lumière de lune commune. Le sas de sortie prend la forme d’une arche de cristal. Le cadrage du panorama donne la priorité à la lune sur écran étroit. [Comparaison des captures Phaser au départ du même niveau](../../public/comparisons/gemini-preview/avant-apres.jpg)

Dans Chromium tactile (390 × 800 et 844 × 390), les contrôles vérifient les textures liées aux corps physiques, le saut, le projectile, la mêlée et la reprise de partie. Le parcours invité accepte le nom français du monde. Depuis une forêt ordinaire, Quick Edit applique une demande combinée de forêt d’améthyste et de plateformes de glace. Les parcours s’exécutent sans requête au courtier. [Test reproductible](../../scripts/test-amethyst-scene.py)

Les 1 305 cas du corpus de cohérence ont retrouvé les décisions attendues. Les suites de gameplay, de bibliothèque et de génération simulée passent. Pour les générations futures, le contrat transmis au dessin et à la revue des fonds latéraux réserve les personnages et les surfaces jouables à leurs propres couches. La validation visuelle en jeu décrite ici concerne la forêt d’améthyste. La correction réemploie le PNG du pilote et a coûté 0 USD en nouveaux appels IA.

## Rencontre dans la forêt d’améthyste

La première version du pilote recolorait un petit atlas d’araignée et faisait patrouiller les ennemis entre les deux bords de leur plateforme. La version corrigée utilise un atlas original avec huit poses de marche, des poses de préparation, de morsure et de lancer. Les araignées peuvent quitter un perchoir pour rejoindre le héros. Le projectile vise la position du héros au moment de la préparation. Les plateformes arrêtent le tir et le réglage de désactivation des attaques reste disponible.

La sortie d’améthyste est une arche de racines et de cristaux dont l’ouverture laisse voir le paysage. La dernière plateforme lui réserve son emplacement. Le créateur et Quick Edit partagent six dessins nommés pour les sorties d’Action Quest Advanced. Un changement de porte en cours de jeu conserve le niveau et sa zone de sortie. Exemple testé en français : « Remplace la porte de sortie par un sas spatial ».

| Vérification | Résultat et portée |
| --- | --- |
| Démonstration préparée | La comparaison utilise le même prompt, la même graine et deux builds du même jeu. Les captures proviennent du rendu Phaser en portrait. |
| Combat isolé dans le niveau | Le test place le héros sous une plateforme et laisse agir l’ennemi et la physique. Deux autres rencontres placent le héros à portée de lancer, d’abord au sol puis sur une plateforme. Le tir en hauteur atteint le héros depuis le flanc. Les assertions portent sur l’atterrissage, les poses, la perte de vie et le réglage des attaques. |
| Créateur et Quick Edit | Le parcours invité change la porte en français et en anglais. Le test vérifie l’identité de la scène et de la zone de victoire après chaque changement. |
| Compositions supplémentaires | Les 36 combinaisons de six décors et six sorties ont associé le bon visuel de sortie et conservé le décor demandé. Vérification du résolveur, sans inspection manuelle de 36 parties. |
| Corpus historique | 1 305 décisions conformes, dont les refus attendus. Cette mesure porte sur l’interprétation du prompt et la composition des assets. |
| Coût de cette correction | 0 USD de nouveaux appels IA. Le test de génération simulée utilise un fournisseur de test. L’arrière-plan provient du pilote Gemini antérieur. |

Les parcours de rendu sont exécutés dans Chromium avec un écran tactile simulé. La forme de la marche et des attaques dépend des poses disponibles pour chaque espèce. Le comportement ne construit pas d’itinéraire complet sur une succession de plateformes.

[Comparaison au même endroit](../../public/comparisons/gemini-preview/rencontre-avant-apres.jpg) · [Capture animée des combats](../../public/comparisons/gemini-preview/combat.webp) · [Test de la rencontre et de la modification de la porte](../../scripts/test-quest-encounter.py)

## Lisibilité des objets à ramasser dans les trois modes Advanced

Dans la forêt d’améthyste, le cœur et la gemme passaient à l’écran de 20,6 à 48 pixels sur leur plus grande dimension visible, avec le même prompt, la même graine et un écran tactile simulé de 390 × 800. Le contour du dessin détermine désormais la taille et la zone de ramassage. Les quatre bonus de plateforme ont des formes distinctes. Les objets de combat restent lisibles à côté des pièces en vue de dessus.

| Parcours vérifié dans Phaser | Mesure sur cet écran |
| --- | --- |
| Action Quest, forêt d’améthyste préparée | Cœur et gemme de 48 px, soin et score attribués au contact |
| Runner, création en invité « Space world aliens » | Pièce de 42 px, score attribué au contact |
| Shooter Arena, même prompt | Pièce de 34 px et arme de 43 px après zoom de la caméra, deux emplacements et deux ramassages distincts |

La suite de combat vérifie également l’énergie, le bouclier, les effets des armes, la réutilisation des objets, la pause et le passage au niveau suivant. Les limites des dessins sont mémorisées par texture. Le changement de taille intervient à l’apparition des objets.

Le test de génération à fournisseur unique simule Gemini pour la planification, l’image et la revue dans chaque mode. Une deuxième demande identique du même invité restaure le plan et le rendu avec zéro appel. Le pilote réel antérieur avait mesuré 0,092086 USD pour un décor. Aucun nouveau fournisseur ni appel payant pour cette modification. Le coût moyen par jeu et le taux de cache en conditions bêta restent à mesurer.

[Comparaison issue du jeu](../../public/comparisons/gemini-preview/collectibles-avant-apres.jpg) · [Test des tailles et du ramassage](../../scripts/test-pickup-size.py)

## Choix de la direction Premium

Deux appels directs à `gemini-3.1-flash-image` ont représenté la même scène complète d’Action Quest, avec le même cadrage demandé. Le texte commun décrit un chevalier, une araignée de cristal, un collectible, une arche de sortie et une lune turquoise. Seule la consigne artistique varie. Chaque appel produit un tableau indépendant de 1 376 × 768. La préproduction affiche ces tableaux après un encodage WebP sans perte. PlayMint n’ajoute aucun décor, acteur, filtre ou texte dans les images.

| Essai réel | Estimation retournée |
| --- | ---: |
| Illustré | 0,091481 USD |
| Cinématique | 0,091484 USD |
| Deux images | 0,182965 USD |

Le registre isolé totalisait ensuite 0,685061 USD comptabilisés sur 1,40 USD, soit 0,714939 USD disponibles, réserve historique incluse. Le job exige une invocation explicite et réserve séparément chaque illustration avant l’appel. Recharger la comparaison sert les fichiers du déploiement. Un test simulé vérifie que la répétition du même travail relit les deux entrées du cache sans solliciter Gemini.

Sur la version illustrée, le chevalier et l’araignée ressortent par leur contour, et le vide entre les plateformes se lit immédiatement. Sur la version cinématique, les matières de l’arche et des cristaux sont plus détaillées. Le sol apparaît continu sous le collectible malgré le trou demandé. Ces deux compositions servent à choisir une direction. Elles ne valident ni la géométrie des collisions, ni les sprites séparés, ni leurs animations.

Les vues jumelée et individuelles et les deux liens pleine résolution ont été testés dans Chromium à 390 × 800, 844 × 390 et 1 366 × 800, avec contrôle des empreintes et zéro requête vers un fournisseur. Le test réel porte sur un seul brief comparatif. Le mode Premium général conserve son statut de préversion. Les crédits et les originaux de facturation en euros relèvent du compte Google.

[Briefs, provenance et empreintes](../../comparisons/gemini-preview/directions/receipt.json) · [Test de répétition simulé](../../scripts/test-premium-pair.mjs)
