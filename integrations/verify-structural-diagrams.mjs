import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const b=await chromium.launch({executablePath:process.env.STUDIO_BROWSER,headless:true,args:['--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1600,height:1100}});
await p.addInitScript(()=>localStorage.setItem('openaec-ifcx-language','nl'));
try{
 await p.goto((process.env.IFCX_VIEWER_URL || 'http://127.0.0.1:5173/tests/package-harness.html')+'?cad-preload=off');await p.locator('#message').filter({hasText:/gecontroleerd/}).waitFor({timeout:120000});await p.locator('[data-tab="checks"]').click();
 for(let i=1;i<=19;i++){
  await p.locator(`[data-structural-report="/structural/foundation-b${i}"]`).click();
  const failures=await p.locator('.structural-member-diagram').evaluateAll(svgs=>svgs.flatMap((svg,index)=>{
   const texts=[...svg.querySelectorAll('text')].map(t=>({text:t.textContent,b:t.getBBox()}));
   const overlaps=[];
   for(let j=0;j<texts.length;j++)for(let k=j+1;k<texts.length;k++){const a=texts[j],b=texts[k];if(a.b.x<b.b.x+b.b.width&&a.b.x+a.b.width>b.b.x&&a.b.y<b.b.y+b.b.height&&a.b.y+a.b.height>b.b.y)overlaps.push([a.text,b.text]);}
   const beam=svg.querySelector('.beam').getBBox();for(const a of texts)if(a.b.y<beam.y+5&&a.b.y+a.b.height>beam.y-5)overlaps.push(['beam',a.text]);
   return overlaps.map(v=>({index,v}));
  }));assert.deepEqual(failures,[],`group${i}`);
  if([1,4,10,19].includes(i))await p.locator('.structural-member').first().screenshot({path:`.studio-dev/diagram-fixed-${i}.png`});
 }
 await p.locator('[data-structural-report="/structural/foundation-b1"]').click();
 await p.locator('.structural-member-diagram g[data-select]').last().focus();await p.keyboard.press('Enter');assert.equal(await p.locator('[data-report]').getAttribute('data-report'),'/structural/foundation-b1');
 await p.locator('#settings-open').click();await p.locator('#language').selectOption('en');await p.locator('#settings-close').click();assert.match(await p.locator('.structural-member').innerText(),/Member 1/);
 await p.setViewportSize({width:800,height:1000});assert.equal(await p.locator('.structural-diagram-scroll').evaluate(el=>el.scrollWidth>el.clientWidth),true);
 console.log('19 groups /25 member diagrams: no text-text or text-beam overlaps; pile keyboard link, EN and narrow-screen scroll passed');
}finally{await b.close();}
