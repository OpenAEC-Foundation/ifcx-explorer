from copy import deepcopy
import unittest
from compact import compact_document, text_bounds

def fixture():
 r='/cad/d1'
 def n(p,a,children=None):
  v={'path':r+p,'attributes':a}
  if children is not None:v['children']={str(i):r+x for i,x in enumerate(children)}
  return v
 entity={'ifccad::entity':{'layer':r+'/layer/1'}}
 def line(p,x,y):return n(p,{**entity,'ifccad::geom::lineSegment':{'start':[x,y],'end':[x+10,y]}})
 def text(p,value,x,y,extra=None):return n(p,{**entity,'ifccad::geom::placement':{'origin':[x,y,0],'xAxis':[1,0,0],'yAxis':[0,1,0]},'ifccad::mText':{'height':2,'style':r+'/textStyle/1','attachment':'topLeft','content':[{'inlines':[{'kind':'run','text':value}]}]},**(extra or {})})
 nodes=[n('',{'ifccad::drawing':{'modelWindows':[r+'/modelWindow/1']},'openaec::drawing':{'name':'Test','layout':r+'/layout/2'},'openaec::annotation':{'report':{'document':'BP-21','sourceDwgSha256':'abc'}}},['/layout/1','/layout/2','/layer/1','/textStyle/1','/block/1','/block/2','/modelWindow/1']),n('/layout/1',{'ifccad::layout':{'kind':'Model'}},['/e1','/e2','/e3','/e4','/e5','/e6','/e7']),n('/layout/2',{'ifccad::layout':{'kind':'Paper','name':'Demo'}},['/e80','/e81']),n('/e80',{**entity,'ifccad::viewport':{'model':r+'/layout/1','frame':{'center':[10,10],'width':100,'height':100},'view':{'height':100,'target':[50,50,0],'center':[0,0],'direction':[0,0,1]}},'openaec::annotation':{'sourceViewport':2}}),n('/e81',{**entity,'ifccad::viewport':{'model':r+'/layout/1','frame':{'center':[150,10],'width':100,'height':100},'view':{'height':100,'target':[1050,50,0],'center':[0,0],'direction':[0,0,1]}},'openaec::annotation':{'sourceViewport':3}}),n('/layer/1',{'ifccad::layer':{'name':'Lines'}}),n('/textStyle/1',{'ifccad::textStyle':{'name':'Arial'}}),n('/block/1',{'ifccad::blockDefinition':{'name':'wall-main'}},['/e10']),line('/e10',0,0),n('/block/2',{'ifccad::blockDefinition':{'name':'3D Nieuw'}},['/e11']),line('/e11',0,0),n('/e1',{**entity,'ifccad::blockInstance':{'definition':r+'/block/1','transform':{'placement':{'origin':[10,20,0],'xAxis':[1,0,0],'yAxis':[0,1,0]}}},'openaec::links':[{'relation':'depicts','target':'/elements/a'}]}),n('/e2',{**entity,'ifccad::blockInstance':{'definition':r+'/block/2','transform':{'placement':{'origin':[20,20,0]}}}}),line('/e3',1000,0),line('/e4',-10,60),text('/e5','Room',20,40),text('/e6','Room',20,40),text('/e7','Door',20,40),n('/modelWindow/1',{'ifccad::modelWindow':{'view':{'height':2000,'center':[500,0]}}})]
 return {'header':{'id':'test'},'data':nodes}, {'viewIds':[2],'excludeBlocks':['3D','renvooi'],'name':'BP-21','title':'Test'}

