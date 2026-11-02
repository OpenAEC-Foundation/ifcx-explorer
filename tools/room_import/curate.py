"""Curate repeatable spatial context from public seeds; never reads private originals.

This is an indicative local visibility association, not a space-boundary solver.
Open doors and incomplete source geometry can include nearby adjoining context.
"""
import collections,gzip,hashlib,json,math
from pathlib import Path
from geometry import checked_registration,section_segments,ray_members,projected_height
ROOT=Path(__file__).resolve().parents[2]
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 seed_path=ROOT/'crates/ifcx-reference/data/building.json.gz';seed=json.loads(gzip.decompress(seed_path.read_bytes()));elements={e['id']:e for e in seed['elements']}
 parents={child:e for e in elements.values() for child in e.get('children',[])}
 levels={s['id']:s['elevationM'] for s in seed['storeys']}
 def role(e):
  cls=e['class'];parent=parents.get(e['id']);pc=parent['class'] if parent else ''
  if cls in ('IfcWall','IfcWallStandardCase'):return 'wall'
  if cls=='IfcDoor':return 'door'
  if cls=='IfcWindow':return 'window'
  if cls=='IfcPlate' and (pc=='IfcCurtainWall' or 'System Panel' in e['name']):return 'glazing' if e.get('appearance',{}).get('opacity',1)<.95 else 'facade'
  if cls=='IfcMember' and (pc=='IfcCurtainWall' or 'CWM' in e['name']):return 'frame'
  return None
 registrations={};anchors={};drawing_files={}
 for floor,fname,did,key in [('ground','ground.ifcx','/cad/d1','bp21'),('first','first.ifcx','/cad/d2','bp22')]:
  doc=json.loads((ROOT/'examples/reference-school/drawings'/fname).read_text(encoding='utf-8'));nodes={n['path']:n for n in doc['data']};pairs=[]
  for n in nodes.values():
   a=n['attributes'];ins=a.get('ifccad::blockInstance');targets=[l['target'] for l in a.get('openaec::links',[]) if l['relation']=='depicts' and l['target'] in elements]
   if ins and len(targets)==1 and nodes[ins['definition']]['attributes']['ifccad::blockDefinition'].get('name','').startswith('System Panel'):
    e=elements[targets[0]];p=ins.get('transform',{}).get('placement',{}).get('origin');q=e.get('sourcePlacementM')
    if p and q:pairs.append({'element':e['id'],'sourceMm':p[:2],'modelM':[q[0][3],q[1][3]]})
   for l in a.get('openaec::links',[]):
    if l['relation']=='annotates' and l['target'].startswith('/spaces/') and a.get('openaec::label','').strip()==l['target'].split('/')[-1]:
     p=a['ifccad::geom::placement']['origin'];anchors[l['target']]={'drawing':did,'annotation':n['path'],'sourcePositionMm':p[:2],'anchor':[-p[1]/1000,p[0]/1000,levels[floor]],'floor':floor}
  reg=checked_registration(pairs);reg['drawing']=did;registrations[floor]=reg
  drawing_files[key]=digest(ROOT/f'crates/ifcx-reference/data/demo/{key}.ifcx.gz')
 contexts=[];sections={}
 for floor in ('ground','first'):
  for offset in (1.2,2.2):
   rows=[]
   for e in elements.values():
    if e.get('storey')!=floor or not role(e) or not e.get('mesh'):continue
    m=e['mesh'];rows.extend((a,b,e['id']) for a,b in section_segments(m['points'],m['faceVertexIndices'],levels[floor]+offset))
   sections[(floor,offset)]=rows
 for room in seed['rooms']:
  path='/spaces/'+room['number']
  if path not in anchors:raise ValueError(f'Missing source-number anchor {path}')
  a=anchors[path];floor=a['floor'];origin=a['anchor'][:2];z=levels[floor];radius=max(4,min(18,math.sqrt(room['areaM2'])*2));members={}
  for offset in (1.2,2.2):
   for element,v in ray_members(origin,sections[(floor,offset)],radius).items():
    old=members.setdefault(element,{'element':element,'role':role(elements[element]),'evidence':'section-rays','samples':0,'minDistanceM':v['minDistanceM']});old['samples']+=v['samples'];old['minDistanceM']=min(old['minDistanceM'],v['minDistanceM'])
  surfaces=[]
  for e in elements.values():
   if e['class'] not in ('IfcSlab','IfcCovering','IfcRoof') or not e.get('mesh') or e.get('category')=='Fundering':continue
   bounds=e['bounds']
   if not (bounds[0][0]-.001<=origin[0]<=bounds[1][0]+.001 and bounds[0][1]-.001<=origin[1]<=bounds[1][1]+.001):continue
   m=e['mesh'];heights=[v for i in range(0,len(m['faceVertexIndices']),3) if (v:=projected_height(origin,[m['points'][j] for j in m['faceVertexIndices'][i:i+3]])) is not None]
   heights=[v for v in heights if z-1<=v<=z+4.4]
   if heights:surfaces.append((min(heights),max(heights),e['id']))
  below=[(top,element) for bottom,top,element in surfaces if top<=z+.35]
  above=[(bottom,element) for bottom,top,element in surfaces if bottom>=z+2.1]
  for group,role_name,best in [(below,'floor',max((h for h,_ in below),default=-math.inf)),(above,'ceiling',min((h for h,_ in above),default=math.inf))]:
   for h,element in group:
    if abs(h-best)<=.15:members[element]={'element':element,'role':role_name,'evidence':'projected-surface','samples':1,'minDistanceM':abs(h-z)}
  if not members:raise ValueError(f'No spatial context for {path}')
  # A camera aid around the label, not an asserted room boundary. Keep large shared slabs from framing the entire building.
  extent=max(1.5,min(radius,math.sqrt(room['areaM2'])*.85))
  context={'version':1,'status':'derived-spatial-context','room':path,'drawing':a['drawing'],'annotation':a['annotation'],'registration':'/space-registration/'+floor,'anchor':a['anchor'],'sourcePositionMm':a['sourcePositionMm'],'focusBounds':[[round(origin[0]-extent,6),round(origin[1]-extent,6),round(z-.25,6)],[round(origin[0]+extent,6),round(origin[1]+extent,6),round(z+3.0,6)]],'radiusM':round(radius,6),'method':'Registered source room-number label; 2-degree horizontal visibility samples at +1.2/+2.2m, nearest surface plus0.18m layer cluster; projected shared floors/ceilings. Indicative spatial context, not exact space boundaries or exclusive containment.','members':[{**v,'minDistanceM':round(v['minDistanceM'],6)} for _,v in sorted(members.items())]}
  contexts.append(context)
 output={'version':1,'buildingSeedSha256':digest(seed_path),'drawingSeedSha256':drawing_files,'registrations':registrations,'contexts':contexts}
 from regions import enrich
 enrich(seed,output)
 destination=ROOT/'crates/ifcx-reference/data/room-contexts.json';destination.write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 print(json.dumps({'rooms':len(contexts),'associations':sum(len(c['members']) for c in contexts),'uniqueComponents':len({m['element'] for c in contexts for m in c['members']}),'controls':{k:v['controlCount'] for k,v in registrations.items()},'byRoom':{c['room']:dict(collections.Counter(m['role'] for m in c['members'])) for c in contexts}},ensure_ascii=False))
if __name__=='__main__':main()
