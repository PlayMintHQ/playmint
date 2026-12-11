# Création Gemini en préproduction

Generate et les modifications visuelles de Quick Edit utilisent Gemini dans les trois modes jouables et les trois styles. Quick Start ouvre une partie dont le cache Gemini correspond à la description, au mode, au style et à l’option de boss. Le serveur traite ce parcours en lecture seule. Si la description est vide, Gemini choisit l’univers et les personnages pour le mode retenu. Le jeu conserve les règles et les commandes de PlayMint.

Le créateur consulte le cache exact. Il vérifie le fournisseur de dessin et de revue, les droits de réutilisation, le mode, le rôle, le style, les contrôles visuels et l’empreinte du PNG. La recherche d’un monde similaire et la sélection dans les catalogues historiques sont désactivées. Un refus de budget conserve le prompt.

## Vérification de la politique Gemini

| Essai | Cas | Résultat et portée |
| --- | ---: | --- |
| Prompts libres, Gemini simulé | 126 | 14 descriptions en français et en anglais, croisées avec les 3 modes et 3 styles. Chaque plan couvre les composants du mode. |
| Exemples proposés, Gemini simulé | 27 | 3 descriptions proposées dans l’interface, croisées avec les mêmes modes et styles. |
| Champ vide, Gemini simulé | 9 | Gemini reçoit la consigne de choisir le contenu artistique. Chaque combinaison conserve sa propre identité de cache. |
| Relecture exacte des plans, sans appel IA | 162 | Les 162 relectures retrouvent le plan. Le double de test échoue si le serveur consulte le catalogue. |
| Premier clic sur Quick Start, cache vide | 6 | Action Quest, description du samouraï ou champ vide, dans chacun des trois styles. Le formulaire conserve les choix et indique que le jeu est absent du cache. Aucun appel de génération ni réservation. |
| Rendu mobile avec Gemini simulé | 18 créations et 18 relectures | Pour chacun des 9 couples mode/style, essai avec champ vide puis avec une description libre. Les 18 relectures utilisent le cache sans appel au fournisseur. Les neuf démarrages sans description permettent aussi de déplacer le personnage ou de faire défiler la piste du Runner. |
| Quick Edit, Gemini simulé | 3 styles | Le remplacement du héros et le réglage de six cœurs se font ensemble. Le décor conserve son identité. |
| Intégrité et échec contrôlé | Validation locale et navigateur | Les contrôles rejettent notamment une image corrompue, un composant supplémentaire et les entrées de provenance mixte. L’écran de création conserve la description en cas de refus de budget. |

Les tests simulés exercent le logiciel avec des images de test. L’appréciation de la qualité artistique d’un jeu complet exige un essai réel.

## Essai réel du samouraï

Le prompt « Samurai in modern city with monsters » est jouable en Action Quest cinématique avec l’option **Final boss → Disabled**. Les trois niveaux utilisent neuf visuels Gemini validés, dont le samouraï, l’ennemi animé, le projectile, le collectible, le terrain et la sortie. Une recomposition locale de la planche du boss a été écartée. La version avec boss conserve son propre cache et attend une attaque validée.

Sur le build de préproduction servi localement en Chromium mobile (390 × 800), un invité avec un stockage vide a lancé Quick Start. Le serveur de test utilisait le même code de lecture du cache et une copie des neuf images et reçus de préproduction. Le test a vérifié le déplacement, le saut, la frappe, le tir et la présence d’un ennemi. Au deuxième lancement, le navigateur a retrouvé les neuf empreintes sans requête au service graphique. La vérification Vercel sur la préproduction a également relu les neuf composants depuis une nouvelle session invitée, sans appel au fournisseur.

Le moteur de campagne utilise le boss du monde Gemini en Action Quest et en Shooter Arena. Le test Chromium mobile atteint le dernier niveau par les transitions du jeu, accélère les combats ordinaires, puis observe le boss en temps réel. En Action Quest, le boss de test rejoint la plateforme du joueur et lui retire un cœur. En Shooter Arena, le boss de test se rapproche, vise et tire. Les deux tests terminent sur la victoire après la défaite du boss. Le modèle Gemini est simulé dans ces deux tests.

