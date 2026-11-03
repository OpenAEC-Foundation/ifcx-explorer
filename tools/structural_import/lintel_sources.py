"""Curate CB-21 section 5.3 source choices and existing IFCX identities.

No supplier capacity or structural resistance is calculated here. The five
load rows are transcribed from CB-21 page 14 (29-11-2023); source PDF and raw
extracts remain private. The output contains technical example data only.
"""
import gzip
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / 'crates/ifcx-reference/data/lintel-source-output.json'
MODEL = '/elements/df480b853f2e5d29abc499eaa2d10af4'


def curate():
    with gzip.open(ROOT / 'crates/ifcx-reference/data/building.json.gz', 'rt', encoding='utf8') as stream:
        building = json.load(stream)
    drawing = json.loads((ROOT / 'examples/reference-school/drawings/cp21.ifcx').read_text(encoding='utf8'))
    drawing_index = {item['path']: item for item in drawing['data']}
    lintels = [item for item in building['elements'] if 'catnic' in item.get('name', '').lower()]
    inventory = []
    for item in lintels:
        occurrences = []
        for entity in drawing['data']:
            attrs = entity.get('attributes', {})
            if not any(link.get('relation') == 'depicts' and link.get('target') == item['id'] for link in attrs.get('openaec::links', [])):
                continue
            block = attrs.get('ifccad::blockInstance', {}).get('definition')
            definition = drawing_index.get(block, {}).get('attributes', {}).get('ifccad::blockDefinition', {})
            occurrences.append({
                'id': entity['path'],
                'blockRef': block,
                'sourceBlockName': definition.get('name'),
                'sourceHandle': attrs.get('openaec::annotation', {}).get('sourceHandle'),
                'bindingRef': '/bindings/cp21/' + item['id'].split('/')[-1],
                'status': 'existing-reviewed-model-binding',
            })
        inventory.append({
            'id': item['id'],
            'name': item['name'],
            'ifcClass': item['ifcClass'],
            'typeRef': item['type'],
            'reference': item['properties']['Pset_BeamCommon']['Reference'],
            'sourceSpanMm': round(item['properties']['Pset_BeamCommon']['Span'], 6),
            'boundsM': item['bounds'],
            'geometryStatus': item['geometryStatus'],
            'drawingOccurrences': occurrences,
            'sourceCaseRefs': ['/calculations/cb21-lintel-2000'] if item['id'] == MODEL else [],
            'sourceCaseStatus': 'designation-and-span-associated' if item['id'] == MODEL else 'not-established',
        })
    rows = [
        ('2100', 2.1, 1.3, 2.6, 'CN96 C'),
        ('2800', 2.8, 1.3, 2.6, 'CN99 D'),
        ('3800', 3.8, 1.8, 3.6, 'CN307 D'),
        ('2000', 2.0, 4.3, 8.6, 'CN307 D'),
        ('1000', 1.0, 4.3, 8.6, 'CN96 C'),
    ]
    cases = []
    for number, width, height, load, designation in rows:
        associated = number == '2000'
        cases.append({
            'id': '/calculations/cb21-lintel-' + number,
            'label': f'Latei tot {width:.1f} m - Catnic {designation}',
            'kind': 'source-supplier-table-selection',
            'sourceRef': '/sources/structure',
            'sourceSection': '5.3 Lateien',
            'sourcePage': 14,
            'sourceDate': '2023-11-29',
            'sourceRowOrder': len(cases) + 1,
            'sourceHeading': f'Belasting op tot latei {width:.1f}m breedte',
            'maximumOpeningWidthM': width,
            'widthInterpretation': 'Source maximum lintel/opening width; CB-21 says breedte and does not explicitly define clear span or bearing allowance.',
            'masonryHeightM': height,
            'masonryAreaLoadKnM2': 2.0,
            'sourceLoadedLengthM': 1.0,
            'permanentLineLoadKnM': load,
            'loadKind': 'G',
            'masonrySourceLabel': 'MW',
            'supplier': 'Catnic',
            'supplierDesignation': designation,
            'sourceConclusion': f'Catnic latei {designation} voldoet volgens tabel leverancier.',
            'assessment': {
                'status': 'reported-source-choice',
                'capacityVerified': False,
                'capacityKnM': None,
                'unityCheck': None,
                'method': 'Source report states compliance according to supplier table; supplier table and supporting capacity values are not supplied in this curated case.',
            },
            'modelRefs': [MODEL] if associated else [],
            'drawingRefs': ['/cad/d8/e1288'] if associated else [],
            'drawingContextRef': '/cad/d8',
            'binding': {
                'status': 'designation-and-span-associated' if associated else 'source-only',
                'basis': [
                    'Exact model family/reference Catnic CN307 D L246/91.',
                    'IfcBeam Pset_BeamCommon.Span is 1990 mm, consistent with the source maximum 2.0 m width.',
                    'CP21 block 52 names the same CN307 D family and authoring identity 4048135; its occurrence e1288 already depicts this model object through a reviewed binding.',
                    'CP21 text e8362 names catnic CN307 D L246/91 in the same first-floor construction plan.',
                ] if associated else [
                    'No individual IFC model occurrence has been defensibly assigned to this source row.',
                    'CN96 C and CN99 D are absent from the supplied model designations; PG-91/3 and PG-167/3 are not assumed to be equivalent.',
                ] if designation != 'CN307 D' else [
                    'The model contains one CN307 D instance with source span 1990 mm; it is associated with the separate 2.0 m / 4.3 m masonry row.',
                    'No 3.8 m CN307 D occurrence was established. Sharing a supplier designation does not establish this row applicability.',
                ],
                'limits': [
                    'This association does not independently establish the masonry load path, source height applicability, bearing conditions, or resistance.',
                    'No new capacity calculation or supplier product equivalence has been made.',
                ] if associated else [
                    'Drawing context identifies the source sheet only; it is not a physical occurrence binding.',
                    'No nearest-object assignment was used.',
                ],
            },
        })
    annotation_evidence = []
    for entity in drawing['data']:
        attrs = entity.get('attributes', {})
        label = attrs.get('openaec::label', '')
        if 'catnic' in label.lower():
            annotation_evidence.append({
                'id': entity['path'], 'text': label,
                'sourceHandle': attrs.get('openaec::annotation', {}).get('sourceHandle'),
                'status': 'source-annotation',
                'modelBindingStatus': 'annotation-is-not-an-independent-object-binding',
            })
    return {
        'schemaVersion': '0.1.0',
        'title': 'CB-21 lintel source choices and model/drawing evidence',
        'source': {
            'id': '/sources/structure', 'document': '2044-CB-21',
            'title': 'Constructieadvies & berekeningen',
            'project': '2044', 'date': '2023-11-29', 'section': '5.3 Lateien',
            'pdfPage': 14, 'printedPage': 14,
            'privacy': 'Curated technical rows only; original PDF and raw extraction are private and not embedded.',
        },
        'assessment': {
            'status': 'curated-source-output',
            'structuralVerification': 'source-report-only',
            'capacityVerified': False,
            'note': 'Five source load/supplier choices, not five independent capacity verifications. G values are transcribed from the report.',
            'units': {'maximumOpeningWidthM': 'm', 'masonryHeightM': 'm', 'masonryAreaLoadKnM2': 'kN/m2', 'sourceLoadedLengthM': 'm', 'permanentLineLoadKnM': 'kN/m', 'sourceSpanMm': 'mm', 'boundsM': 'm'},
        },
        'cases': cases,
        'modelInventory': inventory,
        'drawingEvidence': {
            'sourceRef': '/sources/cp21', 'document': 'CP-21', 'date': '2023-12-13',
            'drawingRoot': '/cad/d8', 'page': 1,
            'sourceAnnotationRefs': annotation_evidence,
            'exactCn307Evidence': {
                'modelRef': MODEL, 'occurrenceRef': '/cad/d8/e1288',
                'blockRef': '/cad/d8/block/52', 'annotationRef': '/cad/d8/e8362',
                'bindingRef': '/bindings/cp21/df480b853f2e5d29abc499eaa2d10af4',
                'sourceAuthoringId': '4048135',
                'drawingPlan': 'Constructie 1e Verdieping',
                'annotationBindingLimit': 'Source text is designation evidence; physical model/drawing identity is supplied by the existing occurrence binding.',
            },
        },
        'mappingSummary': {
            'sourceCaseCount': len(cases),
            'casesWithModelAssociation': 1,
            'sourceOnlyCaseCount': 4,
            'actualModelLintelCount': len(inventory),
            'actualModelDesignationCounts': dict(Counter(item['reference'] for item in inventory)),
            'actualModelLintelsWithExistingDrawingOccurrences': sum(bool(item['drawingOccurrences']) for item in inventory),
            'unresolved': [
                'Four typical source cases have no established individual physical identity.',
                'The 20 PG-167/3 and PG-91/3 instances are real model lintels and most have existing drawing bindings, but their equivalence to the CB-21 CN choices is not documented.',
                'Two PG-91/3 model instances have no existing CP21 depicts occurrence binding; none is inferred here.',
                'The supplier table itself and any numeric resistance/utilization are unavailable in these source rows.',
            ],
        },
    }


