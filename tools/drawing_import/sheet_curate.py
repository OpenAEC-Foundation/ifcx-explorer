"""Read-only full technical sheet curation; originals and paper title blocks stay private."""
from copy import deepcopy
from collections import defaultdict
import argparse,json,math
from pathlib import Path
from curate import body,common

def select_sheet_entities(document):
    records={k.upper():v for k,v in document['block_records']['entries'].items()}
    owner=records['*MODEL_SPACE']['handle'];by_owner=defaultdict(list)
    for e in document['entities']:by_owner[common(e)['owner_handle']].append(e)
    result=[];seen=set();needed=set();roots=set()
    def add(e,root=False):
        h=common(e)['handle']
        if root:roots.add(h)
        if h in seen:return
        seen.add(h);result.append(e);kind,v=body(e)
        name=v.get('block_name') if kind=='Insert' else v.get('base',{}).get('block_name') if kind=='Dimension' else None
        if name:dependency(name)
    def dependency(name):
        name=name.upper()
        if name in needed:return
        if name not in records:raise ValueError('Missing dependent block '+name)
        needed.add(name)
        for e in by_owner[records[name]['handle']]:add(e)
    for e in by_owner[owner]:
        if body(e)[0] not in ['Block','BlockEnd']:add(e,True)
    arrows={s.get(k) for s in document.get('dim_styles',{}).get('entries',{}).values() for k in ['dimblk','dimblk1','dimblk2','dimldrblk']}-{None,0}
    for name,r in records.items():
        if r['handle'] in arrows:dependency(name)
    return result,roots

def remap_paths(value,drawing_id):
    old='/cad/d1';new=f'/cad/d{drawing_id}'
    if isinstance(value,str):return new+value[len(old):] if value==old or value.startswith(old+'/') else value
    if isinstance(value,list):return [remap_paths(v,drawing_id) for v in value]
    if isinstance(value,dict):return {remap_paths(k,drawing_id):remap_paths(v,drawing_id) for k,v in value.items()}
    return value

def dimension_fact(entity):
    variant,v=next(iter(entity['Dimension'].items()));base=v['base'];raw=base['actual_measurement'];angular=variant.startswith('Angular')
    fact={'value':math.degrees(raw) if angular else raw,'unit':'deg' if angular else 'mm','sourceValue':raw,'sourceUnit':'rad' if angular else 'mm','sourceType':variant,'method':'original-DWG-DIMENSION','status':'source','userText':base.get('user_text')}
    if angular:fact['sourceGeometry']={'unit':'mm','definition':deepcopy({k:value for k,value in v.items() if k!='base'})}
    return fact

def curate_sheet(document):
    selected,roots=select_sheet_entities(document);d=deepcopy(document);d['entities']=deepcopy(selected)
    d['entity_index']={str(common(e)['handle']):i for i,e in enumerate(d['entities'])}
    owner_handles={common(e)['owner_handle'] for e in selected};records=document['block_records']['entries'];model=records['*MODEL_SPACE'];handles=set(d['entity_index'])
    d['block_records']['entries']={k:deepcopy(v) for k,v in records.items() if v['handle'] in owner_handles}
    for r in d['block_records']['entries'].values():
        r['entity_handles']=[h for h in r['entity_handles'] if str(h) in handles]
        if r['name'].upper()!='*MODEL_SPACE':r['layout']=0
    d['objects']={k:deepcopy(v) for k,v in document['objects'].items() if 'Layout' in v and v['Layout']['name']=='Model'}
    nod=document['header']['named_objects_dict_handle'];layouts=document['header']['acad_layout_dict_handle']
    for h in [nod,layouts]:d['objects'][str(h)]=deepcopy(document['objects'][str(h)])
    d['objects'][str(nod)]['Dictionary']['entries']=[['ACAD_LAYOUT',layouts]]
    d['objects'][str(layouts)]['Dictionary']['entries']=[['Model',model['layout']]]
    d['views']['entries']={};d['vports']['entries']={};d['source_path']=None;d['preview']=None
    d['summary_info']={k:('' if isinstance(v,str) else {} if isinstance(v,dict) else v) for k,v in d['summary_info'].items()}
    for e in d['entities']:common(e)['reactors']=[];common(e)['xdictionary_handle']=None
    views=[deepcopy(e['Viewport']) for e in document['entities'] if 'Viewport'in e and e['Viewport']['id']>1]
    for v in views:
        if v['view_direction']!={'x':0.,'y':0.,'z':1.} or abs(v['twist_angle'])>1e-8:raise ValueError('Unsupported technical paper viewport orientation')
    return d,{'rootHandles':sorted(roots),'viewports':views,'totalSourceEntities':len(document['entities']),'scope':'All technical Model-space content and dependencies; original paper title blocks excluded'}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('snapshot');p.add_argument('output');a=p.parse_args();d,meta=curate_sheet(json.loads(Path(a.snapshot).read_text(encoding='utf-8')))
    Path(a.output).write_text(json.dumps(d,ensure_ascii=False),encoding='utf-8');Path(a.output+'.meta.json').write_text(json.dumps(meta),encoding='utf-8');print('Technical entities',len(d['entities']),'occurrences',len(meta['rootHandles']),'viewports',len(meta['viewports']))
