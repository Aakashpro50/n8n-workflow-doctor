export const MAX_BYTES=2*1024*1024;
export const MAX_NODES=1000, MAX_LINKS=10000, MAX_VALUES=100000, MAX_REFS=5000;
const isObj=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
const own=(o,k)=>isObj(o)&&Object.hasOwn(o,k)?o[k]:undefined;
const nameOK=s=>typeof s==="string"&&s.trim().length>0;
// Patterns only; quoted/commented strings may match, and dynamic or escaped names are not resolved.
// The contemporary $("name") form and two legacy literal forms are covered.
export function extractReferences(value){
 const re=/\$\s*\(\s*(['"])([^'"\\\r\n]+)\1\s*\)|\$node\s*\[\s*(['"])([^'"\\\r\n]+)\3\s*\]|\$items\s*\(\s*(['"])([^'"\\\r\n]+)\5\s*(?=[,)])/g;
 const refs=[];for(const m of value.matchAll(re))refs.push(m[2]??m[4]??m[6]);
 const candidates=(value.match(/\$\s*\(|\$node\s*\[|\$items\s*\(/g)||[]).length;
 return {refs,unresolved:Math.max(0,candidates-refs.length)};
}
export function parseWorkflow(text){
 if(typeof text!=="string")throw TypeError("Workflow must be JSON text.");
 if(new TextEncoder().encode(text).length>MAX_BYTES)throw RangeError("Use a workflow up to 2 MiB.");
 let w;try{w=JSON.parse(text.replace(/^\uFEFF/,""));}catch{throw Error("Invalid JSON. Export a single n8n workflow and try again.");}
 if(!isObj(w)||!Array.isArray(w.nodes))throw Error("Choose a single workflow object with a nodes array, not an array or package.");
 if(w.nodes.length>MAX_NODES)throw RangeError("Use at most 1,000 nodes.");
 return w;
}
export function audit(text){
 const w=parseWorkflow(text),issues=[],nodes=[],byName=new Map(),byID=new Map(),edges=[],refs=[];
 const totals={block:0,review:0},omitted={block:0,review:0};let visited=0,links=0,unresolved=0,refCount=0;
 function issue(severity,code,message,locations=[]){totals[severity]++;if(issues.length<500)issues.push({severity,code,message,locations:[...new Set(locations)].slice(0,12)});else omitted[severity]++;}
 if(!w.nodes.length)issue("review","EMPTY_WORKFLOW","No nodes found. Verify the export is complete.");
 w.nodes.forEach((n,i)=>{
   const pos=i+1;
   if(!isObj(n)){nodes.push({pos,name:"",disabled:false,note:false});issue("block","INVALID_NODE","Node entry is not an object.",[pos]);return;}
   const name=nameOK(n.name)?n.name:"",note=n.type==="n8n-nodes-base.stickyNote",disabled=n.disabled===true;
   nodes.push({pos,name,disabled,note});
   if(!name)issue("block","MISSING_NAME","Node is missing a usable name.",[pos]);
   else {const a=byName.get(name)||[];a.push(pos);byName.set(name,a);}
   if(nameOK(n.id)){const a=byID.get(n.id)||[];a.push(pos);byID.set(n.id,a);}
   else issue("review","MISSING_ID","Node has no explicit usable ID. Check export compatibility.",[pos]);
   if(!nameOK(n.type))issue("block","MISSING_TYPE","Node is missing its type.",[pos]);
   if(n.typeVersion!==undefined&&(typeof n.typeVersion!=="number"||!Number.isFinite(n.typeVersion)||n.typeVersion<=0))issue("review","TYPE_VERSION","Node typeVersion is not a positive number.",[pos]);
 });
 for(const list of byName.values())if(list.length>1)issue("block","DUPLICATE_NAME","Multiple nodes share a name; named wiring is ambiguous.",list);
 for(const list of byID.values())if(list.length>1)issue("block","DUPLICATE_ID","Multiple nodes share the same ID.",list);
 const con=w.connections;
 if(!isObj(con))issue("block","CONNECTIONS_SHAPE","Missing or invalid connections object. Verify this is a complete export.");
 else for(const [source,groups] of Object.entries(con)){
   const src=byName.get(source)||[];
   if(src.length!==1)issue("block","SOURCE_REFERENCE","Connection source does not resolve to exactly one node.",src);
   if(!isObj(groups)){issue("block","GROUP_SHAPE","Connection source has an invalid type-group object.",src);continue;}
   for(const [kind,outputs] of Object.entries(groups)){
     if(!Array.isArray(outputs)){issue("block","OUTPUT_SHAPE","Connection type has invalid output slots.",src);continue;}
     if(outputs.length>MAX_LINKS)throw RangeError("Too many output slots.");
     for(let output=0;output<outputs.length;output++){
       const targets=outputs[output];
       if(targets===null)continue; // n8n can export empty output slots as null.
       if(!Array.isArray(targets)){issue("block","SLOT_SHAPE","An output slot is not an array or null.",src);continue;}
       for(const target of targets){
         if(++links>MAX_LINKS)throw RangeError("Use at most 10,000 connection entries.");
         if(!isObj(target)||!nameOK(target.node)){issue("block","TARGET_SHAPE","A connection has no usable destination name.",src);continue;}
         const dest=byName.get(target.node)||[];
         const positions=[...src,...dest];
         if(dest.length!==1)issue("block","TARGET_REFERENCE","Connection destination does not resolve to exactly one node.",positions);
         if(!nameOK(target.type)||!Number.isSafeInteger(target.index)||target.index<0)issue("block","TARGET_SOCKET","Connection destination type or input index is invalid.",positions);
         else if(target.type!==kind)issue("review","TYPED_SOCKET","Source and destination connection types differ; check socket compatibility in n8n.",positions);
         if(src.length===1&&dest.length===1)edges.push({from:src[0],to:dest[0]});
       }
     }
   }
 }
 // Inspect only parameter values that look like expressions and top-level JS Code node source.
 function walk(value,node,depth,code=false){
   if(++visited>MAX_VALUES||depth>50)throw RangeError("Workflow parameters are too complex.");
   if(typeof value==="string"){
     if(!code&&!value.startsWith("=")&&!value.includes("{{"))return;
     const f=extractReferences(value);unresolved+=f.unresolved;
     if(f.unresolved)issue("review","DYNAMIC_REFERENCE","Potential dynamic, escaped, or unsupported named reference; inspect manually.",[node.pos]);
     for(const target of f.refs){
       if(++refCount>MAX_REFS)throw RangeError("Use at most 5,000 named-reference patterns.");
       const resolved=byName.get(target)||[];
       refs.push({from:node.pos,to:resolved.length===1?resolved[0]:null,name:target});
       if(resolved.length!==1)issue("review","NAMED_REFERENCE","Literal node-reference pattern does not resolve uniquely. Inspect the expression or code.",[node.pos,...resolved]);
       else if(nodes[resolved[0]-1].note)issue("review","NOTE_REFERENCE","Named reference points to a note, not an execution step.",[node.pos,resolved[0]]);
       else if(nodes[resolved[0]-1].disabled)issue("review","DISABLED_REFERENCE","Named reference points to a disabled node. Check runtime behavior.",[node.pos,resolved[0]]);
     }
   }else if(Array.isArray(value)){for(const x of value)walk(x,node,depth+1);}
   else if(isObj(value)){for(const x of Object.values(value))walk(x,node,depth+1);}
 }
 w.nodes.forEach((n,i)=>{
   if(!isObj(n)||nodes[i].note)return;
   const p=own(n,"parameters");
   if(!isObj(p)) {if(p!==undefined)issue("review","PARAMETERS_SHAPE","Node parameters are not an object; check export.",[i+1]);return;}
   for(const [k,v] of Object.entries(p))walk(v,nodes[i],0,n.type==="n8n-nodes-base.code"&&k==="jsCode");
   if(n.credentials!==undefined&&!isObj(n.credentials))issue("review","CREDENTIAL_SHAPE","Credential mapping has an unexpected shape. Check in n8n.",[i+1]);
 });
 if(isObj(w.pinData)&&Object.keys(w.pinData).length)issue("review","PIN_DATA","Pinned example data exists. Review or remove it before sharing the original export.");
 else if(w.pinData!==undefined&&w.pinData!==null&&!isObj(w.pinData))issue("review","PIN_SHAPE","Pinned data has an unexpected shape.");
 return {nodes,edges,refs,summary:{nodes:nodes.length,links,referencePatterns:refCount,unresolvedPatterns:unresolved,block:totals.block,review:totals.review,omitted},issues};
}
export function renameImpact(audited,pos,newName){
 if(!Number.isInteger(pos)||pos<1||pos>audited.nodes.length)throw RangeError("Select a node first.");
 if(!nameOK(newName)||newName.length>256||/[\r\n\x00-\x1f]/.test(newName))throw Error("Use a non-empty proposed name up to 256 characters.");
 const node=audited.nodes[pos-1];
 if(!node.name)throw Error("The selected node has no usable original name.");
 const oldCount=audited.nodes.filter(n=>n.name===node.name).length;
 if(oldCount!==1)throw Error("Original node name is ambiguous; fix duplicates first.");
 if(newName===node.name)return {node:pos,unchanged:true,collision:false,connectionEntries:0,referencePatterns:0,affectedNodes:[]};
 const incoming=audited.edges.filter(e=>e.to===pos),outgoing=audited.edges.filter(e=>e.from===pos);
 const referencePatterns=audited.refs.filter(r=>r.name===node.name);
 const collision=audited.nodes.some(n=>n.name===newName&&n.pos!==pos);
 const uniqueEntries=audited.edges.filter(e=>e.to===pos||e.from===pos).length;
 return {node:pos,unchanged:false,collision,connectionEntries:uniqueEntries,incomingEntries:incoming.length,outgoingEntries:outgoing.length,referencePatterns:referencePatterns.length,affectedNodes:[...new Set([...incoming.map(e=>e.from),...outgoing.map(e=>e.to),...referencePatterns.map(r=>r.from)])].sort((a,b)=>a-b)};
}
export function publicResult(a){return {summary:a.summary,issues:a.issues};}
export function markdown(a,rename=null){
 const s=a.summary;
 return ["# n8n Workflow Doctor — preflight","",`Nodes: ${s.nodes} · Connection entries: ${s.links} · Literal reference patterns: ${s.referencePatterns}`,`Structural blockers: ${s.block} · Review signals: ${s.review} · Unsupported/dynamic patterns: ${s.unresolvedPatterns}`,"",
 ...a.issues.map(x=>"- ["+x.severity.toUpperCase()+"] "+x.code+": "+x.message+(x.locations.length?" (nodes "+x.locations.map(i=>"#"+i).join(", ")+")":"")),
 ...(s.omitted.block||s.omitted.review?["","Additional issues omitted: "+s.omitted.block+" block, "+s.omitted.review+" review."]:[]),
 ...(rename?["","## Rename preview (no edits applied)","Selected node: #"+rename.node,"Same name: "+(rename.unchanged?"yes":"no"),"Name collision: "+(rename.collision?"yes":"no"),"Resolved connection entries affected: "+rename.connectionEntries,"Literal reference patterns affected: "+rename.referencePatterns,"Affected node positions: "+rename.affectedNodes.map(i=>"#"+i).join(", ")]:[]),
 "","Node positions are one-based export order. Review patterns manually; no expression execution, node schema validation, credential check, edits, or n8n import/run performed. No raw names or parameter values included. Review report before sharing."].join("\n")+"\n";
}
