import events from "./freefall-display-v1.json" with { type: "json" };
function receive(envelope){
 if(!envelope||typeof envelope!=='object'||Object.getPrototypeOf(envelope)!==Object.prototype||Object.keys(envelope).length!==2||!Object.hasOwn(envelope,'type')||!Object.hasOwn(envelope,'data')||typeof envelope.type!=='string'||!Object.hasOwn(events,envelope.type)) return null;
 const schema=events[envelope.type], data=envelope.data;
 if(!data||typeof data!=='object'||Object.getPrototypeOf(data)!==Object.prototype||schema.required.some(k=>!Object.hasOwn(data,k))) return null;
 const out={};
 for(const [key,value] of Object.entries(data)){
  if(!Object.hasOwn(schema.properties,key)) return null;
  const p=schema.properties[key];
  if(p.enum?!p.enum.includes(value):typeof value!==p.type) return null;
  if(typeof value==='string'&&value.length>4096) return null;
  out[key]=value;
 }
 return Object.freeze({type:envelope.type,data:Object.freeze(out)});
}
export {receive};
