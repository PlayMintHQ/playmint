# Échantillon réel Gemini — 11 décembre 2026

## Périmètre et budget autorisé

Florian a autorisé le passage du plafond cumulatif de préproduction de 3 à **5 USD**, puis demandé plusieurs tests. Le portefeuille PlayMint-Staging disposait alors de **2,046106 USD**, après 1,541950 USD d'usage estimé et 1,411944 USD de réservations historiques non rapprochées. Ces quatre réservations restent intactes. Aucun achat de crédits ni changement en production n'a été effectué.

Trois prompts distincts ont été saisis dans de nouveaux contextes Chromium mobiles de 390 × 800, en invité, sur le commit applicatif `59eab6ee21fe43b3d47cefb1ce55d92b3f7629e7`. Chaque cas a utilisé le véritable bouton Generate une seule fois. Les réponses et coûts ci-dessous proviennent des appels Gemini réels et du registre staging, pas de doubles de test.

## Première série : trois créations tentées, aucune scène jouable

| Cas | Compréhension Gemini constatée | Résultat effectif | Usage estimé du cas |
|---|---|---|---:|
| Action Quest / Cinematic, exploratrice orange dans une station lunaire | Cinq vies, trois niveaux, aucun boss | Plan obtenu ; fond généré et approuvé ; projectile rejeté par la revue de style. Le prompt est conservé. | 0,155413 USD |
| Runner / Illustrated, athlète jaune dans une serre | Course finie, deux niveaux, vitesse 300, intervalle des obstacles 1400 | Plan refusé comme comportant une demande hors moteur. La raison précise n'était pas conservée. Aucun dessin lancé. | 0,001105 USD |
| Shooter / Pixel Art, drone bleu et robots rouges | Quatre vies, deux niveaux, aucun boss, trois vagues, quatre ennemis par vague | Plan refusé pour couverture incomplète. Le composant ou l'indice de brief absent n'était pas conservé. Aucun dessin lancé. | 0,001029 USD |

**Total : 0,157547 USD estimés ; zéro nouvelle réservation non rapprochée ; disponible après cette série : 1,888559 USD.** Un reçu de réponse HTTP 422 ne contient pas forcément l'usage des opérations déjà effectuées : les montants incluent aussi les réponses refusées grâce au rapprochement du registre par identifiant de création. Ils ne constituent pas une facture Google.

Les prompts complets, interprétations, réponses filtrées, identifiants de créations et coûts sont consignés dans [echantillon-reel-20261211.json](echantillon-reel-20261211.json). Trois cas couvrent trois combinaisons mode/style ; ils ne permettent pas d'estimer un taux de fiabilité statistique ou d'isoler l'effet d'un style.

Un refus HTTP 403 initial a été exclu de l'échantillon produit : le navigateur automatisé reprenait un argument Chromium qui supprimait l'en-tête Origin natif. L'argument a été retiré du navigateur. Les gardes HTTPS, origine et accès Vercel de PlayMint sont inchangés. Aucun fournisseur n'a été appelé pour ce refus ni pour le diagnostic invalide qui l'a suivi.

## Contrôle gratuit distinct : retouche par prompt

La démonstration samouraï a été ouverte avec Quick Start sur la même version, sans Generate ni POST `/api/art`. La consigne « Points de vie du joueur : cinq, garde les personnages et le décor. » a appliqué `playerHearts=5` et cinq cœurs sur cinq au moment de la lecture du moteur. Les empreintes des neuf images sont identiques avant et après. La consigne à onze vies a été refusée avec la limite 1–10, sans changer le réglage de cinq vies ni les images. Coût IA : zéro.

Ce contrôle prouve qu'un réglage pris en charge peut être modifié directement par l'utilisateur sans redessiner son jeu. Il ne prouve pas une nouvelle génération artistique. Le combat étant actif, la capture réalisée après la lecture montre quatre cœurs restants sur une capacité de cinq : un dégât normal est survenu entre les deux observations.

## Corrections issues des vérifications

- **Contrat entre gameplay et plan artistique :** le plan reçoit désormais les capacités et bornes du mode issues du même validateur que le gameplay. Les réglages valides restent des paramètres du moteur. Les refus d'une mécanique réellement absente sont conservés.
- **Couverture artistique :** une nouvelle création Gemini exige le nombre exact de composants attendus, sans réutilisation déclarée dans le plan. Pour son unique brief artistique, chaque composant porte l'indice `[0]`. Les contrôles serveur de rôle, d'identité, de couverture et de revue visuelle restent obligatoires ; les éditions partielles conservent leur propre contrat.
- **Diagnostics :** un prochain refus indique des catégories fixes de mécanique, ou les noms de composants manquants et le nombre d'indices non couverts. Il ne révèle pas de texte privé provenant de références. Cette instrumentation ne reconstitue pas les causes perdues des deux premiers rejets de plan.
- **Shooter :** le nombre d'ennemis par vague était augmenté automatiquement de l'indice de vague. La demande « quatre ennemis par vague » produisait donc 4, puis 5, puis 6. Le champ correspond maintenant au nombre exact annoncé dans l'interface et le prompt. Cela retire la croissance historique du nombre d'ennemis ; vitesses, cadence et cœurs sont inchangés.
- **Préparation de la démo :** le packaging exige explicitement le plafond staging autorisé de 5 USD et continue à copier seulement les neuf images existantes, avec aucun fournisseur disponible dans ce chemin de cache.

