import argparse,gzip,json,re,sys
from collections import defaultdict
from pathlib import Path
from piles import pair_force_annotations,checked_registration,synthetic_capacities
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'drawing_import'))
from curate import body,common,source_id

def curate(snapshot,identity,seed):
    d=json.loads(Path(snapshot).read_text(encoding='utf-8'));identities=json.loads(Path(identity).read_text(encoding='utf-8'))['unique'];s=json.loads(gzip.decompress(Path(seed).read_bytes()))
    elements={e['id']:e for e in s['elements'] if e.get('pile',{}).get('status')=='planned'}
    owner=d['block_records']['entries']['*MODEL_SPACE']['handle'];piles=[];texts=defaultdict(list)
    for e in d['entities']:
        if common(e)['owner_handle']!=owner:continue
        k,v=body(e);tag=source_id(common(e));identifier=identities.get(tag,{}).get('id')
        if k=='Insert' and identifier in elements:
            p=v['insert_point'];piles.append({'id':identifier,'xy':[p['x'],p['y']]})
        if k=='MText':texts[tag].append(v)
    labels=[]
    for group in texts.values():
        forces=[v for v in group if re.fullmatch(r'Fu;d:\s*\d+\s*kN',v['value'])]
        numbers=[v for v in group if re.fullmatch(r'\d+',v['value'])]
        if len(forces)==len(numbers)==1:
            p=forces[0]['insertion_point'];labels.append({'number':int(numbers[0]['value']),'loadKn':int(re.search(r':\s*(\d+)',forces[0]['value'])[1]),'xy':[p['x'],p['y']]})
    rows=pair_force_annotations(piles,labels);controls=[];loads=[]
    for row in rows:
        e=elements[row['id']];xy=[round((e['bounds'][0][i]+e['bounds'][1][i])*500,3) for i in range(2)];controls.append((row['drawingXyMm'],xy))
        loads.append({'number':row['number'],'element':row['id'],'xMm':xy[0],'yMm':xy[1],'designLoadKn':row['loadKn'],'tipNapM':e['pile']['tipNapM'],'diameterMm':e['pile']['diameterMm'],'status':'source-derived','source':'PP-21; shared authoring identity + checked common label offset'})
    if len(loads)!=36 or {x['number'] for x in loads}!=set(range(1,37)):raise ValueError('Expected 36 new piles')
    pixels=[(779,717),(894,717),(946,877),(877,964),(916,1064),(1017,1036)]
    cpts=[{'number':i+1,'xMm':round(15000+((x-894)*.938-(y-717)*.347)*108.7),'yMm':round(-((x-894)*.347+(y-717)*.938)*108.7),'status':'indicative-registration-test','source':'ST-2 digitized relative layout; approximate scale; illustrative model anchor, not surveyed coordinates'} for i,(x,y) in enumerate(pixels)]
    return {'version':1,'status':'synthetic-integration-test','warning':'TESTPROJECT: draagkracht fictief; sonderingsplaatsing indicatief. Geen funderingsadvies.','loads':loads,'excludedExistingPiles':35,'registration':{'source':'PP-21 DWG to IFC model','matrixMm':checked_registration(controls),'controls':36,'toleranceMm':.01},'cpts':cpts,'capacities':synthetic_capacities(range(1,7),[219,273,324],[-18,-20,-20.5,-21,-21.5,-22],design_loads=[l['designLoadKn'] for l in loads])}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('snapshot');p.add_argument('identities');p.add_argument('seed');p.add_argument('output');a=p.parse_args()
    result=curate(a.snapshot,a.identities,a.seed);Path(a.output).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print('Curated',len(result['loads']),'loads,',len(result['capacities']),'synthetic capacities')

