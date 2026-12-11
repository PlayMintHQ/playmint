# Essai du créateur PlayMint en préproduction

Le parcours invité `/create` propose Pixel Art · Advanced, Illustrated et Cinematic pour Runner, Action Quest et Shooter Arena. Le joueur peut choisir un mode, laisser Auto le choisir et laisser la description vide. Une demande visuelle libre conserve sa formulation, son mode et sa direction artistique depuis l’accueil ou Quick Edit. La sélection des ressources compatibles précède les appels payants. La préproduction autorise Gemini comme seul fournisseur pour les nouveaux appels.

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
