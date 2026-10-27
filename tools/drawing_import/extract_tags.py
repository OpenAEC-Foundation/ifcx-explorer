"""Private identity/placement sidecar, never an IFCX package file."""
import argparse,json,uuid
from collections import defaultdict
from pathlib import Path
def extract(model):
    import ifcopenshell.util.placement
    groups=defaultdict(list)
    for e in model.by_type('IfcElement'):
        if e.is_a('IfcOpeningElement') or not e.Tag:continue
        groups[e.Tag].append({'id':'/elements/'+uuid.uuid5(uuid.NAMESPACE_URL,'urn:openaec:school:'+str(e.GlobalId)).hex,'placement':ifcopenshell.util.placement.get_local_placement(e.ObjectPlacement).tolist(),'class':e.is_a()})
    return {'unique':{k:v[0] for k,v in groups.items() if len(v)==1},'ambiguous':{k:[x['id'] for x in v] for k,v in groups.items() if len(v)>1}}
if __name__=='__main__':
    import ifcopenshell
    p=argparse.ArgumentParser();p.add_argument('ifc');p.add_argument('output');args=p.parse_args()
    result=extract(ifcopenshell.open(args.ifc));Path(args.output).write_text(json.dumps(result),encoding='utf-8')
    print('Unique authoring IDs',len(result['unique']),'ambiguous',len(result['ambiguous']))
