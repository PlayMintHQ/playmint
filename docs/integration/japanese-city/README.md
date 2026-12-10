# « Ninja in japan city » en Advanced

Sur le build `4c60a77`, le formulaire invité reconnaissait le ninja comme personnage jouable, puis bloquait sur le lieu « japan city ». L’audio régional, le portail torii et les animations du ninja existaient. La bibliothèque Advanced ne fournissait pas de décor urbain japonais jouable. Avec les fournisseurs désactivés, le moteur s’arrêtait avant Phaser. Ce texte manquait au corpus de cohérence précédent.

Le correctif réutilise le ninja animé dans les deux perspectives, le relief, les repères de fin de niveau et la sélection audio existants. La bibliothèque contient désormais des couches de ville en bois et tuiles, une lanterne de pierre, des sols et plateformes indépendants, une cour en vue du dessus et ses abris. Cette interprétation artistique représente un quartier japonais traditionnel. Une demande explicite de métropole moderne ou submergée conserve ses contraintes.

Le résolveur lie les variantes de « ville » à la région en anglais et en français. Les sujets, horaires, matériaux et mécaniques restent séparés. Une ville japonaise accepte ainsi un astronaute, des araignées et des plateformes de glace. À l’inverse, les plateformes japonaises peuvent être réutilisées dans une scène de ruines. La création passe par Hybrid Creator et par le cache normal.

## Vérifications

| Parcours sur les builds compilés en Chromium mobile invité | Résultat observé |
|---|---|
| Même texte, Action Quest, build précédent | Refus sur le décor, description conservée |
| Même texte, Action Quest, Runner et Shooter Arena, build corrigé | Trois parties lancées, vue et personnage conformes au mode |
| Quatre combinaisons supplémentaires de langue, héros, ennemis, objets, plateformes et éclairage | Quatre parties lancées avec les éléments demandés |
| Ville japonaise submergée, ville japonaise néon avec taxis volants, ville au Brésil | Trois demandes conservées avec un message de disponibilité |
| Seconde création identique dans le même navigateur | Restauration exacte depuis le cache |
| Déplacement, tir tactile, édition en cours de partie | Le joueur avance, le projectile apparaît, les ennemis deviennent des robots et la ville passe à la nuit |

Le test des abris a également détecté que Shooter Arena remplaçait un visuel compatible par une dalle générique. La scène utilise maintenant directement le visuel interne qualifié pour la vue du dessus. Le banc mobile signale désormais une assertion échouée même si elle ne contient aucun message.

Les dix parcours ciblés ont produit sept créations et trois refus attendus. Les 1 305 cas du corpus historique conservent leurs décisions attendues. Les suites moteur, gameplay et fournisseurs simulés passent. Aucun appel IA réel. Coût IA de l’intervention : **0 $**. Ces vérifications couvrent les combinaisons citées ; la bêta doit encore mesurer les demandes libres avec génération de nouveaux visuels.

[Comparaison sur le même formulaire et le même texte](avant-apres.webp)
