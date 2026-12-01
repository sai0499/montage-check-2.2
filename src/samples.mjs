const deOpening="Guten Morgen, bei Auftrag CÖ-104 liefern wir wie besprochen 20 Module am Montag. ";
const enOpening="Good morning, for order CÖ-104 we will deliver 20 modules on Monday. ";
export const samples=[
  {id:"split",de:["Teillieferung",deOpening+"Die restlichen vier kommen voraussichtlich am Mittwoch."],en:["Partial delivery",enOpening+"The remaining four are expected on Wednesday."]},
  {id:"ready",de:["Rechtzeitig",deOpening+"Die restlichen vier kommen voraussichtlich am Montag."],en:["Revised delivery promise",enOpening+"The remaining four are expected on Monday."]},
  {id:"unclear",de:["Unklarer Termin",deOpening+"Die restlichen vier kommen voraussichtlich nächste Woche."],en:["Unclear delivery date",enOpening+"The remaining four are expected next week."]},
  {id:"unknown",de:["Fremder Auftrag","Guten Morgen, bei Auftrag CÖ-140 liefern wir 24 Module am Montag."],en:["Unknown purchase order","Good morning, for order CÖ-140 we will deliver 24 modules on Monday."]},
  {id:"marburg",de:["Baustelle Marburg","Guten Tag, bei Auftrag MB-208 liefern wir 12 Module am Mittwoch. Die restlichen vier kommen am 04.12.2026."],en:["Marburg installation","Hello, for order MB-208 we will deliver 12 modules on Wednesday. The remaining four will arrive on 2026-12-04."]}
];
export function sampleFor(text){return samples.find(s=>s.de[1]===text||s.en[1]===text);}
export function mailLanguage(text,header){
  const tag=String(header||"").toLowerCase().split(/[-_,; ]/)[0];
  if(tag==="en"||tag==="de")return tag;
  return /\b(?:order|modules|delivery|good morning|will arrive|hello)\b/i.test(text)?"en":"de";
}
