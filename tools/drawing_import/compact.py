"""Deterministic source-view selection for the small IFCX demonstration profile.

Full sources stay immutable. Only independent annotation placements may move;
native geometry, dimension definitions and linked occurrence identities survive.
"""
from copy import deepcopy
from collections import Counter
from pathlib import Path
import argparse,gzip,hashlib,json,math,re

I=(1.,0.,0.,1.,0.,0.)
def mul(a,b):
    return (a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5])
def point(m,p):return (m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5])
def placement(v):
    o=v.get('origin',[0,0,0]);x=v.get('xAxis',[1,0,0]);y=v.get('yAxis',[0,1,0]);return (x[0],x[1],y[0],y[1],o[0],o[1])
def block_matrix(v,definition):
    p=placement(v.get('placement',{}));angle=v.get('rotation',0);s=v.get('scale',[1,1,1]);s=[s,s,s]if isinstance(s,(int,float))else s
    c=math.cos(angle);q=math.sin(angle);b=definition.get('basePoint',[0,0,0]);return mul(mul(p,(c*s[0],q*s[0],-q*s[1],c*s[1],0,0)),(1,0,0,1,-b[0],-b[1]))
def bbox(points):
    ps=list(points)
    return (min(p[0]for p in ps),min(p[1]for p in ps),max(p[0]for p in ps),max(p[1]for p in ps))if ps else None
def corners(b):return [(b[0],b[1]),(b[2],b[1]),(b[2],b[3]),(b[0],b[3])]
def transformed(b,m):return bbox(point(m,p)for p in corners(b))if b else None
def intersects(a,b):return bool(a and b and min(a[2],b[2])>=max(a[0],b[0])and min(a[3],b[3])>=max(a[1],b[1]))
def overlaps(a,b):
    if not intersects(a,b):return False
    x=min(a[2],b[2])-max(a[0],b[0]);y=min(a[3],b[3])-max(a[1],b[1]);return x>.01 and y>.01 and x*y>min((a[2]-a[0])*(a[3]-a[1]),(b[2]-b[0])*(b[3]-b[1]))*.08

def text_value(a):
    t=a.get('ifccad::mText',{})
    return '\n'.join(''.join(i.get('text','')for i in p.get('inlines',[]))for p in t.get('content',[]))
def text_bounds(node,m=I):
    a=node['attributes'];t=a['ifccad::mText'];h=t['height'];lines=text_value(a).split('\n');wrap=t.get('wrapWidth',float('inf'))
    widths=[max(h*.3,len(line)*h*.56)for line in lines];rows=sum(max(1,math.ceil(w/wrap))if wrap>0 and math.isfinite(wrap)else 1 for w in widths)
    w=min(max(widths,default=h),wrap)if wrap>0 else max(widths,default=h)
    spacing=t.get('paragraphFormat',{}).get('lineSpacing',{});step=spacing.get('distance',h*1.2)if spacing.get('kind')=='exact'else h*1.2
    height=h+max(0,rows-1)*step;att=t.get('attachment','topLeft').lower();x=-w if 'right'in att else -w/2 if 'center'in att else 0;y=-height if 'top'in att else -height/2 if 'middle'in att else 0
    return transformed((x,y,x+w,y+height),mul(m,placement(a.get('ifccad::geom::placement',{}))))

def polyline_points(v):
    vertices=v.get('vertices')
    if not isinstance(vertices,list)or not vertices:raise ValueError('Unsupported empty polyline geometry')
    points=[list(p[:2])for p in vertices]
    bulges=v.get('bulges',[])
    if bulges and len(bulges)not in [len(vertices),len(vertices)-1]:raise ValueError('Unsupported polyline bulge count')
    count=len(vertices)if v.get('closed',False)else len(vertices)-1
    for i in range(count):
        b=bulges[i]if i<len(bulges)else 0
        if not b:continue
        a=vertices[i];z=vertices[(i+1)%len(vertices)];dx=z[0]-a[0];dy=z[1]-a[1];chord=math.hypot(dx,dy)
        if not math.isfinite(b)or not chord:raise ValueError('Unsupported degenerate bulged polyline')
        cx=(a[0]+z[0])/2-dy*(1-b*b)/(4*b);cy=(a[1]+z[1])/2+dx*(1-b*b)/(4*b);radius=chord*(1+b*b)/(4*abs(b));start=math.atan2(a[1]-cy,a[0]-cx);sweep=4*math.atan(b)
        for angle in [0,math.pi/2,math.pi,math.pi*1.5]:
            delta=(angle-start)%(2*math.pi)if sweep>0 else (start-angle)%(2*math.pi)
            if delta<=abs(sweep)+1e-12:points.append([cx+radius*math.cos(angle),cy+radius*math.sin(angle)])
    return points

