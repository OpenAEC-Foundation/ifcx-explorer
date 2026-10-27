"""Local, explicit curation. Never copies original documents or unrestricted IFC metadata."""
import argparse,collections,gzip,hashlib,json,math,pathlib,re,uuid
def semantic_class(source,name):
    if 'funderingspaal' in name.lower():return 'IfcPileType' if source.endswith('Type') else 'IfcPile'
    return {'IfcWallStandardCase':'IfcWall','IfcDoorStyle':'IfcDoorType','IfcWindowStyle':'IfcWindowType'}.get(source,source)

def enrich_seed(result):
    lengths={-18.:15.47,-20.:17.47,-20.5:17.97,-21.:18.47,-21.5:18.97,-22.:19.47}
    for r in result['elements']:
        r['ifcClass']=semantic_class(r['class'],r['name']);name=r['name'].lower();c=r['ifcClass']
        r['phase']='existing' if 'bestaand' in name or 'existing' in name else 'unspecified'
        if c=='IfcPile':
            r['category']='Fundering';match=re.search(r'funderingspaal:(-\d+(?:\.\d+)?)$',name)
            if match:
                tip=float(match[1]);r['phase']='planned';r['pile']={'status':'planned','tipNapM':tip,'scheduledLengthM':lengths[tip],'diameterMm':219,'positionStatus':'source IFC world coordinates','classificationStatus':'derived from technical family name and pile schedule'}
            else:r['pile']={'status':'existing','positionStatus':'source IFC world coordinates','classificationStatus':'derived from technical family name'}
        elif c.startswith('IfcFlow') or c=='IfcEnergyConversionDevice':r['category']='Installaties'
        elif c in ['IfcWall']:r['category']='Wanden'
        elif c in ['IfcRoof']:r['category']='Daken'
        elif c in ['IfcSlab','IfcCovering']:r['category']='Vloeren en afwerking'
        elif c in ['IfcBeam','IfcColumn'] or '_sfr_' in name or '_sc_' in name:r['category']='Fundering' if r.get('bounds',[[0,0,0],[0,0,1]])[1][2]<0 else 'Draagconstructie'
        elif c in ['IfcWindow','IfcDoor','IfcCurtainWall','IfcMember','IfcPlate']:r['category']='Gevels en kozijnen'
        elif c in ['IfcStair','IfcRailing']:r['category']='Trappen en leuningen'
        else:r['category']='Overige bouwdelen'
    for typ in result['types']:typ['ifcClass']=semantic_class(typ['class'],typ['name'])
    result['diagnostics']=[d for d in result['diagnostics'] if d['code']!='GEF_LEVEL_REVIEW']
    levels=sorted(s['groundElevationM'] for s in result['soundings'] if s['groundElevationM'] is not None)
    median=levels[len(levels)//2] if levels else 0
    for s in result['soundings']:
        if s['groundElevationM'] is not None and abs(s['groundElevationM']-median)>1:
            result['diagnostics'].append({'code':'GEF_LEVEL_REVIEW','node':s['id'],'note':'Source elevation differs >1 m from median; source sign retained, datum/level requires review.'})
    result['meta']['roomsHaveBoundaryGeometry']=False
    result['meta']['pileInventory']={'planned':sum(e.get('pile',{}).get('status')=='planned' for e in result['elements']),'existing':sum(e.get('pile',{}).get('status')=='existing' for e in result['elements'])}
    return result

def stable_id(kind,key):
    return f'/{kind}/'+uuid.uuid5(uuid.NAMESPACE_URL,'urn:openaec:school:'+str(key)).hex

def safe_name(value):
    text=str(value or '').strip()
    text=re.sub(r'[\w.+%-]+@[\w.-]+\.[A-Za-z]{2,}','[weggelaten]',text)
    return re.sub(r':\s*\d+$','',text)[:180]

def curate_properties(psets):
    allowed={'IsExternal','LoadBearing','FireRating','AcousticRating','ThermalTransmittance','Reference','Span','Pitch','Slope','Height','Width','Thickness','NominalDiameter','PressureClass','Status','Combustible','SurfaceSpreadOfFlame','Compartmentation'}
    out={}
    for name,values in sorted(psets.items()):
        if not name.startswith('Pset_') or not isinstance(values,dict):continue
        selected={k:v for k,v in values.items() if k in allowed and isinstance(v,(str,bool,int,float)) and not (isinstance(v,str) and '@' in v) and not(isinstance(v,float) and not math.isfinite(v))}
        if selected:out[name]=selected
    return out

def mesh_volume(points,faces):
    if len(faces)%3 or len(faces)<12:return None
    edges=collections.Counter()
    for a,b,c in zip(faces[::3],faces[1::3],faces[2::3]):
        for u,v in [(a,b),(b,c),(c,a)]:edges[tuple(sorted((u,v)))]+=1
    if any(n!=2 for n in edges.values()):return None
    origin=points[0]; volume=0.
    for i,j,k in zip(faces[::3],faces[1::3],faces[2::3]):
        a,b,c=[[p[d]-origin[d] for d in range(3)] for p in [points[i],points[j],points[k]]]
        volume+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0])
    return round(abs(volume)/6,9)

