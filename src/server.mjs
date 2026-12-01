import {mailLanguage} from "./samples.mjs";
import http from "node:http";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {mkdirSync,readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {decide,validateInput} from "./domain.mjs";
import {extract,loopbackURL} from "./model.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const ruleVersion="2026-11-30.1";
const jsonHeader={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
class RequestError extends Error{constructor(status,msg){super(msg);this.status=status;}}
async function readBody(req){
  if(!(req.headers["content-type"]||"").toLowerCase().startsWith("application/json"))throw new RequestError(415,"JSON erwartet.");
  let bytes=0,parts=[];
  for await(const part of req){bytes+=part.length;if(bytes>32000)throw new RequestError(413,"Anfrage zu groß.");parts.push(part);}
  let obj;try{obj=JSON.parse(Buffer.concat(parts).toString("utf8"));}catch{throw new RequestError(400,"Ungültiges JSON.");}
  if(!obj||typeof obj!=="object"||Array.isArray(obj))throw new RequestError(400,"JSON-Objekt erwartet.");
  return obj;
}
function checked(input,config){
  let text;try{text=validateInput(input.text);}catch(e){throw new RequestError(400,e.message);}
  if(!["rules","model"].includes(input.mode))throw new RequestError(400,"Unbekannter Auswertungsmodus.");
  if(input.mode==="model"&&!config.modelURL)throw new RequestError(400,"Kein lokales Modell konfiguriert.");
  return {text,mode:input.mode};
}
export function createApp(config={}){
  if(config.modelURL)loopbackURL(config.modelURL);
  if(config.workflowURL)loopbackURL(config.workflowURL);
  if(config.englishWorkflowURL)loopbackURL(config.englishWorkflowURL);
  const dbPath=config.dbPath||resolve(root,"data/checks.sqlite");
  if(dbPath!==":memory:")mkdirSync(dirname(dbPath),{recursive:true});
  const db=new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS checks (id TEXT PRIMARY KEY, created TEXT NOT NULL, payload TEXT NOT NULL, reviewed TEXT);");
  const lookup=db.prepare("SELECT payload, reviewed FROM checks WHERE id=?");
  const save=db.prepare("INSERT OR IGNORE INTO checks (id,created,payload) VALUES(?,?,?)");
  const mark=db.prepare("UPDATE checks SET reviewed=COALESCE(reviewed,?) WHERE id=?");
  const get=(id)=>{const row=lookup.get(id);return row?{...JSON.parse(row.payload),reviewed:row.reviewed}:null;};
  const key=({text,mode})=>createHash("sha256").update(JSON.stringify([ruleVersion,mode,mode==="model"?config.modelName||"local":"",text])).digest("hex");
  function finish(data){
    const input=checked(data,config), id=key(input), existed=get(id);
    if(existed)return existed;
    const result=decide(input.text,data.candidates,data.modelIssue||null);
    const created=new Date().toISOString();
    save.run(id,created,JSON.stringify({id,created,...input,result}));
    return get(id);
  }
  async function run(input){
    const clean=checked(input,config), previous=get(key(clean));if(previous)return previous;
    if(!config.workflowURL)return finish(await extract(clean,config));
    try{
      const response=await fetch(config.englishWorkflowURL&&mailLanguage(clean.text)==="en"?config.englishWorkflowURL:config.workflowURL,{method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",body:JSON.stringify(clean),signal:AbortSignal.timeout(85000)});
      if(!response.ok)throw Error();
      const reply=await response.json(), stored=get(key(clean));
      if(!stored||reply.id!==stored.id)throw Error();
      return stored;
    }catch{throw new RequestError(502,"n8n-Prüfung fehlgeschlagen. Webhook und lokale Dienste prüfen.");}
  }
  const server=http.createServer(async(req,res)=>{
    const send=(status,body)=>{res.writeHead(status,jsonHeader);res.end(JSON.stringify(body));};
    try{
      const host=req.headers.host||"";
      if(!/^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/i.test(host))throw new RequestError(403,"Lokaler Zugriff erforderlich.");
      if(req.headers.origin&&req.headers.origin!=="http://"+host)throw new RequestError(403,"Ursprung nicht zugelassen.");
      const path=new URL(req.url,"http://localhost").pathname;
      if(config.inbox&&path==="/"&&req.method==="GET"){res.writeHead(302,{Location:"http://127.0.0.1:8770/"+(new URL(req.url,"http://localhost").searchParams.get("lang")==="de"?"?lang=de":new URL(req.url,"http://localhost").searchParams.get("lang")==="en"?"?lang=en":"")});res.end();return;}
      const pages={"/analyse":"index.html","/":"index.html","/index.html":"index.html","/leitfaden.html":"leitfaden.html"};
      if(req.method==="GET"&&Object.hasOwn(pages,path)){
        const html=readFileSync(resolve(root,"dist",pages[path]),"utf8").replace('data-runtime="browser"','data-runtime="server"');
        res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(html);return;
      }
      if(req.method==="GET"&&path==="/api/config")return send(200,{model:Boolean(config.modelURL),route:config.workflowURL?"n8n":"direct"});
      if(req.method==="POST"){
        const body=await readBody(req);
        if(path==="/api/check")return send(200,await run(body));
        if(path==="/api/extract")return send(200,await extract(checked(body,config),config));
        if(path==="/api/decide")return send(200,finish(body));
        if(path==="/api/review"){
          const row=typeof body.id==="string"&&get(body.id);
          if(!row)throw new RequestError(404,"Prüfung nicht gefunden.");
          if(!row.result.draft)throw new RequestError(409,"Für diese Prüfung liegt kein Entwurf vor.");
          mark.run(new Date().toISOString(),body.id);return send(200,get(body.id));
        }
      }
      throw new RequestError(404,"Pfad nicht gefunden.");
    }catch(err){send(err.status||503,{error:(err.status||/Modell/.test(err.message))?err.message:"Lokaler Dienst konnte die Anfrage nicht verarbeiten."});}
  });
  server.once("close",()=>db.close());
  return server;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const port=Number(process.env.PORT||8765);
  const server=createApp({modelURL:process.env.MODEL_URL,modelName:process.env.MODEL_NAME,workflowURL:process.env.N8N_WEBHOOK_URL,dbPath:process.env.CHECK_DB});
  server.on("error",err=>{console.error("Start fehlgeschlagen:",err.message);process.exitCode=1;});
  server.listen(port,"127.0.0.1",()=>console.log("Montage-Check: http://127.0.0.1:"+port));
}