def hatch_points(loops):
    points=[]
    for loop in loops:
        boundary=loop['boundary'];kind=boundary.get('kind')
        if kind=='polyline':points.extend(polyline_points({**boundary,'closed':True}));continue
        if kind!='edges':raise ValueError('Unsupported hatch boundary geometry: '+str(kind))
        for edge in boundary.get('edges',[]):
            kind=edge.get('kind')
            if kind=='line':points.extend([edge['start'],edge['end']])
            elif kind=='circularArc':
                c=edge['center'];r=edge['radius'];points.extend([[c[0]-r,c[1]-r],[c[0]+r,c[1]+r]])
            else:raise ValueError('Unsupported hatch edge geometry: '+str(kind))
    return points

def node_bounds(path,nodes,trail=()):
    if path in trail or len(trail)>64:raise ValueError('CAD block cycle: '+path)
    n=nodes[path];a=n['attributes'];trail=(*trail,path);own=placement(a.get('ifccad::geom::placement',{}));parts=[]
    if 'ifccad::blockInstance'in a:
        v=a['ifccad::blockInstance'];d=nodes[v['definition']];b=node_bounds(d['path'],nodes,trail);return transformed(b,block_matrix(v.get('transform',{}),d['attributes']['ifccad::blockDefinition']))
    if 'ifccad::mText'in a:return text_bounds(n)
    for k,v in a.items():
        if k.startswith('ifccad::geom::')and k!='ifccad::geom::placement':
            if k in ['ifccad::geom::arc','ifccad::geom::circle']:r=v['radius'];parts.extend([[-r,-r],[r,r]])
            elif k in ['ifccad::geom::ellipse','ifccad::geom::ellipseArc']:x=v['semiMajorRadius'];y=v['semiMinorRadius'];parts.extend([[-x,-y],[x,y]])
            elif k=='ifccad::geom::lineSegment':parts.extend([v['start'],v['end']])
            elif k in ['ifccad::geom::planarPolyline','ifccad::geom::spatialPolyline']:parts.extend(polyline_points(v))
            else:raise ValueError('Unsupported CAD geometry: '+k)
        elif k=='ifccad::hatch':parts.extend(hatch_points(v.get('loops',[])))
    for child in n.get('children',{}).values():
        if child in nodes:
            b=node_bounds(child,nodes,trail)
            if b:parts.extend(corners(b))
    if not parts and 'ifccad::entity'in a:raise ValueError('Unknown visible CAD geometry: '+path+' '+','.join(a))
    return transformed(bbox(parts),own)

def visible_texts(path,nodes,m=I,trail=(),root=None):
    if path in trail or len(trail)>64:raise ValueError('CAD block cycle: '+path)
    n=nodes[path];a=n['attributes'];trail=(*trail,path);root=root or path
    if 'ifccad::blockInstance'in a:
        v=a['ifccad::blockInstance'];d=nodes[v['definition']];yield from visible_texts(d['path'],nodes,mul(m,block_matrix(v.get('transform',{}),d['attributes']['ifccad::blockDefinition'])),trail,root);return
    if 'ifccad::mText'in a:yield {'path':path,'root':root,'bounds':text_bounds(n,m),'text':text_value(a)}
    m=mul(m,placement(a.get('ifccad::geom::placement',{})))
    for child in n.get('children',{}).values():
        if child in nodes:yield from visible_texts(child,nodes,m,trail,root)