class CompactTests(unittest.TestCase):
 def test_source_selection_keeps_crossing_lines_and_linked_geometry_prunes_3d_dependencies(self):
  d,p=fixture();out,report=compact_document(d,p);nodes={n['path']:n for n in out['data']}
  for path in ['/e1','/e4','/e10']:self.assertIn('/cad/d1'+path,nodes)
  for path in ['/e2','/e3','/e11','/block/2','/e81']:self.assertNotIn('/cad/d1'+path,nodes)
  self.assertEqual(nodes['/cad/d1/e10']['attributes'],next(n for n in d['data']if n['path']=='/cad/d1/e10')['attributes'])
  self.assertEqual(nodes['/cad/d1/e1']['attributes']['openaec::links'],[{'relation':'depicts','target':'/elements/a'}])
  self.assertEqual(report['sourceViewports'],[2]);self.assertEqual(d['data'][1]['children']['1'],'/cad/d1/e2')
 def test_duplicate_and_overlap_edits_are_deterministic_and_keep_original_content(self):
  d,p=fixture();a,r=compact_document(d,p);b,s=compact_document(d,p);self.assertEqual((a,r),(b,s))
  self.assertEqual(len(r['textCleanup']['duplicates']),1);self.assertEqual(len(r['textCleanup']['moved']),1)
  model=next(n for n in a['data']if n['path']=='/cad/d1/layout/1');self.assertEqual(list(model['children']),[str(i)for i in range(len(model['children']))])
  n=next(n for n in a['data']if n['path']=='/cad/d1/e7');self.assertEqual(n['attributes']['ifccad::mText']['content'][0]['inlines'][0]['text'],'Door')
 def test_different_linked_numbers_are_preserved_even_when_coincident(self):
  d,p=fixture()
  for n in d['data']:
   if n['path'].endswith(('/e5','/e6')):n['attributes']['openaec::links']=[{'relation':'annotates','target':'/spaces/'+n['path'][-2:]}]
  out,r=compact_document(d,p);self.assertTrue(all(any(n['path'].endswith(x)for n in out['data'])for x in ['/e5','/e6']))
 def test_rotated_text_bounds_and_nested_text_are_collision_obstacles(self):
  d,p=fixture();n=deepcopy(next(n for n in d['data']if n['path'].endswith('/e5')));n['attributes']['ifccad::geom::placement']['xAxis']=[0,1,0];n['attributes']['ifccad::geom::placement']['yAxis']=[-1,0,0];box=text_bounds(n);self.assertGreater(box[3]-box[1],box[2]-box[0])
  block=next(n for n in d['data']if n['path'].endswith('/block/1'));n['path']='/cad/d1/e12';n['attributes']['ifccad::geom::placement']['origin']=[10,20,0];block['children']['1']=n['path'];d['data'].append(n)
  out,r=compact_document(d,p);self.assertGreater(r['textCleanup']['nestedObstacles'],0)
 def test_unknown_visible_geometry_is_rejected_instead_of_silently_omitted(self):
  d,p=fixture();n=next(n for n in d['data']if n['path'].endswith('/e4'));n['attributes'].pop('ifccad::geom::lineSegment');n['attributes']['ifccad::mysteryShape']={}
  with self.assertRaisesRegex(ValueError,'geometry|Geometry'):compact_document(d,p)
 def test_curved_hatch_crossing_the_clip_is_kept_even_when_center_is_outside(self):
  d,p=fixture();n=next(n for n in d['data']if n['path'].endswith('/e4'));n['attributes'].pop('ifccad::geom::lineSegment');n['attributes']['ifccad::hatch']={'loops':[{'boundary':{'kind':'edges','edges':[{'kind':'circularArc','center':[105,50],'radius':10,'startParameter':0,'sweepParameter':6.28}]}}]}
  out,_=compact_document(d,p);self.assertTrue(any(n['path'].endswith('/e4')for n in out['data']))
 def test_existing_drawing_identity_can_be_reused_without_rewriting_text_literals(self):
  d,p=fixture();p['targetDrawingId']=2;p['headerId']='urn:floor:first';d['data'][0]['attributes']['openaec::note']='see /cad/d1/e1'
  out,_=compact_document(d,p);root=next(n for n in out['data']if 'ifccad::drawing'in n['attributes']);self.assertEqual(root['path'],'/cad/d2');self.assertEqual(root['attributes']['openaec::note'],'see /cad/d1/e1');self.assertEqual(out['header']['id'],'urn:floor:first')
 def test_bulged_polyline_crossing_the_clip_is_retained(self):
  d,p=fixture();n=next(n for n in d['data']if n['path'].endswith('/e4'));n['attributes'].pop('ifccad::geom::lineSegment');n['attributes']['ifccad::geom::planarPolyline']={'vertices':[[95,140],[95,160]],'bulges':[1,0],'closed':False};next(n for n in d['data']if n['path'].endswith('/e80'))['attributes']['ifccad::viewport']['view']['target']=[150,150,0]
  out,_=compact_document(d,p);self.assertTrue(any(n['path'].endswith('/e4')for n in out['data']))
 def test_bulged_hatch_boundary_crossing_the_clip_is_retained(self):
  d,p=fixture();n=next(n for n in d['data']if n['path'].endswith('/e4'));n['attributes'].pop('ifccad::geom::lineSegment');n['attributes']['ifccad::hatch']={'loops':[{'boundary':{'kind':'polyline','vertices':[[95,140],[95,160]],'bulges':[1,0],'closed':True}}]};next(n for n in d['data']if n['path'].endswith('/e80'))['attributes']['ifccad::viewport']['view']['target']=[150,150,0]
  out,_=compact_document(d,p);self.assertTrue(any(n['path'].endswith('/e4')for n in out['data']))
 def test_unknown_geometry_with_coordinate_data_and_unknown_hatch_edges_fail_closed(self):
  for value in [{'ifccad::geom::futureCurve':{'points':[[20,20],[25,25]]}},{'ifccad::hatch':{'loops':[{'boundary':{'kind':'futureBoundary','points':[[20,20]]}}]}},{'ifccad::hatch':{'loops':[{'boundary':{'kind':'edges','edges':[{'kind':'futureEdge','start':[20,20],'end':[25,25]}]}}]}}]:
   d,p=fixture();n=next(n for n in d['data']if n['path'].endswith('/e4'));n['attributes'].pop('ifccad::geom::lineSegment');n['attributes'].update(value)
   with self.assertRaisesRegex(ValueError,'Unsupported|Unknown'):compact_document(d,p)
 def test_missing_view_and_block_cycle_are_rejected(self):
  d,p=fixture();p['viewIds']=[99]
  with self.assertRaises(ValueError):compact_document(d,p)
  d,p=fixture();b=next(n for n in d['data']if n['path'].endswith('/block/1'));b['children']['1']='/cad/d1/e1'
  with self.assertRaisesRegex(ValueError,'cycle|Cycle'):compact_document(d,p)

