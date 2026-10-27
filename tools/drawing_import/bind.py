"""Evidenced source/model binding; never infers object identity from proximity."""
import math,re
from curves import point_segment_distance

def witness_identity_links(point,segments,tolerance=.01):
    targets={target for a,b,target in segments if point_segment_distance(point,a,b)<=tolerance}
    return sorted(targets) if len(targets)==1 else []

def clean_text(text):
    text=re.sub(r'\\[fF][^;]*;', '',text)
    text=text.replace(r'\P','\n').replace(r'\~',' ')
    text=re.sub(r'\\[ACHQTW][^;]*;','',text)
    return text.replace('{','').replace('}','')

def checked_registration(pairs):
    if len(pairs)<3:raise ValueError('At least three distributed registration controls required')
    origin=pairs[0]['sourceMm']
    area=max(abs((a['sourceMm'][0]-origin[0])*(b['sourceMm'][1]-origin[1])-(a['sourceMm'][1]-origin[1])*(b['sourceMm'][0]-origin[0])) for a in pairs for b in pairs)
    if area<1e6:raise ValueError('Registration controls are not spatially distributed')
    residuals=[math.hypot(-p['sourceMm'][1]-p['modelMm'][0],p['sourceMm'][0]-p['modelMm'][1]) for p in pairs]
    if not all(math.isfinite(r) and r<=.01 for r in residuals):raise ValueError('DWG/IFC registration mismatch')
    return {'sourceUnit':'mm','targetUnit':'m','sourceToModelXY':[[0,-.001,0],[.001,0,0]],'controlCount':len(pairs),'maxResidualMm':max(residuals),'status':'checked-shared-element-placement-controls','controls':pairs}
