# PlayMint · Consolidation de la bêta publique

Branche `integration/public-beta`, vérifiée le 2 décembre 2026. La base est la tête de la PR #17, `d118d9f`, 47 commits devant `main`. Les 18 têtes de PR sont des ancêtres de la branche d’intégration. Les PR #17 et #18 divergent après #16. La fusion de #18 dans la branche d’intégration s’est faite sans conflit de fichiers. Le précédent aperçu `1fe5879` ne sert pas de base.

## Dépendances et contenu intégré

| PR | Dépend de | Apport |
|---|---|---|
| #1 | main | Interface Public Beta, création, parcours invité et réutilisation des jeux |
| #2 | #1 | Classification des échecs de génération, repli et diagnostic |
| #3 | #2 | Réservations budgétaires atomiques, plafonds, pause et rapprochement |
| #4 | #3 | Quotas de création par jeu, invités et utilisateurs connectés |
| #5 | #4 | Lecture de l’animation de mêlée compatible avec le héros et son équipement |
| #6 | #5 | Musique et effets des trois modes |
| #7 | #6 | Vies, niveaux et rencontres de boss |
| #8 | #7 | Architecture documentée pour la qualité visuelle et les comportements ennemis |
| #9 | #8 | Écoute comparative des fanfares |
| #10 | #9 | Fanfare approuvée à la victoire finale |
| #11 | #10 | Rôles ennemis spécialisés dans Quest et Arena |
| #12 | #11 | Poursuite et sorties de niveau conditionnées aux combats |
| #13 | #12 | Terrains physiques, franchissements, eau, lave et chutes |
| #14 | #13 | Loot, boucliers, power-ups et démarrage de la musique |
| #15 | #14 | Boss contextuels, comportements et boss de secours |
| #16 | #15 | Visual Quality Engine, cohérence des ressources et compatibilité du cache |
| #17 | #16 | Espacement selon les corps physiques, dégâts au contact, cadence et attaques immédiates |
| #18 | #16 | Outillage d’essai privé Gemini, réservation et limitation des requêtes |

Les trois liens de la Preview ouvrent des parties reproductibles de trois niveaux dans l’application PlayMint. L’accueil Public Beta reste disponible à la racine. Le lien privé Quest déverrouille le bouton **Gemini** dans le HUD. Le jeu démarre avec les dessins actuels de la scène médiévale de #16. Le bouton applique les trois images de la variante A aux acteurs existants. Ce sont des poses fixes qui suivent les mouvements et attaques du jeu. La provenance PixelLab de l’art de référence de ces ennemis n’est pas établie. La clé absente ou incorrecte laisse la partie jouable avec les dessins intégrés.

## Vérifications réussies

| Périmètre | Exécution et résultat |
|---|---|
| Compilation et automatisation | Build Vite Preview réussi. Les 27 suites JavaScript autonomes et les 16 suites navigateur existantes passent, après les corrections de test ci-dessous. |
| Action Quest | Sauts et mêlée au clavier et au toucher, tir indépendant, poursuite, espacement, cadence, dégâts au contact, trois niveaux et portes, vie conservée, bouclier, boss et victoire. Sur le lien privé, un aller-retour du sélecteur restitue les pixels des trois rôles et conserve l’état physique des acteurs. |
| Runner | Saut tactile, parcours fini et sans fin, franchissement et collision réels, lave et noyade, progression, victoire, reprise et musique au premier geste. |
| Shooter Arena | Tir manuel tactile, visée, vagues, trois stages, avertissements des boss, dégâts, bonus de tir, bouclier et victoire finale. |
| Liens directs | Suite dédiée aux trois routes sur le build Preview local. Chromium tactile en portrait (393 × 850) et paysage (844 × 390). Quest a également démarré avec une clé absente ou invalide. |
| Audio, terrains et cache | Lecture Web Audio réelle, effets, fanfare, pause et redémarrage. Terrains physiques, poursuite à travers un gouffre et réutilisation du décor sur 57 000 pixels simulés. Restauration IndexedDB de ressources récentes, anciennes et invalides, tests de correspondance et de compatibilité visuelle. |
| Invité, compte, publication et partage | Accueil et Quick Start invité des trois modes. Sur GoTrue/PostgREST locaux avec deux utilisateurs distincts, création et relecture d’une sauvegarde, isolation du privé, accès anonyme par identifiant aux jeux publics et non répertoriés, catalogue public, dépublication et suppression par le propriétaire. Tests automatisés des métadonnées des liens partagés. |
| Dépenses | Trois suites supplémentaires sur PostgreSQL/PostgREST locaux, dont admission avec authentification, limites journalières et mensuelles, rejets concurrents, accès par rôle, idempotence, réservations, alertes et libération. Pause des appels payants vérifiée pour la branche Preview. Les tests de fournisseurs ont utilisé des réponses simulées. |

Le test de terrain exigeait le nom de l’ancien Guardian même lorsque #15 faisait apparaître un boss contextuel. Il vérifie désormais la barre du boss effectivement présent. En difficulté maximale, le test tactile de franchissement dégage son point de départ avant la traversée. Les tests de combat continuent d’exercer le contact létal. Le contrôle de géométrie attend la fin de la déformation d’atterrissage et le contrôle de texture Arena distingue une vérification d’existence d’une utilisation de texture. La consolidation corrige également une référence globale implicite à Phaser dans le rendu du décor.

## Essai Gemini antérieur

| Planche | Entrée | Sortie totale | Réponse HTTP, jusqu’aux en-têtes | Estimation enregistrée |
|---|---:|---:|---:|---:|
| A | 1 228 | 1 616 | 7,712 s | 0,097574 USD |
| B | 1 495 | 1 553 | 5,628 s | 0,093928 USD |

Le calcul reproduit **0,191502 USD** avec 0,50 USD par million de jetons d’entrée et 60 USD par million pour tous les jetons de sortie. Les données conservées ne donnent ni la ventilation texte/image ni un nombre de jetons de réflexion. Le montant facturé exact et le temps jusqu’au dernier octet restent inconnus. Le plafond de réservation de l’essai était de 1,117390 USD. La consolidation réutilise A et n’a déclenché aucune génération.

## Anomalies ouvertes et décision de lancement

- Le lint global signale encore **32 erreurs et un avertissement**, contre 39 erreurs et un avertissement sur #18. Il reste du code inutilisé, des blocs de nettoyage vides et des avertissements de cycle de vie React. Le build et les tests de jeu passent.
- Le déploiement Preview est confirmé par le statut Vercel sur GitHub. Le proxy de l’environnement de validation refuse le tunnel HTTPS vers son domaine. Le chargement depuis Internet, l’éventuel écran de protection Vercel, Safari sur iPhone et la reconnaissance immédiate des trois silhouettes sur un téléphone physique restent à confirmer.
- Le parcours compte et partage a été vérifié sur services isolés. Le retour OAuth du domaine public, la restauration de session sur un deuxième appareil et la disponibilité des ressources Blob des jeux partagés restent à valider de bout en bout sur l’hébergement cible.
- Pour ouvrir la **génération payante**, les opérations de déploiement du registre et des quotas sur la cible, la configuration des identifiants, du namespace et des plafonds, et la vérification des anciens déploiements ayant des identifiants actifs restent à confirmer et à autoriser. PixelLab exige en plus un plafond fournisseur vérifié. Le jeu invité avec des ressources existantes fonctionne avec les dépenses en pause.
- La reconnaissance humaine des trois rôles est le critère de décision pour les sprites Gemini. La publication de la bêta peut conserver les sprites actuels. La décision de promotion et les opérations sur la production restent réservées au propriétaire.
