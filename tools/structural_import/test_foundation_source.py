"""Public curated-data checks; original dossiers are neither required nor copied."""
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
DATA_PATH = ROOT / 'crates/ifcx-reference/data/foundation-source-output.json'

class FoundationSourceOutputTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=json.loads(DATA_PATH.read_text(encoding='utf-8'))
        cls.groups={g['beamNumber']:g for g in cls.data['groups']}

    def test_all_groups_members_nodes_and_source_rows_are_present(self):
        self.assertEqual(set(self.groups),set(range(1,20)))
        members=[m for g in self.groups.values() for m in g['members']]
        self.assertEqual(sorted(m['memberNumber'] for m in members),list(range(1,26)))
        self.assertEqual({n['node'] for g in self.groups.values() for n in g['nodes']},set(range(1,66)))
        self.assertEqual(sum(len(m['forces']) for m in members),157)
        self.assertEqual(sum(len(m['loads']) for m in members),85)
        for key,count in [('longitudinalZones',64),('bending',140),('crackControl',143),('torsionZones',88),('shearTorsionCapacity',176),('shearTorsionReinforcement',88)]:
            self.assertEqual(sum(len(g[key]) for g in self.groups.values()),count,key)
        self.assertEqual(len({(r['node'],r['combination']) for g in self.groups.values() for r in g['displacements']}),195)
        self.assertEqual(len({n['node'] for g in self.groups.values() for n in g['nodes'] if 'springKnM' in n}),36)
        self.assertEqual(len({(r['node'],r['case']) for g in self.groups.values() for r in g['nodeLoads']}),12)

    def test_station_columns_and_multi_member_group_offsets_remain_distinct(self):
        member18=self.groups[16]['members'][0]
        row=member18['forces'][0]
        self.assertIsNone(row['node'])
        self.assertEqual(row['positionMm'],33)
        self.assertEqual(row['positionBasis'],'printed-member-local-station')
        for group,order,offsets in [(4,[4,8],[0,2783]),(9,[10,12],[0,340]),(15,[25,23,17],[0,805,1505]),(17,[24,22,19],[0,805,1505])]:
            entries=self.groups[group]['stationing']['orderedMembers']
            self.assertEqual([e['memberNumber'] for e in entries],order)
            self.assertEqual([e['groupOffsetMm'] for e in entries],offsets)
        self.assertEqual(self.groups[4]['bending'][-1]['positionMm'],4823)
        member8=next(m for m in self.groups[4]['members'] if m['memberNumber']==8)
        self.assertIn(2041,[r['positionMm'] for r in member8['forces']])

    def test_source_footnote_suffix_is_not_part_of_torsion_area(self):
        expected={1:[58]*6,2:[144]*5,3:[44],4:[104,0,103],5:[271,0,271],6:[83,83,32,32,32,32],7:[426],8:[347,0,347],9:[263,0],10:[68,72,72,72,72,72,72,70,57,70,165,165,43,43],11:[0],12:[0],13:[14],14:[106,110,110,5,32,32,32],15:[0,0,11,11,11],16:[0,63,63,63,63,63,0,246,0,164,0],17:[155,0,280,0,239,11,11,11],18:[70,70,70],19:[2,2,2,2,2,29,29]}
        for group,areas in expected.items():
            rows=self.groups[group]['torsionZones']
            self.assertEqual([r['additionalLongitudinalMm2'] for r in rows],areas,group)
            self.assertEqual([r['sourceFootnote'] for r in rows],[6 if area else None for area in areas],group)

    def test_printed_source_noncompliance_is_preserved(self):
        group=self.groups[10]
        row=next(r for r in group['shearTorsionReinforcement'] if r['positionMm']==10618)
        self.assertEqual(row['sourceFootnote'],3)
        self.assertEqual(row['aswRequiredMm2Mm'],0.541)
        self.assertEqual(row['aswProvidedMm2Mm'],0.524)
        self.assertEqual(row['additionalLongitudinalMm2'],165)
        self.assertEqual(row['source'],{'pdfPage':61,'printedPage':60,'section':'2.12.5'})
        self.assertEqual(len(group['sourceNotes']),1)
        self.assertIn('does not comply',self.data['torsionFootnotes']['3'])

    def test_source_anchors_and_unavailable_results_are_explicit(self):
        self.assertEqual(self.data['program'],'XFEM4U 2024.3.02')
        self.assertEqual(self.data['date'],'2023-11-29')
        for group in self.groups.values():
            self.assertIsNone(group['coverage']['globalPass'])
            self.assertTrue(all(r['combination'] is None for r in group['bending']))
            self.assertNotIn('curves',group)
            for key in ['longitudinalZones','bending','crackControl','torsionZones','shearTorsionCapacity','shearTorsionReinforcement']:
                self.assertEqual(group['outputPages'][key],sorted({r['source']['pdfPage'] for r in group[key]}))
                for row in group[key]:
                    self.assertEqual(row['source']['printedPage'],row['source']['pdfPage']-1)
                    self.assertTrue(row['source']['section'].startswith(group['sourceSection']+'.'))
        # The report contains identical rows at some one-sided checks: retain them.
        rows=self.groups[14]['bending']
        self.assertEqual(sum(r['positionMm']==9800 for r in rows),2)
        self.assertEqual(sum(r['positionMm']==15800 for r in rows),2)

if __name__=='__main__': unittest.main()
