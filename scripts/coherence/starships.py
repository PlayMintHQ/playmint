"""The reported prompt, new compositions, and vessel requests that need different art."""
examples = [
    ('create','platformer','Space ship world',dict(world='starship',player='astronaut',enemy='alien',
        background_far='starship-orbit',background_mid='starship-hull',background_near='starship-consoles',
        floor='starship-deck',platform='starship-catwalk',exit_exit='airlock')),
    ('create','runner','Inside a starship with robots and crystals',dict(world='starship',
        enemySheet='robot-space-side',obstacle='robot-space-side',collectible='gem')),
    ('create','shooter','À bord d’un vaisseau spatial avec des extraterrestres',dict(world='starship',
        enemy='alien',background_far='space-arena',cover='rooftop-turbine')),
    ('create','platformer','A knight inside a spaceship with icy platforms and spiders at night',
        dict(world='starship',player='knight',enemy='spider',platform='ice-ledge',atmosphere='night')),
    ('edit','platformer','Change this into a space ship world',dict(world='starship',background_mid='starship-hull',sourcePrompt='space ship')),
    ('create','platformer','Play as a spaceship',dict(block=True)),
    ('create','shooter','Fight spaceships in space',dict(block=True)),
    ('create','platformer','Inside a starship made of glass',dict(block=True)),
    ('create','runner','A pirate ship in space',dict(block=True)),
]
cases = [dict(id=f'S{i:02}',kind=k,mode=m,prompt=p,expected=e,ui=True)
         for i,(k,m,p,e) in enumerate(examples,1)]
cases[0].update(entry='/',replay=True)
