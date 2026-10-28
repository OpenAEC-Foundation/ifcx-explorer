"""Assemble audited technical sheets from private native CAD conversion outputs."""
from pathlib import Path
from copy import deepcopy
from collections import Counter
import argparse,gzip,hashlib,json,math,re
from curate import body,common,source_id
from sheet_curate import remap_paths,dimension_fact
from curves import spline_polyline
from bind import clean_text
from assemble import read,link,plane

CONFIG={'pp21':(7,'Palenplan',2),'cp21':(8,'Constructietekening',14),'bds21':(9,'Doorsneden deel 1',5),'bp23':(3,'Dak',1)}

def paper_geometry(views):
    if not views:raise ValueError('No source viewports')
    x0=min(v['center']['x']-v['width']/2 for v in views);x1=max(v['center']['x']+v['width']/2 for v in views)
    y0=min(v['center']['y']-v['height']/2 for v in views);y1=max(v['center']['y']+v['height']/2 for v in views)
    width=max(1189.,math.ceil(x1-x0+40));height=max(841.,math.ceil(y1-y0+90));dx=20-x0;dy=70-y0
    return {'width':width,'height':height,'views':[{'id':v['id'],'center':[v['center']['x']+dx,v['center']['y']+dy],'width':v['width'],'height':v['height'],'scale':v['view_height']/v['height']}for v in views]}

def angular_picture(entity,block):
    _,v=body(entity);base=v['base'];p=base['insertion_point'];scale=base['insertion_scale'];a=base['insertion_rotation']
    if scale!={'x':1.,'y':1.,'z':1.} or base['normal']!={'x':0.,'y':0.,'z':1.}:raise ValueError('Unsupported angular picture transform')
    return {'ifccad::blockInstance':{'definition':block,'transform':{'placement':{'origin':[p['x'],p['y'],p['z']],'xAxis':[math.cos(a),math.sin(a),0.],'yAxis':[-math.sin(a),math.cos(a),0.]}}},'openaec::measurement':dimension_fact(entity),'openaec::annotation':{'projection':'original-angular-dimension-picture','editing':'source angular parameters retained; native parametric angular editing unavailable'}}