def validate(output):
    assert len(output['cases']) == 5
    assert [case['permanentLineLoadKnM'] for case in output['cases']] == [2.6, 2.6, 3.6, 8.6, 8.6]
    assert [case['supplierDesignation'] for case in output['cases']] == ['CN96 C', 'CN99 D', 'CN307 D', 'CN307 D', 'CN96 C']
    assert sum(bool(case['modelRefs']) for case in output['cases']) == 1
    indexed = {item['id']: item for item in output['modelInventory']}
    assert indexed[MODEL]['reference'] == 'catnic CN307 D L246/91'
    assert indexed[MODEL]['sourceSpanMm'] == 1990.0
    assert any(item['id'] == '/cad/d8/e1288' for item in indexed[MODEL]['drawingOccurrences'])
    for case in output['cases']:
        assert not case['assessment']['capacityVerified']
        assert case['assessment']['capacityKnM'] is None
        assert case['assessment']['unityCheck'] is None
        assert all(ref in indexed for ref in case['modelRefs'])
    assert len(indexed) == 21
    assert output['mappingSummary']['actualModelLintelsWithExistingDrawingOccurrences'] == 19


if __name__ == '__main__':
    result = curate()
    validate(result)
    TARGET.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(f'Validated {len(result["cases"])} source cases, {len(result["modelInventory"])} real lintels, 19 existing drawing occurrence bindings; wrote {TARGET.name}')
