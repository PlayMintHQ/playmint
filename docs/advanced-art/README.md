# PlayMint Advanced · Qualification de préproduction

## Quick Edit dans le marché sahélien

Sur la révision `083756b`, « Replace the enemies with robots » utilisait une image de char découpée dans les assets de Shooter Arena. « I want a Knight as hero » échouait alors que le chevalier de profil existait dans la bibliothèque. La formulation reconnue pour remplacer le joueur passait par la reconstruction du monde.

Le marché dispose maintenant d’une sentinelle bipède avec une tête à capteur, un filtre et une écharpe. Les robots ont des silhouettes et palettes pour le marché, la forêt, la glace, l’espace et le volcan, ainsi qu’une version neutre. Chaque dessin existe de profil et de dessus, avec 22 poses pour la marche, la course, l’attente, le saut, la frappe et les dégâts. Le toit conserve sa propre distribution de véhicules.

![Même marché, mêmes commandes. En haut le voyageur et le char. En bas le chevalier et la sentinelle bipède.](../../public/comparisons/sahel-cast.webp)

Le test utilise « African city with monsters », la même carte, puis les deux commandes ci-dessus sur chaque build. Il élimine quatre ennemis par le gestionnaire de dégâts et cadre les deux personnages pour la comparaison. Le changement en jeu conserve la scène, le score de 520 points, les deux cœurs restants, les deux ennemis, la position, la vitesse et les dimensions de collision. Un rechargement invité conserve les personnages. Le bouton de tir crée un projectile et le bouton de mêlée déclenche la frappe. Le lien d’exemple ouvre directement la distribution corrigée dans une nouvelle partie. [Scénario tactile](../../scripts/test-sahel-quick-edit.py) · [Exemple invité](../../public/examples/sahel-cast.html)

Quick Edit relie un rôle, un personnage et la vue du mode. Il accepte aussi les réglages chiffrés en français ou en anglais, par exemple « Je voudrais que la gravité soit à 1000 ». Plusieurs modifications compatibles peuvent être appliquées ensemble. Une demande partiellement comprise conserve la partie et son texte. Le joueur peut appliquer séparément la partie reconnue. Sur les navigateurs qui disposent déjà d’un modèle linguistique local compatible, une formulation inconnue peut aussi donner lieu à une reformulation à approuver. Le contrat de cette option a été testé avec un modèle simulé. Les deux commandes du marché fonctionnent avec le seul interpréteur local, y compris sur mobile. Une mécanique inédite ou un dessin absent pour la vue sélectionnée restent hors de portée de cette version. [Tests d’interprétation et de disponibilité](../../scripts/test-quick-edit-intent.mjs)

**Mesures.** Les douze atlas de robots pèsent ensemble 35 056 octets en WebP sans perte. Le marché charge un atlas de profil de 3 916 octets pour le robot. Le JavaScript principal passe de 508,12 à 511,93 ko selon Vite, après gzip. Sur un passage en Chromium tactile émulé à 390 × 844, la fermeture du panneau après l’appui sur Appliquer a pris 638 ms pour les robots puis 449 ms pour le chevalier. Ces temps incluent l’interaction automatisée. Les tests de la quête ont bloqué les services externes et vérifié zéro appel API. Dépense IA de cette livraison **0 USD**. La fluidité sur téléphone physique et le taux de cache en trafic réel restent à mesurer.

## Boss de campagne et Quick Edit en invité

La préproduction applique le cycle de Cinderwing aux sept rencontres d’Action Quest et de Shooter Arena. Le déplacement fait avancer les poses selon la distance parcourue, y compris lors d’un déplacement vertical en arène. L’IA du combat commande la préparation, le déclenchement et la récupération. Le mage lève son bâton, le chevalier avance sous son bouclier, l’automate met son canon en charge et le char du toit conserve son châssis illustré. Les gardiens génériques ont leurs propres dessins de profil et de dessus, avec une palette liée au terrain. Runner conserve son arrivée de course. Un contrôle du catalogue exige une feuille d’animation dédiée pour chaque boss identifié. [Galerie des combats](../../public/comparisons/bosses/index.html)

