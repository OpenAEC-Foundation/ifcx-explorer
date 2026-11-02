import unittest
from regions import partition,runs_for,triangle_cells
class RegionTests(unittest.TestCase):
 def test_bent_corridor_stays_in_its_connected_area_not_the_shared_slab(self):
  floor={(x,y) for x in range(8) for y in range(6)}
  # Wall partitions an L-shaped corridor from an interior room.
  blocked={(x,2) for x in range(2,8)}|{(2,y) for y in range(2,6)}
  regions=partition(floor-blocked,{'corridor':(0,0),'room':(5,4)})
  self.assertIn((7,0),regions['corridor']);self.assertIn((0,5),regions['corridor']);self.assertNotIn((5,4),regions['corridor']);self.assertIn((5,4),regions['room']);self.assertFalse(regions['corridor']&regions['room'])
 def test_voids_and_unseeded_disconnected_spaces_are_not_claimed(self):
  regions=partition({(0,0),(1,0),(10,10)},{'a':(0,0)})
  self.assertEqual(regions['a'],{(0,0),(1,0)})
 def test_runs_preserve_exact_cells_without_overlap(self):
  self.assertEqual(runs_for({(0,0),(1,0),(3,0),(1,1)}),[[0,0,2],[0,3,4],[1,1,2]])
 def test_triangle_rasterization_keeps_only_inside_cells(self):
  cells=triangle_cells([(0,0),(2,0),(0,2)],(0,0),1)
  self.assertIn((0,0),cells);self.assertNotIn((1,1),cells);self.assertNotIn((2,0),cells)
if __name__=='__main__':unittest.main()
