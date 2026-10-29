export const ocsChannel='ocdraw-ocs';
export function createOcsSession(iframe,token,{host=window,origin=location.origin,timeoutMs=120000}={}){
 let closed=false,serial=0,queue=Promise.resolve(),readyResolve,readyReject,generatedDocumentId,readyDone=false,visible=false;
 const selectionListeners=new Set(),documentListeners=new Set(),documentKeys=new Map();
 const pending=new Map();
 const ready=new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject;});
 ready.catch(()=>{});
 const readyTimer=setTimeout(()=>readyReject(Error('Open CAD Studio did not start in time')),timeoutMs);
 const onLoad=()=>{if(!closed)iframe.contentWindow.postMessage({channel:ocsChannel,token,op:'init'},origin);};
 const onMessage=event=>{
  if(!isCurrentOcsMessage(event,iframe,token,origin)||closed)return;
  const message=event.data;
  if(message.status==='ready'){clearTimeout(readyTimer);readyDone=true;readyResolve();iframe.contentWindow.postMessage({channel:ocsChannel,token,op:'observe',visible},origin);return;}
  if(message.status==='error'&&!message.id){clearTimeout(readyTimer);readyReject(Error(message.message||'Open CAD Studio could not start'));return;}
  if(message.status==='document-activated'){
   if(message.role==='generated'&&documentKeys.has(message.key)&&Number.isSafeInteger(message.documentId)&&message.documentId>0&&documentKeys.get(message.key)===message.documentId){generatedDocumentId=message.documentId;for(const listener of documentListeners)listener(message);}
   return;
  }
  if(message.status==='selection-changed'){
   if(message.role==='generated'&&generatedDocumentId!=null&&message.documentId===generatedDocumentId&&Array.isArray(message.handles)&&typeof message.layout==='string')for(const listener of selectionListeners)listener(message);
   return;
  }
  const item=pending.get(message.id);if(!item)return;
  if(message.status==='opened'&&message.role==='generated'){generatedDocumentId=message.documentId;if(typeof item.key==='string'&&Number.isSafeInteger(message.documentId)&&message.documentId>0)documentKeys.set(item.key,message.documentId);}
  pending.delete(message.id);clearTimeout(item.timer);
  if(message.status==='error')item.reject(Error(message.message||'Open CAD Studio could not open the drawing'));
  else item.resolve(message);
 };
 iframe.addEventListener('load',onLoad);host.addEventListener('message',onMessage);
 function send(op,role,payload){
  const run=async()=>{
   await ready;
   if(closed)throw Error('Viewer session closed');
   const id=String(++serial);
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('Open CAD Studio did not answer in time'));},timeoutMs);
    pending.set(id,{resolve,reject,timer,key:payload?.key});
    iframe.contentWindow.postMessage({channel:ocsChannel,token,id,op,role,...payload},origin);
   });
  };
  const next=queue.then(run);queue=next.catch(()=>{});return next;
 }
 return {
  ready,
  activateGenerated:async(key,base64,name)=>{let reply=await send('activate','generated',{key});if(reply.status==='source-required')reply=await send('activate','generated',{key,base64,name});return reply;},
  subscribeDocumentActivation(listener){documentListeners.add(listener);return()=>documentListeners.delete(listener);},
  openOriginal:(base64,name)=>send('open','original',{base64,name}),
  replaceGenerated:(base64,name)=>send('replace','generated',{base64,name}),
  selectGenerated:(handles,layout,focus=false)=>send('select','generated',{handles,layout,focus,documentId:generatedDocumentId}),
  subscribeSelection(listener){selectionListeners.add(listener);return()=>selectionListeners.delete(listener);},
  setVisible(value){const next=!!value;if(next===visible)return;visible=next;if(readyDone&&!closed)iframe.contentWindow.postMessage({channel:ocsChannel,token,op:'observe',visible},origin);},
  close(){if(closed)return;closed=true;iframe.contentWindow?.postMessage({channel:ocsChannel,token,op:'disconnect'},origin);selectionListeners.clear();documentListeners.clear();documentKeys.clear();clearTimeout(readyTimer);iframe.removeEventListener('load',onLoad);host.removeEventListener('message',onMessage);readyReject(Error('Viewer session closed'));for(const item of pending.values()){clearTimeout(item.timer);item.reject(Error('Viewer session closed'));}pending.clear();}
 };
}
export function createOcsControl(api,{delay=ms=>new Promise(resolve=>setTimeout(resolve,ms)),maxPolls=600,maxBusyRetries=20}={}){
 let serial=0;
 async function raw(request){
  const ticket=api.ocs_control_submit(JSON.stringify(request));
  for(let i=0;i<maxPolls;i++){
   const reply=api.ocs_control_take(ticket);
   if(reply)return JSON.parse(reply);
   await delay(50);
  }
  throw Error('Open CAD Studio did not answer in time');
 }
 return async function control(request){
  if(['state','operation'].includes(request.op))return raw(request);
  for(let attempt=0;attempt<=maxBusyRetries;attempt++){
   const state=await raw({op:'state'});
   if(!state.ok)throw Error(state.error||'Open CAD Studio state unavailable');
   const requestId='ocdraw-'+Date.now()+'-'+(++serial);
   const payload={...request,request_id:requestId,revision:state.revision};
   if(request.op!=='open'&&payload.document_id===undefined)payload.document_id=state.document_id;
   let reply=await raw(payload);
   if(reply.code==='busy'&&attempt<maxBusyRetries){await delay(100);continue;}
   for(let i=0;['accepted','running'].includes(reply.status)&&i<maxPolls;i++){
    await delay(50);
    reply=await raw({op:'operation',request_id:requestId});
   }
   if(['accepted','running'].includes(reply.status))throw Error('Open CAD Studio operation timed out');
   return reply;
  }
  throw Error('Open CAD Studio remained busy');
 };
}
export function isCurrentOcsMessage(event,iframe,token,origin){
 const message=event?.data;
 return event?.origin===origin&&event?.source===iframe?.contentWindow&&message?.channel===ocsChannel&&message?.token===token&&['ready','opened','selected','selection-changed','document-activated','source-required','error'].includes(message.status);
}
export function createDocumentSession(control){
 let originalId=null,generatedId=null,queue=Promise.resolve();const cachedDocuments=new Map(),nativeImports=new Map();
 const schedule=operation=>{const next=queue.then(operation);queue=next.catch(()=>{});return next;};
 async function open(base64,name,requireImport=false){
  if(!base64||!name)throw Error('CAD bytes and name are required');
  const reply=await control({op:'open',name,data_base64:base64});
  if(!reply.ok)throw Error(reply.error||'Open CAD Studio could not open the drawing');
  const state=await control({op:'state'});
  const imported=reply.result?.ifcxImport;
  if(requireImport&&/\.ifcx$/i.test(name)&&(!imported||typeof imported!=='object'||Array.isArray(imported)))throw Error('Open CAD Studio did not return its IFCX import report');
  const openedId=imported?reply.result.documentId:(reply.state?.document_id??state.document_id);
  if(!state.ok||!Number.isSafeInteger(openedId)||openedId<=0||!state.documents?.some(document=>document.id===openedId))throw Error('Open CAD Studio did not report the opened document');
  if(imported)nativeImports.set(openedId,imported);
  return openedId;
 }
 async function closeGenerated(){
  if(generatedId===null)return;
  if([...cachedDocuments.values()].includes(generatedId)){generatedId=null;return;}
  let state=await control({op:'state'});
  const generated=state.documents?.find(document=>document.id===generatedId);
  if(!generated){generatedId=null;return;}
  // Open CAD Studio guards closing an edited document with a save/discard
  // dialog. Keep that tab, including the user's edits, and open the next
  // roundtrip alongside it instead of interrupting the control operation.
  if(generated.dirty){generatedId=null;return;}
  if(state.document_id!==generatedId){const reply=await control({op:'activate',document_id:generatedId});if(!reply.ok)throw Error(reply.error||'Cannot activate generated drawing');}
  state=await control({op:'state'});
  const reply=await control({op:'action',name:'close_document',document_id:generatedId,revision:state.revision});
  if(!reply.ok)throw Error(reply.error||'Cannot close generated drawing');
  state=await control({op:'state'});
  if(state.documents?.some(document=>document.id===generatedId))throw Error('Generated drawing remained open');
  generatedId=null;
 }
 return {
  activateGenerated:(key,base64,name)=>schedule(async()=>{
   if(typeof key!=='string'||!key||key.length>256)throw Error('Invalid CAD document key');
   let state=await control({op:'state'});if(!state.ok)throw Error('Cannot read CAD workspace');
   for(const id of nativeImports.keys())if(!state.documents?.some(d=>d.id===id))nativeImports.delete(id);
   let id=cachedDocuments.get(key);
   if(!state.documents?.some(d=>d.id===id)){cachedDocuments.delete(key);id=undefined;}
   if((state.command||state.modal)&&state.document_id!==id)throw Error('Finish the current CAD command or dialog before changing drawings');
   if(id===undefined){if(!base64||!name)return null;id=await open(base64,name,true);cachedDocuments.set(key,id);}
   else if(state.document_id!==id){const activated=await control({op:'activate',document_id:id});if(!activated.ok)throw Error(activated.error||'Cannot activate cached drawing');}
   state=await control({op:'state'});if(!state.ok||state.document_id!==id||!state.documents?.some(d=>d.id===id))throw Error('Cached drawing activation was not confirmed');
   generatedId=id;return id;
  }),
  importInfo(documentId){return nativeImports.get(documentId);},
  observeDocument(documentId){if(documentId===generatedId)return;for(const [key,id]of cachedDocuments)if(id===documentId){generatedId=id;return key;}},
  openOriginal:(base64,name)=>schedule(async()=>{if(originalId!==null)throw Error('Original drawing already open');originalId=await open(base64,name);return originalId;}),
  replaceGenerated:(base64,name)=>schedule(async()=>{await closeGenerated();generatedId=await open(base64,name);return generatedId;}),
  selectGenerated(handles,layout,documentId=generatedId,focus=false){return schedule(async()=>{
   if(!Array.isArray(handles)||handles.length>50000||new Set(handles).size!==handles.length||handles.some(handle=>typeof handle!=='string'||!/^([0-9a-f]{1,16})$/i.test(handle)||BigInt('0x'+handle)===0n))throw Error('Invalid CAD selection handle');
   if(layout!==undefined&&(typeof layout!=='string'||!layout||layout.trim()!==layout||/[\u0000-\u001f\u007f]/.test(layout)))throw Error('Invalid CAD layout name');
   if(generatedId===null||documentId!==generatedId)throw Error('Generated drawing changed');
   let state=await control({op:'state'});
   if(!state.documents?.some(document=>document.id===generatedId))throw Error('Generated drawing is no longer open');
   if(state.command||state.modal)throw Error('Finish the current CAD command or dialog before selecting');
   if(state.document_id!==generatedId){const activated=await control({op:'activate',document_id:generatedId});if(!activated.ok)throw Error(activated.error||'Cannot activate generated drawing');state=await control({op:'state'});}
   if(!state.ok||state.document_id!==generatedId)throw Error('Cannot activate generated drawing');
   if(state.command||state.modal)throw Error('Finish the current CAD command or dialog before selecting');
   if(layout!==undefined&&state.layout!==layout){
    // The pinned OCS CTAB command accepts the complete remaining name, including
    // spaces and punctuation. Direct start bypasses the batch feeder, which
    // would first dispatch bare CTAB and leave a value prompt pending.
    const switched=await control({op:'start',document_id:generatedId,cmd:'CTAB '+layout});
    if(!switched.ok)throw Error(switched.error||'CAD layout activation failed');
    state=await control({op:'state'});
    if(!state.ok||state.document_id!==generatedId||state.layout!==layout)throw Error('Requested CAD layout was not activated');
   }
   const selected=await control({op:'select',document_id:generatedId,handles});if(!selected.ok)throw Error(selected.error||'CAD selection failed');
   state=await control({op:'state'});if(!state.ok||state.document_id!==generatedId||layout!==undefined&&state.layout!==layout||JSON.stringify([...state.selection].sort())!==JSON.stringify([...handles].sort()))throw Error('CAD selection was not confirmed');
   if(focus&&handles.length){
    const zoomed=await control({op:'start',document_id:generatedId,cmd:'ZOOM OBJECT'});
    if(!zoomed.ok)throw Error(zoomed.error||'CAD selection could not be brought into view');
    state=await control({op:'state'});
    if(!state.ok||state.document_id!==generatedId||state.command||state.modal)throw Error('CAD selection focus was not confirmed');
   }
   return generatedId;
  });},
  ids:()=>({originalId,generatedId})
 };
}
