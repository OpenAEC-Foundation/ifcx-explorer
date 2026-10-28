from collections import defaultdict
from pathlib import Path
import sys,re
from curate import body,common,source_id
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'studio_import'))
from piles import pair_force_annotations

def pile_annotation_bindings(entities,roots,identities,loads):
    expected={l['number']:l for l in loads};targets={l['element']for l in loads};piles=[];groups=defaultdict(list)
    for e in entities:
        if common(e)['handle']not in roots:continue
        kind,v=body(e);tag=source_id(common(e));identity=identities.get(tag,{})
        if kind=='Insert'and identity.get('id')in targets:
            p=v['insert_point'];piles.append({'id':identity['id'],'xy':[p['x'],p['y']]})
        if kind=='MText':groups[tag].append(v)
    labels=[];members=[]
    for group in groups.values():
        force=[v for v in group if re.fullmatch(r'Fu;d:\s*\d+\s*kN',v['value'])];numbers=[v for v in group if re.fullmatch(r'\d+',v['value'])]
        if len(force)==len(numbers)==1:
            p=force[0]['insertion_point'];row={'number':int(numbers[0]['value']),'loadKn':int(re.search(r':\s*(\d+)',force[0]['value'])[1]),'xy':[p['x'],p['y']]};labels.append(row);members.append((row['number'],force+numbers))
    paired=pair_force_annotations(piles,labels);by_number={r['number']:r for r in paired}
    for number,row in by_number.items():
        if number not in expected or expected[number]['element']!=row['id']or expected[number]['designLoadKn']!=row['loadKn']:raise ValueError('PP-21 source load or identity differs from reviewed Pile Plan input')
    if set(by_number)!=set(expected):raise ValueError('Incomplete PP-21 reviewed load coverage')
    return {v['common']['handle']:{'number':number,'element':by_number[number]['id'],'designLoadKn':by_number[number]['loadKn']}for number,values in members for v in values}
