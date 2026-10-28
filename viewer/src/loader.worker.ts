import init, {ProjectSession} from "../generated/ifcx_wasm.js";
let session: ProjectSession | undefined;
const ready = init();
self.onmessage = async (event: MessageEvent<{id:number;op:string;bytes?:ArrayBuffer;sheet?:string}>) => {
  const message = event.data;
  try {
    await ready;
    let json: string;
    if (message.op === "load" && message.bytes instanceof ArrayBuffer) {
      const next = new ProjectSession(new Uint8Array(message.bytes));
      try {json = next.browser_project();} catch (error) {next.free();throw error;}
      session?.free();session = next;
    } else if (message.op === "source" && typeof message.sheet === "string" && session) {
      json = session.cad_source(message.sheet);
    } else throw Error("Ongeldig verzoek aan de projectsessie.");
    self.postMessage({id:message.id,json});
  } catch (error) {self.postMessage({id:message.id,error:String(error)});}
};
