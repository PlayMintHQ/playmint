# Bonus transparents — 11 décembre 2026

## Demande et changement

Après la première correction des fonctions, l'utilisateur demande explicitement de retirer le fond gris derrière les objets. Il s'agissait du boîtier Gemini conservé sous les signes, auquel s'ajoutait un disque sombre.

Les bonus fonctionnels affichent maintenant uniquement leurs symboles sur fond transparent : cœur, bouclier, diamant, épée, lame/flamme, lame/éclair et batterie. Le dessin du boîtier et les disques ont été supprimés. Une nouvelle clé de texture `pickup-symbol-v2` évite de reprendre les rendus V1 conservés en mémoire.

Ces symboles sont dessinés par le moteur. Ils ne sont pas présentés comme de nouvelles images Gemini générées pour chaque objet. L'image du monde demeure validée et sert de référence aux dimensions/collisions ainsi qu'aux objets de points ordinaires, qui n'étaient pas l'arrière-plan des symboles signalé dans la capture.

## Vérification

![Ancien support et nouveaux symboles transparents, rendus dans Phaser à 390 pixels](playtests/collectibles-transparents-20261211.png)

Le contrôle local utilise les neuf PNG Gemini déjà disponibles. Les PNG de la première correction sont conservés pour la colonne Avant ; la colonne Après provient du moteur corrigé.

- Les sept fichiers ont des bords transparents et aucun pixel visible dans les bandes latérales de l'ancien boîtier.
- Les dimensions, origines, offsets et collisions restent strictement identiques à la première correction.
- Les sept recouvrements Arcade passent : cœur/énergie +1 vie, bouclier activé, gemme +100 points, armes melee/ember/arc équipées avec leur durée de 15 secondes.
- Aucun appel `/api/art`, aucune requête externe et aucune erreur pendant ce contrôle. Aucune nouvelle génération n'a été effectuée.
- ESLint ciblé et compilation avec les suites préalables passent.

[Résultats détaillés](collectibles-transparents-20261211.json). Les tests utilisateur de retouche des vies et de rechargement sont déjà confirmés et ne sont pas redemandés.
