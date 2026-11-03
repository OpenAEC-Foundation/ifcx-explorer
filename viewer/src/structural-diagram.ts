import {getLanguage,getLocale} from './i18n/language';
type Row=Record<string,any>;
const t=(nl:string,en:string)=>getLanguage()==='en'?en:nl;
const e=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const n=(v:number)=>new Intl.NumberFormat(getLocale(),{maximumFractionDigits:3}).format(v);
export function supportLabelLayout(supports:{positionMm:number,node:number}[],lengthMm:number){
 const lanes:number[][]=[];
 return supports.slice().sort((a,b)=>a.positionMm-b.positionMm).map(s=>{
  const x=90+760*s.positionMm/lengthMm;
  // Reserve more than the rendered label width, including translated wording.
  const left=Math.max(25,Math.min(725,x-105)),right=left+210;
  let lane=0;while(lanes[lane]?.some((start)=>left<start+220&&right>start-10))lane++;
  (lanes[lane]??=[]).push(left);
  return {...s,x,left,right,lane};
 });
}
export function renderMemberDiagrams(group:Row,modelRefs:string[],context:string,legacy?:Row,selected?:string):string{
 return group.members.map((m:Row)=>{
  const x=(station:number)=>90+760*station/m.lengthMm;
  const springs=m.nodes.filter((v:Row)=>group.nodes.some((s:Row)=>s.node===v.node&&s.springKnM));
  const labels=supportLabelLayout(springs,m.lengthMm);
  const beamY=75+m.loads.length*48;
  const height=beamY+145+Math.max(0,...labels.map(v=>v.lane))*32;
  const action=(id:string|undefined,title:string,content:string)=>id?`<g data-select="${e(id)}" data-structural-context="${e(context)}" tabindex="0" role="button" aria-label="${e(title)}" class="${id===selected?'selected':''}">${content}</g>`:content;
  const loads=m.loads.map((l:Row,i:number)=>{
   const a=x(l.startMm),b=x(l.startMm+l.lengthMm),y=44+i*48;
   const label=`${l.case} · ${t(l.kind==='self-weight'?'Eigengewicht':l.case==='G'?'Permanent':'Veranderlijk',l.kind==='self-weight'?'Self weight':l.case==='G'?'Permanent':'Variable')}: ${n(l.q1KnM)}${l.q2KnM!==l.q1KnM?' → '+n(l.q2KnM):''} kN/m · ${n(l.startMm)}–${n(l.startMm+l.lengthMm)} mm`;
   return `<text x="25" y="${y-13}">${e(label)}</text><path class="load" d="M${a} ${y}H${b}"/>${Array.from({length:Math.max(1,Math.ceil(12*l.lengthMm/m.lengthMm))},(_,j)=>{const at=a+(j+.5)*(b-a)/Math.max(1,Math.ceil(12*l.lengthMm/m.lengthMm));return `<path class="load" d="M${at} ${y}v18m-4-6 4 6 4-6"/>`;}).join('')}`;
  }).join('');
  const supports=labels.map(s=>{
   const id=legacy?.supports.find((v:Row)=>String(v.node)===String(s.node))?.element;
   const y=beamY+96+s.lane*32;
   return action(id,t('Paal bij knoop ','Pile at node ')+s.node,`<path d="M${s.x} ${beamY+4}v9l-7 6 14 8-14 8 14 8-7 6v10m-17 0h34"/>${id?`<rect class="hit" x="${s.x-20}" y="${beamY-8}" width="40" height="76"/>`:''}<path class="support-leader" d="M${s.x} ${beamY+68}V${y-17}H${s.left+10}"/><text x="${s.left}" y="${y}">${e(t('Knoop ','Node ')+s.node+' · '+n(s.positionMm)+' mm')}</text>`);
  }).join('');
  const beam=action(modelRefs[0],t('Bouwdeel in model','Element in model'),`<path class="beam" d="M90 ${beamY}H850"/>${modelRefs.length?`<path class="hit" d="M90 ${beamY}H850"/>`:''}`);
  return `<section class="structural-member"><h4>${t('Staaf','Member')} ${m.memberNumber} · ${n(m.widthMm)} × ${n(m.heightMm)} mm · L = ${n(m.lengthMm)} mm</h4><div class="structural-diagram-scroll"><svg class="structural-schematic structural-member-diagram" viewBox="0 0 960 ${height}" role="img" aria-label="${e(t('Staaf ','Member ')+m.memberNumber+t(' · lijnlasten en veeropleggingen',' · line loads and spring supports'))}">${loads}${beam}${supports}<text x="25" y="${height-16}">${e(t('Lokale staafas · veerwaarden en resultaten in de tabellen hieronder','Local member axis · spring values and results in the tables below'))}</text></svg></div></section>`;
 }).join('');
}
