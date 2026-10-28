import test from 'node:test';
import assert from 'node:assert/strict';
import {connectOcsFrame} from '../vendor/ocs/ocs-bridge.mjs';

test('frame accepts only its same-origin parent and active token',async()=>{
 const sent=[],calls=[];let onMessage;
 const parent={postMessage(message,origin){sent.push({message,origin});}};
 const host={parent,location:{origin:'https://explorer.example'},addEventListener(name,fn){if(name==='message')onMessage=fn;}};
 const api={ocs_control_submit:()=> '1',ocs_control_take:()=>JSON.stringify({ok:true,document_id:1,revision:0,modal:null})};
 connectOcsFrame(host,{waitForApi:async()=>api,sessionFactory:()=>({openOriginal:async(base64,name)=>{calls.push([base64,name]);return 7;},replaceGenerated:async()=>8})});
 onMessage({origin:'https://other.example',source:parent,data:{channel:'ocdraw-ocs',token:'x',op:'init'}});
 assert.equal(sent.length,0);
 onMessage({origin:host.location.origin,source:parent,data:{channel:'ocdraw-ocs',token:'x',op:'init'}});
 await new Promise(resolve=>setTimeout(resolve,0));assert.equal(sent[0].message.status,'ready');
 onMessage({origin:host.location.origin,source:parent,data:{channel:'ocdraw-ocs',token:'old',id:'1',op:'open',role:'original',base64:'YQ==',name:'a.dxf'}});
 onMessage({origin:host.location.origin,source:parent,data:{channel:'ocdraw-ocs',token:'x',id:'2',op:'open',role:'original',base64:'YQ==',name:'a.dxf'}});
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(calls,[['YQ==','a.dxf']]);assert.equal(sent.at(-1).message.documentId,7);assert.equal(sent.at(-1).message.id,'2');
});

test('frame activation requests source only for missing documents and acknowledges the retained native id',async()=>{
 let receive;const sent=[],calls=[],parent={postMessage:m=>sent.push(m)};
 const host={parent,location:{origin:'https://viewer.example'},addEventListener:(n,f)=>{if(n==='message')receive=f;},removeEventListener:()=>{}};
 const api={ocs_control_submit:()=> '1',ocs_control_take:()=>JSON.stringify({ok:true,document_id:1,revision:0,modal:null})};
 const frame=connectOcsFrame(host,{waitForApi:async()=>api,sessionFactory:()=>({activateGenerated:async(...args)=>{calls.push(args);return args[1]?7:null;},ids:()=>({generatedId:7})})});
 const message=m=>receive({origin:host.location.origin,source:parent,data:{channel:'ocdraw-ocs',token:'token',...m}});
 try{await message({op:'init'});await message({op:'activate',id:'1',role:'generated',key:'ground'});assert.equal(sent.at(-1).status,'source-required');
  await message({op:'activate',id:'2',role:'generated',key:'ground',base64:'YQ==',name:'ground.ifcx'});assert.equal(sent.at(-1).status,'opened');assert.equal(sent.at(-1).documentId,7);assert.deepEqual(calls[1],['ground','YQ==','ground.ifcx']);
 }finally{frame.disconnect();}
});
