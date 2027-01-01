import {readFileSync,writeFileSync} from "node:fs";
const core=readFileSync(new URL("./core.mjs",import.meta.url),"utf8").replace(/^export /gm,"");
const template=readFileSync(new URL("./app.template.html",import.meta.url),"utf8");
const demo=JSON.stringify(JSON.parse(readFileSync(new URL("./example.json",import.meta.url),"utf8"))).replace(/</g,"\\u003c");
if(!template.includes("// CORE")||!template.includes("// DEMO")||/<\/script/i.test(core))throw Error("Invalid build inputs");
writeFileSync(new URL("./index.html",import.meta.url),template.replace("// CORE",()=>core).replace("// DEMO",()=>"const demo="+demo+";"));
