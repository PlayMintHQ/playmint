# Génération graphique de la bêta unifiée

## Ce que fait le créateur

Dans Advanced, une partie identique peut repartir d’IndexedDB. Pour une nouvelle création, PlayMint charge les composants internes et CC0 compatibles avec le rôle, la vue et la résolution du mode. Une arène vue du dessus accepte un sol répétable de 128 pixels. Un personnage d’Action Quest doit disposer d’une planche animée. Une ressource endommagée, une incompatibilité ou une précision visuelle inconnue transmet le besoin au planificateur.

Le planificateur reçoit la description originale, le mode, les composants déjà disponibles et les demandes restant à couvrir. Il peut retrouver une ressource sous un autre nom dans le catalogue et rechercher les créations précédentes par sujet, univers et style. Le serveur vérifie ses sélections, demande une direction artistique commune et conserve les parties compatibles du jeu. La sélection du mode et les contrôles de gameplay restent gérés par Phaser. Une mécanique que le moteur ne sait pas jouer doit être signalée.

| Fournisseur | Travail confié | Condition de sélection |
|---|---|---|
| Gemma via Workers AI | Interprétation et recherche sémantique. Revue visuelle selon les fournisseurs disponibles. | Modèle et budget autorisés. Le chemin Gemma local existant reste utilisable en développement pour reconnaître des synonymes. |
| Cloudflare FLUX | Décors, terrain, objets et références isolées. | Vue et style compatibles. Prioritaire pour une image simple. |
| Gemini | Planches d’actions, dessins exigeant une mise en page précise, interprétation ou revue de l’image optimisée. | Clé et enveloppe configurées pour l’usage prévu. |
| PixelLab | Cycle de course d’un héros bipède de Runner à partir d’une référence compatible. | Squelette latéral, droits vérifiés et plafond monétaire renseigné pour toute l’opération. |

Chaque nouvel asset passe par un décodage borné, une vérification de résolution, un contrôle des cellules animées, le traitement de la transparence et une optimisation PNG. Un second passage du modèle de vision examine le sujet, le style, la perspective, la lisibilité et les poses. Un refus empêche l’entrée au catalogue. Une image acceptée porte son empreinte SHA-256, ses dimensions, ses clips, ses conditions de réutilisation et les modèles intervenus. Un verrou en base évite que deux créations simultanées paient deux fois le même composant.

Quick Edit utilise les commandes locales pour les demandes connues. Sur un jeu Advanced déjà chargé, une demande graphique hors catalogue peut passer par le même circuit que la création. Dans cette version, charger un nouveau dessin par cette voie redémarre la partie. Les paramètres et textures conservés sont repris dans le jeu édité.

## Coûts et activation

La qualification initiale du 10 décembre utilisait un budget de 0 $. Le pilote du 11 décembre dispose d’une enveloppe cumulée de **1,40 $ chez Google Gemini**, test réel inclus, pour la seule préproduction unifiée. Le serveur exige une autorisation explicite, un plafond global enregistré en base, des plafonds par création et par visiteur sur 24 heures, et les fournisseurs activés. Les contrôles s’appliquent aussi aux appels d’interprétation et de contrôle visuel. Une réponse ambiguë conserve une réservation. Une image rejetée peut donc avoir consommé du budget sans apparaître dans le jeu.

La commande suivante chiffre un scénario avant de solliciter une autorisation. Elle utilise les barèmes du dépôt et fonctionne hors ligne.

```sh
node scripts/quote-advanced-art.mjs shooter "underwater glass observatory"
```

À titre de repère, pour un décor 1K de 1 024 × 576, le barème FLUX du dépôt donne 0,001148 $ estimé et 0,001435 $ réservé. Le plafond conservateur de l’interprétation Gemma est de 0,029512 $. Une revue Gemini peut réserver jusqu’à 0,410010 $ selon le profil de prix du dépôt. Le coût final dépend des modèles sélectionnés, de leur consommation et du nombre de composants réutilisés. Ces chiffres ne constituent pas une facture. La voie PixelLab reste inéligible tant que le coût maximal de l’estimation du squelette et de l’animation n’est pas confirmé.

