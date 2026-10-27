import unittest
from curate import stable_id,curate_properties,mesh_volume,parse_rooms,parse_gef,semantic_class
class CurationTests(unittest.TestCase):
    def test_source_slabs_named_as_piles_are_explicitly_mapped_to_ifc4_piles(self):
        self.assertEqual(semantic_class('IfcSlab','NLRS_17_SF_funderingspaal:-22'),'IfcPile')
        self.assertEqual(semantic_class('IfcWallStandardCase','Wall'),'IfcWall')
        self.assertEqual(semantic_class('IfcSlab','Floor'),'IfcSlab')
    def test_identity_is_stable_namespaced_and_not_original_guid(self):
        self.assertEqual(stable_id('element','private-guid'),stable_id('element','private-guid'))
        self.assertNotEqual(stable_id('element','private-guid'),stable_id('type','private-guid'))
        self.assertNotIn('private-guid',stable_id('element','private-guid'))
    def test_only_selected_technical_properties_leave_private_source(self):
        actual=curate_properties({'Pset_WallCommon':{'id':42,'IsExternal':True,'FireRating':'60','Reference':'type-A'},'Identity':{'Email':'person@example.org','Address':'Some address'},'Pset_DoorCommon':{'FireRating':'person@example.org'}})
        self.assertEqual(actual,{'Pset_WallCommon':{'IsExternal':True,'FireRating':'60','Reference':'type-A'}})
    def test_translated_closed_cube_has_volume_one_open_mesh_has_no_volume(self):
        p=[[1000000+x,2000000+y,3000000+z] for x,y,z in [(0,0,0),(1,0,0),(1,1,0),(0,1,0),(0,0,1),(1,0,1),(1,1,1),(0,1,1)]]
        f=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]
        self.assertAlmostEqual(mesh_volume(p,f),1.0)
        self.assertIsNone(mesh_volume(p,f[:-3]))
    def test_room_register_keeps_source_area_without_invented_boundary(self):
        rooms=parse_rooms('50,31 m²\nGroepsruimte 6a / Aula\nVerblijfsruimte\n0.11\n','ground')
        self.assertEqual(rooms,[{'number':'0.11','name':'Groepsruimte 6a / Aula','use':'Verblijfsruimte','areaM2':50.31,'storey':'ground'}])
        self.assertNotIn('polygon',rooms[0])
    def test_gef_column_codes_drive_depth_and_cone_units(self):
        text='#COLUMNINFO= 1, m, length, 1\n#COLUMNINFO= 2, MPa, cone, 2\n#COLUMNINFO= 3, MPa, friction, 3\n#COLUMNINFO= 4, m, depth, 11\n#ZID= 31000, -1.82, 0.0\n#EOH=\n0.1 2.3 .04 .09\n0.2 4.5 .06 .19\n'
        result=parse_gef(text)
        self.assertEqual(result['units'],['m','MPa','MPa']);self.assertEqual(result['samples'],[[.09,2.3,.04],[.19,4.5,.06]])
        self.assertEqual(result['groundElevationM'],-1.82)
if __name__=='__main__':unittest.main()
