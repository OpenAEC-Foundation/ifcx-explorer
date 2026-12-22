"""Measure opening sizes and door swings that the curated seed only holds as geometry.

Reads the committed building seed and the two committed floor plans, never the private IFC.
An opening gets a size only when its host shows as many holes as it has openings, all of one
size and the same on both faces. A door gets an operation only from its own swing arc, or from
a door of the same shape that has one. Everything else is left out and counted.
"""
import collections,gzip,json,math,pathlib,sys

def local_points(element):
    m=element['sourcePlacementM'];o=[row[3] for row in m[:3]]
    return [[sum(m[r][c]*(p[r]-o[r]) for r in range(3)) for c in range(3)] for p in element['mesh']['points']]
def area(loop):return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(loop,loop[1:]+loop[:1]))/2
def boundaries(edges):
    following=collections.defaultdict(list);used=set();loops=[]
    for a,b in edges:following[a].append(b)
    for a,b in edges:
        if (a,b) in used:continue
        loop=[a];used.add((a,b));at=b
        while at!=a:
            loop.append(at);after=next((x for x in following[at] if (at,x) not in used),None)
            if after is None:break
            used.add((at,after));at=after
        loops.append(loop)
    return loops
def corners(loop):
    """Drop the points a tessellator leaves on a straight edge."""
    return [p for a,p,b in zip(loop[-1:]+loop[:-1],loop,loop[1:]+loop[:1]) if abs((p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]))>1e-6*max(1,abs(b[0]-a[0])+abs(b[1]-a[1]))]
def extent(loop):
    x,y=[[p[i] for p in loop] for i in range(2)]
    return min(x),round(max(x)-min(x),3),round(max(y)-min(y),3)
def face_holes(points,triangles,axis,side):
    """Rectangular holes, and notches from the bottom edge, in one face. None for any other shape."""
    u,v=[i for i in range(3) if i!=axis];level=side(p[axis] for p in points);edges={}
    for triangle in triangles:
        if all(abs(points[i][axis]-level)<2e-3 for i in triangle):
            k=[(round(points[i][u],3),round(points[i][v],3)) for i in triangle]
            edges.update({(a,b):True for a,b in zip(k,k[1:]+k[:1]) if a!=b})
    loops=sorted((corners(l) for l in boundaries([e for e in edges if e[::-1] not in edges])),key=lambda l:-abs(area(l)))
    if not loops:return None
    outline,*holes=loops
    if any(len(h)!=4 or len({p[0] for p in h})!=2 or len({p[1] for p in h})!=2 for h in holes):return None
    found=[extent(h) for h in holes];bottom=min(p[1] for p in outline);n=len(outline)
    for i in range(n):
        a,b,c,d=(outline[(i+j)%n] for j in range(4))
        if a[1]==bottom==d[1] and b[1]==c[1]>bottom and a[0]==b[0] and c[0]==d[0] and (d[0]-a[0])*(outline[i-1][0]-a[0])<0:found.append(extent((a,b,c,d)))
    return sorted(found)
def opening_sizes(element,count):
    """[(width, height, depth)] from left to right, or None when the mesh does not settle it."""
    axis=1 if element['ifcClass']=='IfcWall' else 2;points=local_points(element);f=element['mesh']['faceVertexIndices'];triangles=list(zip(f[::3],f[1::3],f[2::3]))
    faces=[face_holes(points,triangles,axis,side) for side in (min,max)]
    if faces[0] is None or faces[0]!=faces[1] or len(faces[0])!=count:return None
    depth=round(max(p[axis] for p in points)-min(p[axis] for p in points),3)
    return [(width,height,depth) for _,width,height in faces[0]]

def affine(placement):
    o,x,y=placement.get('origin',[0,0,0]),placement.get('xAxis',[1,0,0]),placement.get('yAxis',[0,1,0]);return x[0],y[0],x[1],y[1],o[0],o[1]
def combine(p,q):
    a,b,c,d,x,y=p;e,f,g,h,u,v=q;return a*e+b*g,a*f+b*h,c*e+d*g,c*f+d*h,a*u+b*v+x,c*u+d*v+y
def apply(m,p):return m[0]*p[0]+m[1]*p[1]+m[4],m[2]*p[0]+m[3]*p[1]+m[5]
def instance(t):
    r=t.get('rotation',0);s=t.get('scale',[1,1,1]);s=s if isinstance(s,list) else [s]*3
    return combine(combine(affine(t['placement']),(math.cos(r),-math.sin(r),math.sin(r),math.cos(r),0,0)),(s[0],0,0,s[1],0,0))