Pour le samouraï, Gemini a refusé la séquence réelle de poursuite et d’attaque du boss. Les neuf autres composants restent en cache. Les nouvelles générations de boss cinématiques et illustrés de profil demandent seize poses pour distinguer marche, préparation, impact et récupération. La capture du niveau 1 est distribuée comme un PNG sur la préproduction.

Au 11 décembre 2026, PlayMint comptabilise 1,541727 USD après réponse. Quatre réservations non rapprochées représentent 1,411944 USD. Le disponible est de 0,046329 USD sur les 3 USD autorisés, dépenses antérieures incluses. Le registre de préproduction fournit ces montants. La facturation finale relève du relevé de Google.

## Campagne antérieure avec les bibliothèques

Les captures et résultats ci-dessous documentent la version antérieure à la politique Gemini exclusive.

![Les neuf démarrages du créateur sur un écran mobile](trois-styles.webp)

## Vérification du 11 décembre 2026

| Parcours | Résultat | Ce que le test vérifie |
| --- | --- | --- |
| Champ vide, trois modes × trois styles | 9/9 | Ouverture en invité avec un personnage jouable, les ressources du style sélectionné et zéro requête au service IA. |
| Prompt inédit depuis l’accueil, Gemini simulé | 9/9 | « A glass observatory beneath a bioluminescent sea » traverse le formulaire, le planificateur et le rendu Phaser dans chaque mode et chaque style. |
| Même prompt dans le même mode et le même style | 9/9 | Le cache restitue exactement les mêmes composants. Zéro nouvel appel au service IA. |
| Quick Edit avec Gemini simulé | 3/3 | Dans Shooter Arena, remplacement du héros par un héron mécanique et passage à six cœurs, une fois par style. Le décor conserve son identité. |
| Quick Edit avec Gemini réel | 1 demande distincte aboutie | En Action Quest Illustré, remplacement ciblé du cristal par une lanterne ronde en ambre avec une poignée en bronze. Le serveur a demandé un seul composant. |

Les quatre premiers contrôles utilisent Chromium mobile (390 × 800) avec le build de préproduction servi localement. Le contrôle réel a utilisé le service de génération du projet Vercel de préproduction et son registre Supabase. L’essai réel porte sur un objet dans un jeu existant. La qualité de neuf mondes complets inédits reste à évaluer avec le fournisseur réel.

## Essais réels et corrections

| Étape | Résultat | Coût estimé par PlayMint |
| --- | --- | ---: |
| Premier dessin | Gemini a planifié la modification, dessiné la lanterne et refusé l’image à la revue visuelle. | 0,084629 $ |
| Dessin après agrandissement de la texture finale à 128 × 128 | Rejet au contrôle de couverture ou de détourage. Aucun objet ajouté au catalogue. | 0,087345 $ |
| Requête au format « 0.5K » | Refus HTTP 400 avant génération. La réservation de cette requête a été libérée après vérification de la réponse. | 0,000000 $ |
| Dessin au format « 512 » avec fond de détourage explicite | Image acceptée sur les cinq critères. Relecture du plan et de l’image depuis le cache avec zéro appel. | 0,063358 $ |
| **Total de cette campagne** | **3 images reçues, 1 acceptée et 2 refusées avant correction.** | **0,235332 $** |

![Lanterne en ambre acceptée par la revue visuelle](lanterne-illustree.png)

Le SHA-256 du PNG qualifié est `e36aec659bcdf70d50a762b16f5e6353482dcb06f55cb9660862097cdc83e34b`. La génération utilise Gemini 3.1 Flash Image et la revue utilise Gemini 3.1 Flash Lite. Les essais suivants de la même demande ont repris le premier plan.

Le registre cumulait 0,920393 $ engagés sur les 1,40 $ autorisés à la fin de la campagne, dont une réservation historique non résolue de 0,410010 $. Disponible à cet instant : 0,479607 $. Un petit objet requiert au plus 0,423527 $ de réservation pour son dessin et 0,410010 $ pour sa revue, en deux étapes avec règlement entre elles. Une image 1K requiert 0,558695 $ pour son dessin. Un prompt qui exige un nouveau décor 1K peut donc atteindre le plafond. Les montants consignés proviennent du registre applicatif.
