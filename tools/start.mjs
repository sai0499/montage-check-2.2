import {spawn} from "node:child_process";
import {existsSync,mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {join,dirname,resolve} from "node:path";
import {once} from "node:events";
import net from "node:net";
import {setTimeout as delay} from "node:timers/promises";
import {createApp} from "../src/server.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const data=process.env.MONTAGE_DATA||join(root,"data"), n8n=join(root,"node_modules","n8n","bin","n8n");
const folder=join(data,"n8n");
const env={...process.env,MONTAGE_DATA:data,N8N_PORT:"5678",N8N_LISTEN_ADDRESS:"127.0.0.1",N8N_USER_FOLDER:folder,N8N_DIAGNOSTICS_ENABLED:"false",N8N_VERSION_NOTIFICATIONS_ENABLED:"false",N8N_TEMPLATES_ENABLED:"false",N8N_PERSONALIZATION_ENABLED:"false"};
const preference=join(data,"setup-language.txt");
if(!env.MONTAGE_CONSOLE_LANG&&existsSync(preference))env.MONTAGE_CONSOLE_LANG=readFileSync(preference,"utf8").trim();
const say=(en,de)=>env.MONTAGE_CONSOLE_LANG==="de"?de:en;
const children=new Set();let server,stopping=false;
function stop(code){
  if(stopping)return;stopping=true;
  server?.close();for(const child of children)child.kill();process.exitCode=code;
}
process.once("SIGINT",()=>stop(0));process.once("SIGTERM",()=>stop(0));
function launch(exe,args,cwd=root){
  const child=spawn(exe,args,{cwd,env,stdio:"inherit"});children.add(child);
  child.once("close",()=>children.delete(child));return child;
}
async function run(exe,args,cwd){const child=launch(exe,args,cwd);const [code]=await once(child,"close");if(code!==0||stopping)throw Error(say("Process exited: ","Programm wurde beendet: ")+args[0]);}
function watch(exe,args,name){
  const child=launch(exe,args);
  child.on("error",err=>{console.error(err.message);stop(1)});
  child.on("exit",()=>{if(!stopping){console.error(name+say(" exited."," beendet."));stop(1)}});
}
async function free(port){
  const probe=net.createServer();probe.listen(port,"127.0.0.1");
  try{await once(probe,"listening")}catch{throw Error(say("Port "+port+" is already in use.","Port "+port+" ist bereits belegt."))}
  await new Promise(resolve=>probe.close(resolve));
}
async function ready(url,name,tries=120){
  for(let i=0;i<tries&&!stopping;i++){
    try{if((await fetch(url,{signal:AbortSignal.timeout(1500)})).ok)return}catch{}
    await delay(700);
  }throw Error(name+say(" could not start."," konnte nicht gestartet werden."));
}
async function install(cwd,entry){
  const manifest=readFileSync(join(cwd,"package-lock.json"));
  const sha=createHash("sha256").update(manifest).digest("hex");
  const marker=join(cwd,"node_modules",".solarbau-lock");
  if(existsSync(entry)&&existsSync(marker)&&readFileSync(marker,"utf8")===sha)return;
  console.log(say("Installing local dependencies in ","Lokale Abhängigkeiten werden installiert in ")+cwd+" ...");
  if(process.platform==="win32"){
    const cli=join(dirname(process.execPath),"node_modules","npm","bin","npm-cli.js");
    await run(process.execPath,[cli,"ci","--no-audit","--no-fund"],cwd);
  }else await run("npm",["ci","--no-audit","--no-fund"],cwd);
  if(!existsSync(entry))throw Error(say("Incomplete installation: ","Installation unvollständig: ")+entry);
  writeFileSync(marker,sha);
}
try{
  if(process.versions.node.split(".")[0]!=="24")throw Error(say("Node.js 24 is required.","Node.js 24 wird benötigt."));
  for(const port of [8765,8770,8771,8772,2525,5678,5679])await free(port);
  mkdirSync(folder,{recursive:true});
  await install(root,n8n);
  await install(join(root,"live"),join(root,"live","node_modules","mailparser"));
  for(const [file,id] of [["montage-check","MontageCheckDemo1"],["supplier-inbox","MontageInboundV21"],["montage-check-en","MontageCheckEN22"],["supplier-inbox-en","MontageInboxEN22"]]){
    const path=join(root,"workflow",file+".json");
    const sha=createHash("sha256").update(readFileSync(path)).digest("hex");
    const marker=join(folder,id+".installed");
    if(!existsSync(marker)||readFileSync(marker,"utf8")!==sha){
      await run(process.execPath,[n8n,"import:workflow","--input="+path]);
      await run(process.execPath,[n8n,"publish:workflow","--id="+id]);
      writeFileSync(marker,sha);
    }
  }
  if(!env.MODEL_URL&&env.GGUF_PATH){
    if(!existsSync(env.GGUF_PATH))throw Error(say("GGUF_PATH was not found.","GGUF_PATH nicht gefunden."));
    await free(8080);
    watch(env.LLAMA_SERVER_BIN||"llama-server",["-m",resolve(env.GGUF_PATH),"--alias","local","--host","127.0.0.1","--port","8080","-c","2048","-np","1"],"llama-server");
    await ready("http://127.0.0.1:8080/health","llama-server");
    env.MODEL_URL="http://127.0.0.1:8080/v1/chat/completions";env.MODEL_NAME="local";
  }
  watch(process.execPath,[join(root,"live","mock.mjs"),"pds"],"PDS");
  watch(process.execPath,[join(root,"live","mock.mjs"),"pipedrive"],"Pipedrive");
  server=createApp({inbox:true,englishWorkflowURL:"http://127.0.0.1:5678/webhook/montage-check-en",workflowURL:"http://127.0.0.1:5678/webhook/montage-check",modelURL:env.MODEL_URL,modelName:env.MODEL_NAME||"local",dbPath:join(data,"checks.sqlite")});
  server.listen(8765,"127.0.0.1");await once(server,"listening");
  watch(process.execPath,[n8n,"start"],"n8n");
  await ready("http://127.0.0.1:5678/healthz/readiness","n8n");
  watch(process.execPath,[join(root,"live","inbox.mjs")],say("Inbox","Postfach"));
  for(const port of [8770,8771,8772])await ready("http://127.0.0.1:"+port+"/health",say("Service ","Dienst ")+port);
  const dashboard="http://127.0.0.1:8765/"+(["en","de"].includes(env.MONTAGE_OPEN_LANG)?"?lang="+env.MONTAGE_OPEN_LANG:"");
  console.log(say("Montage-Check is ready: ","Montage-Check ist bereit: ")+dashboard+say("\nCtrl+C stops the local services.","\nStrg+C beendet die lokalen Dienste."));
  if(process.platform==="win32")spawn("rundll32.exe",["url.dll,FileProtocolHandler",dashboard],{detached:true,stdio:"ignore"}).unref();
}catch(err){console.error(err.message);stop(1);}
