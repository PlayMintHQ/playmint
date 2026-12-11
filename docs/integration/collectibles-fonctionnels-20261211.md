# Collectibles : correspondance visuelle et fonctionnelle — 11 décembre 2026

## Problème constaté

L'utilisateur signale que les objets à ramasser paraissent étranges et ne correspondent pas à leur fonction. La scène samouraï du build `96067b2` et le code confirment la cause : `pickupTexture()` et `combatPickupTexture()` renvoyaient toujours `dyn_collectible` sous la politique Gemini. Cœur, bouclier, gemme et armes reprenaient donc le même boîtier bleu, sans teinte propre. Le moteur appliquait pourtant des effets différents.

## Correction

L'objet Gemini du monde est conservé. Un symbole fonctionnel explicite est superposé pour chaque bonus :

| Fonction | Symbole |
|---|---|
| Soin | Cœur rose |
| Protection | Bouclier bleu |
| Bonus de 100 points | Diamant |
| Power Sword | Épée |
| Ember Blade | Épée avec flamme |
| Arc Blade | Épée avec éclair |
| Energy cell | Batterie/énergie |
| Triple Shot / Rapid Fire / Piercing Shot | Symboles de tir distincts |

Le signe d'énergie reste polyvalent : le moteur soigne si nécessaire, sinon protège lorsque possible, sinon donne des points. Les objets de score ordinaires conservent leur image Gemini sans signe supplémentaire.

Ce sont des indications fonctionnelles dessinées par le moteur sur une image existante, et non de nouvelles illustrations Gemini générées par type. La qualification de l'image de base demeure obligatoire ; aucun actif de secours n'a été ajouté. Le cache des textures distingue l'empreinte et l'identité de la source, le mode, la famille artistique, la palette et le type. Les données sauvegardées et les images originales restent inchangées.

![Comparaison Phaser à 390 pixels de large](playtests/collectibles-fonctionnels-20261211.png)

## Vérifications

La compilation et ses suites préalables passent, ainsi qu'ESLint ciblé et le contrat existant Gemini/cache. Les tests de contrat utilisent des fournisseurs simulés, sans dépense.

Le contrôle visuel local utilise le vrai moteur Phaser et les neuf PNG Gemini originaux de la démo, dont les empreintes ont été vérifiées. À une largeur de 390 pixels, les signes du cœur, du bouclier, du diamant, de l'épée et de l'énergie sont reconnaissables. La flamme et l'éclair restent de plus petits détails ; leur distinction est observée à l'arrêt, sans prétendre avoir mesuré leur reconnaissance en action rapide.

Sept objets ont été déplacés sur le joueur pour laisser les vrais callbacks de recouvrement Arcade appliquer leur effet, sans appeler directement `collect()` ou `equip()` :

- cœur : vie 2 → 3 ;
- bouclier : protection désactivée → activée ;
- gemme : score 0 → 100 ;
- melee, ember et arc : arme correspondante équipée avec environ 15 secondes restantes ;
- énergie : vie 2 → 3.

Pour ces sept types, taille, échelle, origine, offsets et géométrie des collisions sont strictement identiques avant/après, mesurés aux mêmes coordonnées. La texture non marquée demeure identique octet pour octet. Les sept rendus marqués possèdent des empreintes distinctes.

**Aucun appel `/api/art`, aucune requête externe et aucune erreur dans ce contrôle local.** Aucune nouvelle génération, aucune augmentation de budget et aucune modification de production. Les symboles de tir utilisent le même raccord, mais cette vérification de gameplay porte sur les sept objets de la scène Action Quest ; elle ne constitue pas un nouveau parcours Shooter complet.

Les données observées sont conservées dans [le rapport JSON](collectibles-fonctionnels-20261211.json). Cette correction ne résout pas les rejets de génération des nouveaux scénarios documentés dans [l'échantillon Gemini](echantillon-reel-20261211.md).

## Contrôle après déploiement

La prévisualisation protégée [playmint-6az9llpce](https://playmint-6az9llpce-floriandjondo-7216s-projects.vercel.app/create?replay=qualified&mode=platformer&style=cinematic&boss=off&prompt=Samurai%20in%20modern%20city%20with%20monsters) sert le commit `36285255ef4960dd1077a6564b55f666f84f7884`. Une ouverture Quick Start confirme les quatre bonus préplacés avec des signes différents et les points ordinaires sans modification. Les neuf empreintes originales sont inchangées ; les quatre textures marquées déployées sont identiques octet pour octet aux rendus locaux.

Ce contrôle distant utilise un navigateur mobile émulé : un Quick Start, zéro Generate, zéro requête `/api/art`, zéro mutation et zéro erreur. Les effets ont été vérifiés dans la scène Phaser locale décrite plus haut ; ils n'ont pas fait l'objet d'une deuxième campagne distante complète.
