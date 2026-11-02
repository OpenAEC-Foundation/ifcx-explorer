"""Small deterministic geometry helpers for indicative spatial context, not containment."""
import math
def cross(a,b):return a[0]*b[1]-a[1]*b[0]
def section_segments(points,indices,height):
 result=[];seen=set()
 for i in range(0,len(indices),3):
  tri=[points[j] for j in indices[i:i+3]]
  if min(p[2] for p in tri)>height or max(p[2] for p in tri)<height:continue
  if all(abs(p[2]-height)<1e-8 for p in tri):continue
  hits=[]
  for a,b in zip(tri,tri[1:]+tri[:1]):
   da=a[2]-height;db=b[2]-height
   if abs(da)<1e-8:hits.append((a[0],a[1]))
   if da*db<0:
    t=da/(da-db);hits.append((a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])))
  unique=list(dict.fromkeys((round(x,7),round(y,7)) for x,y in hits))
  if len(unique)<2:continue
  a,b=max(((a,b) for a in unique for b in unique),key=lambda p:math.dist(*p))
  if math.dist(a,b)<1e-6:continue
  key=tuple(sorted((a,b)))
  if key not in seen:seen.add(key);result.append(key)
 return result
def ray_members(origin,segments,radius,step_degrees=2,layer_depth=.18):
 members={}
 for degree in range(0,360,step_degrees):
  angle=math.radians(degree);direction=(math.cos(angle),math.sin(angle));hits=[]
  for a,b,element in segments:
   edge=(b[0]-a[0],b[1]-a[1]);den=cross(direction,edge)
   if abs(den)<1e-10:continue
   delta=(a[0]-origin[0],a[1]-origin[1]);distance=cross(delta,edge)/den;u=cross(delta,direction)/den
   if .04<=distance<=radius and -1e-8<=u<=1+1e-8:hits.append((distance,element))
  if not hits:continue
  nearest=min(d for d,_ in hits);by_element={}
  for d,element in hits:
   if d<=nearest+layer_depth:by_element[element]=min(d,by_element.get(element,math.inf))
  for element,d in by_element.items():
   v=members.setdefault(element,{'samples':0,'minDistanceM':d});v['samples']+=1;v['minDistanceM']=min(v['minDistanceM'],d)
 return members
def projected_height(point,tri):
 a,b,c=tri;v0=(b[0]-a[0],b[1]-a[1]);v1=(c[0]-a[0],c[1]-a[1]);v2=(point[0]-a[0],point[1]-a[1]);den=cross(v0,v1)
 if abs(den)<1e-10:return None
 u=cross(v2,v1)/den;v=cross(v0,v2)/den
 return a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]) if u>=-1e-7 and v>=-1e-7 and u+v<=1+1e-7 else None
def checked_registration(pairs):
 if len(pairs)<3:raise ValueError('At least three registration controls required')
 o=pairs[0]['sourceMm'];area=max(abs(cross((a['sourceMm'][0]-o[0],a['sourceMm'][1]-o[1]),(b['sourceMm'][0]-o[0],b['sourceMm'][1]-o[1]))) for a in pairs for b in pairs)
 if area<1e6:raise ValueError('Registration controls must be spatially distributed')
 residuals=[math.dist((-p['sourceMm'][1]/1000,p['sourceMm'][0]/1000),p['modelM']) for p in pairs]
 if max(residuals)>.00001:raise ValueError('Drawing/model registration mismatch')
 return {'version':1,'status':'checked-shared-element-placement-controls','sourceToModelXY':[[0,-.001,0],[.001,0,0]],'controlCount':len(pairs),'maxResidualM':max(residuals),'controls':pairs}
