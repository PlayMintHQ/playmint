# Créer et modifier une partie en invité

Le 11 décembre 2026, sur la branche `integration/playmint-unified-engine`. Avec la version précédente (`bcc683f`), appuyer sur Generate avec Shooter Arena sélectionné et une description vide renvoyait « Enter a description to test Advanced ». La même action ouvre désormais une arène jouable. L’autre blocage se produisait dans Quick Edit. Le moteur pouvait accepter une phrase décrivant un nouveau monde tout en oubliant le nombre de cœurs demandé dans cette phrase.

| Même action sur l’accueil, Chromium tactile 390 × 844 | Résultat |
|---|---|
| Avant | [Le formulaire demande un texte](avant.jpg) |
| Après | [Le joueur et la première vague sont à l’écran](apres.jpg) |

## Comportement du créateur Advanced

| Choix du joueur | Résultat |
|---|---|
| Genre seul, champ vide ou rempli d’espaces | Lance le genre choisi. La première arène utilise le toit cyberpunk validé. Les lancements suivants varient le décor en tenant compte des derniers choix. |
| Texte seul, Auto | Un genre nommé dans le texte est interprété en français ou en anglais. Sinon, le directeur choisit un mode et transmet la description à Hybrid Creator. |
| Genre et texte | Le bouton de genre a priorité. Le moteur conserve la description originale et résout les éléments artistiques et les règles pour la perspective choisie. |
| Auto et champ vide | PlayMint choisit un genre jouable, puis une composition compatible. |
| Texte puis Quick Start | La description saisie suit le même parcours que Generate. |
| Quick Edit | Les modifications reconnues s’appliquent ensemble. Une demande de visuel manquant peut être transmise au fournisseur configuré avec les paramètres de jeu reconnus conservés jusqu’à la réussite de la génération. |

## Vérifications

Les parcours passent par l’accueil, Create et le dialogue Quick Edit. Le navigateur mobile émulé observe le mode, le joueur Phaser, ses textures et les paramètres de la scène. Les vérifications sans IA bloquent le réseau fournisseur.

- **Sans IA, interfaces.** Les 17 parcours invités comprennent 15 créations ou éditions abouties et deux refus attendus. Démarrage des trois genres sans texte, variation des parties, Auto, description seule, genre imposé, Quick Start et contrôle Standard. Dans Action Quest, « Change this into a Japanese city with robots and 6 hearts » applique la ville, les ennemis et six cœurs ensemble. Une demande indisponible associée au passage à la nuit laisse la partie intacte. Une édition avec vitesse de déplacement et nuit s’applique pendant la partie.
- **Sans IA, corpus du moteur.** Les 1 305 cas enregistrés couvrent 435 formulations en français et anglais. 815 créations et 122 éditions satisfont la demande (937 cas, 71,8 %). 337 créations et 31 éditions ont été bloquées comme prévu (368 cas, 28,2 %). Aucune divergence avec les attentes. Le 95e percentile du traitement local sur ce banc est de 7 ms pour les créations et 4 ms pour les éditions. Cette mesure exclut le démarrage de Phaser et les délais réseau en conditions réelles.
- **Compositions sans texte.** Les 112 combinaisons prévues de mode, décor, récompense et ambiance résolvent tous leurs composants dans la perspective requise. Quatre essais mobiles complémentaires couvrent WebGL, le rendu Canvas, la reprise après indisponibilité du moteur de rendu et l’annulation avant la première image.
- **IA simulée.** Un observatoire sous-marin absent de la bibliothèque ouvre une partie dans chacun des trois modes. Une seconde création identique est restaurée sans appel. Puis un seul Quick Edit remplace le héros par un héron mécanique, donne six cœurs et passe à la nuit. Le rendu conserve le décor et le mode. Le fournisseur simulé produit des fixtures de test.
- **IA réelle.** Aucun appel effectué. Dépense IA de développement pour cette vérification **0 $**. La qualité artistique de nouveaux visuels issus des fournisseurs et le coût moyen des futures commandes restent à mesurer sur des générations autorisées.

La préproduction fonctionne avec les ressources réutilisables et la composition locale. Quand une demande dépend d’un visuel encore absent, l’interface conserve le texte et explique le blocage. Les nouvelles mécaniques que le moteur ne sait pas exécuter demeurent une limite de Quick Edit.

[Résultats des 17 parcours](parcours.json) · [Inventaire du moteur](../unified-engine.md) · [Corpus et comparaisons historiques](../coherence/README.md) · [Configuration et droits des fournisseurs](../generation-beta.md)
