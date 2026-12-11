# Bonus agrandis — 11 décembre 2026

## Changement contrôlé

Les symboles transparents sont dimensionnés sur leur silhouette visible, au lieu du rectangle de l’ancien boîtier. Les PNG restent strictement identiques à V2. Dans la démo samouraï, la plus grande dimension visible atteint **42 unités** pour les bonus préplacés et **47 unités** pour les drops. Les corps de collision suivent désormais ces silhouettes. Les objets de points ordinaires restent à **35 × 20 unités visibles**.

## Résultats locaux

Contrôle Phaser à 390 × 844 avec les neuf PNG Gemini déjà vérifiés. La colonne Avant reprend les PNG V2 et les échelles enregistrées précédemment ; la colonne Agrandis utilise le dimensionnement actuel.

| Type | Ancienne silhouette (largeur × hauteur) | Nouvelle silhouette | Effet par recouvrement Arcade |
|---|---:|---:|---|
| heart | 18 × 14,4 | 42 × 33,6 | Vie 2 → 3 |
| shield | 15,6 × 16,8 | 39 × 42 | Bouclier activé |
| gem | 18 × 13,2 | 42 × 30,8 | +100 points |
| melee | 15,6 × 16,8 | 39 × 42 | Arme melee, durée de 15 s |
| ember | 24,84 × 18,8 | 47 × 35,57 | Arme ember, durée de 15 s |
| arc | 24,84 × 18,8 | 47 × 35,57 | Arme arc, durée de 15 s |
| energy | 13,43 × 17,46 | 36,15 × 47 | Vie 2 → 3 |

Les sept contrôles passent. Les collisions correspondent aux nouvelles silhouettes, les pixels et la transparence sont conservés. Aucun `/api/art`, aucune requête externe ou mutation réseau, aucune erreur.

![Comparaison des mêmes symboles à leur ancienne et nouvelle taille](playtests/collectibles-agrandis-20261211.png)

![Cœur agrandi au-dessus de la plateforme dans la scène Phaser mobile](playtests/collectibles-agrandis-scene-20261211.png)

Les symboles sont nettement plus lisibles sur la planche. Le cœur reste séparé de la plateforme, sans coupe ni chevauchement gênant visible dans cette capture.

## Portée

Les objets sont placés de façon déterministe sur le joueur pour laisser les callbacks Arcade réels appliquer les effets. Ce contrôle vérifie l’activation du bouclier, pas l’absorption d’un coup. Il couvre ces sept bonus en plateforme, sans parcours complet, autre mode ou nouvelle génération Gemini.

[Mesures et résultats détaillés](collectibles-agrandis-20261211.json).
