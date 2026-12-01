// An immutable, dated supplier-message snapshot and two fictional system records.
export const project = Object.freeze({id:"PD-DEMO-07", name:"Dachanlage Cölbe", order:"CÖ-104", sku:"PV-MOD-450", needed:24, cutoff:"2026-11-30", install:"2026-12-01T07:30:00+01:00"});
export const purchase = Object.freeze({id:"CÖ-104", projectId:"PD-DEMO-07", sku:"PV-MOD-450", ordered:24, received:0});
export const receivedDate = "2026-11-27";
import {samples} from "./samples.mjs";
export const scenarios=samples.slice(0,4).map(s=>({id:s.id,name:s.de[0],text:s.de[1]}));
const numbers = ["null","ein","zwei","drei","vier","fünf","sechs","sieben","acht","neun","zehn","elf","zwölf","dreizehn","vierzehn","fünfzehn","sechzehn","siebzehn","achtzehn","neunzehn","zwanzig","einundzwanzig","zweiundzwanzig","dreiundzwanzig","vierundzwanzig"];
const englishNumbers=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen","twenty","twenty-one","twenty-two","twenty-three","twenty-four"];
const enWeekdays=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
const qToken = "(\\d{1,4}|eins?|eine[ns]?|"+[...numbers.slice(2),...englishNumbers].join("|")+")";
const weekdays = ["sonntag","montag","dienstag","mittwoch","donnerstag","freitag","samstag"];
const dateToken = "("+[...weekdays,...enWeekdays].join("|")+"|\\d{4}-\\d{2}-\\d{2}|\\d{2}\\.\\d{2}\\.\\d{4})";
const arrival = "(?:voraussichtlich |verbindlich )?(?:am |bis (?:zum )?)?";
const forms = [
  new RegExp("^we (?:will deliver|will send|are delivering) "+qToken+" (?:PV )?modules? (?:on |by )?"+dateToken+"$","iu"),
  new RegExp("^(?:the )?(?:remaining )?"+qToken+"(?: (?:PV )?modules?)? (?:will arrive|are expected|will be delivered) (?:on |by )?"+dateToken+"$","iu"),
  new RegExp("^(?:(?:liefern|senden|schicken) wir|wir (?:liefern|senden|schicken)) (?:wie besprochen )?"+qToken+" (?:PV-)?Module? "+arrival+dateToken+"$","iu"),
  new RegExp("^(?:(?:die )?(?:restlichen|übrigen|weiteren) )?"+qToken+"(?: (?:PV-)?Module?)? (?:kommen|folgen|treffen ein|liefern wir|werden geliefert) "+arrival+dateToken+"$","iu"),
  new RegExp("^"+qToken+" (?:PV-)?Module? (?:treffen|kommen) "+arrival+dateToken+" (?:ein|an)$","iu"),
  new RegExp("^(?:Teillieferung|Lieferung)\\s*:\\s*"+qToken+" (?:PV-)?Module? "+arrival+dateToken+"$","iu")
];
export function dateISO(token,anchor){
  const day=Math.max(weekdays.indexOf(token.toLowerCase()),enWeekdays.indexOf(token.toLowerCase()));
  if(day>=0){
    const from = new Date(anchor+"T12:00:00Z");
    from.setUTCDate(from.getUTCDate()+(day-from.getUTCDay()+7)%7);
    return from.toISOString().slice(0,10);
  }
  const normalized=token.includes(".")?token.split(".").reverse().join("-"):token;
  const dt=new Date(normalized+"T12:00:00Z");
  return Number.isNaN(+dt)||dt.toISOString().slice(0,10)!==normalized?null:normalized;
}
function asNumber(token){return /^\d+$/.test(token)?Number(token):/^ein(?:s|e|en|es)?$/i.test(token)?1:Math.max(numbers.indexOf(token.toLowerCase()),englishNumbers.indexOf(token.toLowerCase()));}
export function getRef(text){return Array.from(new Set(Array.from(text.matchAll(/(?<![\p{L}\d])([A-ZÄÖÜ]{1,6}-\d{2,8})(?![\p{L}\d-])/giu),m=>m[1].toUpperCase())));}
export function validateInput(input){
  if(typeof input!=="string"||!input.trim()||input.length>4000)throw new Error("Bitte eine Nachricht mit 1 bis 4.000 Zeichen eingeben.");
  return input.trim();
}
// Whole-clause parsing deliberately sends unrecognized language to review.
export function evidenceSpans(text){return text.split(/(?<=[.!?])\s+|\n+/u).map(s=>s.trim()).filter(Boolean);}
export function inspectMessage(raw, anchor=receivedDate){
  const text=validateInput(raw), refs=getRef(text), lines=[], issues=[];
  if(refs.length!==1)issues.push("Es wird genau eine eindeutige Auftragsnummer benötigt.");
  for(const evidence of evidenceSpans(text)){
    if(!evidence)continue;
    let clause=evidence.replace(/[.!]$/u,"").replace(/^(?:Guten Morgen|Guten Tag|Hallo|Good morning|Hello)[,!]?\s*/iu,"").trim();
    if(!clause||/^(?:Viele Grüße|Mit freundlichen Grüßen|Vielen Dank|Kind regards|Thank you)$/iu.test(clause))continue;
    clause=clause.replace(/^(?:(?:bei|zu[rm]?|für) (?:den |dem |der )?)?(?:Auftrag|Bestellung)\s+[A-ZÄÖÜ]{1,6}-\d{2,8}\s*[:,]?\s*/iu,"").trim();
    clause=clause.replace(/^(?:for )?(?:purchase )?order\s+[A-ZÄÖÜ]{1,6}-\d{2,8}\s*[:,]?\s*/iu,"").trim();
    if(!clause)continue;
    const match=forms.map(re=>re.exec(clause)).find(Boolean);
    if(!match){issues.push("Menge, Liefertermin oder Aussage nicht eindeutig belegt.");continue;}
    const qty=asNumber(match[1]), date=dateISO(match[2],anchor);
    if(!Number.isInteger(qty)||qty<1||!date||date<anchor){issues.push("Ungültige Menge oder unplausibles Lieferdatum.");continue;}
    lines.push({qty,date,evidence,qualified:/voraussichtlich|are expected/iu.test(clause)});
  }
  if(!lines.length&&!issues.length)issues.push("Es fehlt eine belegte Lieferposition.");
  return {order:refs.length===1?refs[0]:null,lines,issues:[...new Set(issues)]};
}
export function localCandidates(text, anchor=receivedDate){
  const {order,lines}=inspectMessage(text,anchor);
  return {order,deliveries:lines.map(({qty,date,evidence})=>({qty,date,evidence}))};
}
// A model contributes candidates only. Reconcile every quantity, date and full
// evidence clause one-to-one, including omitted clauses, before applying rules.
export function decide(raw,candidates,modelIssue=null,context={project,purchase,anchor:receivedDate}){
  const {project:plan,purchase:order,anchor}=context;
  const text=validateInput(raw), parsed=inspectMessage(text,anchor);
  let issues=[...parsed.issues], lines=parsed.lines;
  if(modelIssue)issues.push(modelIssue);
  if(!order||!plan||parsed.order!==order.id)issues.push("Der Auftrag ist dem Demo-Projekt nicht zugeordnet.");
  if(plan&&order&&(order.projectId!==plan.id||plan.order!==order.id||plan.sku!==order.sku))issues.push("Projekt, Bestellung oder Artikel passen nicht zusammen.");
  if(!candidates||candidates.order!==parsed.order||!Array.isArray(candidates.deliveries)||candidates.deliveries.length!==lines.length){
    issues.push("Die Extraktion lässt sich nicht vollständig mit der Nachricht abgleichen.");
  }else{
    const remaining=[...lines];
    for(const d of candidates.deliveries){
      const ix=remaining.findIndex(l=>l.qty===d?.qty&&l.date===d?.date&&l.evidence===d?.evidence);
      if(ix<0){issues.push("Mindestens ein extrahierter Wert hat keinen passenden Textbeleg.");break;}
      remaining.splice(ix,1);
    }
  }
  if(new Set(lines.map(l=>l.evidence.toLocaleLowerCase("de"))).size!==lines.length)issues.push("Eine identische Lieferposition ist mehrfach enthalten.");
  const total=lines.reduce((s,l)=>s+l.qty,0);
  if(order&&total>order.ordered)issues.push("Die angekündigte Gesamtmenge übersteigt die Bestellung.");
  issues=[...new Set(issues)];
  if(issues.length)return {status:"review",onTime:null,gap:null,announced:null,late:null,unknown:null,lines:[],issues,action:"Einkauf klärt die Angaben mit dem Lieferanten.",draft:"Guten Tag,\n\nbitte bestätigen Sie die Auftragsnummer sowie Menge und Lieferdatum je Teillieferung für das betroffene Projekt.\n\nVielen Dank und freundliche Grüße\nEinkauf"};
  const onTime=lines.filter(l=>l.date<=plan.cutoff).reduce((s,l)=>s+l.qty,0);
  const gap=Math.max(0,plan.needed-onTime), late=total-onTime, unknown=Math.max(0,plan.needed-total);
  const quantity=gap===4?"vier":String(gap);
  const draft=gap?"Guten Tag,\n\n"+(gap===1?"können Sie das fehlende Modul":"können Sie die "+quantity+" fehlenden Module")+" zu Auftrag "+order.id+" ebenfalls bis "+(plan.cutoffLabel||"Montag")+" liefern?\n\nVielen Dank und freundliche Grüße\nEinkauf":null;
  return {status:gap?"short":"ready",onTime,gap,announced:total,late,unknown,lines,issues:[],action:gap?"Einkauf klärt die Teillieferung mit dem Lieferanten.":"Wareneingang am "+(plan.cutoffLabel||"Montag")+" prüfen und dokumentieren.",draft};
}
