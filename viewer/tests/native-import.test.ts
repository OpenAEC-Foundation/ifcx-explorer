import {test} from "node:test";
import assert from "node:assert/strict";
import {qualifyNativeCadImport} from "../src/native-cad.ts";
const source={name:"ground.ifcx",sha256:"a".repeat(64),data:"e30=",rich:true};
const p:any={nodes:{"/cad/d1/e1":{attributes:{"ifccad::entity":{},"openaec::drawingRef":"/cad/d1"}}},links:[],warnings:[]};
const native:any={backend:"opencaddocument",sourceSha256:source.sha256,validation:{strictAvailable:true,status:"valid"},viewerSelection:{format:"ifccad",qualification:"actualStudioIfcxImport",entities:[{path:"/cad/d1/e1",handle:"B4",layout:"Model"}]},diagnostics:[{code:"conversion",message:"explicit source loss",action:"loss"}]};
test("actual Studio import supplies the source-bound native identities and explicit diagnostics",()=>{
 const d=qualifyNativeCadImport(source,p,"/cad/d1",native);
 assert.deepEqual(d.mappings,[{entity:"/cad/d1/e1",handle:"B4",layout:"Model"}]);assert.equal(d.data,source.data);assert.equal(d.diagnostics[0].action,"loss");
});
test("wrong source, preflight identities, invalid import and malformed mappings cannot qualify a live document",()=>{
 const variants=[undefined,{...native,sourceSha256:"b".repeat(64)},{...native,validation:{strictAvailable:false,status:"valid"}},{...native,validation:{strictAvailable:true,status:"recovered"}},{...native,viewerSelection:{...native.viewerSelection,qualification:"pinnedStudioIfcxImport"}},{...native,viewerSelection:{...native.viewerSelection,entities:[{path:"/other",handle:"B4",layout:"Model"}]}},{...native,viewerSelection:{...native.viewerSelection,entities:[{path:"/cad/d1/e1",handle:"B4",layout:"foreign"}]}},{...native,diagnostics:[{message:1}]}];
 for(const bad of variants)assert.throws(()=>qualifyNativeCadImport(source,p,"/cad/d1",bad));
});
