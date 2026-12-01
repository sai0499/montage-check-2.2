const $=id=>document.getElementById(id);
const states={queued:["Queued","In Warteschlange"],running:["Processing","In Bearbeitung"],done:["Checked","Geprüft"],error:["Failed","Fehler"]};
const statuses={ready:["All modules promised on time","Material rechtzeitig angekündigt"],short:["Shortfall before installation","Fehlmenge vor Montage"],review:["Clarification required","Rückfrage erforderlich"]};
let selected=null,previous="",rows=[],polling=false,notice=null;
const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
function link(text,url){const a=make("a",text);a.href=url;return a}
function showNote(){const n=$("note");n.textContent=notice==="received"?T("SMTP receipt confirmed. Repeated copies appear once.","SMTP-Empfang bestätigt. Identische Nachrichten erscheinen einmal."):messageIn(notice||"",lang)}
async function request(path,data){
  const res=await fetch(path,data?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{});
  const result=await res.json();if(!res.ok)throw Error(result.error||String(res.status));return result;
}
function render(){
  const list=$("list");list.replaceChildren();
  if(!rows.length)list.append(make("small",T("No emails yet.","Noch keine Nachrichten.")));
  for(const row of rows){
    const sample=sampleFor(row.body);
    const btn=make("button",sample?sample[lang][0]:row.subject,"letter");btn.type="button";
    btn.append(make("small",T(...states[row.state])+" · "+row.anchor));btn.setAttribute("aria-pressed",String(row.id===selected));
    btn.onclick=()=>{selected=row.id;render()};list.append(btn);
  }
  const row=rows.find(x=>x.id===selected);if(!row)return;
  const detail=$("detail"),open=[...detail.querySelectorAll("details[open]")].map(e=>e.dataset.key);
  function disclosure(key,title){const el=make("details");el.dataset.key=key;el.open=open.includes(key);el.append(make("summary",title));detail.append(el);return el}
  const sample=sampleFor(row.body),other=sample&&row.body!==sample[lang][1];
  detail.replaceChildren(make("h2",sample?sample[lang][0]:row.subject),make("small",row.sender+" · "+row.anchor+" · "+(row.mode==="model"?T("Local model","Lokales Modell"):T("Rule-based","Regelbasiert"))));
  if(other){detail.append(make("h3",T("English translation","Deutsche Übersetzung")),make("p",sample[lang][1],"msg"));
    const original=disclosure("original",T("Original supplier email","Originalnachricht"));original.append(make("p",row.subject),make("p",row.body,"msg"));
  }else detail.append(make("h3",T("Original supplier email","Originalnachricht")),make("p",row.body,"msg"));
  detail.append(link(T("Download original .eml","Original als .eml"),"/original/"+row.id));
  if(!row.result){
    detail.append(make("p",T(...states[row.state])+(row.error?" · "+messageIn(row.error,lang):""),"result"));
    if(row.state==="error"){const retry=make("button",T("Retry check","Prüfung wiederholen"));retry.onclick=()=>action("/api/retry",row.id);detail.append(retry)}return;
  }
  const r=row.result,d=r.wording?{...r.decision,...r.wording[lang]}:displayDecision(r.decision,r.crm.record,r.erp.record,lang);
  const box=make("section",null,"result "+d.status);box.append(make("div",T(...statuses[d.status]),"big"));
  if(d.gap!=null){const plan=r.crm.record;
    box.append(make("p",siteName(plan,lang)+" · "+T(d.onTime+" of "+plan.needed+" modules by "+plan.cutoff+" · Shortfall "+d.gap,d.onTime+" von "+plan.needed+" Modulen bis "+plan.cutoff+" · Fehlmenge "+d.gap)));}
  for(const issue of d.issues)box.append(make("p",issue));box.append(make("p",d.action));detail.append(box);
  if(d.lines.length){const ev=disclosure("evidence",T("Delivery lots and source evidence","Lieferpositionen und Textbelege"));
    for(const line of d.lines){
      ev.append(make("p",line.qty+T(" units · "," Stück · ")+line.date+" — „"+line.evidence+"“"));
      if(other){const ix=evidenceSpans(row.body).indexOf(line.evidence);if(ix>=0)ev.append(make("small",T("Translation: ","Übersetzung: ")+evidenceSpans(sample[lang][1])[ix]));}
    }}
  if(d.draft){const dr=disclosure("reply",T("Draft reply","Antwortentwurf"));dr.append(make("pre",d.draft));
    const review=make("button",row.reviewed?T("Draft reviewed","Entwurf geprüft"):T("Mark as reviewed","Als geprüft markieren"));
    review.disabled=Boolean(row.reviewed);review.onclick=()=>action("/api/review",row.id);dr.append(review,make("small",T("The draft stays in the local inbox.","Der Entwurf bleibt im lokalen Postfach.")))}
  const src=disclosure("trace",T("Data sources and n8n execution","Datenquellen und n8n-Ausführung"));
  src.append(make("h3",T("Workflow steps","Workflow-Schritte")));
  const steps=make("ol");for(const name of workflowLabels[lang])steps.append(make("li",name));src.append(steps);
  const labels={id:["Record ID","Datensatz-ID"],order:["Purchase order","Bestellung"],projectId:["Project ID","Projekt-ID"],name:["Project","Projekt"],sku:["SKU","Artikelnummer"],needed:["Required","Benötigt"],ordered:["Ordered","Bestellt"],received:["Booked receipts","Gebuchter Wareneingang"],cutoff:["Material cutoff","Materialfrist"],install:["Installation","Montage"]};
  for(const rec of [r.erp,r.crm]){
    src.append(make("h3",lang==="en"?rec.source:rec.source.replace(" mock","-Test-API")));
    if(!rec.record){src.append(make("p",T("No matching record.","Kein passender Datensatz.")));continue;}
    const info=Object.entries(rec.record).filter(([k])=>k in labels).map(([k,v])=>T(...labels[k])+": "+(k==="name"?siteName(rec.record,lang):v)).join("\n");
    src.append(make("pre",info));
  }
  src.append(link(T("Open n8n execution ","n8n-Ausführung ")+r.execution+T(""," öffnen"),"http://127.0.0.1:5678/workflow/"+(r.workflow||"MontageInboundV21")+"/executions/"+encodeURIComponent(r.execution)));
}
async function refresh(){if(polling)return;polling=true;try{const next=await request("/api/inbox");if(!selected&&next.length)selected=next[0].id;const version=JSON.stringify([next,selected]);if(version!==previous){rows=next;previous=version;render()}}catch(e){notice=e.message;showNote()}finally{polling=false}}
async function action(path,id){try{await request(path,{id});await refresh()}catch(e){notice=e.message;showNote()}}
$("sendform").onsubmit=async e=>{e.preventDefault();$("send").disabled=true;
  try{const r=await request("/api/simulate",{fixture:$("fixture").value,mode:$("mode").value,language:lang});selected=r.id;notice="received";showNote();await refresh()}
  catch(e){notice=e.message;showNote()}finally{$("send").disabled=false}};
attachLanguages(()=>{document.querySelector("header a").href="http://127.0.0.1:5678/workflow/"+(lang==="en"?"MontageInboxEN22":"MontageInboundV21");showNote();render()});
request("/health").then(x=>{$("mode").options[1].disabled=!x.model}).catch(e=>{notice=e.message;showNote()});
refresh();setInterval(refresh,1100);