def assemble_sheet(work,name,template_path,output,source_dwg):
    drawing_id,title,view_count=CONFIG[name];rootpath='/cad/d1';source_id_path='/sources/'+name;work=Path(work)
    source=read(work/(name+'-private-plan.json'));meta=read(work/(name+'-private-plan.json.meta.json'));native=read(work/(name+'-native.ifcx'));mapped=read(work/(name+'-native.ifcx.map.json'))
    identities=read(work/'private-identities.json')['unique'];template=read(template_path);data=native['data'];nodes={n['path']:n for n in data};root=nodes[rootpath];drawing=root['attributes']['ifccad::drawing']
    handles={m['path']:m['handle']for m in mapped['mappings']};paths={h:p for p,h in handles.items()};raw={common(e)['handle']:e for e in source['entities']};roots=set(meta['rootHandles']);blocks={n['attributes']['ifccad::blockDefinition']['name'].upper():n for n in data if 'ifccad::blockDefinition'in n['attributes']};records=source['block_records']['entries'];owner_nodes={r['handle']:blocks[k]for k,r in records.items()if k in blocks};owner_nodes[records['*MODEL_SPACE']['handle']]=nodes[rootpath+'/layout/1'];layers={n['attributes']['ifccad::layer']['name']:n['path']for n in data if 'ifccad::layer'in n['attributes']};next_id=drawing['nextEntityId'];recovered=[]
    # Preserve available native appearance for geometry recovered in the same style.
    style=lambda c:json.dumps({k:c.get(k)for k in ['layer','color','line_weight','linetype','linetype_scale','transparency']},sort_keys=True)
    appearance={style(common(raw[h])):deepcopy(nodes[p]['attributes']['ifccad::entity'])for p,h in handles.items()if h in raw}
    legacy_path=work/(name+'-legacy.ifcx');old={}
    if legacy_path.exists():
        legacy=read(legacy_path);oldnodes={n['path']:n for n in legacy['data']};old={m['handle']:oldnodes[m['path']]for m in read(str(legacy_path)+'.map.json')['mappings']}
    for h,e in raw.items():
        kind,v=body(e)
        if h in paths or kind in ['Block','BlockEnd']:continue
        attrs={'ifccad::entity':deepcopy(appearance.get(style(common(e)),{'layer':layers[common(e)['layer']]}))}
        if kind=='Spline':
            attrs.update({'ifccad::geom::placement':plane(z=v['control_points'][0]['z']),'ifccad::geom::planarPolyline':{'vertices':spline_polyline(v,.05),'closed':v['flags']['closed']},'openaec::annotation':{'sourceCurve':{k:v[k]for k in ['degree','knots','control_points','weights','flags']},'projection':'adaptive-sampled-chord','sampledChordToleranceMm':.05}})
        elif kind=='Dimension' and next(iter(e['Dimension'])).startswith('Angular'):
            attrs.update(angular_picture(e,blocks[v['base']['block_name'].upper()]['path']))
        elif kind=='Hatch' and h in old:
            attrs.update({k:deepcopy(value)for k,value in old[h]['attributes'].items()if k in ['ifccad::hatch','ifccad::geom::placement']});attrs['openaec::annotation']={'projection':'source-boundary-with-explicit-join-tolerance','joinToleranceMm':.25}
        else:raise ValueError(f'Unhandled omitted technical source entity {kind}/{h:X}')
        path=f'{rootpath}/e{next_id}';next_id+=1;n={'path':path,'attributes':attrs};data.append(n);nodes[path]=n;handles[path]=h;paths[h]=path;owner_nodes[common(e)['owner_handle']].setdefault('children',{})['recovered'+str(h)]=path;recovered.append({'kind':kind,'sourceHandle':f'{h:X}','entity':path})
    pile_links={}
    if name=='pp21':
        from sheet_links import pile_annotation_bindings
        pile_links=pile_annotation_bindings(source['entities'],roots,identities,read('crates/ifcx-reference/data/pile-integration.json')['loads'])
    counts=Counter();physical=set();identity_entities=0;ambiguous=read(work/'private-identities.json')['ambiguous'];ambiguities=0
    for path,h in handles.items():
        e=raw[h];kind,v=body(e);c=common(e);a=nodes[path]['attributes'];occurrence=h in roots;tag=source_id(c);annotation=a.setdefault('openaec::annotation',{})
        annotation.update({'kind':'source-dimension'if kind=='Dimension'else 'source-text'if kind in ['MText','Text']else 'source-symbol'if kind=='Insert'else 'source-geometry','status':'source','source':source_id_path,'sourceHandle':f'{h:X}','sourceLayer':c['layer'],'positionStatus':'DWG source coordinates; occurrence identity link only; no inferred world placement'})
        a['openaec::drawingRef']=rootpath;a['openaec::links']=[link('source',source_id_path)]
        if h in pile_links:
            l=pile_links[h];a['openaec::links'].extend([link('depicts',l['element']),link('loads','/ground/pile-plan-integration')]);annotation.update({'binding':'checked-PP21-load-label-registration','pileNumber':l['number'],'designLoadKn':l['designLoadKn']});physical.add(l['element'])
        elif occurrence and tag in identities:
            target=identities[tag]['id'];a['openaec::links'].append(link('depicts',target));physical.add(target);identity_entities+=1;annotation['binding']='unique-shared-authoring-id'
        else:annotation['binding']='reusable-definition; occurrence owns identity'if not occurrence else 'source-only-no-proven-model-identity'
        if occurrence and tag in ambiguous:ambiguities+=1
        if kind=='Dimension':
            fact=dimension_fact(e);a['openaec::measurement']=fact;a['openaec::label']=f"Bronmaat {fact['value']:.3f} {fact['unit']}";counts['angularDimensions'if fact['unit']=='deg'else 'linearDimensions']+=1
        else:a['openaec::label']=clean_text(v['value'])if kind in ['MText','Text']else 'Brontekenobject '+kind
        if occurrence:counts[kind]+=1
    # Every non-marker source entity now has exactly one native representation.
    if {h for h,e in raw.items()if body(e)[0]not in ['Block','BlockEnd']}!=set(paths):raise ValueError('Incomplete source coverage')
    for n in data:
        a=n['attributes']
        if 'ifccad::textStyle'in a:
            original=deepcopy(a['ifccad::textStyle']['font']);a['ifccad::textStyle']['font']={'cadFontName':'Arial'};a.setdefault('openaec::annotation',{}).update({'kind':'source-text-style','originalFont':original,'displayFont':'Arial'})
    if len(meta['viewports'])!=view_count:raise ValueError('Unexpected viewport coverage')
    paper=paper_geometry(meta['viewports']);template_nodes={n['path']:n for n in template['data']};layout=deepcopy(template_nodes[rootpath+'/layout/2']);layout['children']={};la=layout['attributes'];la['ifccad::layout']['name']=name.upper().replace('PP21','PP-21').replace('CP21','CP-21').replace('BDS21','BDS-21');paper_name=la['ifccad::layout']['name'];width,height=paper['width'],paper['height']
    la['ifccad::layout']['media'].update({'width':width,'height':height});ps=la['ifccad::layout']['plotSettings'];ps['area']['window'].update({'maxX':width,'maxY':height});ps['page']['printableArea'].update({'maxX':width,'maxY':height});la['ifccad::paperCanvas']['view'].update({'center':[width/2,height/2],'height':height+30});data.append(layout);root['children']['paper']=layout['path']
    def paper_entity(attrs):
        nonlocal next_id
        path=f'{rootpath}/e{next_id}';next_id+=1;attrs['ifccad::entity']={'layer':next(iter(layers.values()))};attrs['openaec::drawingRef']=rootpath;attrs.setdefault('openaec::annotation',{'kind':'authored-sheet','status':'reference'});data.append({'path':path,'attributes':attrs});layout['children'][str(next_id)]=path;return path
    vp_template=next(n for n in template['data']if 'ifccad::viewport'in n['attributes'])
    for original,frame in zip(meta['viewports'],paper['views']):
        attrs=deepcopy(vp_template['attributes']);vp=attrs['ifccad::viewport'];vp['frame']={k:frame[k]for k in ['center','width','height']};v=original;vp['view'].update({'target':[v['view_center']['x'],v['view_center']['y'],0.],'height':v['view_height']});attrs['openaec::annotation']={'kind':'sheet-viewport','status':'source-derived','unit':'mm','sourceViewport':v['id'],'scale':frame['scale']};paper_entity(attrs)
    # Own title, test/provenance note and border, never the original title block.
    style_path=next(n['path']for n in data if 'ifccad::textStyle'in n['attributes'])
    def text(value,x,y,h):return {'ifccad::geom::placement':plane(x,y),'ifccad::mText':{'height':h,'style':style_path,'attachment':'bottomLeft','flow':'horizontal','wrapWidth':width-40,'content':[{'inlines':[{'kind':'run','text':value}]}]}}
    paper_entity(text('OpenAEC  |  '+paper_name+'  |  '+title,20,40,7))
    paper_entity(text('IFCX referentie · oorspronkelijke bronmaten en vensters · eigen bladopmaak · bron DWG '+paper_name,20,24,3.5))
    note='TEST: draagkracht fictief; CPT-plaatsing indicatief. Geen funderingsadvies.'if name=='pp21'else 'Historische technische broninhoud; geen nieuwe constructieve toets of uitvoeringsgoedkeuring.'
    paper_entity(text(note,20,12,3.5));paper_entity({'ifccad::geom::placement':plane(),'ifccad::geom::planarPolyline':{'vertices':[[10.,5.],[width-10,5.],[width-10,height-10],[10.,height-10]],'closed':True}})
    window=deepcopy(template_nodes[rootpath+'/modelWindow/1']);lo=[min(v['view_center'][k]-v['view_height']*(v['width']/v['height']if k=='x'else 1)/2 for v in meta['viewports'])for k in ['x','y']];hi=[max(v['view_center'][k]+v['view_height']*(v['width']/v['height']if k=='x'else 1)/2 for v in meta['viewports'])for k in ['x','y']];window['attributes']['ifccad::modelWindow']['view'].update({'center':[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2],'height':max(hi[1]-lo[1],(hi[0]-lo[0])/1.5)*1.06});data.append(window);root['children']['modelWindow']=window['path']
    drawing.update({'nextEntityId':next_id,'nextLayoutId':3,'nextModelWindowId':2,'modelWindows':[window['path']]});root['attributes']['ifccad::drawingWorkspace']['activeLayout']=layout['path'];root['attributes']['ifccad::modelViewState']={'activeModelWindow':window['path']}
    report={'document':paper_name,'sourceDwgSha256':hashlib.sha256(Path(source_dwg).read_bytes()).hexdigest(),'inventory':{**dict(counts),'linearDimensions':counts['linearDimensions'],'angularDimensions':counts['angularDimensions']},'technicalViewports':view_count,'paperWidthMm':width,'paperHeightMm':height,'sourceViewScales':[v['scale']for v in paper['views']],'linkedOccurrences':identity_entities,'linkedPileAnnotations':len(pile_links),'distinctModelObjects':len(physical),'ambiguousOccurrencesUnlinked':ambiguities,'recovered':recovered,'conversionDiagnostics':mapped['diagnostics'],'scope':meta['scope'],'positionStatus':'Identity-linked drawing occurrences; no inferred section/world-coordinate registration','fontSubstitution':'Arial; original font metadata retained'}
    root['attributes'].update({'openaec::label':paper_name+' · '+title,'openaec::drawing':{'name':paper_name+' · '+title,'kind':'source-sheet','axis':2,'valueM':0.,'layout':layout['path'],'unit':'mm'},'openaec::annotation':{'kind':'source-sheet','status':'curated-source','source':source_id_path,'report':report},'openaec::provenance':{'status':'curated-source','source':source_id_path,'note':note}})
    data.append({'path':source_id_path,'attributes':{'openaec::label':paper_name+' · technische broninhoud','openaec::source':{'document':paper_name+' DWG; original technical Model-space and paper viewports; own title block','pages':[1],'embedded':False}}})
    for n in data:
        if 'ifccad::layout'in n['attributes']or 'ifccad::blockDefinition'in n['attributes']:n['children']={str(i):path for i,path in enumerate(n.get('children',{}).values())}
    native['header']=deepcopy(template['header']);native['header'].update({'id':'urn:openaec:school:drawing:'+name,'timestamp':'2026-10-28T00:00:00Z'});native['imports']=deepcopy(template['imports']);native['schemas']={};native=remap_paths(native,drawing_id)
    encoded=json.dumps(native,ensure_ascii=False,separators=(',',':')).encode('utf-8')
    if re.search(rb'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}',encoded):raise ValueError('Contact-like text must be reviewed before publishing')
    Path(output).write_bytes(gzip.compress(encoded,mtime=0));Path(str(output)+'.report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print(paper_name,'nodes',len(data),'bytes',len(encoded),'views',view_count,'dimensions',counts['linearDimensions'],counts['angularDimensions'],'unique model links',len(physical),'recovered',Counter(r['kind']for r in recovered))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('work');p.add_argument('name',choices=CONFIG);p.add_argument('template');p.add_argument('output');p.add_argument('source_dwg');a=p.parse_args();assemble_sheet(a.work,a.name,a.template,a.output,a.source_dwg)
