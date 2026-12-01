const translations=new Map(Object.entries({
  "Es wird genau eine eindeutige Auftragsnummer benötigt.":"Exactly one purchase order reference is required.",
  "Menge, Liefertermin oder Aussage nicht eindeutig belegt.":"The email does not clearly establish the quantity or delivery date for every lot.",
  "Ungültige Menge oder unplausibles Lieferdatum.":"A quantity or delivery date is invalid.",
  "Es fehlt eine belegte Lieferposition.":"No delivery lot can be verified against the email.",
  "Der Auftrag ist dem Demo-Projekt nicht zugeordnet.":"The purchase order could not be matched to a demo project.",
  "Projekt, Bestellung oder Artikel passen nicht zusammen.":"The project, purchase order and item do not match.",
  "Die Extraktion lässt sich nicht vollständig mit der Nachricht abgleichen.":"The extracted lots do not fully match the email.",
  "Mindestens ein extrahierter Wert hat keinen passenden Textbeleg.":"At least one extracted value has no matching source sentence.",
  "Eine identische Lieferposition ist mehrfach enthalten.":"The same delivery lot appears more than once.",
  "Die angekündigte Gesamtmenge übersteigt die Bestellung.":"The total promised quantity exceeds the order.",
  "Die Modellantwort ist unlesbar oder verweist auf einen unbelegten Satz oder Termin.":"The model response is unreadable or cites an unsupported sentence or date.",
  "Bitte eine Nachricht mit 1 bis 4.000 Zeichen eingeben.":"Enter an email containing 1 to 4,000 characters.",
  "Unbekannter Auswertungsmodus.":"Unknown extraction mode.",
  "Kein lokales Modell konfiguriert.":"No local model is configured.",
  "Lokales Modell nicht erreichbar oder Anfrage fehlgeschlagen. Dienst prüfen und erneut versuchen.":"The local model did not respond. Check the service and try again.",
  "Lokales Modell ist nicht gestartet.":"The local model has not started.",
  "Kein Modell verfügbar.":"No model is available.",
  "Das Modell ist nicht verfügbar.":"The model is unavailable.",
  "Unbekannte Nachricht.":"Unknown email.",
  "Unerwartete Antwort aus n8n.":"Unexpected response from n8n.",
  "JSON erwartet.":"JSON expected.","Ungültiges JSON.":"Invalid JSON.","JSON-Objekt erwartet.":"Expected a JSON object.","Zu groß.":"Request too large.",
  "Unbekanntes Beispiel oder Modus.":"Unknown example, language or extraction mode.","SMTP-Empfang nicht bestätigt.":"SMTP delivery was not confirmed.",
  "Quellen fehlen oder passen nicht.":"Missing or inconsistent source records.","Kein Entwurf verfügbar.":"No draft available.",
  "Nur fehlgeschlagene Läufe können neu starten.":"Only failed runs can be retried.","Nicht gefunden.":"Not found.",
  "Lokaler Zugriff erforderlich.":"Local access is required.","Ursprung nicht zugelassen.":"This origin is not allowed.",
  "Anfrage zu groß.":"Request too large.","Prüfung nicht gefunden.":"Check not found.","Pfad nicht gefunden.":"Path not found.",
  "Für diese Prüfung liegt kein Entwurf vor.":"There is no draft for this check.",
  "Lokaler Dienst konnte die Anfrage nicht verarbeiten.":"The local service could not process this request.",
  "n8n-Prüfung fehlgeschlagen. Webhook und lokale Dienste prüfen.":"The n8n check failed. Check the webhook and local services.",
  "Demo erwartet eine Textmail ohne Anlage.":"Send a plain-text email without attachments.",
  "Message-ID bereits mit anderem Inhalt empfangen.":"This Message-ID was already used for different content.",
  "Failed to fetch":"Could not reach the local service.","fetch failed":"Could not reach the local service."
}));
export function messageIn(text,language){
  if(language==="en")return translations.get(text)||text;
  if(["fetch failed","Failed to fetch"].includes(text))return "Der lokale Dienst ist nicht erreichbar.";
  return text;
}
export function displayDecision(result,plan,order,language){
  if(language!=="en")return result;
  const cutoff=plan?.cutoff?new Intl.DateTimeFormat("en-GB",{weekday:"long",timeZone:"UTC"}).format(new Date(plan.cutoff+"T12:00:00Z")):"the deadline";
  let draft=null,action;
  if(result.status==="review"){
    action="Procurement should clarify the delivery details with the supplier.";
    draft="Hello,\n\nCould you confirm the purchase order number, quantity and delivery date for each lot?\n\nKind regards,\nProcurement";
  }else if(result.status==="short"){
    action="Ask the supplier whether the missing modules can arrive by the cutoff.";
    const missing=result.gap===1?"the missing module":"the "+result.gap+" missing modules";
    draft="Hello,\n\nCan you also deliver "+missing+" for order "+order.id+" by "+cutoff+"?\n\nKind regards,\nProcurement";
  }else action="Check and record the goods receipt on "+cutoff+".";
  return {...result,action,draft,issues:result.issues.map(issue=>messageIn(issue,language))};
}
export function siteName(plan,language){
  return language==="en"?plan.name.replace(/^Dachanlage (.+)$/,"$1 rooftop installation"):plan.name;
}