Les comparatifs utilisent le même prompt, la même graine et le même mode en invité, entre la révision `8d6120b` et le nouveau moteur. Chaque paire conserve les points de vie et les dimensions de collision du boss. Le scénario de capture concentre la campagne sur un niveau, accélère la victoire sur les ennemis ordinaires et cadre le boss pendant son véritable cycle de combat Phaser. Pour le chevalier, l’ancien interpréteur refusait sa clause de boss. Le test lui restitue le prompt sur la même forêt chargée avant de relancer le planificateur. La galerie reprend le comparatif historique de Cinderwing, qui était déjà animé dans `8d6120b`. Les liens jouables de la galerie ouvrent des campagnes de trois niveaux. [Test des sept rencontres](../../scripts/test-boss-cast.py)

Quick Edit combine plusieurs changements en français ou en anglais. Les réglages compatibles s’appliquent en jeu. Modifier la campagne, son monde ou son boss la redémarre avec le mode choisi. Une demande incomplètement comprise conserve le texte et les réglages, et le joueur peut reprendre séparément une partie reconnue. Le bouton est également accessible après la victoire ou la défaite. Une modification longue réutilise la fenêtre de progression avec un ciel issu de la bibliothèque et des étincelles à attraper au toucher ou au clavier. Le chargement avance indépendamment du score. L’annulation pendant le chargement rend la main sur le brouillon. Une fois la modification appliquée, la fenêtre accompagne le retour à la première image du jeu. [Capture sur écran mobile émulé](../../public/comparisons/quick-edit-loading.webp)

Les tests Chromium en 390 × 844 couvrent les sept victoires, les phases d’attaque, des tirs réels en arène, les commandes Quick Edit dans les trois modes, une demande composée, une demande partiellement inconnue, un rechargement en invité et une annulation suivie d’une nouvelle tentative. Pour observer le mini-jeu, le test retient une texture avant de la libérer. Le jeu livré n’introduit aucun délai pour afficher le mini-jeu. [Test du chargement interactif](../../scripts/test-quick-edit-loading.py)

Les 23 nouveaux atlas occupent 177 252 octets en WebP sans perte, contre 473 001 en PNG pour des pixels identiques. Une partie charge la variante de son boss. Elle pèse entre 2,1 et 60,9 ko pour les nouveaux dessins. Action Quest la charge au dernier niveau. Shooter Arena la charge à l’ouverture de sa scène, qui héberge toutes les vagues. Le JavaScript principal passe de 505,53 à 508,12 ko compressés avec gzip. Dépense IA des essais : **0 USD**. Les créations qui demandent un dessin ou une mécanique absents restent signalées. La cadence sur téléphone physique et le taux de cache en trafic réel restent à mesurer.

## Cinderwing dans le volcan et ninjas en Quick Edit

Dans la version `7c8b574`, Cinderwing avançait, préparait son souffle et attaquait avec la même image. La nouvelle version utilise huit poses de marche qui alternent les appuis selon la distance parcourue. À l’approche du souffle, le boss relève les ailes, sa gorge s’éclaire puis sa mâchoire s’ouvre. Les écailles reprennent les tons du basalte et des braises du niveau. Le jeu charge la palette volcanique ou cuivrée au dernier niveau selon le monde.

![Cinderwing en jeu avant et après le correctif, pendant la marche, la préparation et le souffle](../../public/comparisons/cinderwing-walk.webp)

Les deux captures utilisent le même prompt « Volcanic world », la même carte et la même difficulté. Le test accélère les deux premiers niveaux avec les fonctions de progression du jeu. La caméra suit le boss pendant son véritable cycle de combat Phaser. L’essai tactile vérifie aussi qu’un projectile du joueur lui retire de la vie. [Test de la rencontre](../../scripts/test-cinderwing-encounter.py)

