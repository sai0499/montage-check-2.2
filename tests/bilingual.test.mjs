import {test} from "node:test";
import assert from "node:assert/strict";
import {samples,mailLanguage} from "../src/samples.mjs";
import {dateISO,decide,localCandidates} from "../src/domain.mjs";
import {displayDecision} from "../src/copy.mjs";
import {orders,projects} from "../live/records.mjs";
for(const sample of samples)test("Equivalent dated lots and decisions in both languages: "+sample.id,()=>{
  const results=["en","de"].map(lang=>{
    const text=sample[lang][1], candidates=localCandidates(text);
    const purchase=orders.find(o=>o.id===candidates.order),project=projects.find(p=>p.id===purchase?.projectId);
    const result=decide(text,candidates,null,{purchase,project,anchor:"2026-11-27"});
    assert.equal(mailLanguage(text),lang);
    for(const line of result.lines)assert.ok(text.includes(line.evidence));
    const english=displayDecision(result,project,purchase,"en");
    if(result.draft)assert.match(english.draft,/^Hello,/);
    assert.deepEqual(english.lines,result.lines);
    return [result.status,result.gap,result.lines.map(({qty,date,qualified})=>({qty,date,qualified}))];
  });
  assert.deepEqual(results[0],results[1]);
});
test("English weekdays, invalid dates and negation",()=>{
  assert.equal(dateISO("Wednesday","2026-11-27"),"2026-12-02");
  assert.equal(dateISO("2026-02-31","2026-11-27"),null);
  const text="For order CÖ-104 we will not deliver 20 modules on Monday.";
  assert.equal(decide(text,localCandidates(text)).status,"review");
});
