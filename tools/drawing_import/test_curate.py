import unittest
from curate import common, select_plan, source_id, safe_identity_links
from bind import checked_registration, clean_text, witness_identity_links
from curves import spline_polyline, point_segment_distance

def entity(kind, handle, owner=1, **kwargs):
    return {kind:dict(common=dict(handle=handle, owner_handle=owner, extended_data={'records':[]}), **kwargs)}

class CurateTests(unittest.TestCase):
    def test_witness_binding_requires_one_exact_source_geometry_identity(self):
        segments=[([0,0],[10,0],'/elements/a')]
        self.assertEqual(witness_identity_links([5,0],segments),['/elements/a'])
        self.assertEqual(witness_identity_links([5,1],segments),[])
        segments.append(([5,-1],[5,1],'/elements/b'))
        self.assertEqual(witness_identity_links([5,0],segments),[])
    def test_reusable_symbol_definitions_do_not_claim_a_physical_occurrence_identity(self):
        from pathlib import Path
        import json,gzip
        d=json.loads(gzip.decompress((Path(__file__).resolve().parents[2]/'crates/ifcx-reference/data/bp21.ifcx.gz').read_bytes()))
        model=next(n for n in d['data'] if n['path']=='/cad/d1/layout/1')
        occurrences=set(model['children'].values())
        invalid=[n['path'] for n in d['data'] if n['path'].startswith('/cad/') and n['path'] not in occurrences and any(l['target'].startswith('/elements/') for l in n['attributes'].get('openaec::links',[]))]
        self.assertEqual(invalid,[])
    def test_spline_projection_keeps_endpoints_and_bounds_dense_independent_samples(self):
        spline={'degree':2,'knots':[0,0,0,1,1,1],'control_points':[{'x':0,'y':0,'z':0},{'x':1,'y':1,'z':0},{'x':2,'y':0,'z':0}],'weights':[]}
        points=spline_polyline(spline,.005)
        self.assertEqual(points[0],[0,0]);self.assertEqual(points[-1],[2,0])
        for i in range(1001):
            t=i/1000;point=[2*t,2*t*(1-t)]
            self.assertLessEqual(min(point_segment_distance(point,a,b) for a,b in zip(points,points[1:])),.005)
        spline['control_points'][1]['z']=1
        with self.assertRaises(ValueError):spline_polyline(spline,.005)
    def test_registration_requires_distributed_controls_and_rejects_mismatch(self):
        pairs=[{'sourceMm':[0,0],'modelMm':[0,0]}, {'sourceMm':[6600,0],'modelMm':[0,6600]}, {'sourceMm':[0,6300],'modelMm':[-6300,0]}]
        self.assertEqual(checked_registration(pairs)['maxResidualMm'],0)
        pairs[2]['modelMm'][0]+=10
        with self.assertRaises(ValueError):checked_registration(pairs)
        with self.assertRaises(ValueError):checked_registration(pairs[:2])

    def test_formatted_source_text_keeps_content_without_mtext_font_commands(self):
        self.assertEqual(clean_text(r'\fSwis721 Cn BT|b1|i0|c0|p34|;A'),'A')
        self.assertEqual(clean_text(r'Ruimte\P0.03'),'Ruimte\n0.03')
    def test_plan_selection_follows_nested_blocks_and_excludes_other_views(self):
        entities=[entity('Line',1,start={'x':0,'y':0},end={'x':10,'y':0}),
            entity('Insert',2,block_name='door-Plan',insert_point={'x':0,'y':0}),
            entity('Insert',3,block_name='chair-3D',insert_point={'x':0,'y':0}),
            entity('Line',4,owner=2,start={'x':0,'y':0},end={'x':1,'y':0}),
            entity('Insert',5,owner=2,block_name='nested',insert_point={'x':0,'y':0}),
            entity('Circle',6,owner=3,center={'x':0,'y':0},radius=1),
            entity('Line',7,start={'x':500,'y':0},end={'x':510,'y':0})]
        records={'*MODEL_SPACE':{'handle':1},'door-Plan':{'handle':2},'nested':{'handle':3},'chair-3D':{'handle':4}}
        selected, roots=select_plan(entities,records,[-20,-20,20,20],suffix='Plan')
        self.assertEqual({common(e)['handle'] for e in selected},{1,2,4,5,6})
        self.assertEqual(roots,{1,2})

    def test_dimensions_keep_source_witness_points_and_override(self):
        e={'Dimension':{'Linear':{'base':{'common':{'handle':8,'owner_handle':1},'user_text':'6600'},'first_point':{'x':0,'y':0},'second_point':{'x':6600,'y':0}}}}
        chosen,roots=select_plan([e],{'*MODEL_SPACE':{'handle':1}},[-1,-1,7000,1])
        self.assertEqual(chosen,[e]); self.assertEqual(roots,{8})

    def test_exact_source_id_links_require_one_known_target(self):
        c={'extended_data':{'records':[{'application_name':'REVIT','values':[{'Integer16':1},{'String':'123'}]}]}}
        self.assertEqual(source_id(c),'123')
        self.assertEqual(safe_identity_links(c,{'123':['/elements/a']}),['/elements/a'])
        self.assertEqual(safe_identity_links(c,{'123':['/elements/a','/elements/b']}),[])
        self.assertEqual(safe_identity_links(c,{}),[])

if __name__=='__main__':unittest.main()