def arcs(nodes,block,matrix,depth=0):
    for child in (block.get('children') or {}).values():
        a=nodes[child]['attributes']
        if 'ifccad::geom::arc' in a:
            g=a['ifccad::geom::arc'];m=combine(matrix,affine(a.get('ifccad::geom::placement',{})));middle=g['startParameter']+g['sweepParameter']/2
            if g['radius']>300:yield apply(m,(0,0)),apply(m,(g['radius']*math.cos(middle),g['radius']*math.sin(middle)))
        if 'ifccad::blockInstance' in a and depth<4:
            i=a['ifccad::blockInstance'];yield from arcs(nodes,nodes[i['definition']],combine(matrix,instance(i['transform'])),depth+1)
def swing(door,centre,middle):
    """IFC handing of one arc in door coordinates: the leaf opens to local +Y, hinges at low X are LEFT."""
    m=door['sourcePlacementM'];width=door['parameters']['OverallWidthM']
    c,p=(tuple(sum(m[i][j]*(q[i]-m[i][3]) for i in (0,1)) for j in (0,1)) for q in (centre,middle))
    if abs(c[1]-.09)>.03 or min(abs(c[0]-.043),abs(width-.043-c[0]))>.05:return None
    if p[1]<=c[1]:raise ValueError('Door opens against its local +Y axis: '+door['id'])
    return 'SINGLE_SWING_LEFT' if c[0]<width/2 else 'SINGLE_SWING_RIGHT'
def shape(door):
    points=local_points(door);low=[min(p[i] for p in points) for i in range(3)]
    # X stays relative to the insertion point: that is what tells a left from a right door.
    return {(round(p[0],2),round(p[1]-low[1],2),round(p[2]-low[2],2)) for p in points}
def like(door,known):
    """Operation of the doors with this shape, when no door of the other hand comes near it."""
    best=collections.defaultdict(float);own=shape(door)
    for other,value in known:best[value]=max(best[value],len(own&other)/len(own|other))
    ranked=sorted(best,key=best.get,reverse=True)
    return ranked[0] if ranked and best[ranked[0]]>=.8 and all(best[v]<=.2 for v in ranked[1:]) else None
def door_operations(doors,drawings):
    known=collections.defaultdict(set)
    for storey,document in drawings.items():
        nodes={n['path']:n for n in document['data']}
        for n in document['data']:
            a=n['attributes']
            if 'ifccad::blockInstance' not in a or not a.get('openaec::drawingRef'):continue
            linked={l['target'] for l in a.get('openaec::links',[]) if l['relation']=='depicts'}&set(doors);i=a['ifccad::blockInstance']
            for found in arcs(nodes,nodes[i['definition']],instance(i['transform'])):
                centre,middle=((-p[1]*.001,p[0]*.001) for p in found)
                for id,door in doors.items():
                    if door['storey']==storey and (not linked or id in linked):known[id].add(swing(door,centre,middle))
    result={id:next(iter(v-{None})) for id,v in known.items() if len(v-{None})==1};shapes=[(shape(doors[id]),value) for id,value in result.items()]
    for id,door in doors.items():
        value=result.get(id) or like(door,shapes)
        if value:result[id]=value
    # IFC2X3 keeps the operation on the door style, so one style never has two.
    styles=collections.defaultdict(set)
    for id,value in result.items():styles[doors[id]['type']].add(value)
    if any(len(v)>1 for v in styles.values()):raise ValueError('One door style with two operations')
    return result

def measure(seed,drawings):
    elements={e['id']:e for e in seed['elements']};hosts=collections.defaultdict(list);openings={}
    for opening in seed['openings']:hosts[opening['host']].append(opening)
    for host,members in hosts.items():
        sizes=set(opening_sizes(elements[host],len(members)) or ())
        # The seed does not say which hole is which opening, so different sizes stay unassigned.
        if len(sizes)!=1:continue
        width,height,depth=sizes.pop()
        for opening in members:
            if not opening['fills']:openings[opening['id']]={'width':width,'height':height,'depth':depth}
    doors={id:e for id,e in elements.items() if e['ifcClass']=='IfcDoor'}
    return {'openings':dict(sorted(openings.items())),'doors':dict(sorted(door_operations(doors,drawings).items()))}

if __name__=='__main__':
    seed,drawings,output=map(pathlib.Path,sys.argv[1:])
    seed=json.loads(gzip.decompress(seed.read_bytes()));result=measure(seed,{k:json.loads((drawings/f'{k}.ifcx').read_bytes()) for k in ('ground','first')})
    output.write_text(json.dumps(result,indent=1)+'\n',encoding='utf-8')
    empty=sum(not o['fills'] for o in seed['openings']);doors=sum(e['ifcClass']=='IfcDoor' for e in seed['elements'])
    print(f"{len(result['openings'])} of {empty} empty openings, {len(result['doors'])} of {doors} doors")
