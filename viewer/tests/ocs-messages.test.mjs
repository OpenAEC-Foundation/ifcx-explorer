import test from 'node:test';
import assert from 'node:assert/strict';
import {isCurrentOcsMessage,createDocumentSession,createOcsControl,createOcsSession} from '../vendor/ocs/ocs-messages.mjs';

test('reverse selection messages require the current frame, token and generated document',async()=>{
 const listeners=new Map(),posted=[],events=[],origin='https://explorer.example';
 const host={addEventListener(name,fn){listeners.set(name,fn);},removeEventListener(name){listeners.delete(name);}};
 const frame={contentWindow:{postMessage(message){posted.push(message);}},addEventListener(name,fn){listeners.set('frame-'+name,fn);},removeEventListener(name){listeners.delete('frame-'+name);}};
 const session=createOcsSession(frame,'token',{host,origin,timeoutMs:1000});
 const receive=message=>listeners.get('message')({origin,source:frame.contentWindow,data:{channel:'ocdraw-ocs',token:'token',...message}});
 try{
  assert.equal(typeof session.subscribeSelection,'function');session.subscribeSelection(event=>events.push(event));receive({status:'ready'});
  const opening=session.replaceGenerated('YQ==','generated.dxf');await new Promise(resolve=>setImmediate(resolve));const request=posted.find(message=>message.op==='replace');receive({id:request.id,status:'opened',role:'generated',documentId:7});await opening;
  const good={status:'selection-changed',role:'generated',documentId:7,handles:['AB'],layout:'Model'};
  receive({...good,documentId:8});receive({...good,token:'old'});listeners.get('message')({origin:'https://other.example',source:frame.contentWindow,data:{channel:'ocdraw-ocs',token:'token',...good}});assert.deepEqual(events,[]);
  receive(good);assert.equal(events.length,1);assert.deepEqual(events[0].handles,['AB']);
  const receiver=listeners.get('message');session.close();receiver({origin,source:frame.contentWindow,data:{channel:'ocdraw-ocs',token:'token',...good}});assert.equal(events.length,1);
 }finally{session.close();}
});

test('native selection activates only the generated document and verifies its selected handle',async()=>{
 let current=1,next=2,selection=[],layout='Model';const documents=[{id:1}],calls=[];
 const control=async request=>{calls.push(request);if(request.op==='state')return {ok:true,document_id:current,documents,revision:0,layout,selection};if(request.op==='open'){current=next++;documents.push({id:current});return {ok:true};}if(request.op==='activate'){current=request.document_id;return {ok:true};}if(request.op==='start'){layout=request.cmd.slice(5);return {ok:true};}if(request.op==='select'){selection=request.handles;return {ok:true};}throw Error('unexpected operation');};
 const session=createDocumentSession(control);await session.openOriginal('YQ==','original.dxf');await session.replaceGenerated('Yg==','generated.dxf');const generated=session.ids().generatedId;current=session.ids().originalId;
 assert.equal(typeof session.selectGenerated,'function');await session.selectGenerated(['A2'],'Model');assert.equal(current,generated);assert.deepEqual(selection,['A2']);assert.equal(calls.filter(r=>r.op==='open').length,2);
 await session.selectGenerated(['A2'],'Paper');assert.equal(layout,'Paper');assert.deepEqual(selection,['A2']);
 assert.equal(calls.findIndex(r=>r.op==='start')<calls.findLastIndex(r=>r.op==='select'),true);
 const runs=calls.filter(r=>r.op==='start').length;await session.selectGenerated(['A2'],'Paper');assert.equal(calls.filter(r=>r.op==='start').length,runs);
 await session.selectGenerated([],'Sheet A; "é"');assert.equal(layout,'Sheet A; "é"');assert.deepEqual(selection,[]);
 await session.selectGenerated([]);assert.deepEqual(selection,[]);
});