La création et Quick Edit partagent le même catalogue d’ennemis en français et en anglais. La commande « Replace enemies with ninjas » remplace les adversaires présents et se conserve au rechargement en invité. Sur un niveau déjà vidé, le message indique où retrouver les ninjas et la sortie reste ouverte. Le lien invité « Volcanic world with ninjas » démarre directement au premier niveau, avec six ninjas actifs. [Quête volcanique](../../public/examples/volcanic-ninjas.html)

Le nouvel atlas volcanique pèse 33,4 ko. Le JavaScript principal compressé passe de 504,91 à 505,53 ko, soit +0,62 ko. Les dessins sont produits hors ligne et réutilisés depuis la bibliothèque. Dépense IA des essais : **0 USD**. La vérification utilise Chromium tactile émulé en 390 × 844. La cadence sur téléphone physique et le taux de cache sur les prompts des joueurs restent à mesurer.

## Quick Edit, tir à distance et coups d’Action Quest

Le lien invité de la forêt omettait `actionProjectileEnabled`. La génération de la quête activait le tir, mais le HUD et Phaser interprétaient cette omission comme une désactivation. Le créateur, la partie et les anciens liens utilisent désormais le même défaut. Une désactivation explicite garde la priorité. Le projectile réutilisé repart de la main à plat vers la gauche ou la droite. Il touche les ennemis et se brise sur les plateformes.

La lame et le bras parcourent six poses sur 330 ms. La fenêtre de contact s’ouvre pendant la frappe. L’arme accompagne le personnage pendant ses déplacements et ses sauts. La palette dépend de la lame ramassée. Le niveau affiche le nombre d’ennemis restants, puis la direction de la sortie. Le boss garde sa barre de vie.

Les quatre suggestions Quick Edit ont été exercées dans les trois modes en invité. La vitesse modifie le réglage lu par le mode actif. Le passage jour/nuit et le remplacement des ennemis agissent dans la partie en cours. Les ennemis suivants utilisent aussi l’apparence choisie. Un changement de monde redémarre la campagne dans le mode et le profil sélectionnés, avec les images de la bibliothèque. Les liens partagés conservent les réglages. Le français et l’anglais sont pris en charge pour les commandes locales. Les ressources absentes du catalogue nécessitent toujours de nouveaux dessins.

![Commandes dans la même quête avant et après le correctif, trois poses de l’épée et projectile en vol](../../public/comparisons/quest-quick-edit.jpg)

Les captures reprennent le même lien entre `f82369a` et le nouveau build. Le test Chromium tactile en 390 × 844 vérifie les deux directions de tir, un impact, le butin, le compteur d’ennemis, les images de l’attaque et la réouverture après Quick Edit. Le test de butin vérifie séparément les dégâts des trois lames. Le nouveau dessin d’arme pèse 19 ko et se charge dans Action Quest. Le fichier JavaScript principal passe de 502,43 à 504,91 ko compressés avec gzip (+2,48 ko). Les sprites du robot de profil sont réutilisables depuis le cache. Les tests ont bloqué les services externes et ont compté **zéro appel de génération, pour 0 USD**. La fluidité sur téléphone physique reste à mesurer. [Test tactile reproductible](../../scripts/test-quick-edit-combat.py)

## Butin des ennemis dans Shooter Arena et Action Quest

Sur le toit illustré, un drone vaincu rapportait des points. Dans la forêt, la plupart des récompenses étaient posées d’avance sur les plateformes. Avec les réglages par défaut, chaque ennemi ordinaire vaincu laisse désormais une capsule à ramasser en marchant dessus, dès qu’un emplacement praticable est disponible. La capsule affiche son nom à proximité. Une arme ramassée remplace l’arme de butin en cours et l’interface affiche sa durée restante. Le réglage du créateur permet toujours de désactiver les armes ou les soins.

