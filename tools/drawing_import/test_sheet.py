import unittest
from sheet_curate import select_sheet_entities, remap_paths, dimension_fact
class SheetTests(unittest.TestCase):
 def test_all_technical_model_occurrences_and_recursive_dependencies_without_paper(self):
  common=lambda owner,h:{'owner_handle':owner,'handle':h}
  d={'entities':[{'Insert':{'common':common(1,11),'block_name':'A'}},{'MText':{'common':common(1,12),'value':'technical'}},{'MText':{'common':common(2,13),'value':'private title'}},{'Insert':{'common':common(3,14),'block_name':'B'}},{'Line':{'common':common(4,15)}},{'BlockEnd':{'common':common(1,16)}}], 'block_records':{'entries':{'*MODEL_SPACE':{'handle':1},'A':{'handle':3},'B':{'handle':4}}},'dim_styles':{'entries':{}}}
  entities,roots=select_sheet_entities(d);self.assertEqual(roots,{11,12});self.assertEqual({next(iter(e.values()))['common']['handle'] for e in entities},{11,12,14,15})
 def test_drawing_namespace_does_not_rewrite_literals_or_neighbour_ids(self):
  self.assertEqual(remap_paths({'path':'/cad/d1/e3','ref':'/cad/d1','literal':'see /cad/d1/e3','other':'/cad/d10/e1'},7),{'path':'/cad/d7/e3','ref':'/cad/d7','literal':'see /cad/d1/e3','other':'/cad/d10/e1'})
 def test_source_angular_and_linear_dimensions_keep_distinct_units(self):
  self.assertEqual(dimension_fact({'Dimension':{'Linear':{'base':{'actual_measurement':6600.,'user_text':'<> mm'}}}})['unit'],'mm')
  angle=dimension_fact({'Dimension':{'Angular3Pt':{'base':{'actual_measurement':1.5707963267948966,'user_text':None}}}})
  self.assertEqual((angle['value'],angle['unit']),(90.,'deg'));self.assertEqual(angle['sourceType'],'Angular3Pt')
if __name__=='__main__':unittest.main()

class SheetAssemblyTests(unittest.TestCase):
 def test_paper_positions_keep_viewport_scales_and_fit_own_title_space(self):
  from sheet_assemble import paper_geometry
  views=[{'id':2,'center':{'x':-500.,'y':0.},'width':400.,'height':300.,'view_height':15000.},{'id':3,'center':{'x':200.,'y':300.},'width':100.,'height':100.,'view_height':2000.}]
  p=paper_geometry(views)
  self.assertEqual([v['scale']for v in p['views']],[50.,20.])
  self.assertTrue(all(v['center'][0]-v['width']/2>=20 and v['center'][1]-v['height']/2>=70 and v['center'][0]+v['width']/2<=p['width']-20 and v['center'][1]+v['height']/2<=p['height']-20 for v in p['views']))
 def test_unconverted_angular_dimension_is_source_picture_with_true_measurement(self):
  from sheet_assemble import angular_picture
  e={'Dimension':{'Angular3Pt':{'base':{'actual_measurement':1.5707963267948966,'insertion_point':{'x':0,'y':0,'z':0},'insertion_scale':{'x':1,'y':1,'z':1},'insertion_rotation':0,'normal':{'x':0,'y':0,'z':1}}}}}
  attrs=angular_picture(e,'/cad/d1/block/4');self.assertEqual(attrs['ifccad::blockInstance']['definition'],'/cad/d1/block/4');self.assertEqual(attrs['openaec::measurement']['value'],90.);self.assertEqual(attrs['openaec::measurement']['unit'],'deg');self.assertIn('picture',attrs['openaec::annotation']['projection'])

class PileAnnotationTests(unittest.TestCase):
 def test_annotations_use_global_source_pairing_and_reject_changed_load(self):
  from sheet_links import pile_annotation_bindings
  def c(h,tag):return {'handle':h,'extended_data':{'records':[{'application_name':'REVIT','values':[{'Integer16':1},{'String':tag}]}]}}
  es=[];ids={};loads=[];roots=[]
  for i,(x,y)in enumerate([(0,0),(1000,0),(1000,2000)],1):
   target='/elements/p'+str(i);ids['p'+str(i)]={'id':target};loads.append({'number':i,'element':target,'designLoadKn':200+i})
   es.extend([{'Insert':{'common':c(i,'p'+str(i)),'insert_point':{'x':x,'y':y}}},{'MText':{'common':c(10+i,'a'+str(i)),'value':f'Fu;d:{200+i} kN','insertion_point':{'x':x+230,'y':y+190}}},{'MText':{'common':c(20+i,'a'+str(i)),'value':str(i),'insertion_point':{'x':x+230,'y':y+500}}}]);roots.extend([i,10+i,20+i])
  result=pile_annotation_bindings(es,set(roots),ids,loads);self.assertEqual(result[11]['element'],'/elements/p1');self.assertEqual(result[21]['number'],1)
  loads[0]['designLoadKn']=999
  with self.assertRaises(ValueError):pile_annotation_bindings(es,set(roots),ids,loads)

class AngularWitnessTests(unittest.TestCase):
 def test_original_angular_points_survive_alongside_picture_and_unrounded_angle(self):
  from sheet_assemble import angular_picture
  from copy import deepcopy
  geometry={'first_point':{'x':124964.6194704297,'y':-6708.148574835404,'z':0.},'second_point':{'x':126294.2626027336,'y':-4725.934210338087,'z':0.},'angle_vertex':{'x':124964.61947042968,'y':-5271.087894582678,'z':0.},'definition_point':{'x':125783.37437100898,'y':-6340.766766515888,'z':0.}}
  value=deepcopy(geometry);value['base']={'actual_measurement':1.5707963267948966,'insertion_point':{'x':0.,'y':0.,'z':0.},'insertion_scale':{'x':1.,'y':1.,'z':1.},'insertion_rotation':0.,'normal':{'x':0.,'y':0.,'z':1.}}
  original=deepcopy(value)
  attrs=angular_picture({'Dimension':{'Angular3Pt':value}},'/cad/d8/block/4')
  self.assertEqual(attrs['openaec::measurement'].get('sourceGeometry'),{'unit':'mm','definition':geometry})
  self.assertEqual(value,original)
  self.assertEqual(attrs['openaec::measurement']['sourceValue'],1.5707963267948966)
