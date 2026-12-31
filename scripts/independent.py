"""Reconstruct Meridian independently of the application and JS math library."""
from pathlib import Path
from math import exp, floor, sqrt, isclose
import json
pack = json.loads(Path('evidence/meridian.json').read_text(encoding='utf8'))
world = pack['publication']['world']
stations = {s['id']:s for s in world['stations']}
latest = {}
for event in pack['events']:
    cmd = event['command']
    if cmd['action']=='report':
        latest[cmd['station']] = cmd
    weights = {}
    for body in world['hypotheses']:
        p = body['weight']
        for site, reading in latest.items():
            if reading['kind']=='CLOUD':
                continue
            s = stations[site]
            r, d = body['radius'], abs(body['centre']-s['y'])
            if reading['kind']=='MISS':
                p *= .98 if d>=r else .02
            elif d>=r:
                p *= .02
            else:
                half = sqrt((r-d)*(r+d))
                errors = [reading[key]-s['clock']-floor((s['x']+sign*half)*1000/world['speed']+.5)
                          for key,sign in [('start',-1),('end',1)]]
                p *= .98*exp(-sum(e*e for e in errors)/80000)
        weights[body['id']] = p
    posterior = {key:value/sum(weights.values()) for key,value in weights.items()}
    assert abs(sum(posterior.values())-1)<1e-6
    print(event['version'],posterior)
for h in pack['publication']['posterior']:
    assert isclose(h['p'],posterior[h['id']],rel_tol=1e-10,abs_tol=1e-15)
print('Independent final distribution verified')
