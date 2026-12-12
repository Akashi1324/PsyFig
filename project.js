(() => {
  "use strict";
  function restore(source){
    const invalid=()=>{throw Error("Unable to open this project. Choose a .psyfig.json file saved by PsyFig.");};
    if(!source||source.version!==1||!Array.isArray(source.rows)||!source.rows.length||source.rows.length>100000)invalid();
    const fields=Object.keys(source.rows[0]);
    if(!fields.length||fields.length>150||source.rows.some(r=>!r||Object.keys(r).length!==fields.length||fields.some(k=>typeof r[k]!=="string")))invalid();
    for(const [key,allowed] of Object.entries({view:["figure","table","data","panels"],style:["paper","slide"],lang:["en","ja"],mode:["raw","model","design","sdt","mixed"],palette:["ocean","mono","leaf"],example:["","simulation","imagery","involuntary","recognition","reaction","model","flow","prediction","timeline","sdt","mixed","scatter","rain"]})){
      if(!allowed.includes(source[key]))invalid();
    }
    if(source.mode==="raw"&&!["rain","scatter","line","dot","paired","swarm","box","diff","contrast"].includes(source.kind))invalid();
    if(source.mode==="model"&&!["line","dot","forest"].includes(source.kind))invalid();
    if(source.mode==="design"){
      if(!["figure","panels"].includes(source.view))invalid();
      PsyDesign.validate({...source,view:"figure"});
    }
    if(PsyStudio.expert(source))PsyExpert.validate(source);
    if(source.board!==undefined)PsyStudio.validateBoard(source.board,restore);
    if(source.editing!==undefined&&(!Number.isInteger(source.editing)||source.editing<0||source.editing>=(source.board?.items.length??0)))invalid();
    if(source.view==="panels"&&!source.board?.items.length)source.view="figure";
    if(source.grid!==undefined&&typeof source.grid!=="boolean")invalid();
    for(const k of ["journal","journalBase"])if(source[k]!==undefined&&typeof source[k]!=="string")invalid();
    if(source.format!==undefined&&!["tif","svg","png"].includes(source.format))invalid();
    if(source.fontSize!==undefined&&(!Number.isFinite(source.fontSize)||source.fontSize<8||source.fontSize>14))invalid();
    if(source.dpi!==undefined&&![300,600].includes(source.dpi))invalid();
    if(typeof source.name!=="string" || !source.config || !source.labels || !Array.isArray(source.sourceWarnings)||source.sourceWarnings.some(x=>typeof x!=="string"))invalid();
    const defaults=PsyData.make(source.rows,source.name,source.example,source.mode);
    if(source.order!==undefined&&!PsyPlan.validateOrder(source.order))invalid();
    if(source.contrast!==undefined&&(source.mode!=="raw"||!PsyContrast.valid(source.contrast)))invalid();
    if(source.mode==="raw"){
      const c=source.config;
      if(c.eventName===undefined&&defaults.config.eventName!==undefined)
        c.eventName=c.binary&&c.y===defaults.config.y?defaults.config.eventName:"";
      for(const key of ["aggregateY","minY","maxY","ciMethod"])if(c[key]===undefined)c[key]=defaults.config[key];
      if(!["mean","median","trimmed","geometric"].includes(c.aggregateY)||
         !["t","bootstrap","wilson"].includes(c.ciMethod)||
         [c.minY,c.maxY].some(n=>typeof n!=="string"||n!==""&&!Number.isFinite(Number(n)))||
         c.eventName!==undefined&&(typeof c.eventName!=="string"||c.eventName.length>120))invalid();
    }
    source.limits??=defaults.limits;source.pair??=defaults.pair;
    if(!Array.isArray(source.pair)||![0,2].includes(source.pair.length)||source.pair.some(v=>typeof v!=="string"))invalid();
    if(!Array.isArray(source.limits)||source.limits.length!==2||source.limits.some(v=>typeof v!=="string"||!Number.isFinite(Number(v))))invalid();
    for(const [k,v] of Object.entries(defaults.config))if(typeof source.config[k]!==typeof v)invalid();
    for(const pair of [source.title,source.note,...Object.values(source.labels)])if(!Array.isArray(pair)||pair.length!==2||pair.some(x=>typeof x!=="string"||x.length>512))invalid();
    for(const [value,min,max] of [[source.number,1,999],[source.precision,0,5],[source.width,75,240]])
      if(!Number.isInteger(value)||value<min||value>max)invalid();
    return source;
  }
  globalThis.PsyProject={restore};
})();