test('unconfirmed or blocked layout changes never select a handle in the wrong space',async()=>{
 let selection=['AB'],command=null,layout='Model',current=7;const calls=[];
 const control=async request=>{calls.push(request);if(request.op==='state')return {ok:true,document_id:current,documents:[{id:7}],layout,selection,command};if(request.op==='open')return {ok:true};if(request.op==='start')return {ok:true};if(request.op==='select'){selection=request.handles;return {ok:true};}throw Error('unexpected operation');};
 const session=createDocumentSession(control);await session.replaceGenerated('YQ==','generated.dxf');
 await assert.rejects(session.selectGenerated(['CD'],'Missing'),/layout/i);assert.deepEqual(selection,['AB']);assert.equal(calls.some(r=>r.op==='select'),false);
 command={name:'LINE'};await assert.rejects(session.selectGenerated(['CD'],'Paper'),/command/i);assert.equal(calls.filter(r=>r.op==='start').length,1);
 for(const name of ['', ' Paper ', 'Paper\nModel'])await assert.rejects(session.selectGenerated([],name),/layout/i);
 await assert.rejects(session.selectGenerated([],'Paper',8),/changed/i);
});

test('activation rechecks the generated document and does not interrupt its CAD command',async()=>{
 let current=7,blocked=false,activateWorks=true;const calls=[];
 const control=async request=>{calls.push(request);if(request.op==='state')return {ok:true,document_id:current,documents:[{id:7},{id:9}],layout:'Model',selection:[],command:current===7&&blocked?{name:'LINE'}:null};if(request.op==='open')return {ok:true};if(request.op==='activate'){if(activateWorks)current=request.document_id;return {ok:true};}throw Error('unexpected operation');};
 const session=createDocumentSession(control);await session.replaceGenerated('YQ==','generated.dxf');current=9;blocked=true;
 await assert.rejects(session.selectGenerated([],'Paper'),/command/i);assert.equal(calls.some(r=>r.op==='start'||r.op==='select'),false);
 current=9;blocked=false;activateWorks=false;
 await assert.rejects(session.selectGenerated([],'Paper'),/activate/i);assert.equal(calls.some(r=>r.op==='start'||r.op==='select'),false);
});

test('only the active same-origin frame and token may answer',()=>{
 const frame={contentWindow:{}},token='current',origin='https://explorer.example';
 const good={origin,source:frame.contentWindow,data:{channel:'ocdraw-ocs',token,status:'opened'}};
 assert.equal(isCurrentOcsMessage(good,frame,token,origin),true);
 for(const bad of [{...good,origin:'https://other.example'},{...good,source:{}},{...good,data:{...good.data,token:'old'}},{...good,data:{...good.data,status:'unknown'}}])assert.equal(isCurrentOcsMessage(bad,frame,token,origin),false);
});

test('parent session ignores stale replies and serializes document requests',async()=>{
 const listeners=new Map(),posted=[];
 const host={addEventListener(name,fn){listeners.set(name,fn);},removeEventListener(name){listeners.delete(name);}};
 const frame={contentWindow:{postMessage(message,origin){posted.push({message,origin});}},addEventListener(name,fn){listeners.set('frame-'+name,fn);},removeEventListener(name){listeners.delete('frame-'+name);}};
 const origin='https://explorer.example',token='current';
 const session=createOcsSession(frame,token,{host,origin,timeoutMs:1000});
 listeners.get('frame-load')();assert.equal(posted[0].message.op,'init');
 listeners.get('message')({origin,source:frame.contentWindow,data:{channel:'ocdraw-ocs',token,status:'ready'}});
 const first=session.openOriginal('YQ==','original.dxf');
 const second=session.replaceGenerated('Yg==','generated.dxf');
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(posted.filter(p=>p.message.op==='open').length,1);
 const open=posted.find(p=>p.message.op==='open').message;
 listeners.get('message')({origin,source:frame.contentWindow,data:{channel:'ocdraw-ocs',token:'old',id:open.id,status:'opened'}});
 assert.equal(posted.filter(p=>p.message.op==='replace').length,0);
 listeners.get('message')({origin,source:frame.contentWindow,data:{channel:'ocdraw-ocs',token,id:open.id,status:'opened'}});
 await first;await new Promise(resolve=>setTimeout(resolve,0));
 const replace=posted.find(p=>p.message.op==='replace').message;assert.ok(replace);
 listeners.get('message')({origin,source:frame.contentWindow,data:{channel:'ocdraw-ocs',token,id:replace.id,status:'opened'}});
 await second;session.close();assert.equal(listeners.has('message'),false);
});

