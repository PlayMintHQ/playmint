# Reprise du prompt et des références — 11 décembre 2026

Base : `integration/playmint-unified-engine`, commit `dfaed0311cad7e4846dcc2b3af456d7d1373eefd`.
Le travail local non publié de la tâche Codex interrompue n'était pas accessible dans cet environnement.
Cette reprise prolonge la dernière sauvegarde GitHub, sans fusionner l'ancienne PR commerciale #19.

## Livré dans le code

### Prompt textuel

- La préproduction unifiée appelle désormais le directeur sémantique serveur par `POST /api/art`, action `gameplay`. L'ancien fournisseur client renvoyait `isGeminiConfigured() === false` dans cette préproduction et court-circuitait cet appel.
- L'interprétation reste disponible aux invités. Le mode choisi reste prioritaire. La réponse est une liste de données bornées, jamais du code exécutable.
- Nombres français/anglais, consignes combinées, négations, valeurs incompatibles et demandes contradictoires sont contrôlés. Les quantités exactes sont appliquées avant de construire la géométrie.
- Une erreur d'interprétation, de réseau ou de budget arrête la création en conservant le prompt. Aucun échec silencieux n'est présenté comme une compréhension complète.
- Les mécaniques absentes du moteur sont signalées ; cette livraison n'ajoute pas le multijoueur, l'inventaire, le double saut ou de nouveaux genres.
- Les réglages locaux de Quick Edit et Quick Start restent distincts : un changement de difficulté reconnu ne redessine pas les personnages. Le cache et Quick Start n'appellent pas le directeur.
- Les coûts du directeur rejoignent les coûts d'analyse et de dessin dans le rapport de création.

### Références

- Trombone dans ScreenZero, Creator Panel et Quick Edit du HUD. Explication utilisable au clic/toucher, sélection, aperçu, rôle d'image et retrait.
- Limites techniques initiales : une image JPG/PNG/WebP et un document TXT/Markdown/PDF, 1 Mio chacun, 2 Mio au total. Texte UTF-8 : 20 000 caractères. PDF non protégé : cinq pages maximum. Ce ne sont pas des quotas commerciaux.
- Les octets sont vérifiés côté serveur avant l'analyse. Images décodées, redimensionnées en conservant les proportions et débarrassées de leurs métadonnées. PDF réellement parsés pour contrôler les pages ; aucun découpage silencieux.
- Gemini reçoit les images et PDF réels. L'analyse extrait les consignes, les caractéristiques visuelles et les incertitudes. Un passage essentiel illisible ou ambigu bloque la suite et conserve les fichiers dans le formulaire.
- Le modèle graphique reçoit l'image de référence adaptée au rôle choisi, puis la revue compare le résultat à cette image. Une conformité parfaite n'est pas garantie par la simple réussite technique du transport.
- Les références sont chiffrées dans le registre staging, sans index public. Le jeton est lié au compte et au mode et expire après une heure. Les données expirées sont effacées par lots lors d'une activité de références ultérieure ; ce n'est pas une promesse de suppression physique à la seconde exacte.
- Les fichiers, jetons et extraits documentaires complets ne sont pas incorporés aux liens de partage. Le prompt public conserve le texte saisi par le créateur. Les graphismes et paramètres produits constituent le jeu partageable.
- Les éléments graphiques issus d'une référence privée portent un propriétaire uniquement côté serveur ; un autre compte ne peut pas réutiliser leurs identifiants pour contourner les droits du créateur.
- Même fichier, même rôle, même compte, mode et prompt : réemploi de l'analyse terminée. Une référence différente distingue les clés de cache, même avec le même texte.

## Activation et facturation

L'interface affiche **Bientôt disponible** tant que `PM_REFERENCES_ENABLED=1` n'est pas activé dans la préproduction autorisée. Elle ne prétend pas qu'un achat débloque une fonction désactivée.

Lorsqu'elle est activée, le serveur vérifie la session auprès de Supabase Auth et lit exclusivement :

```json
{
  "app_metadata": {
    "playmint_subscription": {
      "plan": "founder",
      "status": "active",
      "current_period_end": "date ISO future issue du système de facturation"
    }
  }
}
```

Les plans acceptés sont `founder`, `creator`, `premium`. `user_metadata`, le nom de plan envoyé par le navigateur et localStorage ne donnent aucun droit.

Ce changement **ne raccorde pas un prestataire de paiement ni ses événements d'abonnement**. La synchronisation de ces droits par une source de facturation fiable doit être qualifiée avant une promesse commerciale. Founder reste une offre mensuelle ; aucune offre « 5 € une fois, usage illimité » n'a été créée. Les quotas mensuels commerciaux restent à décider à partir des coûts mesurés.

