import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const root=new URL("../",import.meta.url);
const read=file=>readFileSync(new URL(file,root),"utf8");
const plain=file=>read(file).replace(/^export /gm,"").replace(/^import .*?;\s*$/gm,"");
const base=["src/samples.mjs","src/domain.mjs","src/copy.mjs","src/language.js"].map(plain).join("\n");
const workflowLabels=Object.fromEntries([["de","supplier-inbox"],["en","supplier-inbox-en"]].map(([language,file])=>[language,JSON.parse(read("workflow/"+file+".json")).nodes.map(node=>node.name)]));
const selector='<label class="locale-picker"><span lang="en">Language</span> / <span lang="de">Sprache</span> <select id="language"><option value="en" lang="en">English</option><option value="de" lang="de">Deutsch</option></select></label>';
mkdirSync(new URL("dist/",root),{recursive:true});
for(const [template,output,script] of [["src/page.html","index.html","src/ui.js"],["live/inbox.html","inbox.html","live/ui.js"],["src/guide.html","leitfaden.html","src/guide.js"]]){
  const html=read(template).replace("<!--LANGUAGE-->",()=>selector).replace("/*STYLE*/",()=>read("src/style.css")).replace("/*CODE*/",()=>'"use strict";\n'+base+"\n"+(script==="live/ui.js"?"const workflowLabels="+JSON.stringify(workflowLabels)+";\n":"")+read(script));
  writeFileSync(new URL("dist/"+output,root),html);
}