Le portefeuille et le catalogue sont installés sur **PlayMint-Staging**. La somme autorisée est enregistrée en base et s’applique à l’ensemble des invités et des déploiements qui l’utilisent. Pour un élément 1K, le barème Gemini prévoit environ 0,07 à 0,10 $ selon les jetons. Les réservations maximales pour le plan, le dessin et la revue sont respectivement de 0,410010 $, 0,558695 $ et 0,410010 $. Une réservation incertaine reste comptabilisée.

Le contrôle en lecture seule `GET /api/art?status=1` vérifie la connexion au registre sur la branche unifiée. Il n’appelle aucun modèle. L’état `configured` confirme la configuration et la présence d’un budget positif. Une génération suivie d’une relecture du même visuel est nécessaire pour qualifier le fonctionnement réel.

| Paramètres | Effet |
|---|---|
| `PM_ART_BROKER_ENABLED=1` | Active le raccordement au build et la fonction `/api/art` sur la branche unifiée de préproduction. |
| `PM_ART_STAGING_DB_URL`, `PM_ART_STAGING_SERVICE_KEY` | Désignent une base de préproduction isolée, avec le schéma de [unified_art_beta.sql](../../supabase/manual/unified_art_beta.sql). La clé secrète `sb_secret_…` se configure sur cette branche Vercel uniquement. Le serveur accepte également un ancien jeton de service Preview explicitement rattaché à PlayMint-Staging. |
| `PM_ART_PAID_APPROVED`, `PM_ART_RUN_LIMIT_MICROUSD`, `PM_ART_GUEST_DAY_LIMIT_MICROUSD` | Portes d’autorisation serveur et plafonds en millionièmes de dollar. Après accord du propriétaire, le montant autorisé est inscrit en millionièmes de dollar dans `pm_art_wallet.approved_micro` et le commutateur serveur prend la valeur `1`. Le schéma versionné borne le portefeuille cumulatif à 10 $ ; une base existante nécessite la migration ciblée autorisée. Les plafonds par run et visiteur restent indépendants et ne sont pas augmentés par cette migration. Le coupe-circuit `PLAYMINT_PAID_AI_DISABLED` est prioritaire. |
| `PM_ART_PROVIDERS` | Objet JSON par nom de fournisseur parmi `gemma`, `flux`, `gemini` et `pixellab`. Chaque entrée activée porte `enabled: true`. La création d’images exige `reuseTerms`, une référence aux droits commerciaux et de redistribution vérifiés pour le compte et le modèle. PixelLab exige aussi `maxAnimationMicrousd`. |
| Identifiants fournisseurs | Le serveur utilise `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `GEMINI_API_KEY` et `PIXELLAB_API_KEY` selon les routes autorisées. Le navigateur reçoit uniquement la capacité d’appeler le serveur. |

Le jeu reste accessible aux invités. Les tables, les réservations et le catalogue distant sont accessibles uniquement par le serveur. Le contrôle par visiteur utilise une empreinte de l’adresse réseau. Les personnes derrière une même adresse peuvent partager leur plafond journalier.

## Qualification du 10 décembre 2026

| Exécution | Résultat observé |
|---|---|
| Sans IA, régression | Tests des catalogues, des commandes Quick Edit, des animations, de la progression et de l’audio réussis. Une partie « Forest with spiders » a démarré depuis le créateur mobile avec zéro appel au courtier. |
| IA simulée, nouveau prompt | « A glass observatory beneath a bioluminescent sea » a démarré en invité dans les trois modes. Action Quest et Runner ont utilisé chacun 11 composants, Shooter Arena en a utilisé 8. Les images du test sont synthétiques. |
| IA simulée, édition et réutilisation | « Replace my hero with a clockwork heron » a remplacé le héros en deux requêtes au courtier, plan et résolution du composant. L’identifiant du décor est resté identique. Rejouer le prompt exact a produit zéro appel. Un autre test a retrouvé une image par recherche dans le catalogue à partir d’une formulation différente. |
| IA simulée, qualité et transports | Une image refusée par la vision, une mauvaise perspective dans la sélection de catalogue, une résolution insuffisante et une planche aux poses identiques ont été rejetées. Les requêtes Cloudflare, Gemini et PixelLab ont été exercées avec des réponses de transport locales. |
| Budget et concurrence | Le schéma a été exécuté dans un véritable moteur PostgreSQL temporaire embarqué via PGlite. Plafond global, limites par partie et visiteur, dédoublonnage, règlements, verrou de composant, recherche et interdiction d’accès anonyme ont été vérifiés. |
| IA réelle | Aucune inférence exécutée. Aucun modèle Gemma local n’était installé. Les sources publiques de distribution consultées ont renvoyé HTTP 403 depuis cet environnement. Aucun service d’inférence facturable n’a été appelé. |

Les commandes de qualification sont `npm run test:unified`, `npm run test:generative` et `npm run build`. Le test mobile simulé utilise un build local avec `PM_ART_PREVIEW=1 PM_ART_BROKER_ENABLED=1`, puis `python scripts/test-generative-guest.py --url http://127.0.0.1:4262` sur le serveur de preview local. Les doubles de fournisseurs résident exclusivement dans les scripts de test.

