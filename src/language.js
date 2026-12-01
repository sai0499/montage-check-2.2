// The same cookie applies to both loopback web ports. File previews use local storage.
const supported=value=>value==="de"||value==="en";
function savedLanguage(){
  const url=new URL(location.href).searchParams.get("lang");
  if(supported(url))return url;
  let cookies="";try{cookies=document.cookie}catch{}
  const cookie=cookies.match(/(?:^|;\s*)montage_lang=(en|de)(?:;|$)/)?.[1];
  if(cookie)return cookie;
  try{return localStorage.getItem("montage_lang")==="de"?"de":"en"}catch{return "en"}
}
let lang=savedLanguage();
const T=(en,de)=>lang==="en"?en:de;
function attachLanguages(onChange){
  const select=document.getElementById("language");
  function apply(next){
    lang=next;document.documentElement.lang=lang;select.value=lang;
    try{localStorage.setItem("montage_lang",lang)}catch{}
    if(location.protocol!=="file:"){
      document.cookie="montage_lang="+lang+"; Path=/; SameSite=Lax; Max-Age=31536000";
      const u=new URL(location.href);u.searchParams.set("lang",lang);history.replaceState(null,"",u);
    }
    for(const element of document.querySelectorAll("[data-en][data-de]"))element.textContent=element.dataset[lang];
    for(const element of document.querySelectorAll("[data-lang-href]")){
      const url=new URL(element.dataset.langHref,location.href);url.searchParams.set("lang",lang);element.href=url.href;
    }
    document.title=document.documentElement.dataset[lang+"Title"]||document.title;
    onChange();
  }
  select.onchange=()=>apply(select.value);
  apply(lang);
}