def parse_rooms(text,storey):
    return [{'number':number,'name':safe_name(name),'use':use,'areaM2':float(area.replace('.','').replace(',','.')),'storey':storey} for area,name,use,number in re.findall(r'([\d,.]+) m²\n([^\n]+)\n([^\n]*ruimte)\n(\d\.\d+)',text,re.I)]

def parse_gef(text):
    columns={}
    for index,unit,description,code in re.findall(r'#COLUMNINFO\s*=\s*(\d+)\s*,\s*([^,]+),\s*([^,\n]+),\s*(\d+)',text):columns[int(code)]=(int(index)-1,unit.strip())
    depth=columns.get(11,columns.get(1));cone=columns.get(2);friction=columns.get(3)
    if not depth or not cone or not friction:raise ValueError('GEF needs depth, cone and friction columns')
    samples=[];data=re.split(r'#EOH\s*=.*\n',text,maxsplit=1)[-1]
    for line in data.splitlines():
        if line.strip().startswith('#'):continue
        values=[float(v) for v in re.findall(r'[-+]?\d*\.?\d+(?:[Ee][-+]?\d+)?',line)]
        if len(values)<=max(depth[0],cone[0],friction[0]):continue
        selected=[values[c[0]] for c in [depth,cone,friction]]
        if any(abs(v)>=9999 or not math.isfinite(v) for v in selected):continue
        samples.append(selected)
    zid=re.search(r'#ZID\s*=\s*([^,]+),\s*([-\d.]+)',text)
    xy=re.search(r'#XYID\s*=\s*([^,]+),\s*([-\d.]+),\s*([-\d.]+)',text)
    return {'units':[depth[1],cone[1].replace('Mpa','MPa'),friction[1].replace('Mpa','MPa')],'samples':samples,'groundElevationM':float(zid[2]) if zid else None,'verticalCode':zid[1].strip() if zid else None,'xy':([float(xy[2]),float(xy[3])] if xy else None),'xyCode':xy[1].strip() if xy else None}

