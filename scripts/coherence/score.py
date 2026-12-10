def grade(c,r):
    expected=c['expected']
    if expected.get('block'):
        return '' if r['state']=='blocked' else 'Expected the whole unsupported request to be blocked'
    if r['state']!='applied':return r.get('reason') or r['state']
    f=r['fields']
    checks=dict(expected)
    if c['kind']=='edit':checks.setdefault('world','forest')
    for k in ('player','enemy'):
        if species:=expected.get(k):
            view='top' if c['mode']=='shooter' else 'side'
            world=checks['world']
            if species in ('drone','tank') and world=='rooftop':sheet='rooftop-'+species
            elif species=='robot' and world=='rooftop':sheet='rooftop-player' if k=='player' else 'rooftop-robot'
            elif species=='robot' and world in ('forest','ice','lava','space','sahel'):sheet=f'robot-{world}-{view}'
            else:sheet=('cyborg-scout' if species=='cyborg' and k=='player' else species)+'-'+view
            checks[k+'Sheet']=sheet
    return ', '.join(f'{k}: expected {v}, got {f.get(k)}' for k,v in checks.items() if f.get(k)!=v)
