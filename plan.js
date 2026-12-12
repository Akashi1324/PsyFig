// SPDX-License-Identifier: GPL-3.0-only
// Portable analysis settings. Only named fields, categorical levels and label pairs are transferable.
(() => {
  "use strict";
  const type="PsyFig.plan.1";
  const kinds={
    raw:["line","dot","swarm","box","paired","diff","scatter","rain","contrast"],
    model:["line","dot","forest"],mixed:["fixed","mixedPrediction","random"],
    sdt:["indices","rates","operating"]
  };
  const columns={
    raw:["id","item","valid","x","y","group","filter"],
    model:["x","y","group","lower","upper"],mixed:["x","y","group","lower","upper"],
    sdt:["id","valid","x","group","hit","miss","falseAlarm","correctRejection","signal","y"]
  };
  const options={
    raw:["design","binary","level","aggregateY","minY","maxY","ciMethod","eventName"],
    model:["interval","reference"],mixed:["interval","scale","coverage","target"],
    sdt:["input","aggregate","correction","signalYes","signalNo","answerYes","answerNo"]
  };
  const defaults={aggregateY:"mean",minY:"",maxY:"",ciMethod:"t",eventName:""};
  const own=(o,k)=>Object.hasOwn(o,k);
  const plain=o=>!!o&&typeof o==="object"&&!Array.isArray(o)&&
    [null,Object.prototype].includes(Object.getPrototypeOf(o));
  const exact=(o,keys)=>plain(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
  const text=(v,n=512)=>typeof v==="string"&&v.length<=n&&!/[\u0000-\u001f\u007f]/.test(v);
  const list=(a,n)=>Array.isArray(a)&&a.length<=n&&new Set(a).size===a.length&&
    a.every(v=>text(v)&&v.trim().length>0);
  function ensure(ok,message="Invalid analysis template. Choose a template saved by PsyFig."){
    if(!ok)throw Error(message);
  }
  function validateOrder(o){
    if(o===undefined)return true;
    if(!plain(o)||!exact(o,own(o,"cells")?["x","group","cells"]:["x","group"])||
       !list(o.x,120)||!list(o.group,6))return false;
    if(!own(o,"cells"))return true;
    return Array.isArray(o.cells)&&o.cells.length<=180&&o.cells.every(pair=>
      Array.isArray(pair)&&pair.length===2&&pair.every((k,i)=>Number.isInteger(k)&&k>=0&&
        k<Math.max(1,(i?o.group:o.x).length)))&&new Set(o.cells.map(String)).size===o.cells.length;
  }
  function allowed(p){
    return !!p&&own(kinds,p.mode)&&p.config?.input!=="summary"&&p.rows?.length>0&&
      !(p.mode==="sdt"&&globalThis.PsyExpert?.isSummary?.(p.rows));
  }
  function levels(p,a){
    const x=["random","scatter"].includes(p.kind)?[]:(a.allLevels||a.xLevels).filter(Boolean);
    return {x,group:p.kind==="random"?[]:a.groups.filter(Boolean)};
  }
  function ordering(p,a){
    const o=levels(p,a);
    if(p.config.reverse)o.x.reverse();
    const expert=["mixed","sdt"].includes(p.mode);
    if(expert&&p.kind!=="random"||!expert&&o.group.length&&!["diff","contrast","scatter"].includes(p.kind)){
      o.cells=a.cells.map(row=>[row.x?o.x.indexOf(row.x):0,row.group?o.group.indexOf(row.group):0]);
      if(expert&&p.config.reverse)o.cells.reverse();
      if(!expert)o.cells.sort(([x,g],[y,h])=>g-h||x-y);
    }
    return o;
  }
  // Never reorder source observations. New levels follow the known ones.
  function order(p,a){
    const o=p.order;
    if(!o||!validateOrder(o)||p.kind==="random"||p.kind==="contrast"||!a.cells)return a;
    const arrange=(values,keys,reverse=false)=>{
      const preferred=keys.filter(k=>values.includes(k));
      if(reverse)preferred.reverse();
      return [...preferred,...values.filter(v=>!keys.includes(v))];
    };
    const rev=p.config.reverse;
    const group=arrange(a.groups,o.group);
    const x=p.kind==="diff"?a.xLevels:arrange(a.xLevels,o.x,rev);
    const ranks=new Map();
    if(o.cells&&["sdt","mixed"].includes(p.mode)){
      const ranksInOrder=rev?o.cells.slice().reverse():o.cells;
      ranksInOrder.forEach(([i,j],n)=>ranks.set(JSON.stringify([o.x[i]||"",o.group[j]||""]),n));
    }
    const rank=r=>ranks.get(JSON.stringify([r.x,r.group]))??ranks.size;
    const cells=a.cells.slice().sort((u,v)=>rank(u)-rank(v)||group.indexOf(u.group)-group.indexOf(v.group)||
      x.indexOf(u.x)-x.indexOf(v.x));
    const result={...a,xLevels:x,groups:group,cells};
    if(a.allLevels)result.allLevels=arrange(a.allLevels,o.x,rev);
    return result;
  }
  const fields=mode=>[...columns[mode],...options[mode],"reverse"];
  function labelKeys(t){
    const c=t.config;
    const keys=[c.x,c.y,c.group,c.filter,c.level,...t.order.x,...t.order.group];
    if(t.mode==="raw"&&c.binary)keys.push("false_rate","hit_rate");
    return new Set(keys.filter(Boolean));
  }
  function validate(t){
    ensure(plain(t)&&t.type===type&&typeof t.mode==="string"&&own(kinds,t.mode)&&kinds[t.mode].includes(t.kind));
    const special=t.kind==="contrast";
    ensure(exact(t,["type","mode","kind","config","order","pair","labels",...(special?["contrast"]:[])]));
    const c=t.config,o=t.order;
    ensure(exact(c,fields(t.mode))&&typeof c.reverse==="boolean"&&o&&validateOrder(o));
    ensure(columns[t.mode].every(k=>text(c[k],128)));
    // Never serialize ID values as axis labels, group names or a selected filter level.
    const names=[c.group,c.filter,...(["scatter","random"].includes(t.kind)?[]:[c.x])].filter(Boolean);
    ensure(names.every(k=>k!==c.id&&k!==c.item&&!/^(?:(?:participant|subject|item)[_ -]?)?id$|^(?:participant|subject|pid)$/i.test(k)),
      "ID columns cannot supply template levels or filters.");
    ensure(list(t.pair,2)&&t.pair.length===(t.kind==="diff"?2:0)&&t.pair.every(x=>o.x.includes(x)));
    ensure(["scatter","random"].includes(t.kind)?!o.x.length:!!c.x===!!o.x.length);
    ensure(t.kind==="random"?!o.group.length:!!c.group===!!o.group.length);
    const keys=labelKeys(t);
    ensure(plain(t.labels)&&Object.entries(t.labels).every(([key,v])=>keys.has(key)&&
      !["__proto__","prototype","constructor"].includes(key)&&Array.isArray(v)&&v.length===2&&v.every(s=>text(s))));
    if(t.mode==="raw"){
      const finite=s=>text(s,64)&&(s===""||(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s)&&Number.isFinite(Number(s))));
      ensure(["unspecified","within","between"].includes(c.design)&&typeof c.binary==="boolean"&&
        text(c.level)&&!!c.filter===!!c.level&&text(c.eventName,120)&&["mean","median","trimmed","geometric"].includes(c.aggregateY)&&
        ["t","bootstrap","wilson"].includes(c.ciMethod)&&finite(c.minY)&&finite(c.maxY)&&
        (!c.minY||!c.maxY||Number(c.minY)<=Number(c.maxY))&&(!c.binary||c.aggregateY==="mean"&&!c.minY&&!c.maxY));
    }else if(t.mode==="model"){
      ensure(["ci","cri"].includes(c.interval)&&["none","0","1"].includes(c.reference));
    }else if(t.mode==="sdt"){
      ensure(["counts","trials"].includes(c.input)&&["participant","pooled"].includes(c.aggregate)&&
        ["none","loglinear"].includes(c.correction)&&["signalYes","signalNo","answerYes","answerNo"].every(k=>text(c[k],128)));
    }else{
      ensure(["ci","cri","pi","none"].includes(c.interval)&&["80","90","95","99"].includes(c.coverage)&&
        ["unspecified","conditional","fixed","marginal"].includes(c.target)&&
        ["coefficient","logit","odds","ratio","linear","response","probability","deviation"].includes(c.scale));
    }
    if(special){
      const b=t.contrast;
      ensure(exact(b,["x","group","focus","weights"])&&["x","group"].every(k=>list(b[k],2)&&
        b[k].length===2&&b[k].every(v=>o[k].includes(v)))&&["all","interaction","simple","main","custom"].includes(b.focus)&&
        Array.isArray(b.weights)&&b.weights.length===4&&b.weights.every(Number.isFinite));
    }
    return t;
  }
  function make(p,analysis){
    ensure(allowed(p),"Analysis templates require source observations or model estimates.");
    const a=analysis||PsyStudio.analyze(p);
    ensure(a?.xLevels&&a.groups&&a.cells);
    const c={...defaults,...p.config},config=Object.fromEntries(fields(p.mode).map(k=>[k,c[k]]));
    if(p.mode==="raw"&&!config.filter)config.level="";
    const t={type,mode:p.mode,kind:p.kind,config,order:ordering(p,a),
      pair:p.kind==="diff"?a.xLevels.slice():[],labels:{}};
    if(p.kind==="contrast"){
      const b=a.spec||p.contrast||{};
      t.contrast={x:(b.x?.length?b.x:a.xLevels).slice(),group:(b.group?.length?b.group:a.groups).slice(),
        focus:b.focus??"interaction",weights:(b.weights||[-1,1,1,-1]).slice()};
    }
    const keys=labelKeys(t);
    t.labels=Object.fromEntries(Object.entries(p.labels||{}).filter(([key])=>keys.has(key)).map(([k,v])=>[k,v.slice()]));
    // Built-in demo labels can otherwise disappear when a plan is applied
    // to a raw file. Only carry known, visible factor and measure names.
    if(p.example&&p.example!=="simulation"&&p.kind!=="random"){
      const resolved=PsyStudio.expert(p)?PsyExpert.entries(p,a):PsyLabels.entries(p,a);
      const entries=new Map(Object.entries(t.labels));
      for(const [key,en,ja] of resolved){
        if(!keys.has(key)||!en||!ja)continue;
        entries.set(key,[en,ja]);
        if(p.example==="recognition"&&c.binary&&c.y==="response"&&["false_rate","hit_rate"].includes(key))
          entries.set(c.y,[en,ja]);
      }
      t.labels=Object.fromEntries(entries);
    }
    return validate(t);
  }
  function apply(p,template){
    const t=structuredClone(validate(template));
    ensure(allowed(p)&&p.mode===t.mode,"Choose data of the same type as the analysis template.");
    for(const key of columns[t.mode]){
      const column=t.config[key];
      ensure(!column||own(p.rows[0],column),"Missing column in the current data: "+column);
    }
    // All changes stay in the candidate until the caller confirms replacing the settings.
    const q={...p,config:{...p.config,...t.config},kind:t.kind,labels:t.labels,pair:t.pair,order:t.order};
    if(t.contrast)q.contrast=t.contrast;
    else delete q.contrast;
    const a=PsyStudio.analyze(q),present=levels(q,a);
    for(const key of ["x","group"])for(const value of t.order[key])
      ensure(present[key].includes(value),"Missing condition or group in the current data: "+value);
    if(t.order.cells){
      const observed=new Set(a.cells.map(s=>JSON.stringify([s.x,s.group])));
      for(const [i,j] of t.order.cells)ensure(observed.has(JSON.stringify([t.order.x[i]||"",t.order.group[j]||""])),
        "A condition and group combination is missing from the current data.");
    }
    return q;
  }
  function sample(mode){
    ensure(["raw","rain","scatter","sdt","mixed","model"].includes(mode));
    let rows;
    // Use codes with the same meaning after a CSV round trip in either output language.
    if(mode==="sdt"){
      const codes=new Map();
      rows=PsyExpert.example("sdt").rows.map(row=>{
        if(!codes.has(row.condition))codes.set(row.condition,String(codes.size+1));
        return {...row,condition:codes.get(row.condition)};
      });
    }
    else if(mode==="mixed")rows=["condition","group"].map((term,i)=>({
      term,estimate:["0.34","-0.18"][i],lower:["0.07","-0.36"][i],upper:["0.61","0"][i]}));
    else if(mode==="model")rows=[["condition",".30",".12",".48"],["group",".15","-.04",".34"],
      ["interaction","-.08","-.21",".05"]].map(([term,estimate,lower,upper])=>({term,estimate,lower,upper}));
    else if(mode==="scatter")rows=PsyDist.example().rows;
    else rows=["pre","post"].flatMap((condition,j)=>Array.from({length:16},(_,i)=>({
      participant_id:"P"+String(i+1).padStart(2,"0"),condition,score:String(40+(i*7)%17+j*(2+i%5))})));
    const p=PsyData.make(rows,"PsyFig-"+mode,"simulation",["raw","rain","scatter"].includes(mode)?"raw":mode);
    if(mode==="mixed"||mode==="sdt")PsyExpert.configure(p);
    if(p.mode==="raw")p.kind=mode==="raw"?"dot":mode;
    if(mode==="scatter")Object.assign(p.config,{x:"pre",y:"post"});
    return p;
  }
  globalThis.PsyPlan={type,make,apply,order,validateOrder,sample};
})();