| Récompense | Effet en jeu |
|---|---|
| Cellule d’énergie, deux modes | Rend un cœur. À pleine santé, accorde un bouclier pour le prochain coup si cette option est activée. Si les deux réserves sont pleines, accorde 25 points. |
| Tir triple, arène | Trois projectiles en éventail pendant 12 s. |
| Tir rapide, arène | Réduit de 40 % le délai entre deux tirs pendant 15 s, avec un minimum de 90 ms. |
| Tir perforant, arène | Un projectile peut toucher jusqu’à trois ennemis distincts pendant 10 s. Un abri l’arrête. |
| Épée de force, quête | Double les dégâts du coup d’épée pendant 15 s. |
| Lame de braise, quête | Ajoute deux dégâts de brûlure en deux temps à chaque ennemi frappé. Les coups suivants renouvellent la brûlure. Arme active 15 s. |
| Lame électrique, quête | À chaque coup, un arc peut toucher jusqu’à deux autres ennemis proches, si aucune plateforme ne coupe sa trajectoire. Arme active 15 s. |

![Même combat et même position avant et après le rétablissement du butin](../../public/comparisons/combat-loot.jpg)

Les captures comparent le commit précédent `04cc603` à cette révision. Chaque paire utilise la même configuration, la même position d’ennemi et le même bouton tactile. Deux profils invités vierges ont également ouvert les liens jouables du toit et de la forêt. Dans chaque partie, un adversaire placé à portée avec un point de vie a laissé sa première arme après un appui sur le bouton d’attaque. La vérification des six armes accélère ensuite les éliminations avec la fonction de dégâts du jeu et passe par les collisions Phaser pour le ramassage. Elle couvre le soin, le bouclier, les effets d’attaque, la pause, l’expiration et le passage au niveau suivant dans la quête. [Test reproductible](../../scripts/test-combat-drops.py)

Le moteur dessine les icônes à partir des motifs locaux et garde chaque texture en mémoire. La scène réutilise dix objets physiques et une seule étiquette de proximité. Le butin au sol expire après 14 secondes de jeu. Le fichier JavaScript principal du build passe de 499,52 à 502,43 ko compressés avec gzip, soit +2,91 ko. Aucun appel de génération et **0 USD de dépense IA** pour ces essais. Les vérifications utilisent Chromium tactile en 390 × 844 avec WebGL logiciel. La cadence et l’équilibrage sur téléphone physique restent à mesurer.

## Combat du toit cyberpunk et boss final

Le parcours invité conserve le toit illustré. Les drones et les blindés utilisent de nouveau la visée verrouillée, les délais de réaction selon la difficulté et la réserve de projectiles de la branche historique `feat/intelligent-enemies` (commit `c13231a`). Un point d’exclamation et un trait précèdent le tir. Un déplacement permet de l’esquiver, un abri l’arrête et un impact enlève un cœur. Le moteur limite les visées simultanées à une ou deux selon la difficulté et les projectiles hostiles à douze. Les visées commencent à l’écran et les tirs restants disparaissent entre deux vagues.

La campagne par défaut comprend trois niveaux, puis un combat contre le **District Command Tank**. Le HUD indique le niveau et la vague en cours. Quand la dernière vague du niveau 3 est terminée, le jeu annonce l’arrivée du boss puis affiche son nom et sa barre de vie. Les options explicites du créateur, notamment une campagne plus courte ou sans boss, restent prioritaires.

![Visée d’un drone au niveau 1 et apparition du boss après le niveau 3](../../public/comparisons/rooftop-campaign.jpg)

Le test reprend la partie du comparatif, avec sa graine `5w4uhexi` et deux vagues par niveau. En Chromium tactile émulé (390 × 844), il vérifie un tir ennemi et la perte d’un cœur en jeu, un impact de projectile sur un véritable abri, le tir tactile du joueur, les six vagues dans l’ordre, l’annonce de fin du niveau 3, le tir du boss et la victoire après sa défaite. Il accélère l’élimination des vagues et du boss via la fonction normale de dégâts. Il contrôle ensuite le bouton Generate en Standard avec le champ vide. La difficulté d’une partie complète jouée à la main sur téléphone physique reste à évaluer. Les attaques réutilisent les illustrations déjà présentes et ne font aucun appel à un fournisseur IA. Dépense IA de ces essais : 0 USD. [Test reproductible](../../scripts/test-rooftop-campaign.py)

