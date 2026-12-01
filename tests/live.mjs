import assert from "node:assert/strict";
import {scenarios} from "../src/domain.mjs";
const base="http://127.0.0.1:8765";
const post=async(path,payload)=>{
  const response=await fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
  const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));return data;
};
const config=await (await fetch(base+"/api/config")).json();assert.equal(config.route,"n8n");
for(const mode of (process.argv.includes("--model")?["rules","model"]:["rules"])){
  for(const [i,s] of scenarios.entries()){
    const start=Date.now();const rec=await post("/api/check",{text:s.text,mode});
    console.log(JSON.stringify({mode,case:s.id,status:rec.result.status,gap:rec.result.gap,issues:rec.result.issues,elapsedMs:Date.now()-start}));
    assert.equal(rec.result.status,["short","ready","review","review"][i]);assert.equal(rec.result.gap,[4,0,null,null][i]);
    if(i===0){const review=await post("/api/review",{id:rec.id});assert.ok(review.reviewed);const again=await post("/api/check",{text:s.text,mode});assert.equal(again.id,rec.id);assert.equal(again.reviewed,review.reviewed);}
  }
}
