// Actual bundled UI script, exercised in a small DOM harness (not real browser rendering).
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const html=readFileSync(new URL("./index.html",import.meta.url),"utf8");
const script=html.split('<script type="module">')[1].split("</script>")[0];
function harness(){
 const nodes=new Map();let clipboard="",download=null;
 class Element{
  constructor(tag){this.tagName=tag;this.value="";this.checked=false;this.textContent="";this.children=[];this.disabled=false;this.events={};}
  append(...x){this.children.push(...x);}
  replaceChildren(...x){this.children=x;}
  addEventListener(k,cb){this.events[k]=cb;}
  click(){return this.onclick?.();}
  focus(){this.focused=true;}
  get allText(){return this.textContent+" "+this.children.map(x=>x.allText).join(" ");}
 }
 for(const m of html.matchAll(/id="([^"]+)"/g))nodes.set(m[1],new Element(m[1]));
 nodes.get("filter").value="all";
 runInNewContext(script,{TextEncoder,Blob,document:{getElementById:id=>nodes.get(id),createElement:tag=>new Element(tag)},URL:{createObjectURL(b){download=b;return "blob:demo";},revokeObjectURL(){}},navigator:{clipboard:{async writeText(s){clipboard=s;}}},setTimeout:()=>0});
 return {nodes,get clipboard(){return clipboard},get download(){return download}};
}
test("example renders counts",()=>{const h=harness();assert.equal(h.nodes.get("nodes").textContent,"5");assert.equal(h.nodes.get("block").textContent,"1");assert.equal(h.nodes.get("review").textContent,"2");assert.match(h.nodes.get("issues").allText,/target reference/);});
test("filter works",()=>{const h=harness();h.nodes.get("filter").value="block";h.nodes.get("filter").events.change();assert.equal(h.nodes.get("issues").children.length,1);});
test("local names can be toggled without changing report",async()=>{const h=harness();h.nodes.get("showNames").checked=true;h.nodes.get("showNames").events.change();assert.match(h.nodes.get("issues").allText,/Extract Fields/);await h.nodes.get("copy").click();assert.ok(!h.clipboard.includes("Extract Fields"));});
test("rename preview finds resolved impacts without mutating input",()=>{const h=harness(),n=h.nodes;const original=n.get("input").value;n.get("nodeSelect").value="2";n.get("newName").value="New Secret Name";n.get("rename").click();assert.match(n.get("impact").textContent,/2 resolved connection entries · 1 literal reference pattern/);assert.equal(n.get("input").value,original);});
test("rename collision displayed",()=>{const h=harness(),n=h.nodes;n.get("nodeSelect").value="2";n.get("newName").value="Manual Start";n.get("rename").click();assert.match(n.get("impact").textContent,/Name already used/);});
test("rename preview report omits suggested name",async()=>{const h=harness(),n=h.nodes;n.get("nodeSelect").value="2";n.get("newName").value="SECRET-NEW";n.get("rename").click();await n.get("copy").click();assert.match(h.clipboard,/Rename preview/);assert.ok(!h.clipboard.includes("SECRET-NEW"));});
test("clear disables exports and preview",()=>{const h=harness(),n=h.nodes;n.get("clear").click();assert.equal(n.get("input").value,"");assert.equal(n.get("download").disabled,true);assert.equal(n.get("rename").disabled,true);});
test("input changes invalidate old results",()=>{const h=harness(),n=h.nodes;n.get("input").value="{";n.get("input").events.input();assert.equal(n.get("copy").disabled,true);n.get("run").click();assert.match(n.get("error").textContent,/Invalid JSON/);assert.equal(n.get("copy").disabled,true);});
test("download includes derived report, no raw names",async()=>{const h=harness(),n=h.nodes;n.get("download").click();const s=await h.download.text();assert.match(s,/TARGET_REFERENCE/);assert.ok(!s.includes("Removed Node"));});