test('viewer startup error rejects readiness promptly',async()=>{
 const listeners=new Map(),host={addEventListener(name,fn){listeners.set(name,fn);},removeEventListener(name){listeners.delete(name);}};
 const frame={contentWindow:{postMessage(){}},addEventListener(name,fn){listeners.set('frame-'+name,fn);},removeEventListener(name){listeners.delete('frame-'+name);}};
 const session=createOcsSession(frame,'token',{host,origin:'https://explorer.example',timeoutMs:1000});
 listeners.get('message')({origin:'https://explorer.example',source:frame.contentWindow,data:{channel:'ocdraw-ocs',token:'token',status:'error',message:'WASM unavailable'}});
 await assert.rejects(session.ready,/WASM unavailable/);session.close();
});

test('control adapter waits for asynchronous open and retries a busy response',async()=>{
 const requests=[];let opens=0;
 const api={ocs_control_submit(json){const request=JSON.parse(json);requests.push(request);return String(requests.length);},ocs_control_take(ticket){const request=requests[Number(ticket)-1];
  if(request.op==='state')return JSON.stringify({ok:true,document_id:1,revision:0,documents:[{id:1}]});
  if(request.op==='open'){opens++;return JSON.stringify(opens===1?{ok:false,status:'failed',code:'busy',error:'opening'}:{ok:true,status:'accepted',request_id:request.request_id});}
  if(request.op==='operation')return JSON.stringify({ok:true,status:'completed',request_id:request.request_id});
 }};
 const control=createOcsControl(api,{delay:async()=>{},maxPolls:4,maxBusyRetries:2});
 const reply=await control({op:'open',name:'a.dxf',data_base64:'YQ=='});
 assert.equal(reply.status,'completed');assert.equal(opens,2);
 assert.ok(requests.filter(r=>r.op==='open').every(r=>r.request_id));
});

test('one session opens original then generated and replaces only generated',async()=>{
 let current=1,next=2;const docs=new Map([[1,{id:1,title:'Start',start:true}]]),calls=[];
 const control=async request=>{
  calls.push(request);
  if(request.op==='state')return {ok:true,document_id:current,revision:0,documents:[...docs.values()],modal:null};
  if(request.op==='open'){current=next++;docs.set(current,{id:current,title:request.name});return {ok:true,status:'completed'};}
  if(request.op==='activate'){current=request.document_id;return {ok:true,status:'completed'};}
  if(request.op==='action'&&request.name==='close_document'){docs.delete(current);current=[...docs.keys()].at(-1);return {ok:true,status:'completed'};}
  throw Error('Unexpected '+JSON.stringify(request));
 };
 const session=createDocumentSession(control);
 await session.openOriginal('b3JpZw==','original.dxf');
 await session.replaceGenerated('Z2VuMQ==','via-ifccad-2018.dxf');
 await session.replaceGenerated('Z2VuMg==','via-ifccad-2013.dxf');
 assert.deepEqual([...docs.values()].filter(d=>!d.start).map(d=>d.title),['original.dxf','via-ifccad-2013.dxf']);
 assert.deepEqual(calls.filter(c=>c.op==='open').map(c=>c.name),['original.dxf','via-ifccad-2018.dxf','via-ifccad-2013.dxf']);
 assert.equal(calls.filter(c=>c.op==='action'&&c.name==='close_document').length,1);
});

test('switching versions preserves an edited roundtrip tab and opens the next file',async()=>{
 let current=1,next=2;const docs=new Map([[1,{id:1,title:'Start',start:true,dirty:false}]]),calls=[];
 const control=async request=>{
  calls.push(request);
  if(request.op==='state')return {ok:true,document_id:current,revision:0,documents:[...docs.values()],modal:null};
  if(request.op==='open'){current=next++;docs.set(current,{id:current,title:request.name,dirty:false});return {ok:true,status:'completed'};}
  if(request.op==='activate'){current=request.document_id;return {ok:true,status:'completed'};}
  if(request.op==='action'&&request.name==='close_document'){
   if(docs.get(current)?.dirty)return {ok:true,status:'completed'};
   docs.delete(current);current=[...docs.keys()].at(-1);return {ok:true,status:'completed'};
  }
  throw Error('Unexpected '+JSON.stringify(request));
 };
 const session=createDocumentSession(control);
 await session.openOriginal('b3JpZw==','original.dxf');
 await session.replaceGenerated('Z2VuMQ==','via-ifccad-2018.dxf');
 docs.get(session.ids().generatedId).dirty=true;
 await session.replaceGenerated('Z2VuMg==','via-ifccad-2013.dxf');
 assert.deepEqual([...docs.values()].filter(d=>!d.start).map(d=>d.title),['original.dxf','via-ifccad-2018.dxf','via-ifccad-2013.dxf']);
 assert.equal(calls.filter(c=>c.op==='action'&&c.name==='close_document').length,0);
});


