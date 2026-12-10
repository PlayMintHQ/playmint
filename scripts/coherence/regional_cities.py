"""Reported urban setting and cross-world composition, exercised through the guest creator."""
examples=[
    ('platformer','Ninja in japan city',dict(world='japan',player='ninja',enemySheet='ninja-rival-side',
        background_far='japan-sky',background_mid='japan-mid',background_near='japan-near',platform='japan-ledge')),
    ('runner','Ninja in japan city',dict(world='japan',player='ninja',obstacle='ninja-rival-side')),
    ('shooter','Ninja in japan city',dict(world='japan',player='ninja',background_far='japan-arena',cover='japan-cover',enemySheet='ninja-rival-top')),
    ('platformer','Un ninja dans une ville au Japon avec des robots et des cristaux de nuit.',
      dict(world='japan',player='ninja',enemy='robot',collectible='gem',atmosphere='night')),
    ('runner','An astronaut in a Japanese town with spiders and icy platforms.',
      dict(world='japan',player='astronaut',enemy='spider',platform='ice-ledge')),
    ('platformer','Un chevalier dans les ruines antiques avec des plateformes japonaises et des squelettes.',
      dict(world='ruins',player='knight',enemy='skeleton',platform='japan-ledge')),
    ('shooter','Ville japonaise avec des monstres',dict(world='japan',enemy='skeleton',background_far='japan-arena')),
    ('platformer','Ninja in a submerged Japanese city',dict(block=True)),
    ('runner','Ninja in a neon Japanese city with flying taxis',dict(block=True)),
    ('platformer','Ninja in a city in Brazil',dict(block=True)),
]
cases=[dict(id=f'J{i:02}',kind='create',mode=m,prompt=p,expected=e,ui=True) for i,(m,p,e) in enumerate(examples,1)]