Les limites et le budget du registre IA staging restent obligatoires pour chaque appel. Aucun plafond fournisseur ou portefeuille n'est augmenté par ce changement. Une réservation n'est pas une dépense facturée définitive ; les usages inconnus conservent leur enveloppe jusqu'au rapprochement.

## Vérification

Commandes locales, sans identifiants de fournisseur :

```sh
npm run test:prompt
npm run test:references
npm run test:generative
npm run test:unified
PM_ART_PREVIEW=1 PM_ART_BROKER_ENABLED=1 npm run build
```

- Contrat prompt et directeur serveur/client : passage dans les vraies constantes Vite de la branche unifiée, conservation du mode, application d'une interprétation simulée hors des expressions locales, refus réseau/budget/réponse invalide, cache sans appel.
- Références : vingt contrôles, dont authentification, droits, tailles, PDF, chiffrement, expiration, cache, budget, transmission SDK des octets, plan/dessin/revue et séparation entre comptes.
- Confidentialité : jetons et fichiers absents des configurations sauvegardées et partagées ; texte documentaire absent des clés de cache.
- Navigateur Chromium au format mobile 390 × 800 : composants réels ScreenZero et Quick Edit, états bientôt disponible / verrouillé / éligible, sélection au toucher, aperçu, rôle, retrait, refus de quota et incertitude, conservation des fichiers et transmission au lancement. Zéro erreur JavaScript. Les services de compte et d'analyse sont simulés et les appels extérieurs bloqués. Commande reproductible : `node scripts/test-reference-browser.mjs`.
- Suites moteur, génération et cache existantes réussies. Les résultats des modèles dans ces tests sont simulés ; aucune nouvelle génération Gemini réelle n'est attestée ici.

## Reste avant activation publique

1. Raccorder et vérifier les droits d'abonnement issus du paiement, puis fixer les quotas commerciaux.
2. Qualifier quelques fichiers réels et mesurer analyse, génération, revues et reprises dans le budget existant. Ne pas déduire une moyenne d'un seul exemple.
3. Vérifier la lisibilité et la fidélité visuelle sur les sorties réellement produites, ainsi que l'usage sur un téléphone physique.
4. Conserver les conditions d'ouverture de la bêta : génération inédite jouable, parcours invité → sauvegarde → réouverture → partage vérifié sur la version déployée. Le succès de la compilation ne suffit pas à lui seul.

Les recommandations du brief restent centrées sur les retouches ciblées, la clarté des coûts, la cohérence du jeu et Create → Play → Share. Elles ne justifient pas de redessiner chaque exemple ou de relancer toutes les générations après chaque changement.

## Contrôle du déploiement livré

Version applicative contrôlée : `59eab6ee21fe43b3d47cefb1ce55d92b3f7629e7`, sur la prévisualisation `playmint-1dydc434u-floriandjondo-7216s-projects.vercel.app`.

- Déploiement Vercel prêt. Les neuf images de la démonstration ont été préparées et relues depuis le cache, sans génération ni revue IA supplémentaire.
- `GET /api/references` renvoie HTTP 200 et `coming-soon`. `GET /api/art?status=1` renvoie HTTP 200 et `awaiting-budget`, avec relecture exacte du cache disponible.
- Le tableau de suivi est servi en HTTP 200 et affiche le même commit.
- Un navigateur Chromium mobile 390 × 800 a ouvert le déploiement réel. Le trombone affiche bien « Bientôt disponible ». Le bouton Quick Start est visible et utilisable au toucher ; il ouvre la scène samouraï cinématique Action Quest avec les neuf éléments Gemini attendus, sans POST d'analyse ou de génération, sans écriture de compte et sans erreur JavaScript ou HTTP. Le jeu affichait le premier des trois niveaux, cinq ennemis et trois cœurs. Cette relecture ne remplace pas un essai sur téléphone physique ni une victoire complète.
- Un appel réel `POST /api/art`, action `gameplay`, a analysé : « Un samouraï dans une ville moderne. Le joueur dispose de sept vies, avec trois niveaux et sans boss. » La réponse Gemini a correctement identifié les trois contraintes. Leur application par le directeur local donne sept vies, trois niveaux et `bossEnabled: false`, sans contrainte déclarée manquante.
- Ce seul appel réel d'analyse a renvoyé un reçu de **223 microdollars estimés (0,000223 USD)** pour une réservation maximale de 29 287 microdollars. Il ne s'agit pas d'une facture Google rapprochée. Aucun plafond n'a été augmenté.
- Ce contrôle confirme l'interprétation réelle et l'application du plan ; il ne valide pas une nouvelle création artistique complète ni l'analyse réelle de pièces jointes. Ces derniers jalons restent ceux décrits plus haut.

Les détails reproductibles des résultats sont consignés dans `reprise-20261211-verification.json`. Ce complément de preuve concerne le commit applicatif cité ; il ne nécessite pas un nouveau déploiement du code.
