# « Cyborg war » depuis le créateur invité

Même prompt, mode Shooter Arena, profil Advanced et fenêtre tactile de 390 × 844. À gauche, la version `444c226` traitait la demande comme un lieu inconnu. À droite, la partie ouverte par le bouton Generate utilise deux factions de cyborgs animés. Le décor et les obstacles proviennent de la bibliothèque de toits industriels.

| Avant | Après |
|---|---|
| ![Le créateur reste bloqué et affiche des noms de textures](avant.png) | ![L’éclaireur au cœur de l’arène et les adversaires qui entrent par ses bords](shooter.jpg) |

## Vérifications sur mobile

Mesures d’une exécution Chromium mobile en WebGL sur la préproduction compilée localement. Le démarrage correspond au délai entre le clic et l’apparition du joueur doté de sa physique dans Phaser. Les deux modes latéraux réutilisent les bâtiments et les plateformes de la ville néon.

| Mode et saisie | Démarrage | Résolution des images | Images distinctes de l’animation du joueur et de l’ennemi observées sur 40 ticks | Appels IA |
|---|---:|---:|---:|---:|
| Shooter Arena · Cyborg war | 1,95 s | 149 ms | 7 et 6 | 0 |
| Action Quest · Cyborg war | 1,97 s | 88 ms | 3 et 4 | 0 |
| Runner · Cyborg war | 1,47 s | 76 ms | 7 et 4 | 0 |
| Shooter Arena · Guerre des cyborgs, cache exact | 0,96 s | 49 ms | 7 et 6 | 0 |

[Capture Action Quest](quest.jpg) · [Capture Runner](runner.jpg)

La recherche choisit une scène compatible avec les personnages lorsque le joueur laisse le lieu ouvert. Un lieu demandé explicitement reste prioritaire. Le contrôle négatif « Cyborg war in a submerged opal observatory » conserve le texte et expose le besoin de nouveaux décors sous le champ de saisie. Les deux planches de cyborgs restent résolues dans le plan de génération. Le contrôle des dépenses de la préproduction reste actif.

Reproduction avec le build local `PM_ART_PREVIEW=1 npm run build` et le test `python scripts/test-advanced-browser.py --cyborgs --webgl --mobile-only --url http://127.0.0.1:4262 --out /tmp/pm-cyborg-check` lorsque le serveur de preview écoute sur ce port.
