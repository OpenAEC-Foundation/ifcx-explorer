import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const b=await chromium.launch({executablePath:process.env.STUDIO_BROWSER,headless:true,args:['--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1600,height:1100}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>{localStorage.setItem('openaec-ifcx-language','nl');window.acks=[];window.addEventListener('message',e=>{if(e.data?.channel==='ocdraw-ocs')window.acks.push(e.data.status);});});
try{
 await p.goto((process.env.IFCX_VIEWER_URL || 'http://127.0.0.1:5173/tests/package-harness.html')+'?cad-preload=off');
 await p.locator('#message').filter({hasText:/gecontroleerd/}).waitFor({timeout:120000});
 await p.locator('[data-tab="checks"]').click();
 for(let i=1;i<=19;i++){const id='/structural/foundation-b'+i;await p.locator(`[data-structural-report="${id}"]`).click();assert.equal(await p.locator('[data-report]').getAttribute('data-report'),id);}
 for(const i of [2100,2800,3800,2000,1000]){const id='/calculations/cb21-lintel-'+i;await p.locator(`[data-structural-report="${id}"]`).click();assert.equal(await p.locator('[data-report]').getAttribute('data-report'),id);}
 await p.locator('[data-structural-report="/structural/foundation-b10"]').click();assert.match(await p.locator('[data-report]').innerText(),/dwarskracht voldoet niet/);
 await p.locator('#settings-open').click();await p.locator('#language').selectOption('en');await p.locator('#settings-close').click();assert.match(await p.locator('[data-report]').innerText(),/Shear does not comply/);
 await p.locator('[data-report]').screenshot({path:'.studio-dev/structural-complete-browser.png'});
 await p.locator('[data-structural-report="/calculations/cb21-lintel-2000"]').click();await p.locator('[data-report] [data-drawing-sheet]').click();
 await p.waitForFunction(()=>window.acks.includes('opened')&&window.acks.includes('selected'),{},{timeout:150000});
 assert.deepEqual(errors,[]);const result={groups:19,lintels:5,languages:['nl','en'],nativeOcsAcknowledgements:await p.evaluate(()=>window.acks),errors};
 await writeFile('.studio-dev/structural-complete-browser.json',JSON.stringify(result,null,2));console.log(result);
}catch(e){await p.screenshot({path:'.studio-dev/structural-complete-failure.png'});console.error(await p.locator('#message').innerText());throw e;}finally{await b.close();}
