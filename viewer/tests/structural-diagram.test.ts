import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {supportLabelLayout,renderMemberDiagrams} from '../src/structural-diagram.ts';
const data=JSON.parse(readFileSync(new URL('../../crates/ifcx-reference/data/foundation-source-output.json',import.meta.url),'utf8'));
test('all 25 actual source members show loads and springs with nonoverlapping reserved labels',()=>{
 for(const group of data.groups){
  const html=renderMemberDiagrams(group,[],'/report');
  assert.equal((html.match(/<svg /g)||[]).length,group.members.length);
  assert.doesNotMatch(html,/NaN|Infinity|undefined/);
  for(const m of group.members){
   const springs=m.nodes.filter((v:any)=>group.nodes.some((s:any)=>s.node===v.node&&s.springKnM));
   const labels=supportLabelLayout(springs,m.lengthMm);
   for(const a of labels)for(const b of labels)if(a!==b&&a.lane===b.lane)assert.ok(a.right<=b.left||b.right<=a.left);
   if(m.loads.length)assert.match(html,/class="load"/);
   assert.ok(labels.every((s:any)=>s.left>=0&&s.right<=960));
  }
 }
});
test('exact prior pile links remain keyboard accessible in the richer source diagram',()=>{
 const legacy=JSON.parse(readFileSync(new URL('../../crates/ifcx-reference/data/structural-b1.json',import.meta.url),'utf8'));
 const html=renderMemberDiagrams(data.groups[0],[legacy.element],'/structural/foundation-b1',legacy);
 for(const support of legacy.supports)assert.ok(html.includes(`data-select="${support.element}"`));
 assert.match(html,/tabindex="0" role="button"/);assert.match(html,/data-structural-context="\/structural\/foundation-b1"/);
});