## Shooter Arena en invité, bouton Generate sans description

Sur l’ancienne préproduction (`1b877b5`), Standard choisissait le toit cyberpunk. Si ses images étaient absentes du cache de l’invité, Phaser dessinait des triangles et des caisses sur un dallage uniforme. Le correctif du démarrage avait rendu ce chemin accessible sans lui restituer les illustrations.

Le même chemin charge maintenant les personnages mécaniques de Library First, avec 16 images par atlas, et un toit illustré de 1 536 × 1 152 pixels. Les façades éclairées sont visibles sous les passerelles vitrées. Le joueur porte deux feux cyan. Les drones ont des ailes roses, les blindés des chenilles ambre. Les turbines et les relais matérialisent les abris. En Advanced, « Toit cyberpunk avec des drones » conserve le choix des drones. Le dessin du sol, les reflets et l’éclairage sont calculés avant le déploiement. La pluie utilise au plus 18 particules et respecte la préférence de réduction des animations.

![La même partie en portrait, avant et après le rétablissement du toit cyberpunk](../../public/comparisons/rooftop-mobile.jpg)

Les deux captures montrent une partie créée en invité avec le champ vide, puis rouverte avec le même lien sur les deux builds. La graine `5w4uhexi`, les réglages de la campagne et les positions et dimensions des onze abris sont identiques. Les ennemis se déplacent librement. Le tir par pression brève et le déplacement au joystick ont été vérifiés dans la partie illustrée.

| Parcours sur Chromium tactile émulé, 390 × 844, WebGL logiciel | Temps jusqu’au joueur actif | Cache des textures |
|---|---:|---:|
| Standard, champ vide, première création | 4,24 s | 0 / 10 |
| Même partie, rechargement | 1,25 s | 10 / 10 |
| Lien direct dans un nouveau profil invité | 1,34 s | 0 / 10 |
| Advanced, demande explicite de drones, nouveau profil | 3,56 s | 0 / 10 |

Ce sont des mesures individuelles sur un serveur local. La partie Standard utilise 662 508 octets de fichiers images, dont deux effets déjà présents. Le premier lancement lit les dix ressources dans la bibliothèque embarquée. La relance en retrouve dix dans le cache. Aucune requête au générateur et 0 USD de dépense IA sur ces essais. Le taux de réutilisation sur l’ensemble des joueurs et la fluidité sur téléphone physique restent à mesurer.

## Générer sans description

En Standard, le bouton Generate lance une partie rapide dans le mode choisi. Un essai en invité sur Shooter Arena, cache vide, a reproduit la disparition de toute l’interface. Une mise à jour différée du journal React lisait le nom du dernier monde après son retrait de la liste des candidats. Le journal conserve maintenant le nom au moment de la tentative. La partie peut alors démarrer avec les textures intégrées.

Sur un profil Chromium tactile de 390 × 844, Runner, Action Quest et Shooter Arena ont démarré sans description. Un refus simulé de WebGL après la détection initiale a lancé Runner en Canvas 2D. Un refus des deux moteurs a rendu le formulaire utilisable et une nouvelle tentative a démarré Action Quest. L’écran de chargement attend désormais la première image du monde avec son joueur. Le bouton Back to creator a permis d’annuler une transition retardée puis de relancer Shooter Arena. En Advanced, une description vide affiche la demande de saisie et le prompt « African city and monsters » démarre toujours le marché. Les essais ont coûté 0 USD en IA. Le téléphone de la capture initiale n’a pas été instrumenté.

[Comparaison en Shooter Arena avec le champ vide](empty-prompt.jpg) · [Test mobile reproductible](../../scripts/test-mobile-boot.py)

## Correctif du créateur mobile