test('persistent workspace activates cached edited documents without closing or reimporting',async()=>{
 let current=1,next=2,works=true,command=null;const docs=new Map([[1,{id:1,title:'Unrelated',dirty:true,layout:'Model',selection:[]}]]),calls=[];
 const control=async r=>{calls.push(r);if(r.op==='state')return {ok:true,document_id:current,revision:0,documents:[...docs.values()],command,modal:null,...docs.get(current)};
  if(r.op==='open'){current=next++;docs.set(current,{id:current,title:r.name,dirty:false,layout:'Model',selection:[]});return {ok:true,result:{documentId:current,ifcxImport:{sourceSha256:r.name}}};}
  if(r.op==='activate'){if(works)current=r.document_id;return {ok:true};}
  if(r.op==='select'){docs.get(current).selection=r.handles;return {ok:true};}
  throw Error('Unexpected operation '+r.op);
 };
 const session=createDocumentSession(control);
 assert.equal(await session.activateGenerated('ground'),null);
 const a=await session.activateGenerated('ground','YQ==','ground.ifcx');docs.get(a).dirty=true;docs.get(a).layout='BG-01';docs.get(a).userEdit='retained';
 const b=await session.activateGenerated('piles','Yg==','pp21.ifcx');assert.notEqual(a,b);
 assert.equal(await session.activateGenerated('ground'),a);assert.equal(current,a);assert.equal(docs.get(a).userEdit,'retained');assert.equal(docs.get(a).layout,'BG-01');
 assert.equal(calls.filter(r=>r.op==='open').length,2);assert.equal(docs.size,3);
 works=false;await assert.rejects(session.activateGenerated('piles'),/activat/i);assert.equal(current,a);
 works=true;command={name:'LINE'};await assert.rejects(session.activateGenerated('piles'),/command/i);assert.equal(current,a);
 command=null;docs.delete(b);assert.equal(await session.activateGenerated('piles'),null);
 const reopened=await session.activateGenerated('piles','Yg==','pp21.ifcx');assert.notEqual(reopened,b);assert.equal(calls.filter(r=>r.op==='open').length,3);assert.equal(docs.get(1).dirty,true);
});

test('cached document activation probes avoid duplicate payloads and accept only registered native tab identities',async()=>{
 const listeners=new Map(),posted=[],events=[],docEvents=[],origin='https://viewer.example';
 const host={addEventListener:(n,f)=>listeners.set(n,f),removeEventListener:n=>listeners.delete(n)};
 const frame={contentWindow:{postMessage:m=>posted.push(m)},addEventListener:(n,f)=>listeners.set('frame-'+n,f),removeEventListener:n=>listeners.delete('frame-'+n)};
 const session=createOcsSession(frame,'token',{host,origin,timeoutMs:1000});
 const receive=m=>listeners.get('message')({origin,source:frame.contentWindow,data:{channel:'ocdraw-ocs',token:'token',...m}});
 const tick=()=>new Promise(r=>setImmediate(r));
 try{
  receive({status:'ready'});session.subscribeSelection(e=>events.push(e));session.subscribeDocumentActivation(e=>docEvents.push(e));
  const a=session.activateGenerated('ground','YQ==','ground.ifcx');await tick();let request=posted.at(-1);assert.equal(request.op,'activate');assert.equal(request.base64,undefined);
  receive({id:request.id,status:'source-required',role:'generated'});await tick();request=posted.at(-1);assert.equal(request.base64,'YQ==');receive({id:request.id,status:'opened',role:'generated',documentId:7});await a;
  const b=session.activateGenerated('piles','Yg==','pp21.ifcx');await tick();request=posted.at(-1);receive({id:request.id,status:'opened',role:'generated',documentId:8});await b;
  receive({status:'document-activated',role:'generated'});assert.equal(docEvents.length,0);
  receive({status:'document-activated',role:'generated',key:'ground',documentId:9});assert.equal(docEvents.length,0);
  receive({status:'document-activated',role:'generated',key:'ground',documentId:7,handles:[],layout:'BG-01'});assert.equal(docEvents.length,1);
  receive({status:'selection-changed',role:'generated',documentId:8,handles:['A'],layout:'Model'});assert.equal(events.length,0);
  receive({status:'selection-changed',role:'generated',documentId:7,handles:['A'],layout:'Model'});assert.equal(events.length,1);
  assert.equal(posted.filter(m=>m.base64).length,1);
 }finally{session.close();}
});

