"""Fresh mobile challenges. One selected mode per instruction, no Cartesian expansion."""
descriptions=[
('FR','runner',"Un astronaute traverse le marché africain de nuit avec des cyborgs et des pièces.",dict(world='sahel',player='astronaut',enemy='cyborg',atmosphere='night',collectible='coin')),
('EN','shooter',"I want to play as a ninja in the ancient ruins and fight robots.",dict(world='ruins',player='ninja',enemy='robot')),
('FR','platformer',"Dans le donjon, incarne une araignée contre des ninjas, avec des plateformes de glace.",dict(world='dungeon',player='spider',enemy='ninja',platform='ice-ledge')),
('EN','platformer',"A knight explores the snowy forest with spiders, a stone gate and gems.",dict(world='frostwood',player='knight',enemy='spider',exit_exit='stone-gate',collectible='gem')),
('EN','runner',"Play as a robot in the volcano, fight ninjas, collect coins.",dict(world='lava',player='robot',enemy='ninja',collectible='coin')),
('FR','shooter',"Dans l’espace, incarne un extraterrestre contre des squelettes avec 6 cœurs.",dict(world='space',player='alien',enemy='skeleton',playerHearts=6)),
('EN','platformer',"A skeletal rogue crosses the dungeon with aliens and a space airlock.",dict(world='dungeon',player='skeletal-rogue',enemy='alien',exit_exit='airlock')),
('FR','runner',"Une voyageuse traverse les ruines antiques avec des robots et des sapins.",dict(world='ruins',player='traveler',enemy='robot',scenery_pine_tree='pine-tree')),
('EN','shooter',"Cyberpunk rooftops at night with drones that can also attack, two stages before the final boss.",dict(world='rooftop',enemy='drone',levelCount=2,enemyAttacks=True,atmosphere='night')),
('FR','platformer',"Je voudrais jouer comme un robot dans la forêt, avec des extraterrestres et des cristaux.",dict(world='forest',player='robot',enemy='alien',collectible='gem')),
('EN','shooter',"A ranger fights skeletons on the glacier. No boss.",dict(world='ice',player='ranger',enemy='skeleton',bossEnabled=False)),
('FR','runner',"Un ninja traverse la ville futuriste avec des plateformes de lave et des cyborgs.",dict(world='neoncity',player='ninja',enemy='cyborg',platform='lava-ledge')),
('EN','runner',"A postal courier races across the backs of giant migrating turtles.",None),
('FR','shooter',"Des automates en porcelaine défendent une gare Belle Époque sous la verrière.",None),
('EN','platformer',"A blind cave fish explores a flooded planetarium using rings of sound.",None),
('FR','runner',"Une apprentie horlogère saute entre les aiguilles d’une cathédrale mécanique.",None),
('EN','shooter',"Moth pilots defend a hanging lantern festival from origami wasps.",None),
('FR','platformer',"Un renard polaire traverse une serre abandonnée où les plantes poussent à l’envers.",None),
('EN','runner',"Deliver hot soup through a night train while the dining cars come apart.",None),
('FR','shooter',"Des golems de sel patrouillent un port submergé par une marée violette.",None),
('EN','platformer',"A glassblower navigates a coral archive with a seahorse companion.",None),
('FR','runner',"Une mécanicienne saute entre des moulins flottants au-dessus des rizières.",None),
('EN','shooter',"Cell-sized submarines duel inside a glowing drop of pond water.",None),
('FR','platformer',"Une astronaute explore un astéroïde creusé de vitraux avec des méduses de cuivre.",None),
]
edits=[
('FR','platformer',"Remplace les ennemis par des cyborgs et donne-moi 7 cœurs.",dict(enemy='cyborg',playerHearts=7)),
('EN','shooter',"Make it night and set projectile speed to 520.",dict(quickLighting='night',shooterProjectileSpeed=520)),
('EN','runner',"Replace the player with a ninja and make it night.",dict(player='ninja',quickLighting='night')),
('FR','shooter',"Remplace les ennemis par des pantins à fils en cuivre.",None),
('EN','platformer',"Make it night and let my shadow detach and solve puzzles.",None),
('FR','runner',"Transforme les plateformes en nuages qui se divisent à chaque saut.",None),
]
cases=[dict(id=f'F{i:02}',group='open-mobile',lang=lang,mode=mode,prompt=prompt,expected=exp or dict(block=True),
            kind='create' if i<=len(descriptions) else 'edit',reserve=True,ui=True)
       for i,(lang,mode,prompt,exp) in enumerate(descriptions+edits,1)]