« African city and monsters » et « Ville africaine avec des monstres » démarrent un jeu invité en Action Quest, Runner et Shooter Arena. Le choix artistique pour cette demande générale est un marché fictif d’inspiration sahélienne. Le voyageur porte une tunique turquoise et les ennemis sont des bêtes d’argile à cornes. Une demande nommant un autre ennemi disponible, par exemple des araignées, conserve cette espèce. Une ville réelle précise ou une espèce absente de la bibliothèque demande encore des ressources compatibles.

Sur le commit précédent `0d67483`, le créateur signalait deux décors manquants pour cette phrase. Il utilisait tout le prompt comme décor puis retraitait les mots restants. La résolution reconnaît maintenant les expressions géographiques, distingue les créatures et regroupe les termes inconnus par demande. « Underwater city and blue dragons » produit ainsi un décor manquant et un ennemi manquant, chacun nommé une fois.

Les trois plans de rue réemploient le dessin architectural original de Library First. Les boutiques, palmiers et façades partagent une échelle en portrait. L’arène possède un dallage vu du dessus avec une mosaïque, des ombres de palmes et des auvents sur les blocs de collision. Les deux personnages ont chacun des atlas de profil et de dessus. Le correctif ajoute 83 807 octets de textures au catalogue. Le décor de l’arène pèse 41 054 octets.

![Captures du créateur avant et des trois modes après](market-mobile.jpg)

Les quatre créations ont été effectuées en invité dans un même profil Chromium mobile émulé de 390 × 844, avec WebGL logiciel. Les trois premières utilisent le texte anglais identique. La quatrième reformule la demande en français. Le premier lancement se fait avec un cache vide.

| Essai | Éléments servis depuis le cache | Résolution artistique | Clic jusqu’au joueur actif |
|---|---:|---:|---:|
| Runner à froid | 0 / 11 | 122 ms | 2 735 ms |
| Action Quest | 10 / 11 | 167 ms | 1 551 ms |
| Shooter Arena | 4 / 8 | 93 ms | 1 564 ms |
| Runner en français | 11 / 11 | 88 ms | 1 759 ms |

Après amorçage, la réutilisation atteint 25 / 30 éléments (83,3 %). Sur le lot complet, elle atteint 25 / 41 (61,0 %), une lecture simultanée mutualisée étant exclue des succès. La dépense IA mesurée est de 0 USD pour les quatre créations, avec zéro appel fournisseur. Chaque essai a affiché plusieurs frames du joueur et du monstre. Le test a exercé le saut et le tir tactiles. Les intervalles médians entre images sont compris entre 29,6 et 38,0 ms sur ce rendu logiciel. Le p95 atteint 107,1 ms dans le cas le plus lent. La cadence sur téléphone physique reste à mesurer. [Échantillons WebGL](market-webgl.json)

Pour reproduire cette vérification sur le build de préproduction servi en local :

```sh
python scripts/test-advanced-browser.py --url http://127.0.0.1:4216 --out /tmp/pm-market --market --webgl
```

## Qualification des quatre premiers environnements

Le créateur invité assemble quatre environnements jouables en Advanced. Pour reproduire le cas principal, ouvrir `/create`, choisir Action Quest, Runner ou Shooter Arena, choisir Advanced, saisir « Space world aliens », puis Generate. Pour tester une composition différente, saisir « Forest with spiders at night » ou « Volcanic world with skeletons ».

## Comparaison visuelle

Les trois comparaisons emploient le même prompt « Space world aliens », le même mode, un navigateur invité de 1 280 × 800 et un budget IA nul. La branche historique Advanced s’arrête au créateur à froid. Sa capture apparaît dans la première comparaison. Les trois planches de gameplay utilisent donc le véritable parcours Standard de la même révision historique comme témoin jouable. Cette distinction permet de comparer les images tout en gardant visible le résultat réel du test Advanced d’origine.