def clean_texts(model,nodes,clips):
    paths=list(model['children'].values());direct=[p for p in paths if 'ifccad::mText'in nodes[p]['attributes']];report={'duplicates':[],'moved':[],'removed':[],'unresolved':[],'nestedObstacles':0,'boundsMethod':'Conservative estimated glyph bounds; native font/visual verification required'}
    obstacles=[]
    for p in paths:
        if p not in direct:
            for t in visible_texts(p,nodes):obstacles.append(t['bounds']);report['nestedObstacles']+=1
    def priority(p):
        a=nodes[p]['attributes'];ann=a.get('openaec::annotation',{});targets=[l['target']for l in a.get('openaec::links',[])if l.get('relation')in ['annotates','depicts']]
        return (100 if 'pileNumber'in ann else 90 if any(t.startswith('/spaces/')for t in targets)else 80 if targets else 70 if re.fullmatch(r'[\d.,+× /²mknN\-]+',text_value(a))else 50,p)
    seen={};drop=set()
    for p in sorted(direct,key=lambda p:(-priority(p)[0],p)):
        n=nodes[p];a=n['attributes'];position=a.get('ifccad::geom::placement',{});links=a.get('openaec::links',[]);key=json.dumps([a['ifccad::mText'],position,links],sort_keys=True)
        if key in seen:drop.add(p);report['duplicates'].append({'path':p,'retained':seen[key],'text':text_value(a)});continue
        seen[key]=p;b=text_bounds(n)
        if any(overlaps(b,o)for o in obstacles):
            original=deepcopy(position);origin=original.get('origin',[0,0,0]);h=a['ifccad::mText']['height'];moved=False
            for dx,dy in [(0,sign*step*h*1.3)for step in range(1,9)for sign in [1,-1]]+[(sign*step*h*1.3,0)for step in range(1,9)for sign in [1,-1]]:
                a['ifccad::geom::placement']={**original,'origin':[origin[0]+dx,origin[1]+dy,*origin[2:]]};candidate=text_bounds(n)
                if any(candidate[0]>=c[0]and candidate[1]>=c[1]and candidate[2]<=c[2]and candidate[3]<=c[3]for c in clips)and not any(overlaps(candidate,o)for o in obstacles):
                    edit={'path':p,'text':text_value(a),'originalPlacement':original,'placement':deepcopy(a['ifccad::geom::placement']),'reason':'avoid-visible-text-overlap'};report['moved'].append(edit);a.setdefault('openaec::annotation',{})['demoEdit']=edit;b=candidate;moved=True;break
            if not moved:
                a['ifccad::geom::placement']=original
                if priority(p)[0]<70:drop.add(p);report['removed'].append({'path':p,'text':text_value(a),'placement':original,'reason':'nonessential-text-no-clear-local-position'});continue
                report['unresolved'].append({'path':p,'text':text_value(a),'reason':'protected-source-label-no-clear-local-position'})
        obstacles.append(b)
    model['children']={str(i):p for i,p in enumerate(p for p in model['children'].values()if p not in drop)}
    return report

def references(v):
    if isinstance(v,str):
        if v.startswith('/'):yield v
    elif isinstance(v,list):
        for x in v:yield from references(x)
    elif isinstance(v,dict):
        for x in v.values():yield from references(x)

