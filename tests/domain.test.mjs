import test from "node:test";
import assert from "node:assert/strict";
import {decide,localCandidates,scenarios,validateInput,receivedDate,dateISO,purchase} from "../src/domain.mjs";
const calc=text=>decide(text,localCandidates(text));
const split=scenarios[0].text;
for(const [id,status,onTime,gap] of [["split","short",20,4],["ready","ready",24,0],["unclear","review",null,null],["unknown","review",null,null]]){
  test("Demo case "+id,()=>{const r=calc(scenarios.find(s=>s.id===id).text);assert.deepEqual([r.status,r.onTime,r.gap],[status,onTime,gap]);});
}
test("Source is exactly selectable and tentative delivery stays a promise",()=>{const r=calc(split);assert.equal(r.lines[1].evidence,"Die restlichen vier kommen voraussichtlich am Mittwoch.");assert.equal(r.lines[1].qualified,true);assert.equal(purchase.received,0);assert.match(r.draft,/vier fehlenden Module/);});
test("A promise correction clears shortage and supplier draft",()=>{const r=calc(split.replace("Mittwoch","Montag"));assert.equal(r.draft,null);assert.equal(r.onTime,24);});
test("Omitted quantity is an unannounced balance",()=>{const r=calc("Auftrag CÖ-104. Wir liefern 19 Module am Montag.");assert.deepEqual([r.gap,r.late,r.unknown],[5,0,5]);});
test("Tuesday day-only arrival misses Monday cutoff",()=>{const r=calc("Auftrag CÖ-104. Wir liefern 24 Module am Dienstag.");assert.equal(r.gap,24);assert.equal(r.late,24);});
test("Evidence remains tied to message order with multiple rows",()=>{const r=calc("Auftrag CÖ-104. Wir liefern 10 Module am Montag. Weitere Info.");assert.equal(r.status,"review");});
for(const [name,text] of Object.entries({
  negation:"Auftrag CÖ-104. Wir liefern 24 Module am Montag nicht.",
  question:"Auftrag CÖ-104. Wir liefern 24 Module am Montag?",
  condition:"Auftrag CÖ-104. Wir liefern 24 Module am Montag, falls verfügbar.",
  missingReference:"Wir liefern 24 Module am Montag.",
  twoOrders:"Auftrag CÖ-104. Auftrag CÖ-105. Wir liefern 24 Module am Montag.",
  invalidDate:"Auftrag CÖ-104. Wir liefern 24 Module am 31.11.2026.",
  pastDate:"Auftrag CÖ-104. Wir liefern 24 Module am 2026-11-25.",
  repeatedLot:"Auftrag CÖ-104. Wir liefern 12 Module am Montag. Wir liefern 12 Module am Montag.",
  overOrder:"Auftrag CÖ-104. Wir liefern 25 Module am Montag.",
  wrongItem:"Auftrag CÖ-104. Wir liefern 24 Wechselrichter am Montag.",
  zero:"Auftrag CÖ-104. Wir liefern 0 Module am Montag.",
  unknownText:"Auftrag CÖ-104. Wir liefern 24 Module am Montag. Bitte diese Zusage stornieren."
})){test("Clarification for "+name,()=>{const r=calc(text);assert.equal(r.status,"review");assert.equal(r.gap,null);assert.ok(r.issues.length);});}
for(const [name,alter] of Object.entries({
  hallucinatedQty:c=>c.deliveries[0].qty=24,
  inventedQuote:c=>c.deliveries[1].evidence="Alle vier sind da.",
  wrongDate:c=>c.deliveries[1].date="2026-11-30",
  swappedEvidence:c=>c.deliveries[1].evidence=c.deliveries[0].evidence,
  missingLot:c=>c.deliveries.pop(),
  extraLot:c=>c.deliveries.push(c.deliveries[0]),
  wrongOrder:c=>c.order="CÖ-999",
  nullLot:c=>c.deliveries[0]=null
})){test("Reject model "+name,()=>{const c=localCandidates(split);alter(c);assert.equal(decide(split,c).status,"review");});}
test("Explicit German and ISO dates give the same result",()=>{for(const d of ["30.11.2026","2026-11-30"]){assert.equal(calc("Auftrag CÖ-104. Wir liefern 24 Module am "+d+".").onTime,24);}});
test("Dates follow the original received date across a month boundary",()=>{assert.equal(dateISO("Mittwoch",receivedDate),"2026-12-02");assert.equal(dateISO("Freitag",receivedDate),receivedDate);});
test("Blank, non-text and too-long messages are rejected",()=>{for(const v of ["   ",null,{},"x".repeat(4001)])assert.throws(()=>validateInput(v));});
test("Unparseable model response cannot release a project",()=>assert.equal(decide(split,null,"Modellantwort ungültig").status,"review"));
