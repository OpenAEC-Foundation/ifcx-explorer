import unittest
from piles import pair_force_annotations, checked_registration, synthetic_capacities

class PileInputTests(unittest.TestCase):
    def test_one_global_label_offset_pairs_only_unique_occurrences(self):
        piles=[{"id":"p1","xy":[0,0]},{"id":"p2","xy":[1000,0]},{"id":"p3","xy":[1000,2000]}]
        labels=[{"number":i+1,"loadKn":200+i,"xy":[p["xy"][0]+230,p["xy"][1]+190]} for i,p in enumerate(piles)]
        linked=pair_force_annotations(piles,labels+[labels[1].copy()])
        self.assertEqual([(x["number"],x["id"],x["loadKn"]) for x in linked],[(1,"p1",200),(2,"p2",201),(3,"p3",202)])
        with self.assertRaises(ValueError):pair_force_annotations(piles,labels+[{**labels[1],"loadKn":999}])
        with self.assertRaises(ValueError):pair_force_annotations(piles,labels[:-1])
    def test_registration_checks_all_points_and_rejects_movement(self):
        pairs=[([0,0],[0,-100]),([100,0],[0,0]),([0,200],[-200,-100])]
        self.assertEqual(checked_registration(pairs)[1][2],-100)
        with self.assertRaises(ValueError):checked_registration(pairs+[( [100,100],[999,999])])
    def test_capacity_matrix_is_deterministic_complete_and_explicitly_synthetic(self):
        rows=synthetic_capacities([1,2],[219,273],[-18,-20])
        self.assertEqual(rows,synthetic_capacities([1,2],[219,273],[-18,-20]))
        self.assertEqual(len(rows),8)
        self.assertTrue(all(r["status"]=="synthetic-integration-test" and r["resistanceKn"]>0 for r in rows))
        self.assertFalse(any("Geofunda" in r.get("source","") for r in rows))
    def test_chosen_project_piles_have_margin_against_every_test_cpt(self):
        rows=synthetic_capacities(range(1,7),[219,273,324],[-18,-20,-20.5,-21,-21.5,-22],design_loads=[132,378])
        for row in rows:
            if row['diameterMm']==219 and row['tipNapM']<=-20:
                self.assertGreater(row['resistanceKn'],378*1.1)
if __name__=="__main__":unittest.main()
