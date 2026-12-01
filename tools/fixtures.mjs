import {writeFileSync,mkdirSync} from "node:fs";
import {samples} from "../src/samples.mjs";
const dir=new URL("../live/fixtures/en/",import.meta.url);mkdirSync(dir,{recursive:true});
for(const s of samples){
  const [subject,body]=s.en;
  const lines=["From: Dispatch <lieferant@pv.example>","To: Procurement <einkauf@solarbau24.example>","Date: Fri, 27 Nov 2026 10:00:00 +0100","Subject: "+subject,"Message-ID: <en-"+s.id+"@pv.example>","Content-Language: en","MIME-Version: 1.0",'Content-Type: text/plain; charset="utf-8"',"Content-Transfer-Encoding: 8bit","",body,""];
  writeFileSync(new URL(s.id+".eml",dir),lines.join("\r\n"));
}
