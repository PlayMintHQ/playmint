"""Frozen offline acceptance cases. Expectations are authored independently of the engine."""
MODES = ('platformer', 'runner', 'shooter')
WORLDS = [
    ('forest', 'the forest', 'la forêt'), ('lava', 'the volcano', 'le volcan'),
    ('ice', 'the glacier', 'le glacier'), ('space', 'outer space', "l’espace"),
    ('sahel', 'the African market', 'le marché africain'), ('ruins', 'the ancient ruins', 'les ruines antiques'),
    ('neoncity', 'the futuristic city', 'la ville futuriste'), ('dungeon', 'the dungeon', 'le donjon'),
    ('frostwood', 'the snowy forest', 'la forêt enneigée'), ('rooftop', 'the cyberpunk rooftops', 'les toits cyberpunk'),
]
CAST = [
    ('robot', 'robots', 'des robots'), ('cyborg', 'cyborgs', 'des cyborgs'),
    ('ninja', 'ninjas', 'des ninjas'), ('skeleton', 'skeletons', 'des squelettes'),
    ('alien', 'aliens', 'des extraterrestres'), ('spider', 'spiders', 'des araignées'),
]
cases = []
def add(group, lang, prompt, expected, modes=MODES, *, kind='create', reserve=False, ui=()):
    for mode in modes:
        target = expected(mode) if callable(expected) else dict(expected)
        cases.append(dict(id=f'C{len(cases)+1:04}', group=group, lang=lang, prompt=prompt, mode=mode,
                          kind=kind, expected=target, reserve=reserve, ui=mode in ui))

def available(world, mode):
    return mode == 'shooter' if world == 'rooftop' else mode != 'shooter' or world not in ('neoncity','dungeon','frostwood')

def scene(world, **fields):
    return lambda m: dict(world=world, **fields) if available(world,m) else dict(block=True)

for w,en,fr in WORLDS:
    for i,(foe,plural,plural_fr) in enumerate(CAST):
        for lang,text in [('EN', f'{en.capitalize()} with {plural} and crystals at night.'),
                          ('FR', f'{fr.capitalize()} avec {plural_fr} et des cristaux de nuit.')]:
            add('setting-cast',lang,text,scene(w,enemy=foe,collectible='gem',atmosphere='night'),
                ui=('platformer',) if w=='dungeon' and i==1 and lang=='FR' else ())
        for lang,text in [('EN',f"I'd like to play as an astronaut in {en} fighting {plural}."),
                          ('FR',f"Je voudrais incarner un astronaute dans {fr} et affronter {plural_fr}.")]:
            add('role-binding',lang,text,scene(w,player='astronaut',enemy=foe),
                ui=('shooter',) if w=='sahel' and i==0 and lang=='FR' else ())
    for lang,text,fields in [
        ('EN',f'{en.capitalize()} with enemies that can attack and 5 hearts.',dict(enemyAttacks=True,playerHearts=5)),
        ('FR',f'{fr.capitalize()} avec 5 cœurs et des ennemis qui attaquent.',dict(enemyAttacks=True,playerHearts=5)),
        ('EN',f'{en.capitalize()}, three levels.',dict(levelCount=3)),
        ('FR',f'{fr.capitalize()}, deux niveaux.',dict(levelCount=2)),
        ('EN',f'{en.capitalize()} without a boss.',dict(bossEnabled=False)),
        ('FR',f'{fr.capitalize()} sans boss.',dict(bossEnabled=False)),
    ]:
        # Runner has no bosses. The director can satisfy the negative constraint by construction.
        def gameplay(m, w=w, fields=fields):
            if not available(w,m) or 'playerHearts' in fields and m=='runner': return dict(block=True)
            return dict(world=w, **({} if m=='runner' and 'bossEnabled' in fields else fields))
        add('mechanics',lang,text,gameplay,ui=('platformer',) if w=='space' and lang=='FR' and 'playerHearts' in fields else ())
    for lang,text in [
        ('EN',f'Explore {en} with icy platforms and pine trees.'),
        ('FR',f'Traverse {fr} avec des plateformes de glace et des sapins.')]:
        add('composition',lang,text,lambda m: dict(world=w,platform='ice-ledge',scenery_pine_tree='pine-tree') if m!='shooter' and available(w,m) else dict(block=True),
            ui=('runner',) if w=='ruins' and lang=='EN' else ())
    for lang,text in [
        ('EN',f'{en.capitalize()} with robots made of folded paper.'),
        ('FR',f'{fr.capitalize()} avec des ninjas en verre soufflé.'),
        ('EN',f'Play as an invisible pangolin in {en}.'),
        ('FR',f'Dans {fr}, je veux des ours à six pattes.')]:
        add('missing-art',lang,text,dict(block=True),ui=('shooter',) if w=='ice' and 'pangolin' in text else ())

# Quick Edit always starts from the same existing forest game with spiders.
for foe,plural,plural_fr in CAST:
    for lang,text,role in [
        ('EN',f'Replace the enemies with {plural}.','enemy'), ('FR',f'Remplace les ennemis par {plural_fr}.','enemy'),
        ('EN',f'I want a {foe} as my hero.','player'), ('FR',f"J'aimerais incarner un {foe if foe not in ('spider','skeleton') else {'spider':'araignée','skeleton':'squelette'}[foe]}.",'player'),
        ('EN',f'Make it night and replace the enemies with {plural}.','both'),
        ('FR',f'Remplace les ennemis par {plural_fr} et mets la nuit.','both'),
        ('EN',f'Replace the enemies with {plural} and invent a flying piano.','unsupported'),
    ]:
        exp=({'block':True} if role=='unsupported' else {'enemy':foe,'quickLighting':'night'} if role=='both' else {role:foe})
        add('edit-cast',lang,text,exp,kind='edit',ui=('platformer',) if foe=='robot' and role=='both' and lang=='FR' else ())
