"""Curate XFEM4U foundation source tables; no structural analysis is performed.

Usage: python foundation_source.py --text PRIVATE_EXTRACT --pdf PRIVATE_PDF --output OUTPUT
The private extract uses === PDF PAGE N === markers. The PDF is consulted for the
force table's separate node/station columns, which plain extraction collapses.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
import re
from pathlib import Path

GROUP_MEMBERS = {1:[1],2:[2],3:[3],4:[4,8],5:[5],6:[6],7:[7],8:[9],9:[10,12],10:[11],11:[13],12:[14],13:[15],14:[16],15:[17,23,25],16:[18],17:[19,22,24],18:[20],19:[21]}
GROUP_ORDER = {4:[4,8],9:[10,12],15:[25,23,17],17:[24,22,19]}
NUM = r'-?\d+(?:,\d+)?'
SIDE = {'Boven':'top','Onder':'bottom'}

def num(s):
    return float(s.replace(',','.'))

def anchor(page, section):
    return {'pdfPage':page,'printedPage':page-1,'section':section}

def parse(text_path, pdf_path):
    text = Path(text_path).read_text(encoding='utf-8-sig')
    chunks = re.split(r'=== PDF PAGE (\d+) ===',text)
    pages = {int(chunks[i]):chunks[i+1] for i in range(1,len(chunks),2)}
    nodes = {}
    for page in [6,7]:
        part = pages[page].split('1.1 KNOPEN')[-1].split('1.2 VEREN')[0]
        for line in part.splitlines():
            m = re.fullmatch(rf'(\d+) ({NUM}) ({NUM}) ({NUM})([ AS]*)\s*',line.strip())
            if m:
                no=int(m[1]); nodes[no]={'node':no,'coordinatesMm':[num(m[k]) for k in [2,3,4]],'source':anchor(page,'1.1')}
    springs = {}
    for page in [7,8]:
        for line in pages[page].split('1.2 VEREN')[-1].split('1.3 STAVEN')[0].splitlines():
            m=re.fullmatch(r'(\d+) 50000\s*',line.strip())
            if m: springs[int(m[1])]={'springKnM':50000.0,'source':anchor(page,'1.2')}
    members={}
    for page in [8,9]:
        for line in pages[page].split('1.3 STAVEN')[-1].split('1.4 PROFIELEN')[0].splitlines():
            m=re.fullmatch(r'(\d+) (\d+) (\d+) aaaaaa aaaaaa\s+(\d+)x(\d+) (\d+)',line.strip())
            if m:
                no=int(m[1]); members[no]={'memberNumber':no,'startNode':int(m[2]),'endNode':int(m[3]),'widthMm':int(m[4]),'heightMm':int(m[5]),'lengthMm':int(m[6]),'source':anchor(page,'1.3'),'loads':[],'forces':[]}
    # Original node coordinates establish station references; this is geometric indexing only.
    for member in members.values():
        a=nodes[member['startNode']]['coordinatesMm']; b=nodes[member['endNode']]['coordinatesMm']
        vec=[b[i]-a[i] for i in range(3)]; length=math.sqrt(sum(x*x for x in vec)); unit=[x/length for x in vec]
        member['startCoordinatesMm']=a; member['endCoordinatesMm']=b
        member['nodes']=[]
        for node in nodes.values():
            diff=[node['coordinatesMm'][i]-a[i] for i in range(3)]
            station=sum(diff[i]*unit[i] for i in range(3)); distance=math.sqrt(sum((diff[i]-station*unit[i])**2 for i in range(3)))
            if -0.2<=station<=length+0.2 and distance<=0.2:
                member['nodes'].append({'node':node['node'],'positionMm':round(station,3),'positionBasis':'projection-of-source-node-coordinates','source':node['source']})
        member['nodes'].sort(key=lambda x:x['positionMm'])
    node_loads=[]
    for case, page_set, section in [('G',[12,13],'1.6'),('Q',[15],'1.7')]:
        pending=None
        for page in page_set:
            lines=pages[page].splitlines(); in_node=False
            for line in lines:
                line=line.strip()
                if 'Knoopbelastingen' in line: in_node=True
                m=re.fullmatch(r'(\d+) ([GL]-Z)',line)
                if m: pending=(int(m[1]),m[2])
                m=re.fullmatch(rf'q ({NUM}) kN/m ({NUM}) kN/m ({NUM}) ({NUM}) (\d+) (\d+) (\d+)',line)
                if m:
                    assert pending
                    member,direction=pending
                    members[member]['loads'].append({'case':case,'kind':'self-weight' if direction=='G-Z' else ('superimposed' if case=='G' else 'variable'),'direction':direction,'q1KnM':num(m[1]),'q2KnM':num(m[2]),'angleDeg':num(m[3]),'eccentricityMm':num(m[4]),'referenceNode':int(m[5]),'startMm':int(m[6]),'lengthMm':int(m[7]),'source':anchor(page,section+'.1')})
                    pending=None
                m=re.fullmatch(rf'(\d+) ({NUM})',line)
                if in_node and m: node_loads.append({'node':int(m[1]),'case':case,'fzKn':num(m[2]),'source':anchor(page,section+'.2')})
    reactions={}; current=None
    for page in [20,21]:
        for line in pages[page].split('Minimale / maximale waarden')[0].split('2.1.3 Omhullende staafkrachten')[0].splitlines():
            parts=line.split()
            if len(parts)==3 and re.fullmatch(r'\d+',parts[0]) and parts[1] in ['1','2'] and re.fullmatch(NUM,parts[2]):
                current=int(parts[0]); reactions.setdefault(current,[]).append({'combination':parts[1],'fzKn':num(parts[2]),'source':anchor(page,'2.1.2')})
            elif len(parts)==2 and parts[0] in ['1','2'] and re.fullmatch(NUM,parts[1]) and current:
                reactions[current].append({'combination':parts[0],'fzKn':num(parts[1]),'source':anchor(page,'2.1.2')})
    # PDF x-coordinates distinguish the sparse node and x-local columns unambiguously.
    import pdfplumber
    current=None
    with pdfplumber.open(pdf_path) as pdf:
        for page in range(21,25):
            pg=pdf.pages[page-1]
            lines=pg.extract_text_lines()
            start = next((l['top'] for l in lines if '2.1.3 Omhullende staafkrachten' in l['text']),0)
            end=next((l['top'] for l in lines if '2.2 BRUIKBAARHEIDSGRENSTOESTANDEN' in l['text']),760)
            for line in lines:
                if not start<line['top']<end: continue
                if not re.fullmatch(r'[\d ,.-]+',line['text']): continue
                words=[w for w in pg.extract_words() if abs(w['top']-line['top'])<2]
                bins=[[] for _ in range(10)]
                edges=[110,155,205,260,310,360,415,465,520,570]
                for w in words:
                    for i,edge in enumerate(edges):
                        if w['x0']<edge:
                            bins[i].append(w['text']); break
                cells=[' '.join(b) for b in bins]
                if not (cells[1] in ['1','2'] and all(re.fullmatch(NUM,cells[i]) for i in range(4,10))): continue
                if cells[0]: current=int(cells[0])
                assert current is not None
                row={'combination':cells[1],'node':int(cells[2]) if cells[2] else None,'positionMm':num(cells[3]) if cells[3] else None,'source':anchor(page,'2.1.3')}
                for key,value in zip(['nxKn','vyKn','vzKn','mxKnM','myKnM','mzKnM'],cells[4:]): row[key]=num(value)
                if row['node'] is not None:
                    stations=[x['positionMm'] for x in members[current]['nodes'] if x['node']==row['node']]
                    assert len(stations)==1,(current,row)
                    row['positionMm']=stations[0]; row['positionBasis']='projection-of-source-node-coordinates'
                else: row['positionBasis']='printed-member-local-station'
                members[current]['forces'].append(row)
    displacements={}; current=None
    for page in range(29,33):
        for line in pages[page].split('Minimale / maximale waarden')[0].splitlines():
            parts=line.split()
            if len(parts)==8 and re.fullmatch(r'\d+',parts[0]) and parts[1] in ['3','4','5','6'] and all(re.fullmatch(NUM,x) for x in parts[2:]):
                current=int(parts.pop(0))
            if len(parts)==7 and parts[0] in ['3','4','5','6'] and all(re.fullmatch(NUM,x) for x in parts[1:]):
                row={'node':current,'combination':parts[0],'source':anchor(page,'2.2.2')}
                row.update({key:num(value) for key,value in zip(['dxMm','dyMm','dzMm','drxMrad','dryMrad','drzMrad'],parts[1:])})
                displacements.setdefault(current,[]).append(row)
    groups={g:{'beamNumber':g,'sourceMemberNumbers':ms,'sourceSection':f'2.{g+2}','longitudinalZones':[],'bending':[],'crackControl':[],'torsionZones':[],'shearTorsionCapacity':[],'shearTorsionReinforcement':[]} for g,ms in GROUP_MEMBERS.items()}
    group=None; mode=None; section=None
    for page in range(33,86):
        for line in pages[page].splitlines():
            line=line.strip()
            m=re.fullmatch(r'2\.(\d+) WAPENING - Balk (\d+) - Staafnummers?: ([\d,]+)',line)
            if m:
                group=groups[int(m[2])]; assert list(map(int,m[3].split(',')))==group['sourceMemberNumbers']; mode=None
            m=re.match(r'(2\.\d+\.([1-5])) ',line)
            if m and group:
                section=m[1]; mode={'1':'longitudinalZones','2':'bending','3':'crackControl','4':'torsionZones','5':'shearTorsionCapacity'}[m[2]]
            if line.startswith('x VEd TEd AswT'): mode='shearTorsionReinforcement'
            if not group: continue
            src=anchor(page,section)
            if mode=='longitudinalZones':
                m=re.fullmatch(rf'(\d+) ({NUM}) ({NUM}) ({NUM}) (Onder|Boven) (\S+) ({NUM}) ({NUM}) ({NUM}) ({NUM})',line)
                if m:
                    row={'number':int(m[1]),'startMm':num(m[2]),'endMm':num(m[3]),'lengthMm':num(m[4]),'side':SIDE[m[5]],'reinforcement':m[6],'zMm':num(m[7]),'anchorageStartMm':num(m[8]),'anchorageEndMm':num(m[9]),'weightKg':num(m[10]),'source':src}
                    group[mode].append(row)
            elif mode=='bending':
                m=re.fullmatch(rf'({NUM}) (\d+) ({NUM}) ({NUM}) ({NUM}) ({NUM}) ({NUM}) (Boven|Onder) (\S+)(.*)',line)
                if m:
                    group[mode].append({'positionMm':num(m[1]),'sectionNumber':int(m[2]),'combination':None,'medKnM':num(m[3]),'mrdKnM':num(m[4]),'asRequiredMm2':num(m[5]),'xuMm':num(m[6]),'xuMaxMm':num(m[7]),'side':SIDE[m[8]],'reinforcement':m[9],'sourceRemarks':m[10].strip() or None,'source':src})
            elif mode=='crackControl':
                m=re.fullmatch(rf'({NUM}) (\d+) ({NUM}) ({NUM}) ({NUM}) ({NUM}) ({NUM}) ({NUM})(.*)',line)
                if m:
                    group[mode].append({'positionMm':num(m[1]),'sectionNumber':int(m[2]),'mkKnM':num(m[3]),'mrkKnM':num(m[4]),'spacingMm':num(m[5]),'maxSpacingMm':num(m[6]),'diameterMm':num(m[7]),'maxDiameterMm':num(m[8]),'sourceRemarks':m[9].strip() or None,'source':src})
            elif mode=='torsionZones':
                m=re.fullmatch(rf'({NUM}) ({NUM}) ({NUM})(Ø\d+-\d+ \(\dsn\.\)) (\d+?)(6\))?',line)
                if m:
                    group[mode].append({'startMm':num(m[1]),'endMm':num(m[2]),'lengthMm':num(m[3]),'stirrups':m[4],'additionalLongitudinalMm2':int(m[5]),'sourceFootnote':6 if m[6] else None,'source':src})
            elif mode=='shearTorsionCapacity':
                m=re.fullmatch(rf'({NUM}) ({NUM}) ({NUM}) ({NUM}) ({NUM}) ({NUM}) ({NUM}) (Boven|Onder) (Ø\d+-\d+ \(\dsn\.\))(.*)',line)
                if m:
                    row={key:num(m[i]) for i,key in enumerate(['positionMm','vedKn','tedKnM','vrdCKn','trdCKnM','vrdMaxKn','trdMaxKnM'],1)}
                    row.update({'side':SIDE[m[8]],'stirrups':m[9],'sourceRemarks':m[10].strip() or None,'source':src}); group[mode].append(row)
            elif mode=='shearTorsionReinforcement':
                m=re.fullmatch(rf'({NUM}) ({NUM}) ({NUM}) ({NUM}) ({NUM}) ({NUM}) ({NUM}) (\d+)(Ø\d+-\d+ \(\dsn\.\))(?: (\d+\)))?',line)
                if m:
                    row={key:num(m[i]) for i,key in enumerate(['positionMm','vedKn','tedKnM','aswTMm2Mm','aswVMm2Mm','aswRequiredMm2Mm','aswProvidedMm2Mm'],1)}
                    row.update({'additionalLongitudinalMm2':int(m[8]),'stirrups':m[9],'sourceFootnote':int(m[10][:-1]) if m[10] else None,'source':src}); group[mode].append(row)
    for g,group in groups.items():
        order=GROUP_ORDER.get(g,group['sourceMemberNumbers']); offset=0; offsets=[]
        for member in order:
            offsets.append({'memberNumber':member,'groupOffsetMm':offset,'memberDirection':'start-to-end','offsetBasis':'sum-of-rounded-source-member-lengths'})
            offset+=members[member]['lengthMm']
        group['stationing']={'reinforcement':'group-local','forcesAndLoads':'solver-member-local','orderedMembers':offsets,'roundedMemberLengthSumMm':offset,'note':'Source member lengths and reinforcement stations are rounded independently; retain each printed station. Do not force group and member stations to coincide.'}
        group['members']=[members[m] for m in group['sourceMemberNumbers']]
        group_nodes=sorted(set(n['node'] for m in group['members'] for n in m['nodes']))
        group['nodes']=[{**nodes[n],**({'springKnM':springs[n]['springKnM'],'springSource':springs[n]['source'],'reactions':reactions[n]} if n in springs else {})} for n in group_nodes]
        group['nodeLoads']=[x for x in node_loads if x['node'] in group_nodes]
        group['displacements']=[x for n in group_nodes for x in displacements[n]]
        group['outputPages']={key:sorted(set(x['source']['pdfPage'] for x in group[key])) for key in ['longitudinalZones','bending','crackControl','torsionZones','shearTorsionCapacity','shearTorsionReinforcement','displacements','nodeLoads']}
        group['outputPages'].update({key:sorted(set(x['source']['pdfPage'] for m in group['members'] for x in m[key])) for key in ['forces','loads']})
        group['outputPages']['reactions']=sorted(set(x['source']['pdfPage'] for n in group['nodes'] for x in n.get('reactions',[])))
        group['sourceNotes'] = ([{'kind':'source-reported-noncompliance','message':'Footnote 3: shear does not comply (Dwarskracht voldoet niet.).','positionMm':10618.0,'sourceFootnote':3,'source':anchor(61,'2.12.5')}] if g == 10 else [])
        group['coverage']={'context':'coupled-foundation-model','verification':'transcribed-not-recomputed','bendingCombinations':'not-printed-in-reinforcement-table','crackControl':'indirect-method-table-transcribed; no calculated crack-width printed','shearTorsion':'source-capacity-and-reinforcement-tables-transcribed','globalPass':None}
    return {'version':1,'status':'source-output','program':'XFEM4U 2024.3.02','date':'2023-11-29','source':'/sources/structure','sourceSection':'5.2','pageNumbering':'pdfPage is 1-based annex PDF page; printedPage is report Blad; foundation report printedPage = pdfPage - 1','sourceSha256':hashlib.sha256(Path(pdf_path).read_bytes()).hexdigest(),'material':'C20/25','reinforcement':'B500B','effectiveEMpa':6748.0,'combinations':[{'id':'1','limitState':'ULS','gFactor':1.35,'qFactor':0.9,'source':anchor(17,'2.1.1')},{'id':'2','limitState':'ULS','gFactor':1.2,'qFactor':1.5,'source':anchor(17,'2.1.1')},{'id':'3','limitState':'SLS','gFactor':1.0,'qFactor':0.6,'source':anchor(25,'2.2.1')},{'id':'4','limitState':'SLS','gFactor':1.0,'qFactor':1.0,'source':anchor(25,'2.2.1')},{'id':'5','limitState':'SLS-permanent','gFactor':1.0,'qFactor':0.0,'source':anchor(25,'2.2.1')},{'id':'6','limitState':'SLS-quasi-permanent','gFactor':1.0,'qFactor':0.6,'source':anchor(25,'2.2.1')}],'notes':['Curated numerical source tables only; no new structural analysis, solver curves, physical element mapping or overall pass result.','Repeated source rows and one-sided force rows are preserved in report order.','Node station positions are geometry-derived indexing from source node coordinates, not new solver output. Printed member-local stations remain unchanged.','Reinforcement MEd can differ from unshifted force-envelope My because the source identifies its reinforcement diagram as a shifted M-line.','Footnote 6 requests additional torsion longitudinal reinforcement distributed around the perimeter; the suffix 6) is not part of Asl,ben.','Reinforcement tables do not print governing combination IDs. Null means unavailable, not zero.','Crack-control tables print Mk/MRk, bar spacing and diameter limits under the indirect method; they do not print w_m or calculated crack width.'],'torsionFootnotes':{'3':'Shear does not comply (source wording: Dwarskracht voldoet niet.).','6':'Additional longitudinal reinforcement (Asl,ben) is required for torsion and must be distributed uniformly around the perimeter.'},'groups':list(groups.values())}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--text',required=True,type=Path); parser.add_argument('--pdf',required=True,type=Path); parser.add_argument('--output',required=True,type=Path)
    args=parser.parse_args(); result=parse(args.text,args.pdf)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'groups':len(result['groups']),'members':sum(len(g['members']) for g in result['groups']),'rows':{key:sum(len(g[key]) for g in result['groups']) for key in ['bending','crackControl','torsionZones','shearTorsionCapacity','shearTorsionReinforcement']}}))

if __name__=='__main__': main()