| Comparaison | Résultat observé |
|---|---|
| [Advanced historique et actuel, cache vide](advanced-cold.jpg) | Le message d’échec laisse place au premier niveau jouable. |
| [Action Quest](quest.jpg) | Astronaute animé, extraterrestres sur les plateformes, relief et station d’observation. |
| [Runner](runner.jpg) | Un extraterrestre animé occupe le véritable emplacement de collision. Les plans de la station défilent à des vitesses distinctes. |
| [Shooter Arena](arena.jpg) | Pont orbital en vue plongeante, marquages affleurants, abris avec collision et ennemis orientés selon leur déplacement. |
| [Forêt nocturne](forest.jpg) | Personnage médiéval, araignées, végétation, spores et éclairage de nuit. |
| [Captures mobiles WebGL](mobile.jpg) | Saut tactile au-dessus d’une araignée dans un glacier et arène volcanique avec squelettes. |

## Architecture livrée

- Base Git `develop/bogdan-baseline-ux` au commit `2dfbdae`. Elle contient le sélecteur Standard/Advanced, les campagnes, le gameplay Phaser et les contrôles historiques. La branche de travail est `preview/advanced-world-art`.
- Cause principale du blocage initial : Advanced cherchait un monde exact dans IndexedDB, puis demandait une génération ou un redessin. L’absence de clé ou le mode cache seul interrompait le parcours avant toute recherche dans les bibliothèques. Le stock spatial Standard associait par ailleurs le héros à un renard en vue latérale.
- Le plan artistique distingue environnement, personnage contrôlé, ennemi, vue, matières du terrain, obstacle, objet, mouvements et ambiance. La vue dépend du mode sélectionné. Les mots ou rôles non couverts sont conservés dans le diagnostic. Les combinaisons admises incluent des paraphrases françaises et anglaises.
- Les mondes complets réutilisent IndexedDB. Les éléments individuels disposent d’un cache persistant adressé par SHA-256, d’un cache de décodage limité à 32 Mio et d’une mutualisation des lectures simultanées. La réutilisation d’une composition conserve les nouveaux réglages de gameplay et le texte du joueur. Sur F5 et dans un nouveau navigateur invité, la scène attend ses propres images.
- La bibliothèque associe les créations PlayMint aux ressources CC0 de Kenney, KayKit et Quaternius déjà importées dans Hybrid Creator. Les fichiers externes sont servis depuis le déploiement. Les composants sont choisis selon le rôle et la perspective. Par exemple, le chevalier et le rôdeur possèdent des atlas de perspectives différentes. [Provenance et licences](../../public/assets/advanced/licenses/SOURCES.md)
- Les panoramas, matières, acteurs et accessoires composés représentent **563 313 octets** de fichiers images pour l’ensemble du catalogue. Un monde ne charge que ses éléments. Les sources graphiques éditables produisent les textures en amont du jeu.
- Le rendu latéral superpose trois plans. Les plans mobiles bouclent horizontalement et suivent le sol. Les clips servent aux déplacements, sauts, attaques et réactions selon le rôle. La caméra fait une courte transition à l’entrée. Les particules sont plafonnées à 22 et respectent le réglage de réduction des animations. Le mode Arena réutilise la texture préparée du sol, sans la recalculer au lancement. Les objets des ennemis abattus tombent dans le groupe de collecte et de collision existant.
- Le chemin Advanced isolé et les routes serveur de préproduction bloquent les appels payants et les écritures vers les services partagés. Standard reste le choix initial. Le lancement Standard d’Action Quest a conservé le même thème, le même prompt et la même texture de personnage sur le témoin et sur la branche.
- Gemma peut traduire des synonymes non résolus via une installation **locale** d’Ollama explicitement activée en développement. La préproduction utilise le dictionnaire local. Pour les éléments manquants, le moteur prépare les rôles et dépendances pour FLUX, PixelLab et Gemini. La préparation Cloudflare reprend le code Hybrid Creator. Le devis reste incomplet si le prix d’une étape est inconnu.

## Coûts et performances

**Dépense IA de ces essais : 0 USD. Appels aux fournisseurs : 0. Nouvel abonnement : 0.** Le coût IA marginal mesuré est de 0 € sur les créations couvertes. Le chiffre exclut hébergement, trafic, stockage et temps de développement. Une moyenne commerciale sur des prompts inconnus reste à mesurer.