Le rejet du projectile cinématique reste une observation ouverte. Le PNG final mesure 96 × 96 ; son contenu visible est très fin. Le code emploie bien la famille cinématique et Lanczos3. Sans le master Gemini avant traitement, il n'est pas possible d'attribuer le rejet au dessin, au détourage ou au jugement visuel. Aucun critère n'a été affaibli pour accepter cette image.

## Vérification des corrections

Le test de la vraie classe `ShooterMode`, avec rendu simulé, reproduisait la vague 2 à cinq ennemis avant correction. Il vérifie ensuite 4 / 4 / 4, les transitions de niveau, la victoire et l'application d'une édition du nombre uniquement aux vagues suivantes. Les tests du contrat artistique conservent les refus, le contrôle du budget, la comptabilisation connue et l'absence de cache après échec.

`npm run build`, ses suites préalables et `npm run test:generative` ont réussi sans appel fournisseur. Ces validations ne remplacent pas la reprise réelle du Runner et du Shooter sur la prévisualisation corrigée ; les résultats de cette reprise seront ajoutés ici après observation.

## Reprises après le premier correctif

La version `e6e88c219bcd028ac5e884fa4dd5a715de571f5d` a été déployée en préproduction. Les mêmes prompts Runner et Shooter ont cette fois obtenu un plan complet : huit composants Runner et sept Shooter. Leurs générations ont ensuite été arrêtées par la revue visuelle des projectiles, respectivement pour le style et pour style/lisibilité. Coûts estimés de ces deux reprises : **0,151005 USD** et **0,149877 USD**.

Une unique reprise ciblée supplémentaire du Shooter a confirmé la conservation de ce qui était payé : interprétation et plan en cache, même PNG de fond et même SHA-256, sans nouvel appel pour ces éléments. Le projectile redessiné a passé la revue, puis le joueur et l'ennemi ont été générés et approuvés. L'adversaire lourd `heavy` a ensuite été refusé pour son animation. Coût estimé de cette reprise : **0,337267 USD**, comprenant l'image refusée.

Après ces six tentatives, les trois scénarios n'avaient encore produit aucune nouvelle scène jouable. Le total de l'échantillon atteignait **0,795696 USD**, avec **1,250410 USD** encore disponibles et aucune nouvelle réservation non rapprochée. Les interprétations de ces reprises provenaient du cache exact : elles ne sont pas comptées comme trois nouvelles analyses Gemini.

## Correction des composants sans usage

La revue des consommateurs du moteur a expliqué une partie des blocages :

- Un Runner ne tire pas. Il affiche `obstacle`, et non un deuxième sprite `enemy`. Le projectile et cet ennemi distinct étaient pourtant exigés et facturables. Une nouvelle création Runner demande désormais six composants : fond, joueur, sol, obstacle, collectible et sortie. La sortie reste nécessaire pour la course finie demandée.
- Le Shooter neuf ne porte pas le marqueur de l'ancienne démo rooftop. Son adversaire `heavy` n'était donc pas affiché. Une nouvelle création sans boss demande désormais six composants : fond, projectile, joueur, ennemi, couverture et collectible.
- Les anciens jeux et retouches qui possèdent effectivement un `heavy` le conservent. Son empreinte n'est jamais ignorée à la restauration. Les anciennes variantes Runner à huit ou sept images restent lisibles avec les contrôles de qualité et d'intégrité correspondants.
- Les anciens plans payés entièrement neufs, sans référence privée, sont retrouvés par leur contexte exact et filtrés sans changer les objets encore utiles. Leurs images et brouillons restent donc réutilisables. Les lectures cache-only ne provoquent aucune écriture ni réservation. Les anciens plans de retouche partielle et ceux de références privées ne sont pas recherchés par une règle moins précise.

Cette correction retire des actifs qui n'étaient pas utilisés ; elle ne dispense aucun élément utilisé de sa revue visuelle. Les tests de migration couvrent les invités, les plans partagés par défaut, les plans publiés, les empreintes des anciens jeux et les refus de mauvais mode/style/invité/références.

Une inspection humaine des sprites Shooter approuvés relève par ailleurs des silhouettes de profil/trois-quarts, malgré le champ automatique `view: true` pour une vue du dessus. Le contrat d'animation partage encore des consignes latérales avec les autres modes. La conformité visuelle de l'arène reste à qualifier ; un verdict automatique positif ne suffit pas à la déclarer acquise. Cette observation est conservée séparément de la correction des rôles inutilisés.

## Conséquence pour la bêta

La première série ne valide pas la création libre de bout en bout. Elle établit que les consignes testées arrivent bien à l'interpréteur réel, puis révèle des arrêts dans la chaîne artistique. La première scène jouable, les contrôles, la progression, la sauvegarde et le partage doivent être distingués de cette seule compréhension. Une démonstration déjà en cache ne doit pas être comptée comme une nouvelle génération réussie.
