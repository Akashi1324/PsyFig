(() => {
  "use strict";
  const builtins=[
    {id:"apa",name:"APA · General",width:174,fontSize:10,dpi:600,precision:3,palette:"ocean",grid:true,format:"svg",
      url:"https://apastyle.apa.org/style-grammar-guidelines/tables-figures/figures"},
    {id:"mc",name:"Memory & Cognition",width:174,fontSize:10,dpi:600,precision:3,palette:"mono",grid:false,format:"svg",
      url:"https://link.springer.com/journal/13421/submission-guidelines"},
    {id:"brm",name:"Behavior Research Methods",width:174,fontSize:10,dpi:600,precision:3,palette:"ocean",grid:true,format:"svg",
      url:"https://link.springer.com/journal/13428/submission-guidelines"},
    {id:"plos",name:"PLOS ONE",width:165,fontSize:10,dpi:300,precision:3,palette:"ocean",grid:false,format:"tif",
      url:"https://journals.plos.org/plosone/s/figures"}
  ];
  const key="PsyFig.journal-settings.v1";
  function settings(p){
    return {width:p.width,fontSize:p.fontSize||(p.width<113?8.5:10.5),precision:p.precision,
      format:p.format||"svg",dpi:p.dpi||600,palette:p.palette,grid:p.grid!==false};
  }
  function validate(t) {
    if(!t || !Number.isInteger(t.width)||t.width<75||t.width>240||
      !Number.isFinite(t.fontSize)||t.fontSize<8||t.fontSize>14||
      !Number.isInteger(t.precision)||t.precision<0||t.precision>5||
      ![300,600].includes(t.dpi)||!["tif","png","svg"].includes(t.format)||
      !["mono","ocean","leaf"].includes(t.palette)||typeof t.grid!=="boolean")
      throw Error("Invalid width, font size or export settings in this style.");
    return settings(t);
  }
  function parse(t){
    if(t?.type!=="PsyFig.layout.1"||typeof t.name!=="string"||!t.name.trim()||t.name.length>80)
      throw Error("Choose a journal style exported by PsyFig.");
    const name=t.name.trim();
    return {type:t.type,name,id:"local:"+name,base:builtins.find(v=>v.id===t.base)?.id||"",...validate(t)};
  }
  let local=[];
  try{
    const stored=JSON.parse(localStorage.getItem(key)||"[]");
    if(Array.isArray(stored))local=stored.map(parse);
  }catch{ /* A portable file can also be used with browser storage disabled. */ }
  function persist(items){
    local=items;
    try{localStorage.setItem(key,JSON.stringify(local));return true;}catch{return false;}
  }
  function get(id){const t=[...builtins,...local].find(t=>t.id===id);return t&&{...t};}
  function rule(p){const t=builtins.find(t=>t.id===p.journalBase);return t&&{...t};}
  function apply(p,t){
    Object.assign(p,validate(t));
    p.journal=t.id;
    p.journalBase=t.base??t.id;
    p.style="paper";
  }
  function create(p,name){
    return parse({type:"PsyFig.layout.1",name,base:p.journalBase,...settings(p)});
  }
  function put(profile) {
    const t=parse(profile);
    return persist([...local.filter(v=>v.id!==t.id),t]);
  }
  function remove(id){return persist(local.filter(t=>t.id!==id));}
  function options(){return [...builtins,...local].map(t=>[t.id,(t.base!==undefined?"Saved · ":"")+t.name]);}
  function audit(p,scene){
    const out=[];
    const source=rule(p);
    if(p.style!=="paper"||!scene||!source||p.view==="table")return out;
    const isPlos=source.id==="plos";
    const sizes=scene.shapes.filter(v=>v.type==="text").map(v=>v.size);
    const upper=isPlos?12:14;
    if(sizes.some(s=>s<7.99||s>upper+.01))out.push("Check the font size for "+source.name+". Some labels fall outside the 8–"+upper+" pt range.");
    if(isPlos){
      const width=Math.round(scene.w*300/72),height=Math.round(scene.h*300/72);
      if(width<789||width>2250||height>2625)out.push("Check image dimensions against the PLOS ONE requirements. Adjust the width or reduce panel rows.");
      if(p.format!=="tif")out.push("PLOS ONE requests TIFF or EPS. Use TIFF here.");
      if(p.lang==="ja")out.push("Check language and font requirements before submitting this Japanese figure.");
    }
    return out;
  }
  globalThis.PsyJournals={settings,validate,parse,create,get,put,remove,options,apply,rule,audit};
})();