def curate(source,output):
    import ifcopenshell,ifcopenshell.geom,ifcopenshell.util.element as eu,ifcopenshell.util.unit as uu,ifcopenshell.util.placement as pu
    from pypdf import PdfReader
    source=pathlib.Path(source);model_path=next(source.rglob('*.ifc'));model=ifcopenshell.open(str(model_path));scale=uu.calculate_unit_scale(model)
    levels=sorted(model.by_type('IfcBuildingStorey'),key=lambda s:(s.Elevation or 0,s.GlobalId));level_keys=['ground','first','roof','upper-roof']
    level_ids={s.id():level_keys[i] for i,s in enumerate(levels)}
    result={'meta':{'format':'openaec-curated-building:0.1','sourceSchema':model.schema,'sourceSha256':hashlib.sha256(model_path.read_bytes()).hexdigest(),'extractor':ifcopenshell.version,'lengthUnit':'m','meshDeflectionM':.002,'originalDocumentsIncluded':False,'privacy':'Selected technical facts only; no owner history, addresses, contacts, original GUIDs or unrestricted property dumps.'},'storeys':[{'id':level_ids[s.id()],'name':['Begane grond','Eerste verdieping','Dakniveau','Hoog dak'][i],'elevationM':round((s.Elevation or 0)*scale,6)} for i,s in enumerate(levels)],'elements':[],'types':[],'materials':[],'materialSets':[],'systems':[],'openings':[],'rooms':[],'soundings':[],'diagnostics':[]}
    elements=sorted([e for e in model.by_type('IfcElement') if not e.is_a('IfcOpeningElement')],key=lambda e:e.GlobalId)
    ids={e.id():stable_id('elements',e.GlobalId) for e in elements};by_id={};types={};materials={};material_sets={}
    for e in elements:
        typ=eu.get_type(e);container=eu.get_container(e);storey=level_ids.get(container.id()) if container else None
        type_id=stable_id('types',typ.GlobalId) if typ else None
        if typ and type_id not in types:types[type_id]={'id':type_id,'name':safe_name(typ.Name or typ.is_a()),'class':typ.is_a(),'properties':curate_properties(eu.get_psets(typ))}
        if not storey:
            current=e
            for _ in range(20):
                parent=eu.get_aggregate(current)
                if not parent:break
                current=parent;container=eu.get_container(current)
                if container and container.id() in level_ids:storey=level_ids[container.id()];break
        rawmat=eu.get_material(e,should_skip_usage=True);mat_ids=[];layers=[]
        if rawmat:
            if rawmat.is_a('IfcMaterial'):parts=[(rawmat,None)]
            elif rawmat.is_a('IfcMaterialLayerSet'):parts=[(l.Material,l.LayerThickness*scale) for l in rawmat.MaterialLayers if l.Material]
            elif rawmat.is_a('IfcMaterialList'):parts=[(m,None) for m in rawmat.Materials]
            else:parts=[]
            for mat,thickness in parts:
                mid=stable_id('materials',mat.Name or 'Onbenoemd');materials[mid]={'id':mid,'name':safe_name(mat.Name or 'Onbenoemd materiaal')};mat_ids.append(mid)
                if thickness is not None:layers.append({'material':mid,'thicknessM':round(thickness,6)})
        set_id=None
        if layers:
            set_id=stable_id('material-sets',json.dumps(layers,sort_keys=True));material_sets[set_id]={'id':set_id,'layers':layers}
        children=sorted(ids[o.id()] for rel in getattr(e,'IsDecomposedBy',[]) for o in rel.RelatedObjects if o.id() in ids)
        r={'id':ids[e.id()],'name':safe_name(typ.Name if typ and typ.Name else e.Name or e.is_a()),'class':e.is_a(),'storey':storey,'type':type_id,'materials':mat_ids,'materialSet':set_id,'properties':curate_properties(eu.get_psets(e,should_inherit=False)),'children':children,'geometryStatus':'pending','role':'assembly' if children else 'component'}
        if e.ObjectPlacement:
            matrix=pu.get_local_placement(e.ObjectPlacement).tolist()
            for i in range(3):matrix[i][3]*=scale
            r['sourcePlacementM']=[[round(v,9) for v in row] for row in matrix]
        for name in ['OverallHeight','OverallWidth']:
            value=getattr(e,name,None)
            if value is not None:r.setdefault('parameters',{})[name+'M']=round(value*scale,6)
        result['elements'].append(r);by_id[e.id()]=r
    settings=ifcopenshell.geom.settings();settings.set(settings.USE_WORLD_COORDS,True);settings.set(settings.WELD_VERTICES,True);settings.set('mesher-linear-deflection',.002)
    iterator=ifcopenshell.geom.iterator(settings,model,4,include=elements,geometry_library='opencascade');count=0
    if iterator.initialize():
        while True:
            shape=iterator.get();r=by_id.get(shape.id)
            if r:
                verts=list(shape.geometry.verts);faces=list(shape.geometry.faces)
                points=[[round(v,6) for v in verts[i:i+3]] for i in range(0,len(verts),3)]
                if points and faces:
                    r['mesh']={'points':points,'faceVertexIndices':faces,'faceVertexCounts':[3]*(len(faces)//3)};r['geometryStatus']='source-tessellated';r['bounds']=[[min(p[a] for p in points) for a in range(3)],[max(p[a] for p in points) for a in range(3)]];r['volumeM3']=mesh_volume(points,faces)
                    try:
                        mat=shape.geometry.materials[0];colour=mat.diffuse
                        rgb=[float(getattr(colour,c)()) for c in ['r','g','b']]
                        transparency=mat.transparency
                        if all(math.isfinite(x) for x in rgb):r['appearance']={'color':rgb,'opacity':max(.15,1-float(transparency)) if math.isfinite(transparency) else 1.}
                    except (AttributeError,TypeError,IndexError):pass
                count+=1
                if count%250==0:print(json.dumps({'geometriesProcessed':count}),flush=True)
            if not iterator.next():break
    for r in result['elements']:
        if r['geometryStatus']=='pending':
            r['geometryStatus']='assembly-children' if r['children'] else 'unavailable'
            if not r['children']:result['diagnostics'].append({'code':'NO_SOURCE_MESH','node':r['id'],'class':r['class']})
        if r['children']:r['billable']=False
        else:r['billable']=True
    for system in sorted(model.by_type('IfcSystem'),key=lambda x:x.GlobalId):
        members=sorted({ids[o.id()] for rel in system.IsGroupedBy for o in rel.RelatedObjects if o.id() in ids})
        result['systems'].append({'id':stable_id('systems',system.GlobalId),'name':safe_name(system.Name or 'Installatiesysteem'),'members':members})
    for rel in model.by_type('IfcRelVoidsElement'):
        if rel.RelatingBuildingElement.id() not in ids:continue
        opening=rel.RelatedOpeningElement
        fills=sorted(ids[r.RelatedBuildingElement.id()] for r in getattr(opening,'HasFillings',[]) if r.RelatedBuildingElement.id() in ids)
        result['openings'].append({'id':stable_id('openings',opening.GlobalId),'host':ids[rel.RelatingBuildingElement.id()],'fills':fills})
    for pattern,level in [('2044-BP-21*.pdf','ground'),('2044-BP-22*.pdf','first')]:
        p=next(source.rglob(pattern));result['rooms'].extend(parse_rooms(PdfReader(p).pages[0].extract_text(),level))
    for i,p in enumerate(sorted(source.rglob('*.GEF')),1):
        sounding=parse_gef(p.read_text(encoding='cp1252'));sounding['id']=f'/ground/sounding-{i}';sounding['name']=f'Sondering {i}';result['soundings'].append(sounding)
    result['pileGroups']=[{'count':count,'diameterMm':219,'lengthM':length,'tipNapM':tip} for count,length,tip in [(3,15.47,-18.),(5,17.47,-20.),(2,17.97,-20.5),(13,18.47,-21.),(4,18.97,-21.5),(9,19.47,-22.)]]
    result['types']=sorted(types.values(),key=lambda x:x['id']);result['materials']=sorted(materials.values(),key=lambda x:x['id']);result['materialSets']=sorted(material_sets.values(),key=lambda x:x['id']);result['elements'].sort(key=lambda x:x['id']);result['openings'].sort(key=lambda x:x['id']);result['rooms'].sort(key=lambda x:x['number'])
    result['meta']['inventory']={'elements':len(elements),'openings':len(model.by_type('IfcOpeningElement')),'storeys':len(levels),'geometryCount':sum('mesh' in r for r in result['elements']),'classes':dict(sorted(collections.Counter(e.is_a() for e in elements).items()))}
    result=enrich_seed(result)
    output=pathlib.Path(output);output.parent.mkdir(parents=True,exist_ok=True);encoded=json.dumps(result,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode();output.write_bytes(gzip.compress(encoded,mtime=0))
    print(json.dumps({'inventory':result['meta']['inventory'],'rooms':len(result['rooms']),'systems':len(result['systems']),'materials':len(materials),'types':len(types),'diagnostics':len(result['diagnostics']),'jsonBytes':len(encoded),'compressedBytes':output.stat().st_size},ensure_ascii=False),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('source',help='Private Beatrix source directory (read only)');parser.add_argument('output',help='Selected curated JSON.gz');args=parser.parse_args();curate(args.source,args.output)