test('native import metadata belongs to the actual retained document and is refreshed after native close',async()=>{
 let id=1,next=2,documents=[{id:1}],opens=0;
 const control=async r=>{
  if(r.op==='state')return {ok:true,document_id:id,documents,command:null,modal:null};
  if(r.op==='open'){id=next++;documents.push({id});opens++;return {ok:true,result:{documentId:id,ifcxImport:{sourceSha256:'source',viewerSelection:{entities:[{path:'/cad/d1/e1',handle:String(id),layout:'Model'}]}}}};}
  if(r.op==='activate'){id=r.document_id;return {ok:true};}
  throw Error('unexpected op '+r.op);
 };
 const session=createDocumentSession(control);
 const first=await session.activateGenerated('g','YQ==','ground.ifcx');assert.equal(first,2);assert.equal(session.importInfo(first).viewerSelection.entities[0].handle,'2');
 assert.equal(await session.activateGenerated('g'),2);assert.equal(opens,1);
 documents=documents.filter(d=>d.id!==2);id=1;
 assert.equal(await session.activateGenerated('g'),null);
 assert.equal(session.importInfo(2),undefined);
 const reopened=await session.activateGenerated('g','YQ==','ground.ifcx');assert.equal(reopened,3);assert.equal(session.importInfo(reopened).viewerSelection.entities[0].handle,'3');assert.equal(opens,2);
});

test('an asynchronous IFCX opening binds its map to the reported opened document, not a tab activated afterwards',async()=>{
 let active=9;const control=async r=>{
  if(r.op==='state')return {ok:true,document_id:active,documents:[{id:2},{id:9}],command:null,modal:null};
  if(r.op==='open')return {ok:true,result:{documentId:2,ifcxImport:{sourceSha256:'source'}}};
  if(r.op==='activate'){active=r.document_id;return {ok:true};}
  throw Error('unexpected '+r.op);
 };
 const session=createDocumentSession(control);
 await assert.rejects(session.activateGenerated('g','YQ==','ground.ifcx'),/confirmed/);
 assert.equal(session.importInfo(9),undefined);
 assert.deepEqual(session.importInfo(2),{sourceSha256:'source'});
 assert.equal(await session.activateGenerated('g'),2);
});

test('an IFCX opening without a native import report cannot cache an unrelated active document',async()=>{
 let id=1;const docs=[{id:1}];
 const control=async r=>{
  if(r.op==='state')return {ok:true,document_id:id,documents:docs,command:null,modal:null};
  if(r.op==='open'&&r.name==='ground.ifcx'){id=2;docs.push({id});return {ok:true,result:{documentId:id,ifcxImport:{sourceSha256:'ground'}}};}
  if(r.op==='open')return {ok:true,status:'waiting_input'};
  throw Error('unexpected '+r.op);
 };
 const session=createDocumentSession(control);assert.equal(await session.activateGenerated('g','YQ==','ground.ifcx'),2);
 await assert.rejects(session.activateGenerated('p','YQ==','pp21.ifcx'),/import|report/i);
 assert.equal(await session.activateGenerated('p'),null);assert.equal(session.ids().generatedId,2);
});

test('linked multi-object selection is confirmed as a set and focused only on request',async()=>{
 let selection=[],current=7;const commands=[];
 const control=async req=>{
  if(req.op==='state')return {ok:true,document_id:current,documents:[{id:7}],revision:0,layout:'Model',selection};
  if(req.op==='open')return {ok:true};
  if(req.op==='select'){selection=[...req.handles].reverse();return {ok:true};}
  if(req.op==='start'){commands.push(req.cmd);return {ok:true};}
  throw Error('Unexpected '+req.op);
 };
 const session=createDocumentSession(control);await session.replaceGenerated('YQ==','linked.ifcx');
 await session.selectGenerated(['A','B'],'Model',7,true);
 assert.deepEqual(selection,['B','A']);assert.deepEqual(commands,['ZOOM OBJECT']);
 await session.selectGenerated(['A','B'],'Model',7);
 await session.selectGenerated([],undefined,7,true);
 assert.deepEqual(commands,['ZOOM OBJECT']);
 await assert.rejects(session.selectGenerated(['A','A'],'Model',7),/selection/i);
});
