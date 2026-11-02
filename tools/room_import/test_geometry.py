import unittest
from geometry import section_segments, ray_members, projected_height, checked_registration
class GeometryTests(unittest.TestCase):
 def test_triangle_section_and_parallel_or_coplanar_faces(self):
  points=[[0,0,0],[0,2,0],[0,0,2]]
  self.assertEqual(section_segments(points,[0,1,2],1),[((0.0,0.0),(0.0,1.0))])
  self.assertEqual(section_segments(points,[0,1,2],3),[])
  self.assertEqual(section_segments([[0,0,1],[1,0,1],[0,1,1]],[0,1,2],1),[])
 def test_nearest_wall_layers_hide_distant_room_and_keep_door(self):
  segments=[((2,-2),(2,2),'wall'),((2.1,-2),(2.1,2),'lining'),((5,-2),(5,2),'other'),((-1,-1),(-1,1),'door')]
  hits=ray_members((0,0),segments,6)
  self.assertIn('wall',hits);self.assertIn('lining',hits);self.assertIn('door',hits);self.assertNotIn('other',hits)
 def test_projected_surface_rejects_outside_and_vertical_triangle(self):
  self.assertAlmostEqual(projected_height((.2,.2),[[0,0,3],[1,0,3],[0,1,3]]),3)
  self.assertIsNone(projected_height((2,2),[[0,0,3],[1,0,3],[0,1,3]]))
  self.assertIsNone(projected_height((0,0),[[0,0,0],[0,0,1],[0,1,1]]))
 def test_registration_needs_distributed_controls_and_checks_each(self):
  pairs=[{'sourceMm':[0,0],'modelM':[0,0]},{'sourceMm':[10000,0],'modelM':[0,10]},{'sourceMm':[0,10000],'modelM':[-10,0]}]
  self.assertEqual(checked_registration(pairs)['maxResidualM'],0)
  with self.assertRaises(ValueError):checked_registration(pairs[:2])
  pairs[2]['modelM']=[-9,0]
  with self.assertRaises(ValueError):checked_registration(pairs)
if __name__=='__main__':unittest.main()
