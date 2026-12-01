import http from "node:http";
import {orders,projects} from "./records.mjs";
const kind=process.argv[2];
if(!["pds","pipedrive"].includes(kind))throw Error("Choose pds or pipedrive");
const pds=kind==="pds";
const server=http.createServer((req,res)=>{
  let record=null,status=200;
  try {
    const parts=new URL(req.url,"http://localhost").pathname.split("/");
    if(req.method!=="GET")status=405;
    else if(req.url==="/health")record={ok:true};
    else if(parts.length===3&&parts[1]===(pds?"orders":"projects")){
      record=(pds?orders:projects).find(r=>r.id===decodeURIComponent(parts[2]))||null;
    }else status=404;
  }catch{status=400;}
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
  res.end(JSON.stringify({source:pds?"PDS mock":"Pipedrive mock",record}));
});
server.listen(pds?8772:8771,"127.0.0.1");
