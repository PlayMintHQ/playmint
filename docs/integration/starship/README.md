# « Space ship world » en préproduction

Sur la révision `850e17d`, Action Quest reconnaissait « space » comme environnement et déclarait « ship » manquant. Sur la capture mobile, le courtier indiquait ensuite l’épuisement du crédit Gemini. L’essai réel antérieur a enregistré un refus Google HTTP 402. Le détail de la réservation figure dans le [rapport fournisseur](../generation-beta.md).

Avec la correction, « Space ship world » ouvre une coursive en Action Quest. Les variantes « Spaceship », « Inside a starship » et « À bord d’un vaisseau spatial » partagent la même identité de cache pour les mêmes options. [Capture en jeu dans Chromium mobile](action-quest.jpg)

## Composants intégrés

- En vue de côté, six composants indépendants (orbite, coque, consoles, pont, passerelle, fret) représentent 170 256 octets de WebP au total. La composition réemploie le panorama orbital de PlayMint, les animations du catalogue, les projectiles, les objets à collecter et le sas de sortie. Une demande explicite de terrain ou de sortie conserve la priorité.
- En vue de dessus, Shooter Arena utilise le sol orbital existant et les turbines du catalogue, indexées avec leur perspective. La scène Phaser utilise directement la texture de couverture qualifiée.
- La création, le cache et le changement de monde par Quick Edit partagent la même interprétation. Un vaisseau utilisé comme personnage ou adversaire demande d’autres visuels et reste éligible au parcours génératif.

## Vérification

| Échantillon | Résultat observé |
|---|---|
| Cas signalé | Depuis l’accueil, le prompt exact lance Action Quest en invité. Depuis Créer, une seconde saisie identique retrouve le résultat en cache persistant. |
| Variantes et demandes nouvelles | En plus du cas signalé, trois créations aboutissent (Runner avec robots et cristaux, Shooter Arena en français, Action Quest avec chevalier, plateformes de glace et araignées). Une édition depuis la forêt ouvre le vaisseau. Quatre requêtes distinctes sont signalées comme incompatibles hors ligne (jouer le vaisseau, combattre des vaisseaux, coque en verre, bateau pirate dans l’espace). |
| Corpus historique sans IA | 937 demandes appliquées et 368 refus attendus, soit 1 305 décisions conformes. Ce corpus comprend des commandes de jeu et des éditions. Il ne mesure pas un taux de réussite sur le trafic des utilisateurs. |
| Démonstrations préparées | Les 124 combinaisons par genre, objet et éclairage passent le contrôle des rôles et du catalogue. Ce contrôle ne constitue pas une évaluation visuelle de 124 parties. |
| IA simulée | Suites de sélection, de transport, de validation, de réutilisation et de budget réussies. |
| IA réelle | Aucun nouvel appel et 0 $ de dépense pour cette correction. Générer puis réutiliser un dessin inédit de Gemini reste à vérifier avec un projet Google crédité. |

Les parcours tactiles ont été exécutés dans Chromium avec une fenêtre de 390 × 844. Pour le cas signalé, la relecture et Quick Edit, le build compilé activait le courtier et le test vérifiait qu’aucune requête ne lui parvenait. Le terrain et les ennemis sont vérifiés dans la scène Phaser. Les mesures de coût moyen et de taux de cache en trafic bêta restent ouvertes.

Les scénarios reproductibles se trouvent dans [starships.py](../../../scripts/coherence/starships.py). Avec la préproduction locale hors ligne en écoute sur le port 4294, la commande est `python3 scripts/coherence/mobile.py /tmp/pm-ship --starships --url http://127.0.0.1:4294 --check`.