## Premier essai réel du 11 décembre

Après redéploiement, la préproduction a lu le portefeuille isolé et confirmé une configuration autorisée. Le test ciblait le remplacement du seul fond lointain d’une forêt d’Action Quest par des aiguilles d’améthyste sous une lune turquoise. Les modèles Gemini de planification et de dessin ont répondu à la vérification de disponibilité. Lors du premier appel de planification, Google a retourné HTTP 402 et indiqué que les crédits prépayés du projet étaient épuisés. Le dessin et la revue visuelle n’ont donc pas été appelés. La remise en cache d’un véritable visuel reste à vérifier.

La réservation de planification de 0,410010 $ a été soldée à 0 $ sur cet essai. Les refus explicites de prépaiement sont désormais affichés au créateur et libèrent automatiquement la partie inutilisée de la réservation. Quand un dessin a déjà été produit avant le refus de la revue, sa consommation reste comptée. Les tests de transport et de registre couvrent les deux étapes.

Le script ponctuel `scripts/verify-gemini-preview.mjs` utilise le courtier réel, les fournisseurs de la branche et le portefeuille cumulatif. Il ne fait pas partie du build normal. Après rétablissement du crédit Google, lancer le pilote sur un build de préproduction avec `npm run build && node scripts/verify-gemini-preview.mjs --approved-1.40-usd`. Il vérifie la provenance et le contrôle visuel du PNG puis exige que la seconde demande restitue exactement son empreinte sans nouvel appel.

## Limites à mesurer sur la bêta

La prochaine qualification artistique doit observer de véritables sorties sur des prompts inédits, notamment un personnage en mouvement et un décor hors catalogue. La vérification visuelle automatisée dépend du modèle et peut se tromper. Les routes de transport ont été testées en simulation. Les identifiants, les délais, les tarifs des comptes et la qualité des modèles en service restent à vérifier avant d’ouvrir les dépenses.

Le stockage indexe les images PNG dans la base de préproduction avec une limite de taille par image. Le volume à long terme, la latence des fournisseurs, le coût moyen visé de 0,05 € et le taux de réutilisation de 75 à 90 % demandent des mesures sur un trafic représentatif. Le test de répétition exacte vérifie le fonctionnement du cache sur un cas contrôlé.
