"""Local, ignored geometric QA plots; no private originals or dependencies."""
import gzip,json,html
from pathlib import Path
from geometry import section_segments
ROOT=Path(__file__).resolve().parents[2]
def main():
 seed=json.loads(gzip.decompress((ROOT/'crates/ifcx-reference/data/building.json.gz').read_bytes()));contexts=json.loads((ROOT/'crates/ifcx-reference/data/room-contexts.json').read_text())['contexts']
 parts=['<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1400" viewBox="0 0 1400 1400"><rect width="1400" height="1400" fill="#fff"/>']
 for i,number in enumerate(['0.19','0.12','1.14','1.16']):
  c=next(c for c in contexts if c['room']=='/spaces/'+number);x,y,z=c['anchor'];floor='ground' if number.startswith('0') else 'first';span=max(4,c['radiusM']*.8);scale=620/(span*2);ox=(i%2)*700+350;oy=(i//2)*700+350
  linked={m['element'] for m in c['members'] if m['evidence']=='section-rays'}
  def point(p):return (ox+(p[0]-x)*scale,oy-(p[1]-y)*scale)
  parts.append(f'<defs><clipPath id="c{i}"><rect x="{(i%2)*700+20}" y="{(i//2)*700+55}" width="660" height="620"/></clipPath></defs><g clip-path="url(#c{i})">')
  for selected in (False,True):
   for e in seed['elements']:
    if e.get('storey')!=floor or not e.get('mesh') or ((e['id'] in linked)!=selected):continue
    m=e['mesh'];color='#D97706' if selected else '#cbd5e1';width=2 if selected else .65
    for a,b in section_segments(m['points'],m['faceVertexIndices'],z+1.2):
     pa,pb=point(a),point(b);parts.append(f'<path d="M{pa[0]:.2f},{pa[1]:.2f} L{pb[0]:.2f},{pb[1]:.2f}" fill="none" stroke="{color}" stroke-width="{width}"/>')
  parts.append(f'<circle cx="{ox}" cy="{oy}" r="5" fill="#2563eb"/><text x="{ox+8}" y="{oy-9}" font-size="15" fill="#2563eb">{number} label</text></g>')
  parts.append(f'<text x="{(i%2)*700+25}" y="{(i//2)*700+30}" font-family="sans-serif" font-size="20">Room {number} | orange: associated section geometry</text>')
 parts.append('</svg>');out=ROOT/'.studio-dev/room-inspection';out.mkdir(parents=True,exist_ok=True);(out/'geometry.svg').write_text(''.join(parts),encoding='utf-8');print(out/'geometry.svg')
if __name__=='__main__':main()
