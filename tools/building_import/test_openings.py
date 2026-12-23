import unittest
from openings import door_operations,opening_sizes,swing
def wall(holes,back=None):
    """A 6 x 3 m wall, 0.1 m thick, as two faces tiled around the given (x, z, width, height) holes."""
    points=[];faces=[]
    for y,cut in ((0.,holes),(.1,holes if back is None else back)):
        xs=sorted({0.,6.,*(v for x,_,w,_ in cut for v in (x,x+w))});zs=sorted({0.,3.,*(v for _,z,_,h in cut for v in (z,z+h))})
        for x0,x1 in zip(xs,xs[1:]):
            for z0,z1 in zip(zs,zs[1:]):
                if any(x<=x0 and x1<=x+w and z<=z0 and z1<=z+h for x,z,w,h in cut):continue
                i=len(points);points+=[[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]];faces+=[i,i+1,i+2,i,i+2,i+3]
    return {'ifcClass':'IfcWall','sourcePlacementM':[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]],'mesh':{'points':points,'faceVertexIndices':faces}}
def door(id,left=True,width=1.):
    leaf=.05 if left else width-.1
    return {'id':id,'storey':'ground','type':'left' if left else 'right','parameters':{'OverallWidthM':width},'sourcePlacementM':[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]],'mesh':{'points':[[leaf+i*.01,.1,z*.1] for i in range(5) for z in range(20)]}}
class OpeningTests(unittest.TestCase):
    def test_holes_and_door_height_notches_get_their_size_in_metres(self):
        self.assertEqual(opening_sizes(wall([(1.,1.,.9,1.2)]),1),[(.9,1.2,.1)])
        self.assertEqual(opening_sizes(wall([(1.,0.,.9,2.3),(4.,0.,.9,2.3)]),2),[(.9,2.3,.1)]*2)
    def test_a_wall_that_does_not_settle_its_openings_gives_no_size(self):
        self.assertIsNone(opening_sizes(wall([(1.,1.,.9,1.2)]),2))
        self.assertIsNone(opening_sizes(wall([(1.,1.,.9,1.2)],back=[(1.,1.,.8,1.2)]),1))
        self.assertIsNone(opening_sizes(wall([(1.,1.,1.,1.),(2.,1.,1.,2.)]),2))
    def test_swing_arc_gives_the_ifc_hand_and_never_an_opposite_opening_side(self):
        self.assertEqual(swing(door('a'),(.043,.09),(.6,.7)),'SINGLE_SWING_LEFT')
        self.assertEqual(swing(door('a'),(.957,.09),(.4,.7)),'SINGLE_SWING_RIGHT')
        self.assertIsNone(swing(door('a'),(.5,.09),(.6,.7)))
        with self.assertRaises(ValueError):swing(door('a'),(.043,.09),(.6,-.7))
    def test_door_without_an_arc_follows_its_own_shape_or_stays_open(self):
        # Plan millimetres are the model turned a quarter: x' = y, y' = -x.
        def leaf(name,x,end):
            return [{'path':name,'attributes':{'ifccad::blockInstance':{'definition':'/b'+name,'transform':{'placement':{}}},'openaec::drawingRef':'/d','openaec::links':[{'relation':'depicts','target':name}]}},
                {'path':'/b'+name,'attributes':{},'children':{'a':'/a'+name}},
                {'path':'/a'+name,'attributes':{'ifccad::geom::arc':{'radius':880,'startParameter':end,'sweepParameter':0},'ifccad::geom::placement':{'origin':[90,-x,0]}}}]
        doors={d['id']:d for d in (door('l'),door('r',False),door('same'),door('other',width=2.))}
        self.assertEqual(door_operations(doors,{'ground':{'data':leaf('l',43,0)+leaf('r',957,0)}}),{'l':'SINGLE_SWING_LEFT','r':'SINGLE_SWING_RIGHT','same':'SINGLE_SWING_LEFT','other':'SINGLE_SWING_LEFT'})
        doors['other']=door('other',width=2.,left=False)
        self.assertNotIn('other',door_operations(doors,{'ground':{'data':leaf('l',43,0)+leaf('r',957,0)}}))
if __name__=='__main__':unittest.main()