if __name__=='__main__':unittest.main()

class PublishedCompactSourceTests(unittest.TestCase):
 def test_actual_compact_sources_preserve_native_geometry_measurements_links_and_reviewed_targets(self):
  import json,gzip,hashlib
  from pathlib import Path
  root=Path(__file__).resolve().parents[2];folder=root/'crates/ifcx-reference/data/demo';profiles=json.loads((folder/'profiles.json').read_text(encoding='utf-8'))
  for name,profile in profiles.items():
   with self.subTest(sheet=name):
    source=root/'examples/archives/full-source-drawings'/f'{name}.ifcx.gz'if name in ['bp22','bp23']else root/'crates/ifcx-reference/data'/f'{name}.ifcx.gz';original=json.loads(gzip.decompress(source.read_bytes()));actual,report=compact_document(original,profile);encoded=gzip.compress(json.dumps(actual,ensure_ascii=False,separators=(',',':')).encode('utf-8'),mtime=0);self.assertEqual(encoded,(folder/f'{name}.ifcx.gz').read_bytes())
    source_root=next(n['path']for n in original['data']if 'ifccad::drawing'in n['attributes']);target=report['drawingRoot']
    def remap(v):
     if isinstance(v,str):return target+v[len(source_root):]if v==source_root or v.startswith(source_root+'/')else v
     if isinstance(v,list):return [remap(x)for x in v]
     if isinstance(v,dict):return {k:remap(x)for k,x in v.items()}
     return v
    old={n['path']:n for n in remap(original)['data']};paper=next(n for n in actual['data']if n['path']==target+'/layout/2');paper_paths=set(paper['children'].values());moved={e['path']for e in report['textCleanup']['moved']}
    for n in actual['data']:
     a=n['attributes'];before=old[n['path']]['attributes']
     for key,value in a.items():
      if key.startswith('ifccad::')and n['path']not in paper_paths and key not in ['ifccad::layout','ifccad::modelWindow'] and not(key=='ifccad::geom::placement'and n['path']in moved):self.assertEqual(value,before[key],(name,n['path'],key))
     for key in ['openaec::measurement','openaec::links']:
      if key in before:self.assertEqual(a[key],before[key],(name,n['path'],key))
    review=json.loads((folder/f'{name}-bindings.json').read_text(encoding='utf-8'));self.assertEqual(review['drawingSeedSha256'],hashlib.sha256(encoded).hexdigest())
