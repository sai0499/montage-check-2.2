import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import nodemailer from "nodemailer";
import {setTimeout as delay} from "node:timers/promises";
const base="http://127.0.0.1:8770",mode=process.argv.includes("--model")?"model":"rules";
const endpoint=async(path,data)=>{
  const r=await fetch(base+path,data?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{});
  const body=await r.json();assert(r.ok,JSON.stringify(body));return body;
};
async function done(id){
  for(let i=0;i<330;i++){
    const row=(await endpoint("/api/inbox")).find(x=>x.id===id);
    assert.notEqual(row?.state,"error",row?.error);
    if(row?.state==="done")return row;
    await delay(400);
  }throw Error("Timed out waiting for "+id);
}
for (const language of ["en","de"])for (const [fixture,status,gap] of [["split","short",4],["ready","ready",0],["unclear","review",null],["unknown","review",null],["marburg","short",4]]){
  const payload={fixture,mode,language}, {id}=await endpoint("/api/simulate",payload);
  const row=await done(id);
  assert.equal(row.result.decision.status,status);assert.equal(row.result.decision.gap,gap);
  assert.equal(row.language,language);assert.equal(row.result.workflow,language==="en"?"MontageInboxEN22":"MontageInboundV21");
  assert.match(row.result.execution,/^\d+$/);assert.equal(row.result.crm.source,"Pipedrive mock");assert.equal(row.result.erp.source,"PDS mock");
  if(fixture==="unknown"){assert.equal(row.result.erp.record,null);assert.equal(row.result.crm.record,null);}
  if(fixture==="marburg")assert.equal(row.result.crm.record.name,"Dachanlage Marburg");
  if(fixture==="split"){
    assert.equal((await endpoint("/api/simulate",payload)).id,id);
    const first=await endpoint("/api/review",{id});assert.ok(first.reviewed);assert.equal((await endpoint("/api/review",{id})).reviewed,first.reviewed);
    const blob=await (await fetch(base+"/original/"+id)).text();assert.match(blob,/Message-ID:/);
  }
  console.log(language,mode,fixture,status,gap,"n8n execution",row.result.execution);
}
const transport=nodemailer.createTransport({host:"127.0.0.1",port:2525,secure:false,ignoreTLS:true});
const raw=readFileSync(new URL("./fixtures/marburg.eml",import.meta.url),"utf8").replace("<marburg@","<independent@");
const sender="dispo@pv.example";
const result=await transport.sendMail({envelope:{from:sender,to:"einkauf@solarbau24.example"},raw});
const independent=await done(result.response.match(/Stored ([a-f0-9]+)/)[1]);
assert.equal(independent.result.decision.gap,4);
await assert.rejects(transport.sendMail({envelope:{from:sender,to:"other@pv.example"},raw}),e=>e.responseCode===550);
transport.close();console.log("Direct SMTP delivery and foreign-recipient rejection passed.");
