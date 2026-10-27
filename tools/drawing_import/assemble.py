"""Build the public technical IFCX seed from private authoring intermediates."""
from pathlib import Path
from collections import defaultdict,Counter
from copy import deepcopy
import argparse,gzip,json,math,re
from curate import body,common,source_id
from bind import clean_text,checked_registration,witness_identity_links
from curves import spline_polyline

def read(path):return json.loads(Path(path).read_text(encoding='utf-8'))
def link(relation,target):return {'relation':relation,'target':target}
def plane(x=0,y=0,z=0):return {'origin':[x,y,z],'xAxis':[1,0,0],'yAxis':[0,1,0]}

def assemble(workdir,template_path,output):
    p=Path(workdir);source=read(p/'private-plan.json');meta=read(p/'private-plan.json.meta.json')
    native=read(p/'document-native.ifcx');mapped=read(p/'document-native.ifcx.map.json')
    legacy=read(p/'private-native.ifcx');legacy_map=read(p/'private-native.ifcx.map.json')
    identities=read(p/'private-identities.json')['unique']
    template=read(template_path);template_nodes={n['path']:n for n in template['data']}
    data=native['data'];nodes={n['path']:n for n in data};root=nodes['/cad/d1'];drawing=root['attributes']['ifccad::drawing']
    raw={common(e)['handle']:e for e in source['entities']}
    handles={m['path']:m['handle'] for m in mapped['mappings']};paths={h:path for path,h in handles.items()}
    records=source['block_records']['entries'];model_owner=records['*MODEL_SPACE']['handle']
    blocks={n['attributes']['ifccad::blockDefinition']['name'].upper():n for n in data if 'ifccad::blockDefinition' in n['attributes']}
    owner_nodes={r['handle']:blocks[name] for name,r in records.items() if name in blocks}
    owner_nodes[model_owner]=nodes['/cad/d1/layout/1']
    layers={n['attributes']['ifccad::layer']['name']:n['path'] for n in data if 'ifccad::layer' in n['attributes']}
    next_id=drawing['nextEntityId'];recovered=[]
    old_by_handle={m['handle']:next(n for n in legacy['data'] if n['path']==m['path']) for m in legacy_map['mappings'] if m['handle'] not in paths and 'Hatch' in raw.get(m['handle'],{})}
    for handle,e in raw.items():
        kind,v=body(e)
        if kind in ['Block','BlockEnd'] or handle in paths:continue
        attrs={'ifccad::entity':{'layer':layers[common(e)['layer']]}}
        if kind=='Spline':
            vertices=spline_polyline(v,.05)
            attrs.update({'ifccad::geom::placement':plane(z=v['control_points'][0]['z']),'ifccad::geom::planarPolyline':{'vertices':vertices,'closed':v['flags']['closed']}})
            attrs['openaec::annotation']={'sourceCurve':{k:v[k] for k in ['degree','knots','control_points','weights','flags']},'projection':'adaptive-sampled-chord','sampledChordToleranceMm':.05}
        elif kind=='Hatch' and handle in old_by_handle:
            attrs.update({k:deepcopy(value) for k,value in old_by_handle[handle]['attributes'].items() if k in ['ifccad::hatch','ifccad::geom::placement']})
            attrs['openaec::annotation']={'projection':'source-boundary-with-explicit-join-tolerance','joinToleranceMm':.25}
        else:raise ValueError(f'Unaccounted source entity {kind}/{handle:X}')
        path=f'/cad/d1/e{next_id}';next_id+=1
        n={'path':path,'attributes':attrs};data.append(n);nodes[path]=n;handles[path]=handle;paths[handle]=path
        scope=owner_nodes[common(e)['owner_handle']];scope.setdefault('children',{})[f'recovered{handle}']=path
        recovered.append({'kind':kind,'entity':path,'sourceHandle':f'{handle:X}'})

    # Establish the independent 90-degree source/model registration using every
    # unique shared System Panel placement with a directly comparable base point.
    pairs=[]
    for h in meta['rootHandles']:
        e=raw[h];kind,v=body(e);identity=identities.get(source_id(common(e)))
        if kind=='Insert' and identity and v['block_name'].startswith('System Panel') and v['normal']['z']>0:
            a=[v['insert_point']['x'],v['insert_point']['y']];b=[r[3] for r in identity['placement']][:2]
            pairs.append({'sourceMm':a,'modelMm':b,'target':identity['id']})
    registration=checked_registration(pairs)

    # Source grids and room labels share authoring IDs within this DWG. Retain
    # those proven groups instead of placing labels at invented room centroids.
    groups=defaultdict(list)
    for h in meta['rootHandles']:
        if source_id(common(raw[h])):groups[source_id(common(raw[h]))].append(h)
    grid_ids={};room_ids={};grids=[]
    for tag,members in groups.items():
        texts=[clean_text(body(raw[h])[1]['value']) for h in members if body(raw[h])[0]=='MText']
        lines=[h for h in members if body(raw[h])[0]=='Line' and 'Stramien' in common(raw[h])['layer']]
        labels=[t for t in texts if re.fullmatch(r'[A-Z]\d*|[1-9]',t)]
        if lines and len(labels)==1:
            name=labels[0];path='/grids/bp21/'+name;grid_ids[tag]=path;v=body(raw[lines[0]])[1]
            geometry=[[-v[k]['y']*.001,v[k]['x']*.001,0] for k in ['start','end']]
            grids.append({'path':path,'attributes':{'bsi::ifc::class':{'code':'IfcGridAxis','uri':'urn:openaec:school:IfcGridAxis'},'openaec::label':'Stramien '+name,'openaec::annotation':{'kind':'grid-axis','status':'source','name':name,'geometryModelM':geometry},'openaec::links':[link('source','/sources/bp21')]}})
        numbers=[t for t in texts if re.fullmatch(r'0\.\d{2}',t)]
        if len(numbers)==1 and any('Ruimte element' in common(raw[h])['layer'] for h in members):room_ids[tag]='/spaces/'+numbers[0]

    segments=[]
    for h in meta['rootHandles']:
        kind,v=body(raw[h]);identity=identities.get(source_id(common(raw[h])))
        if kind=='Line' and identity and identity['class'] in ['IfcWall','IfcWallStandardCase','IfcDoor','IfcWindow','IfcColumn','IfcCurtainWall','IfcMember','IfcPlate']:
            segments.append(([v['start']['x'],v['start']['y']],[v['end']['x'],v['end']['y']],identity['id']))
    stats=Counter();physical_targets=set()
    for path,handle in handles.items():
        n=nodes[path];attrs=n['attributes'];e=raw[handle];kind,v=body(e);c=common(e);tag=source_id(c)
        occurrence=handle in meta['rootHandles']
        is_grid=occurrence and tag in grid_ids;is_room=occurrence and tag in room_ids
        annotation=attrs.setdefault('openaec::annotation',{})
        annotation.update({'kind':'source-grid' if is_grid else 'source-room-label' if is_room else 'source-dimension' if kind=='Dimension' else 'source-text' if kind=='MText' else 'source-symbol' if kind=='Insert' else 'source-geometry','status':'source','source':'/sources/bp21','sourceHandle':f'{handle:X}','sourceLayer':c['layer'],'positionStatus':'DWG-source-mm; registered separately to IFC world'})
        attrs['openaec::drawingRef']='/cad/d1';links=[link('source','/sources/bp21')]
        if is_grid:links.append(link('depicts',grid_ids[tag]))
        elif is_room:links.append(link('annotates',room_ids[tag]))
        elif occurrence and tag in identities:
            target=identities[tag]['id'];links.append(link('depicts',target));physical_targets.add(target)
            annotation['binding']='unique-shared-authoring-id';stats['identityLinkedEntities']+=1
        else:annotation['binding']='source-only-no-proven-model-identity' if occurrence else 'reusable-definition; identity belongs to occurrence'
        label=clean_text(v['value']) if kind=='MText' else 'Stramien '+next(g['attributes']['openaec::annotation']['name'] for g in grids if g['path']==grid_ids[tag]) if is_grid else 'Brontekenobject · '+kind
        if kind=='Dimension':
            value=v['base']['actual_measurement'];label=f'Bronmaat {value:.3f} mm'
            attrs['openaec::measurement']={'value':value,'unit':'mm','method':'original-DWG-DIMENSION','status':'source','userText':v['base'].get('user_text'),'witnessPointsSourceMm':[[v[k]['x'],v[k]['y']] for k in ['first_point','second_point']]}
            for point in [v['first_point'],v['second_point']]:
                # Only exact parallel grid-coordinate matches establish a grid reference.
                angle=v['rotation'];axis=0 if abs(math.sin(angle))<1e-6 else 1 if abs(math.cos(angle))<1e-6 else None
                if axis is None:continue
                coordinate='x' if axis==0 else 'y'
                candidates=[]
                for grid in grids:
                    source_line=next(body(raw[h])[1] for h in groups[next(t for t,gid in grid_ids.items() if gid==grid['path'])] if body(raw[h])[0]=='Line')
                    if abs(source_line['start'][coordinate]-source_line['end'][coordinate])<.01 and abs(point[coordinate]-source_line['start'][coordinate])<.01:candidates.append(grid['path'])
                if len(candidates)==1:links.append(link('measures',candidates[0]))
                elif not candidates:
                    for target in witness_identity_links([point['x'],point['y']],segments):
                        links.append(link('measures',target));physical_targets.add(target)
                        annotation['binding']='source-witness-on-identity-linked-geometry'
            if any(l['target'].startswith('/elements/') for l in links):stats['dimensionsLinkedToElements']+=1
            if any(l['target'].startswith('/grids/') for l in links):stats['dimensionsLinkedToGrids']+=1
            stats['sourceDimensions']+=1
        attrs['openaec::label']=label;attrs['openaec::links']=list({(l['relation'],l['target']):l for l in links}.values())
        if handle in meta['rootHandles']:stats['modelSpaceObjects']+=1
    # Explicit font substitution keeps every source string and position. Source
    # font names are retained as technical metadata; they are not redistributed.
    for n in data:
        a=n['attributes']
        if 'ifccad::textStyle' in a:
            style=a['ifccad::textStyle'];a['openaec::annotation']={'kind':'source-text-style','originalFont':deepcopy(style['font']),'displayFont':'Arial'};style['font']={'cadFontName':'Arial'}

    root['attributes']['openaec::label']='Begane grond · BP-21'
    root['attributes']['openaec::drawing']={'name':'Begane grond · BP-21','kind':'source-plan','axis':2,'valueM':0,'layout':'/cad/d1/layout/1','unit':'mm'}
    report={'document':'BP-21','revision':'B, 21-02-2024','sourceDwgSha256':'c33cfa9a600edd82503404e14992eecabc70ba15d3744f41b6dc39978b72794c','registration':registration,'sourceViewportClipMm':meta['clipMm'],'inventory':dict(stats),'distinctModelObjects':len(physical_targets),'gridAxes':len(grids),'roomGroups':len(room_ids),'recovered':recovered,'conversionDiagnostics':mapped['diagnostics'],'scope':'Original floor-plan viewport and dependent CAD blocks. Original title block, separate isometric view and legend viewport are excluded. Font substitution Arial; source curves retained with sampled display projection.'}
    root['attributes']['openaec::annotation']={'kind':'source-plan','source':'/sources/bp21','report':report}
    root['attributes']['openaec::provenance']={'status':'curated-source','source':'/sources/bp21','note':'Original BP-21 CAD dimensions, grids, text and symbols; shared authoring identity links; original source files not embedded.'}
    data.extend(grids)
    data.append({'path':'/grids/bp21','children':{str(i):g['path'] for i,g in enumerate(grids)},'attributes':{'bsi::ifc::class':{'code':'IfcGrid','uri':'urn:openaec:school:IfcGrid'},'openaec::label':'Stramienen BP-21','openaec::annotation':{'kind':'source-grid','status':'source','registration':registration['sourceToModelXY']}}})
    data.append({'path':'/sources/bp21','attributes':{'openaec::label':'BP-21 · oorspronkelijke plattegrond','openaec::source':{'document':'BP-21 floor plan; revision B 21-02-2024; curated DWG technical content','pages':[1],'embedded':False}}})
    # An authored A0 paper canvas with the original floor-plan viewport at 1:50.
    paper=deepcopy(template_nodes['/cad/d1/layout/2']);paper['children']={};data.append(paper);root['children']['paper']=paper['path']
    vp=deepcopy(next(n for n in template['data'] if 'ifccad::viewport' in n['attributes']))
    vp['path']=f'/cad/d1/e{next_id}';next_id+=1;va=vp['attributes'];va['ifccad::entity']['layer']=next(iter(layers.values()));va['openaec::annotation']={'kind':'sheet-viewport','status':'authored-reference','positionStatus':'A0, source viewport 1:50'}
    view=meta['sourceViewport'];height=view['view_height'];cx=view['view_center']['x'];cy=view['view_center']['y']
    va['ifccad::viewport']['frame']={'center':[500,430],'width':view['width'],'height':view['height']}
    va['ifccad::viewport']['view'].update({'target':[cx,cy,0],'height':height})
    paper['children']['viewport']=vp['path'];data.append(vp)
    window=deepcopy(template_nodes['/cad/d1/modelWindow/1']);window['attributes']['ifccad::modelWindow']['view'].update({'center':[cx,cy],'height':height*1.08});data.append(window)
    root['children']['modelWindow']=window['path'];drawing.update({'nextEntityId':next_id,'nextLayoutId':3,'nextModelWindowId':2,'modelWindows':[window['path']]})
    root['attributes']['ifccad::drawingWorkspace'].update({'activeLayout':'/cad/d1/layout/1'})
    root['attributes']['ifccad::modelViewState']={'activeModelWindow':window['path']}
    for n in data:
        if 'ifccad::layout' in n['attributes'] or 'ifccad::blockDefinition' in n['attributes']:
            children=n.get('children',{})
            ordered=sorted(children,key=lambda key:(0,int(key)) if key.isdigit() else (1,key))
            n['children']={str(i):children[key] for i,key in enumerate(ordered)}
    native['header']=deepcopy(template['header']);native['header']['timestamp']='2026-10-27T00:00:00Z';native['imports']=deepcopy(template['imports']);native['schemas']={}
    encoded=json.dumps(native,ensure_ascii=False,separators=(',',':')).encode('utf-8')
    Path(output).write_bytes(gzip.compress(encoded,mtime=0))
    Path(str(output)+'.report.json').write_text(json.dumps({k:v for k,v in report.items() if k not in ['recovered','conversionDiagnostics']},ensure_ascii=False,indent=2),encoding='utf-8')
    print('Public seed:',len(data),'nodes;',len(encoded),'bytes;',dict(stats),'; grids',len(grids),'; rooms',len(room_ids),'; model objects',len(physical_targets))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('workdir');parser.add_argument('template');parser.add_argument('output');args=parser.parse_args();assemble(args.workdir,args.template,args.output)