for lang,text,expected,ui in [
    ('EN','I want a Knight as hero',lambda m:{'block':True} if m=='shooter' else {'player':'knight'},('platformer','shooter')),
    ('FR','Active les projectiles',lambda m:{'actionProjectileEnabled':True} if m=='platformer' else {'block':True},('platformer',)),
    ('EN','Make it day and give me 6 hearts',lambda m:{'block':True} if m=='runner' else {'quickLighting':'day','playerHearts':6},('runner',)),
    ('FR','Vitesse du joueur à 320',lambda m:{{'shooter':'shooterMoveSpeed','platformer':'actionWalkSpeed','runner':'runSpeed'}[m]:320},()),
    ('EN','Disable enemy attacks',lambda m:{'block':True} if m=='runner' else {'enemyAttacks':False},()),
    ('EN','Add acid pools',lambda m:{'shooterHazard':'acid'} if m=='shooter' else {'block':True},('shooter',)),
    ('FR','Mets la nuit et crée une rivière de mercure',{'block':True},('platformer',)),
    ('EN','Replace coins with gems',{'collectible':'gem'},()),
    ('FR','Remplace les ennemis par des robots volants invisibles',{'block':True},()),
]:
    add('edit-controls',lang,text,expected,kind='edit',ui=ui)

for lang,text,exp in [
    ('EN','Space world aliens',scene('space',enemy='alien')),
    ('EN','Forest with spiders',scene('forest',enemy='spider')),
    ('EN','Cyborg war',lambda m:dict(world='rooftop' if m=='shooter' else 'neoncity', player='cyborg',enemy='cyborg')),
    ('FR','Ville africaine avec des monstres',scene('sahel',enemy='kilnbeast')),
]:
    add('known-reference',lang,text,exp,ui=('shooter',) if text=='Cyborg war' else ())

# Free-form reserve, separate from the templates used for diagnosis.
for lang,text,target,ui in [
 ('FR',"Dans les ruines antiques, j’incarne un ninja face à des robots.",scene('ruins',player='ninja',enemy='robot'),('platformer',)),
 ('EN',"Let me play as a cyborg. In the forest, I face spiders at night.",scene('forest',player='cyborg',enemy='spider',atmosphere='night'),('runner',)),
 ('FR',"J'aimerais un jeu dans le donjon, avec des squelettes et des pièces.",scene('dungeon',enemy='skeleton',collectible='coin'),()),
 ('EN','A traveler fights ninjas in the African city.',scene('sahel',player='traveler',enemy='ninja'),('shooter',)),
 ('FR','Un astronaute traverse les ruines verdoyantes avec des cristaux et des extraterrestres.',scene('ruins',player='astronaut',enemy='alien',collectible='gem'),()),
 ('EN','At night, an astronaut crosses the glacier fighting cyborgs.',scene('ice',player='astronaut',enemy='cyborg',atmosphere='night'),()),
 ('FR','Des robots dans la forêt, trois niveaux et aucun boss.',lambda m:dict(world='forest',enemy='robot',levelCount=3,**({} if m=='runner' else {'bossEnabled':False})),()),
 ('EN','Fight spiders on the cyberpunk rooftops and collect coins.',scene('rooftop',enemy='spider',collectible='coin'),()),
 ('FR','Sur les toits cyberpunk, je veux incarner un cyborg et affronter des ninjas.',scene('rooftop',player='cyborg',enemy='ninja'),()),
 ('EN','Play as a robot against skeletons in the volcano, with gems.',scene('lava',player='robot',enemy='skeleton',collectible='gem'),()),
 ('EN','Outer space. Play as an alien, against other aliens.',scene('space',player='alien',enemy='alien'),()),
 ('FR','Dans le volcan, incarne un robot contre des robots.',scene('lava',player='robot',enemy='robot'),('shooter',)),
 ('EN','I want a forest where robots throw boomerangs.',{'block':True},()),
 ('FR','Un observatoire sous-marin en opale, peuplé de cyborgs.',{'block':True},('runner',)),
 ('EN','A flooded African market where the hero swims between rooftops.',{'block':True},()),
 ('FR','Une forêt sans gravité avec des chevaliers de papier.',{'block':True},()),
 ('EN','Glacier with spiders and a companion lava fox.',{'block':True},()),
 ('FR','Une ruche de cristal en apesanteur.',{'block':True},()),
 ('EN','A skeletal mage in a dungeon with ninjas.',scene('dungeon',player='skeletal-mage',enemy='ninja'),()),
 ('FR','Dans une ville futuriste, jouer comme un ninja contre des extraterrestres.',scene('neoncity',player='ninja',enemy='alien'),()),
]:
    add('free-prose',lang,text,target,reserve=True,ui=ui)
assert len({(c['kind'],c['mode'],c['prompt']) for c in cases})==len(cases)
if __name__=='__main__':
    from collections import Counter
    print(len(cases),len({c['prompt'] for c in cases}),Counter(c['group'] for c in cases))
