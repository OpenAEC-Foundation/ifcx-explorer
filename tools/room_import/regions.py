"""Indicative display partition of shared floor surfaces. Not room quantities or surveyed boundaries."""
import collections,gzip,json,math
from pathlib import Path
from geometry import section_segments,cross
def triangle_cells(tri,origin,step):
 a,b,c=tri;v0=(b[0]-a[0],b[1]-a[1]);v1=(c[0]-a[0],c[1]-a[1]);den=cross(v0,v1)
 if abs(den)<1e-10:return set()
 result=set();xmin=math.floor((min(p[0] for p in tri)-origin[0])/step);xmax=math.ceil((max(p[0] for p in tri)-origin[0])/step)
 ymin=math.floor((min(p[1] for p in tri)-origin[1])/step);ymax=math.ceil((max(p[1] for p in tri)-origin[1])/step)
 for y in range(ymin,ymax):
  for x in range(xmin,xmax):
   v2=(origin[0]+(x+.5)*step-a[0],origin[1]+(y+.5)*step-a[1]);u=cross(v2,v1)/den;v=cross(v0,v2)/den
   if u>=-1e-8 and v>=-1e-8 and u+v<=1+1e-8:result.add((x,y))
 return result
def partition(free,seeds):
 owners={};queue=collections.deque();result={name:set() for name in seeds}
 for name,cell in sorted(seeds.items()):
  if cell not in free:raise ValueError('Seed is not on a free floor cell')
  if cell in owners:raise ValueError('Two room seeds occupy the same cell')
  owners[cell]=name;queue.append(cell)
 while queue:
  x,y=queue.popleft();owner=owners[(x,y)];result[owner].add((x,y))
  for c in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
   if c in free and c not in owners:owners[c]=owner;queue.append(c)
 return result
def runs_for(cells):
 rows=collections.defaultdict(list)
 for x,y in cells:rows[y].append(x)
 runs=[]
 for y,xs in sorted(rows.items()):
  xs.sort();start=prev=xs[0]
  for x in xs[1:]:
   if x==prev+1:prev=x;continue
   runs.append([y,start,prev+1]);start=prev=x
  runs.append([y,start,prev+1])
 return runs
def enrich(seed,curated,step=.12):
 for floor in ('ground','first'):
  contexts=[c for c in curated['contexts'] if c['registration'].endswith('/'+floor)];z=contexts[0]['anchor'][2]
  elements=seed['elements'];floor_ids={m['element'] for c in contexts for m in c['members'] if m['role']=='floor'}
  surfaces=[]
  for e in elements:
   if e['id'] not in floor_ids or not e.get('mesh'):continue
   m=e['mesh']
   for i in range(0,len(m['faceVertexIndices']),3):
    tri=[m['points'][j] for j in m['faceVertexIndices'][i:i+3]]
    if max(p[2] for p in tri)-min(p[2] for p in tri)<1e-5 and z-.4<=tri[0][2]<=z+.35:surfaces.append(tri)
  if not surfaces:raise ValueError('No floor surfaces')
  origin=[math.floor(min(p[a] for t in surfaces for p in t)/step)*step-step for a in (0,1)]
  mask=set()
  for tri in surfaces:mask.update(triangle_cells(tri,origin,step))
  blocked=set()
  def cell(p):return (math.floor((p[0]-origin[0])/step),math.floor((p[1]-origin[1])/step))
  for e in elements:
   if e.get('storey')!=floor:continue
   if e['class']=='IfcDoor' and e.get('bounds'):
    lo,hi=e['bounds'];a=cell(lo);b=cell(hi)
    if lo[2]<=z+1.2<=hi[2] and hi[0]-lo[0]<4 and hi[1]-lo[1]<4:
     blocked.update((x,y) for x in range(a[0],b[0]+1) for y in range(a[1],b[1]+1))
   if e['class'] not in ('IfcWall','IfcWallStandardCase','IfcDoor','IfcWindow','IfcPlate','IfcMember') or not e.get('mesh'):continue
   m=e['mesh']
   for a,b in section_segments(m['points'],m['faceVertexIndices'],z+1.2):
    count=max(1,math.ceil(math.dist(a,b)/(step*.35)))
    blocked.update(cell((a[0]+(b[0]-a[0])*i/count,a[1]+(b[1]-a[1])*i/count)) for i in range(count+1))
  free=mask-blocked;seeds={};used=set()
  for c in contexts:
   target=cell(c['anchor']);options=[p for p in free if abs(p[0]-target[0])<=12 and abs(p[1]-target[1])<=12 and p not in used]
   if not options:raise ValueError('No free cell near '+c['room'])
   snapped=min(options,key=lambda p:((p[0]-target[0])**2+(p[1]-target[1])**2,p));seeds[c['room']]=snapped;used.add(snapped)
  regions=partition(free,seeds)
  for c in contexts:
   cells=regions[c['room']]
   if not cells:raise ValueError('Empty display region '+c['room'])
   c['displayRegion']={'version':1,'status':'derived-display-region','partition':'/space-context/display-partition','cellSizeM':step,'origin':[round(origin[0],6),round(origin[1],6),round(z+.035,6)],'runs':runs_for(cells),'cellCount':len(cells),'viewAreaM2':round(len(cells)*step*step,6),'method':'Shared floor surfaces partitioned by wall/door barriers and geodesic distance from registered room labels. Indicative display mask only; not a measured room area or exact boundary.'}
 return curated
def main():
 root=Path(__file__).resolve().parents[2];p=root/'crates/ifcx-reference/data/room-contexts.json';seed=json.loads(gzip.decompress((root/'crates/ifcx-reference/data/building.json.gz').read_bytes()));d=enrich(seed,json.loads(p.read_text(encoding='utf-8')));p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 print(json.dumps({c['room']:{'cells':c['displayRegion']['cellCount'],'displayAreaOnly':c['displayRegion']['viewAreaM2']} for c in d['contexts']}))
if __name__=='__main__':main()
