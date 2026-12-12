# PlayMint · coût de génération avant la bêta fermée

Branche de développement `integration/playmint-unified-engine`. Environnement privé `staging`. La production, les prix et les quotas commerciaux sont inchangés. Le compte rendu de livraison donne le commit exact de cette révision et son URL protégée.

## Ce que coûte une création

Le rapport historique liste huit tentatives d’interface sur trois scénarios. Le rapprochement de leurs identifiants avec le registre staging retrouve 38 opérations, 1,138019 USD d’usage **estimé** et zéro réservation en attente sur cet échantillon. Aucune des huit tentatives n’a produit une nouvelle scène jouable. Le coût moyen est **0,142252 USD par tentative**. Le coût par nouveau jeu finalisé est **indéterminé**, puisque le dénominateur est nul. Le registre ne contient aucun montant rapproché d’une facture. [Données historiques par tentative](https://github.com/PlayMintHQ/playmint/blob/e7b9b16fa8a5892a5dc2f46d272bcbd56db3faa6/docs/integration/echantillon-reel-20261211.json)

| Combinaison avec usage Gemini historique | Tentatives | Coût estimé total, USD | Moyenne par tentative, USD | Dernier composant bloquant de cette série |
|---|---:|---:|---:|---|
| Action Quest · Cinematic | 1 | 0,155413 | 0,155413 | Projectile |
| Runner · Illustrated | 3 | 0,434157 | 0,144719 | Collectible |
| Shooter Arena · Pixel Art | 4 | 0,548449 | 0,137112 | Couverture |

Les six autres combinaisons n’ont aucun coût mesuré dans cet échantillon. Les huit arrêts sont intervenus environ 7 à 60 secondes après le démarrage. La durée jusqu’au premier écran jouable reste inconnue sur cette série. Sur 15 réponses d’assets réussies, 6 provenaient du cache, soit 40 %. Ce dénominateur exclut les assets refusés et ceux que l’arrêt a empêché de demander.

**Après correction**, aucun appel payant n’a été lancé. Les lectures vérifiées de jeux déjà complets ont un coût IA additionnel de zéro. Le taux de réussite et le coût par tentative ou par nouveau jeu avec Gemini réel sur cette version attendent un essai autorisé. Une série de relectures gratuites ne démontre ni l’objectif de 0,01 €, ni le nombre de nouveaux jeux finançables avec 10 €.

## Correctifs et fonctionnement

| Sujet | Avant | Comportement livré et contrôlé |
|---|---|---|
| Reprise | Les assets approuvés et certains brouillons étaient déjà conservés. Une nouvelle tentative pouvait relancer un composant déjà rejeté plusieurs fois. | La reprise conserve les empreintes des éléments validés. Pour un composant ordinaire et une même direction, deux dessins rejetés épuisent la correction automatique, y compris si l’utilisateur relance avec un nouvel identifiant. Le test a retrouvé le même sol et bloqué le troisième dessin avant toute réservation. |
| Coût du texte | Des requêtes simultanées pouvaient demander le même plan. Le parcours sans texte utilisateur pouvait appeler l’interpréteur sur une description synthétique. | Un verrou par clé partage le résultat de planification ou d’interprétation. Deux créations concurrentes identiques ont déclenché un seul plan en simulation. Un prompt vide évite l’interprétation du texte synthétique. Une demande explicite garde le parcours sémantique Gemini. |
| Recherche compatible | La présélection pouvait être encombrée par les entrées d’autres utilisateurs ou d’autres styles. | Le filtrage par périmètre, mode, famille graphique, caméra et absence de référence privée précède le classement. Les contrôles d’identité de fichier, de provenance Gemini et de revue restent actifs. Un jeu compatible déjà qualifié peut démarrer sans fournisseur sur le parcours sans prompt. |
| Issue après refus | Les reprises d’une création invalide pouvaient répéter des frais. | La création garde son prompt et ses images approuvées. Lorsqu’une démonstration compatible est disponible, un lien distinct permet de la jouer. Le boss conserve ses contrôles de pose et de qualité. Si son dessin simplifié est inutilisable ou si Gemini a répondu sans image, ce résultat est mémorisé. Le test ouvre un deuxième identifiant de création et vérifie qu’il ne réserve rien pour ce dessin déjà refusé. Une démonstration ouverte ne compte pas comme un nouveau jeu obtenu pour le prompt. |
| Quota | Il manquait un rapprochement entre l’admission d’un appel et l’ouverture effective du jeu. | Le serveur réserve une place avant l’appel. Il requiert les rôles approuvés et l’accusé de première image jouable pour décompter une création avec génération. Les nouvelles tentatives techniques gardent le quota, et un accusé répété est idempotent. Une relecture exacte gratuite ne débite rien. |
| Concurrence et abus | Les réservations monétaires ne suffisaient pas à protéger le dernier crédit mensuel contre deux onglets. | Le verrou transactionnel sérialise l’admission par identité. Limites techniques de deux créations actives admises, 18 démarrages en 10 minutes et 64 réservations fournisseur par création. Une référence dispose de limites séparées. La dernière unité disponible, les reprises et les appels intercomptes ont été testés. |

## Vérifications comparatives sans frais

Les neuf associations ont été exercées par les commandes normales du Creator dans Chromium avec un fournisseur simulé. Chaque case ci-dessous donne le nombre d’opérations simulées **avec prompt / sans prompt**. Les trois colonnes sont des essais distincts. Les 18 scènes attendues ont démarré. Avant correction, l’absence de prompt coûtait autant d’opérations que le cas avec prompt.

| Mode | Pixel Art | Illustrated | Cinematic |
|---|---:|---:|---:|
| Action Quest | 23 / 22 | 23 / 22 | 23 / 22 |
| Runner | 14 / 13 | 14 / 13 | 14 / 13 |
| Shooter Arena | 17 / 16 | 17 / 16 | 17 / 16 |

Au total, 324 opérations simulées avant et 315 après pour ce protocole en cache initialement vide. Le gain de neuf appels concerne du texte. Il n’autorise pas à appliquer le même pourcentage à la facture des images.

Un autre test a relié l’adaptateur de comptabilisation, le gestionnaire de génération et un vrai moteur PostgreSQL local, avec Gemini simulé. Neuf générations à cache vide ont résolu 69 rôles graphiques. Les neuf reprises identiques ont retrouvé 69/69 rôles en cache sans appel IA, sans second débit. Un échec injecté à 0,055 USD simulé a augmenté d’autant le numérateur par nouveau jeu au taux de test de 1 EUR/USD. Une réservation en attente rendait auparavant le résultat indéterminé. Les seuils de quota des quatre offres ont été vérifiés.

Le build Vercel de la candidate a ouvert quatre jeux composés de graphismes Gemini réels déjà archivés sur mobile émulé, puis trois parties sans prompt sur desktop. Les quatre jeux mobiles couvraient Runner/Pixel, Action Quest/Pixel, Shooter Arena/Pixel et Action Quest/Cinematic. Les trois tests desktop couvraient les trois modes en Pixel Art. Le test bloque toute requête au courtier d’art. Il a vérifié le démarrage du moteur, le saut Runner et Action Quest et le tir Shooter à la demande au clavier ou au bouton tactile, avec aide à la visée disponible et absence de tir au repos. Les sept démarrages ont réussi. L’archive Action Quest/Cinematic utilisée ici comporte neuf assets et ne qualifie pas un boss sur cette carte.

Dans le navigateur mobile émulé, le boss Action Quest simulé a poursuivi le joueur et porté un coup. Le boss Shooter simulé a préparé puis tiré son projectile. Les deux parties ont atteint la victoire au niveau 3. Sur le Runner simulé, une collision physique contrôlée avec le collectible graphique a attribué 25 points et retiré l’objet. La campagne Shooter existante sur les toits a passé les collisions de couverture, six vagues, trois niveaux, le boss nommé et la victoire. Les éliminations intermédiaires ont été accélérées par les fonctions normales de dégâts du moteur.

Les tests du moteur couvrent aussi les vagues et la victoire de Shooter, les transitions, la restauration de campagne, les clips d’animation et la récupération de boss. Les tests de contrat contrôlent les rôles et l’intégrité des collectibles. L’appréciation de leur lisibilité sur un téléphone physique et la qualité des images d’un nouveau prompt restent distinctes de ces résultats.

## Mesure et seuils

Le registre conserve la route IA, les reçus de texte, d’image et de revue, les régénérations, le coût estimé connu, les réservations et le champ pour le montant facturé. Le bilan par création distingue mode, style, offre, référence premium, nombre de rôles servis depuis le cache, état, durée et premier rendu. Le calcul inclut les coûts des tentatives échouées du même groupe et de la même période. Il exclut les relectures gratuites du nombre de nouvelles créations au dénominateur. Un taux EUR par USD explicite est requis. À 0,01 € l’objectif est atteint, au-delà il est dépassé, à partir de 0,02 € le suivi passe en vigilance et à partir de 0,05 € en critique. [Définition et calcul SQL](https://github.com/PlayMintHQ/playmint/blob/e7b9b16fa8a5892a5dc2f46d272bcbd56db3faa6/supabase/manual/staging_generation_economics.sql)

Les 38 opérations historiques portent seulement la route générique Gemini. Une ventilation historique exhaustive texte/image par nouveau champ n’est donc pas disponible. La base de staging contient zéro opération étiquetée analyse de référence et zéro montant rapproché d’une facture. Le surcoût réel d’une référence Founder/Creator/Premium et l’écart de coût par rapport à un jeu sans référence restent **non mesurés**. Le registre permet d’isoler l’analyse et de repérer les créations avec référence. Pour une clôture financière, il faut aussi intégrer les analyses abandonnées avant création, rapprocher la facturation Google et renseigner le change. Les lectures entièrement locales ou intégrées au build sont invisibles au registre serveur. Le taux de cache serveur doit donc être accompagné du périmètre mesuré. Une fermeture du navigateur avant l’accusé de premier rendu peut libérer la réservation après expiration. Les limites de concurrence et de fréquence réduisent ce risque. La résistance au contournement par des identités multiples reste à qualifier.

## Contribution prévisionnelle des abonnements

Hypothèse illustrative pour un abonnement vendu en France au prix TTC indiqué, avec TVA à 20 %, frais de paiement supposés de 1,5 % du TTC + 0,25 € par encaissement et utilisation de tout le quota. Formule par période : prix hors TVA moins frais de paiement moins nombre de jeux inclus multiplié par le coût IA effectif, échecs compris. Pour l’annuel, le quota mensuel est multiplié par douze et le paiement intervient une fois. Le coût des fonctions premium non mesuré, l’hébergement, le support, les remboursements et les autres frais restent à déduire le cas échéant. Les conditions fiscales et le contrat de paiement effectifs peuvent modifier ces valeurs.

| Offre et période | Jeux à pleine utilisation | Contribution à 0,01 €/jeu | À 0,02 €/jeu | À 0,05 €/jeu |
|---|---:|---:|---:|---:|
| Free · mois | 3 | −0,03 € | −0,06 € | −0,15 € |
| Founder · 5 €/mois à vie | 50 | 3,34 € | 2,84 € | 1,34 € |
| Creator · 9 €/mois | 100 | 6,12 € | 5,12 € | 2,12 € |
| Creator · 90 €/an | 1 200 | 61,40 € | 49,40 € | 13,40 € |
| Premium · 19 €/mois | 200 | 13,30 € | 11,30 € | 5,30 € |
| Premium · 190 €/an | 2 400 | 131,23 € | 107,23 € | 35,23 € |

Les colonnes sont des scénarios de sensibilité. Elles ne prédisent aucune marge effectivement atteinte et supposent que le coût unitaire choisi absorbe les échecs. Une génération à cache vide et un jeu déjà distribué doivent rester deux catégories distinctes pour piloter la bêta.

## État de décision

| État | Périmètre et preuve |
|---|---|
| Validé avec preuve | Version privée prête. Les 18 créations simulées et les sept démarrages avec cache réel ont réussi. Les reçus des rejets entrent dans le calcul et les tests de quotas, de concurrence et de reprise ciblée passent. |
| Vérification manquante | Taux de réussite et coût d’une nouvelle création sur la candidate avec Gemini réel, durée jusqu’au premier rendu, facture Google, surcoût premium mesuré, marge constatée. La base de données ingère un montant rapproché quand il existe. La récupération automatique des factures n’est pas livrée. |
| Blocage confirmé sur l’échantillon historique | Les huit tentatives ont échoué avant un jeu jouable. Les contrôles gratuits de cette livraison ne démontrent pas que ces trois rejets ont disparu chez Gemini réel. L’état présent du solde Google n’a pas été vérifié. |
| Amélioration après ouverture | Compter les lectures purement locales sur tous les clients si une mesure globale du cache devient nécessaire. Élargir la répartition des essais réels par mode et style au rythme des dépenses mesurées. |

**Prochain essai payant proposé, en attente de validation.** Reprendre le Runner Illustrated historique et viser une fin de génération jouable avec les quatre graphismes déjà approuvés. Examiner le cache avant toute réservation. Enveloppe indicative de 0,12 à 0,40 USD pour les rôles restants (collectible et sortie), basée sur les ordres de grandeur des reprises enregistrées, avec un maximum proposé de **0,50 USD** sur le lot complet, refus et reprises compris. La possibilité de reprendre cette archive dépend de la présence des rôles au moment du test. Le coût exact dépend du modèle et du nombre de revues nécessaires. Utiliser un plafond temporaire propre à cet essai, arrêter si la borne de l’opération suivante ne tient plus et conserver le travail. Aucune recharge ni dépense autorisée par défaut. Une réussite mesurera une reprise réelle. Un test ultérieur à cache vide nécessitera sa propre estimation et son autorisation avant de conclure sur l’économie des nouveaux prompts.

**Ouverture encore conditionnée aux points suivants** : obtenir une création réelle jouable sur la candidate, puis établir sur des créations nouvelles une première mesure de coût incluant les échecs et décider si elle est compatible avec l’enveloppe de bêta. Les tests gratuits de cache et du moteur sont acquis.
