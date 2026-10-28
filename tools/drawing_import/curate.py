"""Bounded, read-only BP-21 DWG snapshot curation. Original source stays private."""
from collections import defaultdict
from copy import deepcopy
import argparse, json, math
from pathlib import Path

def body(entity):
    kind,value=next(iter(entity.items()))
    return (kind,next(iter(value.values()))) if kind=='Dimension' else (kind,value)

def common(entity):
    kind,value=body(entity)
    return value['base']['common'] if kind=='Dimension' else value['common']

def source_id(value):
    found=set()
    for r in value.get('extended_data',{}).get('records',[]):
        if r['application_name']=='REVIT':
            for a,b in zip(r['values'],r['values'][1:]):
                if a.get('Integer16')==1 and 'String' in b:found.add(b['String'])
    return next(iter(found)) if len(found)==1 else None

def safe_identity_links(value, identities):
    ids=identities.get(source_id(value),[])
    return ids if len(ids)==1 else []

def geometry_points(entity):
    kind,v=body(entity)
    if kind=='Dimension':
        return [v[k] for k in ['first_point','second_point','definition_point'] if k in v]
    if kind in ['Line']:return [v['start'],v['end']]
    if kind in ['MText','Text']:return [v['insertion_point']]
    if kind in ['Circle','Arc']:
        c=v['center'];r=v['radius'];return [dict(x=c['x']-r,y=c['y']-r),dict(x=c['x']+r,y=c['y']+r)]
    if kind in ['Polyline3D','Polyline','LwPolyline']:
        return [p.get('location',p.get('position',p)) for p in v['vertices']]
    if kind=='Hatch':
        result=[]
        for path in v['paths']:
            for edge in path.get('edges',[]):
                k,e=next(iter(edge.items()))
                result.extend(e[n] for n in ['start','end','center'] if isinstance(e.get(n),dict))
            for p in path.get('vertices',[]):result.append(p)
        return result
    return []

def select_plan(entities,records,clip,suffix='Plattegrond Begane Grond Nieuw UITVOERING'):
    records={k.upper():v for k,v in records.items()}
    owner=records['*MODEL_SPACE']['handle']; by_owner=defaultdict(list)
    for e in entities:by_owner[common(e)['owner_handle']].append(e)
    chosen=[];roots=set(); needed=set()
    def dependency(e):
        kind,v=body(e)
        name=v.get('block_name') if kind=='Insert' else v.get('base',{}).get('block_name') if kind=='Dimension' else None
        if name and name.upper() not in needed:
            needed.add(name.upper())
            if name.upper() not in records:raise ValueError('Missing source block: '+name)
            for item in by_owner[records[name.upper()]['handle']]:
                chosen.append(item);dependency(item)
    for e in by_owner[owner]:
        kind,v=body(e)
        if kind=='Insert':keep=v['block_name'].endswith(suffix)
        else:
            pts=geometry_points(e)
            keep=bool(pts) and max(p['x'] for p in pts)>=clip[0] and min(p['x'] for p in pts)<=clip[2] and max(p['y'] for p in pts)>=clip[1] and min(p['y'] for p in pts)<=clip[3]
        if keep:chosen.append(e);roots.add(common(e)['handle']);dependency(e)
    return chosen,roots

def curate_document(document, suffix='Plattegrond Begane Grond Nieuw UITVOERING'):
    view=next(e['Viewport'] for e in document['entities'] if 'Viewport' in e and e['Viewport']['id']==2)
    if view['view_direction']!={'x':0.,'y':0.,'z':1.} or abs(view['twist_angle'])>1e-8:raise ValueError('Expected orthographic BP-21 plan viewport')
    height=view['view_height'];width=height*view['width']/view['height'];c=view['view_center']
    clip=[c['x']-width/2,c['y']-height/2,c['x']+width/2,c['y']+height/2]
    records=document['block_records']['entries']
    selected,roots=select_plan(document['entities'],records,clip,suffix=suffix)
    arrow_handles={s.get(k) for s in document['dim_styles']['entries'].values() for k in ['dimblk','dimblk1','dimblk2','dimldrblk']} - {None,0}
    arrow_owners={r['handle'] for r in records.values() if r['handle'] in arrow_handles}
    present={common(e)['handle'] for e in selected}
    selected.extend(e for e in document['entities'] if common(e)['owner_handle'] in arrow_owners and common(e)['handle'] not in present)
    d=deepcopy(document);d['entities']=deepcopy(selected)
    d['entity_index']={str(common(e)['handle']):i for i,e in enumerate(d['entities'])}
    owners={common(e)['owner_handle'] for e in selected}
    d['block_records']['entries']={k:v for k,v in d['block_records']['entries'].items() if v['handle'] in owners}
    handles=set(d['entity_index'])
    for r in d['block_records']['entries'].values():
        r['entity_handles']=[h for h in r['entity_handles'] if str(h) in handles]
        if r['name'].upper()!='*MODEL_SPACE':r['layout']=0
    d['objects']={k:v for k,v in d['objects'].items() if 'Layout' in v and v['Layout']['name']=='Model'}
    nod=document['header']['named_objects_dict_handle']; layouts=document['header']['acad_layout_dict_handle']
    for handle in [nod,layouts]:d['objects'][str(handle)]=deepcopy(document['objects'][str(handle)])
    d['objects'][str(nod)]['Dictionary']['entries']=[['ACAD_LAYOUT',layouts]]
    model_layout=records['*MODEL_SPACE']['layout']
    d['objects'][str(layouts)]['Dictionary']['entries']=[['Model',model_layout]]
    d['views']['entries']={};d['vports']['entries']={}
    d['summary_info']={k:('' if isinstance(v,str) else {} if isinstance(v,dict) else v) for k,v in d['summary_info'].items()}
    d['source_path']=None; d['preview']=None
    for e in d['entities']:
        common(e)['reactors']=[];common(e)['xdictionary_handle']=None
    return d,{'clipMm':clip,'sourceViewport':view,'rootHandles':sorted(roots),'totalSourceEntities':len(document['entities'])}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('snapshot');parser.add_argument('output');args=parser.parse_args()
    d,meta=curate_document(json.loads(Path(args.snapshot).read_text(encoding='utf-8')))
    Path(args.output).write_text(json.dumps(d,ensure_ascii=False),encoding='utf-8')
    Path(args.output+'.meta.json').write_text(json.dumps(meta,ensure_ascii=False),encoding='utf-8')
    print('Retained',len(d['entities']),'entities;',len(meta['rootHandles']),'model objects')
