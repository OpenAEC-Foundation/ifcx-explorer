"""Technical pile input curation; no original document content is distributed."""
from collections import Counter
from math import hypot, isfinite

def pair_force_annotations(piles, labels, tolerance=.01):
    unique={}
    for item in labels:
        number=item['number']
        if number in unique and unique[number]!=item:raise ValueError('Conflicting pile label')
        unique[number]=item
    labels=sorted(unique.values(),key=lambda r:r['number'])
    if len(labels)!=len(piles) or not piles:raise ValueError('Incomplete load coverage')
    offsets=Counter((round(l['xy'][0]-p['xy'][0],2),round(l['xy'][1]-p['xy'][1],2)) for l in labels for p in piles)
    candidates=[]
    for (dx,dy),count in offsets.items():
        if count!=len(piles):continue
        result=[]
        for l in labels:
            matches=[p for p in piles if hypot(l['xy'][0]-p['xy'][0]-dx,l['xy'][1]-p['xy'][1]-dy)<=tolerance]
            if len(matches)!=1:break
            result.append({**l,'id':matches[0]['id'],'drawingXyMm':matches[0]['xy']})
        if len(result)==len(piles) and len({r['id'] for r in result})==len(piles):candidates.append(result)
    if len(candidates)!=1:raise ValueError('No unique common label registration')
    return candidates[0]

def checked_registration(pairs,tolerance=.01):
    if len(pairs)<3:raise ValueError('Insufficient controls')
    x,y=pairs[0];tx=y[0]+x[1];ty=y[1]-x[0]
    if any(hypot(-a[1]+tx-b[0],a[0]+ty-b[1])>tolerance for a,b in pairs):raise ValueError('Source/model registration mismatch')
    return [[0,-1,tx],[1,0,ty],[0,0,1]]

def synthetic_capacities(cpts,sizes,levels,design_loads=(378,)):
    if not all(isfinite(x) for x in [*cpts,*sizes,*levels]):raise ValueError('Non-finite input')
    base=max(design_loads)*1.15
    return [{'cptId':c,'diameterMm':s,'tipNapM':z,'resistanceKn':round((base+28*(-z-20))*(s/219)**1.5*(.98+.004*c),2),'status':'synthetic-integration-test','source':'OpenAEC integration test fixture; no engineering advice'} for c in cpts for s in sizes for z in levels]