Le banc principal a effectué huit créations sur ordinateur, puis deux sur un profil mobile distinct. Chaque profil commençait vide. Chaque création a rechargé le créateur. Les mots, les rôles, le monde et le mode de chaque cas sont conservés dans les relevés. Les lectures simultanées mutualisées sont exclues des succès de cache.

| Échantillon Canvas | Réutilisation des éléments en cache | Du clic à la scène Phaser, médiane | Intervalle entre images, p95 par essai |
|---|---:|---:|---:|
| 8 créations ordinateur | 56 / 82, soit 68,3 % | 593 ms | 16,9 à 19,0 ms |
| 7 créations ordinateur après amorçage | 56 / 71, soit 78,9 % | 582 ms | 16,9 à 19,0 ms |
| 2 créations mobile émulé, second profil | 3 / 19, soit 15,8 % | 736 ms | 23,3 à 41,7 ms |
| Ensemble des 10 créations | **59 / 101, soit 58,4 %** | **593 ms** | 16,9 à 41,7 ms |

La cible de 75 à 90 % est atteinte sur le profil ordinateur déjà amorcé. Le total inclut 38 résolutions en bibliothèque et 4 lectures simultanées mutualisées. Deux créations ont réutilisé le monde complet. Les dix ont démarré dans le mode demandé.

Les mesures locales incluent le chargement du créateur uniquement à partir du clic Generate et s’arrêtent quand le joueur et son corps physique sont disponibles. La transition visuelle vers le jeu suit. Chaque échantillon de fluidité contient 40 intervalles entre événements Phaser `poststep`. Sur les deux parcours WebGL utilisant SwiftShader, les médianes par image étaient de 47,9 et 34,7 ms. Ces mesures décrivent un rendu logiciel sur la machine de test. Elles ne qualifient pas un GPU de téléphone physique.

[Mesures Canvas](benchmark-canvas.json) · [Mesures WebGL](benchmark-webgl.json)

## Vérification et limites

Les tests de gameplay historiques du build passent. Le contrôle de catalogue vérifie les empreintes des fichiers, les douze combinaisons environnement/mode, le refus des conflits et la perspective des acteurs. Dans Chromium, les dix créations Canvas ont vérifié le prompt, le profil, le mode et les textures dynamiques. Des changements de frame joueur et ennemi ont été observés dans chaque essai. Les deux parcours WebGL ont exercé les contrôles tactiles. Une demande de dragons bleus non couverte a laissé le joueur dans le créateur. Deux ouvertures du lien de jeu, dont une sans cache, ont démarré directement avec les textures Advanced.

Le catalogue reconnaît quatre environnements, un vocabulaire borné et des combinaisons de rôles compatibles. Une demande contenant une contrainte graphique inconnue s’arrête avec le détail manquant. Les sorties de fournisseurs payants, les temps de réponse de Gemma réel et les performances d’un appareil physique restent non mesurés. Les quotas, le stockage et la facturation Vercel ne sont pas inclus dans le coût IA.

Pour reproduire les contrôles depuis la branche :

```sh
PM_ART_PREVIEW=1 npm run build
node scripts/test-advanced-library.mjs
npm run preview -- --host 127.0.0.1 --port 4216
```

Dans un autre terminal :

```sh
python scripts/test-advanced-browser.py --url http://127.0.0.1:4216 --out /tmp/pm-advanced-canvas
python scripts/test-advanced-browser.py --url http://127.0.0.1:4216 --out /tmp/pm-advanced-webgl --mobile-only --webgl
node scripts/quote-advanced-art.mjs platformer "Space with dragons"
```

Le devis hors ligne indique le fournisseur, le rôle et les montants calculables selon les tarifs inscrits dans le dépôt. Le plafond autorisé de cette branche est zéro. Une dépense ultérieure nécessite un montant estimé complet, le bénéfice attendu et l’autorisation explicite du propriétaire, dans sa limite de 5 USD.
