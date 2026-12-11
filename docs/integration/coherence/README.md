# Cohérence de la création et de Quick Edit

Campagne du 10 décembre 2026 sur la branche `integration/playmint-unified-engine`. Le moteur de référence est `31e428f`. Les attentes des 1 305 cas ont été enregistrées dans `d875ba4`, avant toute correction du produit. Chaque ligne associe un texte à un mode explicitement sélectionné.

## Ce que PlayMint livre au joueur

| Mesure sur les mêmes 1 305 cas | Avant | Après |
|---|---:|---:|
| Jeu ou modification conforme à la demande | 556 (42,6 %) | 937 (71,8 %) |
| Demande réalisable bloquée à tort | 378 | 0 |
| Partie lancée avec un rôle incorrect | 3 | 0 |
| Demande indisponible en local, bloquée comme prévu | 368 (28,2 %) | 368 (28,2 %) |
| Décision conforme, succès et refus attendus compris | 924 (70,8 %) | 1 305 (100 %) |

**381 cas sur 1 305 ont nécessité une correction (29,2 %).** Ils concernent 165 des 435 formulations distinctes. Sur les 937 cas que le moteur pouvait satisfaire avec les composants disponibles, 59,3 % aboutissaient correctement avant correction. Les 937 aboutissent après correction. Aucun des 924 résultats initialement conformes n’a régressé dans le rejeu.

| Parcours | Cas | Livrés avant → après | Indisponibles en local après |
|---|---:|---:|---:|
| Création Advanced | 1 152 | 434 → 815 | 337 |
| Quick Edit sur une partie forestière existante | 153 | 122 → 122 | 31 |
| Action Quest, création et édition | 435 | 195 → 346 | 89 |
| Runner, création et édition | 435 | 192 → 325 | 110 |
| Shooter Arena, création et édition | 435 | 169 → 266 | 169 |

Les deux premières lignes ventilent les cas par parcours et les trois suivantes par mode. Les 368 demandes indisponibles comprennent des éléments artistiques originaux, des perspectives incompatibles et des commandes non prises en charge par le mode. Ce sont 368 demandes non livrées. Le jeu conserve la demande et évite de lancer un monde de substitution.

## Origine des corrections

- **Formulation du rôle**. Les tournures « je voudrais » et « I'd like to » devenaient des sujets artistiques manquants. Leur interprétation bloquait 300 combinaisons pourtant réalisables. Le moteur reconnaît maintenant l’introduction de la demande et conserve les termes qui décrivent effectivement les acteurs et leurs caractéristiques.
- **Règles de jeu**. Dans 61 cas, la recherche d’images tentait de résoudre une consigne sur les cœurs, les attaques ou l’absence de boss. Le directeur de jeu transmet l’extrait exact de la consigne à la couche artistique. Le mode, les limites des paramètres, les espèces nommées et les autres éléments de la phrase restent vérifiés.
- **Prose libre**. Sur les 60 cas réservés, l’ancienne version obtenait 40 décisions conformes, dont 15 créations effectivement conformes. Après le premier correctif, ce résultat est passé à 58/60. Les deux échecs concernaient le même mage-squelette en Runner et Action Quest. Sa fiche animée existait déjà. Le second correctif associe le nom composé au protagoniste placé en tête de phrase. Le rejeu final atteint 60/60, dont 35 créations et 25 refus attendus. Le score réservé avant cette dernière adaptation reste 58/60.
- **Rôles identiques**. La présence d’un robot jouable écartait les robots du rôle adverse, même lorsque le texte les désignait explicitement comme ennemis. Ce défaut pouvait lancer une partie avec des squelettes à leur place. Le moteur lie séparément chaque rôle.

## Échantillon et limites de mesure

Les 435 textes comprennent 222 formulations en anglais et 213 en français. Quatre références connues ont été testées dans les trois modes (12/12 créations avant et après). Le reste comprend 411 formulations construites par combinaisons ou commandes et 20 descriptions libres réservées. Les contrôles reprennent aussi des commandes déjà signalées par les utilisateurs. Les cas apparentés ont le même poids et les trois modes sont équipondérés. Ce corpus de régression ne donne pas une fréquence attendue des prompts de bêta.

Le navigateur exécute les modules de la branche, le directeur, Hybrid Creator, le validateur et la résolution de Quick Edit. Il charge les véritables images, avec vérification d’intégrité et décodage. Le score compare des attentes écrites séparément, notamment lieu, perspective, identités des sprites, objets, paramètres de jeu et refus attendu. Le banc moteur neutralise la restauration exacte d’une partie complète. Le cache des composants reste actif. Les temps individuels figurant dans le CSV mesurent cette opération en série, avec réutilisation des composants en mémoire. Ils ne mesurent ni un lancement à froid sur téléphone ni le taux de cache d’une population d’utilisateurs.

