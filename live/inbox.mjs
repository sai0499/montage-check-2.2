import {mailLanguage} from "../src/samples.mjs";
import {displayDecision} from "../src/copy.mjs";
import http from "node:http";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {readFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {SMTPServer} from "smtp-server";
import {simpleParser} from "mailparser";
import nodemailer from "nodemailer";
import {decide,validateInput} from "../src/domain.mjs";
import {extract,loopbackURL} from "../src/model.mjs";
const here=fileURLToPath(new URL(".",import.meta.url));
const data=process.env.MONTAGE_DATA||fileURLToPath(new URL("../data",import.meta.url));
mkdirSync(data,{recursive:true});
const db=new DatabaseSync(join(data,"inbox.sqlite"));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY, message_id TEXT UNIQUE, original BLOB NOT NULL,
    subject TEXT NOT NULL, sender TEXT NOT NULL, body TEXT NOT NULL, anchor TEXT NOT NULL,
    mode TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0,
    result TEXT, error TEXT, reviewed TEXT, seen TEXT NOT NULL, next_try INTEGER NOT NULL DEFAULT 0
  );
  UPDATE messages SET state='queued' WHERE state='running';`);
if(!db.prepare("PRAGMA table_info(messages)").all().some(column=>column.name==="language")){
  db.exec("ALTER TABLE messages ADD COLUMN language TEXT NOT NULL DEFAULT 'de'");
}
const modelURL=process.env.MODEL_URL;
if(modelURL)loopbackURL(modelURL);
const address="einkauf@solarbau24.example";
const fixtures=["split","ready","unclear","unknown","marburg"];
const hook="http://127.0.0.1:5678/webhook/solarbau24-inbox";
const sha=raw=>createHash("sha256").update(raw).digest("hex");
function failure(message,status=400){return Object.assign(new Error(message),{status});}
async function ingest(raw){
  const id=sha(raw);
  if(db.prepare("SELECT id FROM messages WHERE id=?").get(id))return id;
  const mail=await simpleParser(raw,{skipHtmlToText:true,skipTextToHtml:true});
  if(mail.attachments.length)throw failure("Demo erwartet eine Textmail ohne Anlage.");
  const text=validateInput(mail.text);
  const mid=mail.messageId||id;
  if(db.prepare("SELECT id FROM messages WHERE message_id=?").get(mid))throw failure("Message-ID bereits mit anderem Inhalt empfangen.");
  const mode=mail.headers.get("x-demo-mode")==="model"?"model":"rules";
  if(mode==="model"&&!modelURL)throw failure("Lokales Modell ist nicht gestartet.");
  const date=mail.date||new Date();
  const anchor=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
  db.prepare("INSERT INTO messages(id,message_id,original,subject,sender,body,anchor,mode,seen,language) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(id,mid,raw,mail.subject||"(Ohne Betreff)",mail.from?.text||"",text,anchor,mode,new Date().toISOString(),mailLanguage(text,mail.headers.get("content-language")));
  return id;
}
const MAX=128*1024;
const smtp=new SMTPServer({
  name:"smtp.solarbau24.example",size:MAX,disabledCommands:["AUTH","STARTTLS"],authOptional:true,
  onRcptTo(recipient,session,done){done(recipient.address.toLowerCase()===address?null:Object.assign(Error("Unknown demo recipient"),{responseCode:550}));},
  onData(stream,session,done){
    const chunks=[];let size=0;
    stream.on("data",chunk=>{size+=chunk.length;if(size<=MAX)chunks.push(chunk);});
    stream.once("error",done);
    stream.once("end",()=>{
      if(size>MAX)return done(Object.assign(Error("Message too large"),{responseCode:552}));
      ingest(Buffer.concat(chunks)).then(id=>done(null,"Stored "+id),err=>done(Object.assign(err,{responseCode:err.status===400?554:451})));
    });
  }
});
const transport=nodemailer.createTransport({host:"127.0.0.1",port:2525,secure:false,ignoreTLS:true});
const fields="id,message_id,subject,sender,body,anchor,mode,state,attempts,result,error,reviewed,seen,language";
function record(row){return row?{...row,result:row.result?JSON.parse(row.result):null}:null;}
function find(id){return record(db.prepare("SELECT "+fields+" FROM messages WHERE id=?").get(id));}
async function work(){
  const item=db.prepare("SELECT id,body AS text,anchor,mode,attempts,language FROM messages WHERE state='queued' AND next_try<=? ORDER BY rowid LIMIT 1").get(Date.now());
  if(!item)return;
  db.prepare("UPDATE messages SET state='running',attempts=attempts+1 WHERE id=?").run(item.id);
  try{
    const reply=await fetch(hook+(item.language==="en"?"-en":""),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(item),signal:AbortSignal.timeout(105000),redirect:"error"});
    if(!reply.ok)throw Error("n8n HTTP "+reply.status);
    const out=await reply.json();
    if(out.id!==item.id||!["short","ready","review"].includes(out.decision?.status))throw Error("Unerwartete Antwort aus n8n.");
    db.prepare("UPDATE messages SET result=?,state='done',error=NULL WHERE id=?").run(JSON.stringify(out),item.id);
  }catch(err){
    const attempts=item.attempts+1;
    db.prepare("UPDATE messages SET state=?,next_try=?,error=? WHERE id=?")
      .run(attempts<3?"queued":"error",Date.now()+attempts*3000,err.message,item.id);
  }
}
let working=false;
const timer=setInterval(async()=>{if(working)return;working=true;try{await work();}catch(e){console.error(e.message);}finally{working=false;}},400);
async function body(req){
  if(!(req.headers["content-type"]||"").startsWith("application/json"))throw failure("JSON erwartet.",415);
  const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>MAX)throw failure("Zu groß.",413);chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString());}catch{throw failure("Ungültiges JSON.");}
}
const server=http.createServer(async(req,res)=>{
  function send(status,value,type="application/json; charset=utf-8"){
    res.writeHead(status,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
    res.end(type.startsWith("application/json")?JSON.stringify(value):value);
  }
  try{
    const host=req.headers.host||"";
    if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)||(req.headers.origin&&req.headers.origin!=="http://"+host))throw failure("Lokaler Zugriff erforderlich.",403);
    const path=new URL(req.url,"http://localhost").pathname;
    if(req.method==="GET"){
      if(path==="/")return send(200,readFileSync(join(here,"../dist/inbox.html")),"text/html; charset=utf-8");
      if(path==="/health")return send(200,{ok:true,model:Boolean(modelURL)});
      if(path==="/api/inbox")return send(200,db.prepare("SELECT "+fields+" FROM messages ORDER BY rowid DESC LIMIT 100").all().map(record));
      if(/^\/original\/[a-f0-9]{64}$/.test(path)){
        const row=db.prepare("SELECT original FROM messages WHERE id=?").get(path.slice(10));if(!row)throw failure("Unbekannte Nachricht.",404);
        res.setHeader("Content-Disposition",'attachment; filename="supplier-email.eml"');
        return send(200,Buffer.from(row.original),"message/rfc822");
      }
    }
    if(req.method==="POST"){
      const b=await body(req);
      if(!b||typeof b!=="object"||Array.isArray(b))throw failure("JSON-Objekt erwartet.");
      if(path==="/api/simulate"){
        if((b.language!==undefined&&!["en","de"].includes(b.language))||!fixtures.includes(b.fixture)||!["rules","model"].includes(b.mode))throw failure("Unbekanntes Beispiel oder Modus.");
        if(b.mode==="model"&&!modelURL)throw failure("Kein Modell verfügbar.");
        let raw=readFileSync(join(here,"fixtures",b.language==="en"?"en":".",b.fixture+".eml"));
        if(b.mode==="model")raw=Buffer.from("X-Demo-Mode: model\r\n"+raw.toString().replace("Message-ID: <","Message-ID: <model-"));
        const info=await transport.sendMail({envelope:{from:"lieferant@pv.example",to:address},raw});
        const id=info.response.match(/Stored ([0-9a-f]{64})/i)?.[1];
        if(!id)throw Error("SMTP-Empfang nicht bestätigt.");
        return send(200,{id});
      }
      if(path==="/api/extract"){
        if(!find(b.id))throw failure("Unbekannte Nachricht.",404);
        const row=find(b.id);
        return send(200,{id:b.id,anchor:row.anchor,...await extract({text:row.body,mode:row.mode},{anchor:row.anchor,modelURL,modelName:process.env.MODEL_NAME||"local"})});
      }
      if(path==="/api/decide"){
        const {extraction:e,erp,crm,execution}=b;
        const row=find(e.id);
        if(!row||row.body!==e.text||row.mode!==e.mode||crm?.source!=="Pipedrive mock"||erp?.source!=="PDS mock")throw failure("Quellen fehlen oder passen nicht.");
        const decision=decide(row.body,e.candidates,e.modelIssue,{purchase:erp.record,project:crm.record,anchor:row.anchor});
        const words=r=>({action:r.action,draft:r.draft,issues:r.issues});
        const en=displayDecision(decision,crm.record,erp.record,"en");
        const wording={de:words(decision),en:words(en)};
        return send(200,{id:row.id,execution:String(execution),workflow:row.language==="en"?"MontageInboxEN22":"MontageInboundV21",decision:{...decision,...wording[row.language]},wording,erp,crm});
      }
      if(path==="/api/retry"||path==="/api/review"){
        const row=typeof b.id==="string"&&find(b.id);if(!row)throw failure("Unbekannte Nachricht.",404);
        if(path==="/api/retry"){
          if(row.state!=="error")throw failure("Nur fehlgeschlagene Läufe können neu starten.",409);
          db.prepare("UPDATE messages SET state='queued',attempts=0,next_try=0,error=NULL WHERE id=?").run(b.id);
        }else{
          if(!row.result?.decision.draft)throw failure("Kein Entwurf verfügbar.",409);
          db.prepare("UPDATE messages SET reviewed=COALESCE(reviewed,?) WHERE id=?").run(new Date().toISOString(),b.id);
        }
        return send(200,find(b.id));
      }
    }
    throw failure("Nicht gefunden.",404);
  }catch(err){send(err.status||503,{error:err.message});}
});
server.listen(8770,"127.0.0.1");smtp.listen(2525,"127.0.0.1");
process.once("SIGTERM",()=>{clearInterval(timer);transport.close();server.close();smtp.close();});