def compact_document(document,profile):
    d=deepcopy(document);source_root=next(n['path']for n in d['data']if 'ifccad::drawing'in n['attributes'])
    if 'targetDrawingId'in profile:
        target=f"/cad/d{profile['targetDrawingId']}"
        def remap(v):
            if isinstance(v,str):return target+v[len(source_root):]if v==source_root or v.startswith(source_root+'/')else v
            if isinstance(v,list):return [remap(x)for x in v]
            if isinstance(v,dict):return {k:remap(x)for k,x in v.items()}
            return v
        d=remap(d)
    if 'headerId'in profile:d['header']['id']=profile['headerId']
    nodes={n['path']:n for n in d['data']};root=next(n for n in d['data']if 'ifccad::drawing'in n['attributes']);r=root['path'];model=nodes[r+'/layout/1'];paper=nodes[r+'/layout/2'];requested=profile['viewIds'];views=[]
    for n in d['data']:
        if 'ifccad::viewport'in n['attributes']:
            vid=n['attributes'].get('openaec::annotation',{}).get('sourceViewport',2)
            if isinstance(vid,dict):vid=vid.get('id',2)
            if vid in requested:views.append((vid,n))
    if sorted(v for v,n in views)!=sorted(requested):raise ValueError('Missing or ambiguous source viewport')
    clips=[]
    for vid,n in views:
        v=n['attributes']['ifccad::viewport'];target=v['view']['target'];c=v['view'].get('center',[0,0]);h=v['view']['height'];w=h*v['frame']['width']/v['frame']['height'];x=target[0]+c[0];y=target[1]+c[1];clips.append((x-w/2,y-h/2,x+w/2,y+h/2))
    removed=[];retained=[]
    for path in model['children'].values():
        a=nodes[path]['attributes'];block=a.get('ifccad::blockInstance');name=nodes[block['definition']]['attributes']['ifccad::blockDefinition']['name']if block else ''
        if any(t.lower()in name.lower()for t in profile.get('excludeBlocks',['3D','renvooi'])):removed.append(path);continue
        b=node_bounds(path,nodes)
        if any(intersects(b,c)for c in clips):retained.append(path)
        else:removed.append(path)
    model['children']={str(i):p for i,p in enumerate(retained)}
    cleanup=clean_texts(model,nodes,clips)
    # Compact own paper layout, retaining source view targets and geometry.
    width,height=1189.,841.;columns=2 if len(views)>1 else 1;rows=math.ceil(len(views)/columns);cellw=(width-40)/columns;cellh=(height-85)/rows
    for i,(vid,n)in enumerate(views):
        v=n['attributes']['ifccad::viewport'];h=v['view']['height'];w=h*v['frame']['width']/v['frame']['height'];required=max(h/v['frame']['height'],w/(cellw-10),h/(cellh-10));scale=next((s for s in [5,10,20,25,50,75,100,150,200,250,500,1000]if s>=required-1e-8),math.ceil(required));v['frame']={'center':[20+cellw*(i%columns+.5),65+cellh*(rows-i//columns-.5)],'width':w/scale,'height':h/scale};n['attributes'].setdefault('openaec::annotation',{})['scale']=scale
    oldpaper=[nodes[p]for p in paper['children'].values()if p in nodes and 'ifccad::mText'in nodes[p]['attributes']]
    for i,n in enumerate(oldpaper):
        n['attributes']['ifccad::geom::placement']={'origin':[20,40-i*14,0],'xAxis':[1,0,0],'yAxis':[0,1,0]};t=n['attributes']['ifccad::mText'];t['height']=7 if i==0 else 3.5;t['attachment']='bottomLeft';t['content']=[{'inlines':[{'kind':'run','text':('OpenAEC · '+profile.get('title',profile['name'])+' · Demo')if i==0 else 'Bronlijnen en bronmaten · compacte IFCX-demonstratie · geen uitvoeringstekening'}]}]
    paper['children']={str(i):n['path']for i,n in enumerate([n for vid,n in views]+oldpaper)}
    layout=paper['attributes']['ifccad::layout'];layout['media']={'width':width,'height':height,'unit':'mm'}
    if 'plotSettings'in layout:
        plot=layout['plotSettings'];plot['area']={'mode':'Window','window':{'minX':0.,'minY':0.,'maxX':width,'maxY':height}};plot.setdefault('page',{})['printableArea']={'minX':0.,'minY':0.,'maxX':width,'maxY':height}
    window=nodes.get(r+'/modelWindow/1')
    if window:
        lo=[min(c[i]for c in clips)for i in [0,1]];hi=[max(c[i]for c in clips)for i in [2,3]];window['attributes']['ifccad::modelWindow']['view'].update({'center':[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2],'height':max(hi[1]-lo[1],(hi[0]-lo[0])/1.5)*1.06})
    original_children=deepcopy(root.get('children',{}));root['children']={k:p for k,p in original_children.items()if p in [model['path'],paper['path'],r+'/modelWindow/1']}
    oldreport=deepcopy(root['attributes'].get('openaec::annotation',{}).get('report',{}));report={'document':profile['name'],'sourceViewports':requested,'technicalViewports':len(views),'scope':'Selected source-based2D demonstration views; complete full source retained separately','sourceDwgSha256':oldreport.get('sourceDwgSha256'),'sourceNodes':len(document['data']),'removedModelOccurrences':removed,'textCleanup':cleanup,'paperWidthMm':width,'paperHeightMm':height,'sourceViewScales':[n['attributes'].get('openaec::annotation',{}).get('scale')for vid,n in views]}
    report['registration']=oldreport.get('registration');report['inventorySourceDimensions']=oldreport.get('inventory',{}).get('sourceDimensions')
    root['attributes'].setdefault('openaec::annotation',{})['report']={}
    # Avoid obsolete full-sheet diagnostic paths keeping excluded geometry alive.
    for n in d['data']:
        ann=n['attributes'].get('openaec::annotation',{})
        for key in ['sourceCurve','sourceLayer','positionStatus','binding']:ann.pop(key,None)
        label=n['attributes'].get('openaec::label')
        if isinstance(label,str):n['attributes']['openaec::label']=label.replace('\ufffd','·')
    keep=set();todo=[r]
    while todo:
        p=todo.pop()
        if p in keep or p not in nodes:continue
        keep.add(p);todo.extend(references(nodes[p]))
    root['children']={k:p for k,p in original_children.items()if p in keep}
    d['data']=[n for n in d['data']if n['path']in keep]
    physical={l['target']for n in d['data']for l in n['attributes'].get('openaec::links',[])if l.get('relation')=='depicts'and l['target'].startswith('/elements/')};counts=Counter()
    for n in d['data']:
        for k in ['ifccad::dimension','ifccad::mText','ifccad::hatch']:
            if k in n['attributes']:counts[k]+=1
    report.update({'sourceDrawingRoot':source_root,'drawingRoot':r,'linkedPileAnnotations':sum('pileNumber'in n['attributes'].get('openaec::annotation',{})for n in d['data']),'retainedNodes':len(d['data']),'distinctModelObjects':len(physical),'inventory':{'sourceDimensions':counts['ifccad::dimension'],'linearDimensions':counts['ifccad::dimension'],'angularDimensions':sum(n['attributes'].get('openaec::measurement',{}).get('unit')=='deg'for n in d['data']),'texts':counts['ifccad::mText'],'hatches':counts['ifccad::hatch']}})
    root['attributes']['openaec::annotation']['report']=deepcopy(report);root['attributes']['openaec::annotation']['profile']='compact-demonstration';root['attributes']['openaec::drawing']['name']=profile.get('title',profile['name'])+' · Demo';root['attributes']['openaec::label']=root['attributes']['openaec::drawing']['name']
    return d,report

def main():
    parser=argparse.ArgumentParser();parser.add_argument('source');parser.add_argument('profile');parser.add_argument('output');a=parser.parse_args();raw=Path(a.source).read_bytes();document=json.loads(gzip.decompress(raw)if a.source.endswith('.gz')else raw);profile=json.loads(Path(a.profile).read_text(encoding='utf-8'));out,report=compact_document(document,profile);encoded=json.dumps(out,ensure_ascii=False,separators=(',',':')).encode('utf-8');Path(a.output).write_bytes(gzip.compress(encoded,mtime=0));report['sourceSeedSha256']=hashlib.sha256(raw).hexdigest();report['compactSeedSha256']=hashlib.sha256(Path(a.output).read_bytes()).hexdigest();report['sourceBytes']=len(gzip.decompress(raw)if a.source.endswith('.gz')else raw);report['compactBytes']=len(encoded);Path(a.output+'.report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print(json.dumps({k:report[k]for k in ['document','sourceBytes','compactBytes','retainedNodes','distinctModelObjects']},ensure_ascii=False))
if __name__=='__main__':main()