Les parcours tactiles sur build compilé passent par le bouton Generate ou le dialogue Quick Edit en invité. Ils vérifient le mode, la description, le chargement du joueur dans Phaser et les champs attendus. Les refus sont visibles à l’écran et les éditions refusées gardent l’état du monde et des personnages. Les captures montrent des parties réelles. L’évaluation artistique automatisée porte sur des éléments vérifiables comme la perspective et le sprite associé au rôle. La beauté d’une composition et la jouabilité d’une campagne complète demandent d’autres mesures.

[Résultats détaillés du moteur](moteur.csv) · [Parcours mobiles](mobile.csv) · [Comparaison visuelle](comparaison-mobile.webp)

## Parcours mobiles indépendants

| Build compilé en Chromium tactile, 390 × 844 | Cas | Décisions conformes avant → après | Demandes livrées avant → après |
|---|---:|---:|---:|
| Sous-échantillon du corpus moteur | 18 | 13 → 18 | 8 → 13 |
| Nouvelles instructions rédigées librement, un mode par instruction | 30 | 26 → 30 | 11 → 15 |

Le premier lot recoupe le corpus moteur. Le second ajoute 24 créations et 6 éditions. Ces 30 textes ont été fixés après le dernier changement du moteur et soumis aux deux builds. Douze demandent délibérément un univers inédit et trois une édition indisponible. Les 15 sont restés bloqués hors IA. Exemples observés sur le build corrigé :

- Un extraterrestre jouable affronte des squelettes dans l’espace avec six cœurs. Le parcours vérifie le héros, les ennemis et la santé dans Shooter Arena (F06).
- Un voleur squelette traverse un donjon avec des extraterrestres et un sas : les quatre éléments sont présents en Action Quest (F07).
- Une apprentie horlogère saute entre les aiguilles d’une cathédrale mécanique : description conservée et refus visible en Runner (F16).
- Une édition qui combine le passage à la nuit et une ombre détachable qui résout des énigmes est refusée en entier. La partie d’origine reste disponible (F29).

Sur le build du 10 décembre, les trois essais avec saisie vide ou ne contenant que des espaces restaient sur le formulaire. Le correctif du 11 décembre permet désormais le démarrage de la partie. [Vérification du parcours actuel](../entree-createur/README.md)

Les régressions de butin ont aussi été rejouées dans Phaser. Shooter Arena vérifie énergie, bouclier, tir triple, cadence rapide et perforation. Action Quest vérifie énergie, épée de puissance, brûlure et arcs électriques. Le contrôle de brûlure utilisait initialement un délai mural de 4,5 secondes sur le navigateur logiciel. L’observation a montré un premier dégât appliqué et le second encore programmé. Le test vérifie désormais la perte exacte des deux points sur l’horloge du jeu, après les deux périodes de 600 ms. Les règles de dégâts du jeu sont identiques sur les deux builds.

## IA, performances et coûts

- **Sans IA** : l’intégralité des mesures de ce rapport a été réalisée en local avec les appels réseau fournisseurs bloqués. Dépense IA de **0 $**.
- **IA simulée** : les suites du courtier et des transports vérifient la sélection du fournisseur, le refus budgétaire, la validation des droits, le rejet visuel, les animations, l’indexation et la réutilisation. Ces suites ne contribuent pas au taux de création publié.
- **IA réelle** : aucune inférence sur ce lot. La qualité des illustrations inédites, le coût moyen cible de 0,05 € et le taux de cache cible de 75–90 % restent à mesurer sur des usages autorisés représentatifs.
- Après correction, le 95e percentile de la résolution locale des créations livrées est de 5 ms sur ce corpus et celui des éditions de 7 ms, avec arrondi à la milliseconde et cache des composants actif. Le prix de ces mesures et leurs durées ne permettent pas de prédire une génération auprès d’un fournisseur externe.

## Reproduction

Avec Node 24, les dépendances du projet, Python Playwright et Chromium installé dans `/usr/bin/chromium`, lancer Vite sur la branche ciblée en local, puis exécuter le banc dans un autre terminal. Les API externes sont bloquées par le navigateur.

```sh
PM_ART_PREVIEW=1 npm run dev -- --host 127.0.0.1 --port 4274 --strictPort
```

```sh
python scripts/coherence/measure.py /tmp/coherence.jsonl --check
```

Pour les parcours tactiles, compiler avec `PM_ART_PREVIEW=1 npm run build` et servir ce build avec `npm run preview -- --host 127.0.0.1 --port 4262 --strictPort`.

```sh
python scripts/coherence/mobile.py /tmp/coherence-mobile --check
python scripts/coherence/mobile.py /tmp/coherence-open --open-worlds --check
```
