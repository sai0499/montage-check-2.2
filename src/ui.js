const el=id=>document.getElementById(id);
const isServer=document.documentElement.dataset.runtime==="server";
const localChecks=new Map();
let current=null, config={route:"browser",model:false}, editing=false, loading=false, showEvidence=false, selectedText=scenarios[0].text;
const fmt=date=>new Intl.DateTimeFormat(lang==="de"?"de-DE":"en-GB",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(date+"T12:00:00Z"));
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const set=(key,text)=>{el(key).textContent=text;};
let lastAlert="";
function alertUser(message){lastAlert=message;set("alert",messageIn(message,lang));el("alert").hidden=!message;}
async function api(path,body){
  const res=await fetch(path,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(92000)});
  const data=await res.json();if(!res.ok)throw Error(data.error||T("Service unavailable.","Dienst nicht verfügbar."));return data;
}
function browserCheck(text){
  if(localChecks.has(text))return localChecks.get(text);
  const rec={id:"S-"+(localChecks.size+1),text,mode:"rules",result:decide(text,localCandidates(text)),created:new Date().toISOString(),reviewed:null};
  localChecks.set(text,rec);return rec;
}
function routeText(){
  const route=config.route==="browser"?T("Browser demo","Browserdemo"):config.route==="n8n"?T("Via n8n","Über n8n"):T("Local service","Lokaler Dienst");
  return route+" · "+(el("engine").value==="model"?T("Local model","Lokales Modell"):T("Rule-based extraction","Regelbasierte Extraktion"));
}
function sync(){
  el("busy").hidden=!loading;el("busy").setAttribute("aria-busy",String(loading));
  for(const id of ["scenario","engine","edit","run","cancel","message"])el(id).disabled=loading;
  el("analysis").hidden=editing||loading||!current;el("next").hidden=editing||loading||!current;
  el("trace").hidden=editing||loading||!current;el("editor").hidden=!editing;
  el("mail").hidden=editing;el("edit").hidden=editing;el("sourceFoot").hidden=editing||!current;
  set("routeLabel",routeText());
}
function paintMail(){
  const mail=el("mail");mail.replaceChildren();
  const sample=sampleFor(selectedText), shown=sample?sample[lang][1]:selectedText;
  const matches=showEvidence&&current?current.result.lines.filter(l=>l.date>project.cutoff):[];
  let pos=0;for(const line of matches){
    const ix=evidenceSpans(selectedText).indexOf(line.evidence);
    const quote=shown===selectedText||ix<0?line.evidence:evidenceSpans(shown)[ix];
    const start=shown.indexOf(quote,pos);if(start<0)continue;
    mail.append(document.createTextNode(shown.slice(pos,start)),node("mark",quote));pos=start+quote.length;
  }
  mail.append(document.createTextNode(shown.slice(pos)));
  if(shown!==selectedText)mail.append(node("small",T(" · English translation; original evidence is in the audit trail."," · Deutsche Übersetzung; Originalbelege im Prüfprotokoll.")));
}
function paintPlan(r){
  const plan=el("timeline");plan.replaceChildren();
  if(r.status==="review"){plan.append(node("p",T("The delivery lots need clarification before they can be assessed.","Lieferpositionen erst nach Klärung bewertbar."),"emptyplan"));set("planFoot",T("Material cutoff: Monday 30 November 2026.","Materialfrist: Montag, 30. November 2026."));return;}
  const dates=new Map();
  for(const l of r.lines){const group=dates.get(l.date)||{qty:0,tentative:0};group.qty+=l.qty;if(l.qualified)group.tentative+=l.qty;dates.set(l.date,group);}
  for(const [d,group] of [...dates].sort(([a],[b])=>a.localeCompare(b))){
    const late=d>project.cutoff, row=node("div",undefined,"timelineRow"), label=node("div");
    const certainty=group.tentative===0?T("promised","angekündigt"):group.tentative===group.qty?T("tentative","voraussichtlich"):group.tentative+T(" tentative"," davon voraussichtlich");
    label.append(node("b",fmt(d)),node("small",(late?T("After cutoff","Nach Materialfrist"):T("By cutoff","Bis Materialfrist"))+" · "+certainty));
    row.append(node("span",undefined,late?"dot late":"dot"),label,node("em",String(group.qty)));plan.append(row);
  }
  set("planFoot",T("Cutoff: Mon 30 Nov · Goods receipt: 0 of 24 booked.","Materialfrist: Mo., 30. Nov. · Wareneingang: 0 von 24 gebucht.")+(r.unknown?T(" Without a delivery promise: "," Ohne Lieferzusage: ")+r.unknown+".":""));
}
function paintTrace(r){
  const wrap=el("traceBody");wrap.replaceChildren();const dl=node("dl");
  const fields=[[T("Pipedrive · Demo data","Pipedrive · Demodaten"),project.id+" · "+siteName(project,lang)+T(" · Installation Tue 1 Dec 2026, 07:30 · Required: "," · Montage Di., 01.12.2026, 07:30 Uhr · Bedarf: ")+project.needed],
    [T("PDS · Demo data","PDS · Demodaten"),purchase.id+" · "+purchase.sku+T(" · ordered: "," · bestellt: ")+purchase.ordered+T(" · booked as received: "," · als eingegangen gebucht: ")+purchase.received],
    [T("Date reference","Zeitbezug"),T("Email dated Fri 27 Nov 2026. Weekdays are resolved from that date. The cutoff includes Mon 30 Nov.","Mail vom Fr., 27.11.2026. Wochentage zählen ab diesem Eingang. Materialfrist einschließlich Mo., 30.11.2026.")],
    [T("Calculation","Berechnung"),r.status==="review"?T("Pending clarification of all delivery lots.","Zurückgestellt, bis alle Positionen eindeutig belegbar sind."):T("Shortfall = max(0, required − promised on time) = max(0, 24 − ","Fehlmenge = max(0, Bedarf − rechtzeitig angekündigte Module) = max(0, 24 − ")+r.onTime+") = "+r.gap+"."],
    [T("Execution","Ausführung"),routeText()+T(" · Check "," · Prüfung ")+current.id.slice(0,12)+(isServer?T(" · stored locally in SQLite"," · lokal in SQLite gespeichert"):T(" · in this session"," · in dieser Sitzung"))]];
  for(const [k,v] of fields)dl.append(node("dt",k),node("dd",v));wrap.append(dl);
  if(r.lines.length){const ol=node("ol");for(const line of r.lines)ol.append(node("li",line.qty+T(" units · "," Stück · ")+fmt(line.date)+" · „"+line.evidence+"“"));wrap.append(ol);}
}
function paint(){
  const r=displayDecision(current.result,project,purchase,lang), review=r.status==="review", ready=r.status==="ready";
  set("headline",review?T("Clarification required","Rückfrage erforderlich"):ready?T("All 24 promised on time","Alle 24 rechtzeitig angekündigt"):r.gap+" "+(r.gap===1?T("module missing","Modul fehlt"):T("modules missing","Module fehlen")));
  set("subline",review?T("The delivery promise cannot be verified.","Die Lieferzusage lässt sich nicht sicher zuordnen."):ready?T("Receipt is pending. The promise covers the installation requirement.","Wareneingang ausstehend. Die Zusage deckt den Montagebedarf."):T("By Monday, ","Bis Montag sind ")+r.onTime+T(" of the 24 required modules are promised."," der benötigten 24 Module angekündigt."));
  set("ontime",r.onTime??"—");set("gap",r.gap??"—");
  el("gap").disabled=review||ready;el("gap").setAttribute("aria-label",r.gap?String(r.gap)+T(" missing – show evidence"," fehlend – Herkunft anzeigen"):T("Shortfall","Fehlmenge"));
  set("action",r.action);el("issues").replaceChildren(...r.issues.map(i=>node("li",i)));el("issues").hidden=!r.issues.length;
  el("reply").hidden=!r.draft;set("draft",r.draft||"");el("approve").disabled=Boolean(current.reviewed);
  set("approve",current.reviewed?T("Reviewed","Geprüft"):T("Mark as reviewed","Als geprüft markieren"));set("reviewStatus",current.reviewed?T("Draft reviewed · kept locally.","Entwurf geprüft · kein Versand."):T("Draft awaiting review · kept locally.","Entwurf zur menschlichen Prüfung · kein Versand."));
  set("sourceFoot",showEvidence?(r.late?T("Highlight: lot promised after the cutoff.","Markierung: nach der Materialfrist angekündigte Position."):T("For ","Für ")+r.unknown+T(" modules, no delivery promise was given."," Module enthält die Nachricht keine Zusage.")):T("Source for delivery quantities and dates.","Quelle der Liefermengen und Termine."));
  paintMail();paintPlan(r);paintTrace(r);sync();
}
async function run(text){
  try{text=validateInput(text);}catch(e){alertUser(e.message);return;}
  loading=true;editing=false;showEvidence=false;selectedText=text;current=null;
  el("draftDetails").open=false;el("trace").open=false;el("source").classList.remove("flash");alertUser("");paintMail();sync();
  try{current=isServer?await api("/api/check",{text,mode:el("engine").value}):browserCheck(text);}
  catch(e){alertUser(e.message);editing=true;el("message").value=text;}
  finally{loading=false;if(current)paint();else sync();}
}
function choose(text){const s=sampleFor(text);el("scenario").value=s?.id||"custom";}
function refreshLanguage(){
  if(lastAlert)alertUser(lastAlert);
  el("gap").setAttribute("aria-label",T("Show shortfall and evidence","Fehlmenge und Textbeleg anzeigen"));
  el("scenario").replaceChildren(...samples.slice(0,4).map(s=>new Option(s[lang][0],s.id)),new Option(T("Custom email","Eigene Nachricht"),"custom"));
  choose(selectedText);if(editing)el("scenario").value="custom";
  if(current)paint();else sync();
}
el("scenario").addEventListener("change",()=>{const s=samples.find(x=>x.id===el("scenario").value);if(s){run(s[lang][1]);}else edit();});
el("engine").addEventListener("change",()=>{choose(selectedText);run(selectedText);});
function edit(){editing=true;el("message").value=selectedText;alertUser("");sync();el("message").focus();}
el("edit").onclick=edit;
el("cancel").onclick=()=>{editing=false;choose(selectedText);alertUser("");if(!current)run(selectedText);else sync();};
el("run").onclick=()=>{const t=el("message").value.trim();choose(t);run(t);};
el("gap").onclick=()=>{showEvidence=true;paint();el("source").classList.add("flash");el("source").scrollIntoView({block:"nearest"});};
el("approve").onclick=async()=>{
  const rec=current;el("approve").disabled=true;
  try{const updated=isServer?await api("/api/review",{id:rec.id}):Object.assign(rec,{reviewed:new Date().toISOString()});if(current?.id===rec.id){current=updated;paint();}}
  catch(e){if(current?.id===rec.id){alertUser(e.message);el("approve").disabled=false;}}
};
el("copy").onclick=async()=>{try{await navigator.clipboard.writeText(displayDecision(current.result,project,purchase,lang).draft);set("reviewStatus",T("Draft copied to clipboard.","Entwurf in die Zwischenablage kopiert."));}catch{const range=document.createRange();range.selectNodeContents(el("draft"));const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);set("reviewStatus",T("Text selected. Press Ctrl+C or ⌘C to copy.","Text markiert. Mit Strg+C oder ⌘C kopieren."));}};
async function init(){
  try{if(isServer){config=await api("/api/config");el("engineControl").hidden=!config.model;}
    await run(samples[0][lang][1]);
  }catch(e){current=null;sync();alertUser(T("Could not load configuration: ","Konfiguration konnte nicht geladen werden: ")+e.message);}
}
attachLanguages(refreshLanguage);
init();
