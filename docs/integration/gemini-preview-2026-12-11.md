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
