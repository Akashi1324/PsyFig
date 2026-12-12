(function () {
  "use strict";
  // CSV and tab-delimited data share an RFC-style quoted-field parser.
  function parse(text) {
    if(/[\u0000\uFFFD]/.test(text))throw Error("Found a replacement character or a null byte. Check participant IDs and save the file as UTF-8.");
    text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const first = text.split("\n", 1)[0];
    const delimiter = first.includes("\t") ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
    const rows = [];
    let row = [], field = "", quoted = false, closed = false;
    for (let i = 0; i <= text.length; i++) {
      const ch = text[i] ?? "\n";
      if (quoted) {
        if (ch !== '"') field += ch;
        else if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (ch === delimiter || ch === "\n") {
        row.push(field.trim());
        field = ""; closed = false;
        if (ch === "\n") { rows.push(row); row = []; }
      } else if (ch === '"' && !field && !closed) quoted = true;
      else if (closed && ch.trim() || ch === '"') throw Error("Invalid quotation marks in row " + (rows.length + 1) + ".");
      else if (!closed) field += ch;
    }
    if (quoted) throw Error("The file contains an unclosed double quote.");
    return rows;
  }
  function readRows(matrix,fromWorkbook=false) {
    const clean = matrix.filter(row => row.some(cell => String(cell).trim() !== ""));
    if (clean.length < 2) throw Error("Include a header row and at least one data row.");
    const headers = clean[0].map(x => String(x).trim());
    if (headers.some(h => !h || h.length > 128) || new Set(headers).size !== headers.length)
      throw Error("Column names must be unique and 1–128 characters long. Check for empty columns.");
    if (headers.length > 150 || clean.length > 100001) throw Error("Select up to 100,000 data rows and 150 columns per import.");
    return clean.slice(1).map((row, i) => {
      if (row.length > headers.length || row.length !== headers.length && !fromWorkbook)
        throw Error("Row " + (i + 2) + " has a different column count from the header.");
      return Object.fromEntries(headers.map((key, j) => [key, String(row[j] ?? "").trim()]));
    });
  }
  function csv(rows) {
    return "\uFEFF" + rows.map(row => row.map(cell => {
      let s = String(cell ?? "");
      if (/^\s*[=+@-]/.test(s) && !Number.isFinite(Number(s))) s = "'" + s;
      return '"' + s.replaceAll('"','""') + '"';
    }).join(",")).join("\r\n");
  }
  function rng(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function recognition() {
    const random = rng(318);
    const rows = [];
    // Each group has 20 participants. Each test has four targets and four foils.
    const tests = [
      ["control", "pre", 20, 56], ["control", "post", 16, 60],
      ["experimental", "pre", 24, 56], ["experimental", "post", 8, 72]
    ];
    for (const [group, condition, falseAlarms, hits] of tests) {
      for (const [signal, count] of [["0", falseAlarms], ["1", hits]]) {
        const yes = Array.from({length:80}, (_,i) => i < count);
        for (let i = yes.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [yes[i],yes[j]] = [yes[j],yes[i]];
        }
        yes.forEach((value, i) => {
          const person = Math.floor(i / 4) + (group === "control" ? 0 : 20);
          const trial = (condition === "pre" ? 0 : 8) + (i % 4) * 2 + (Number(signal) + person) % 2;
          const item = (trial + Math.floor(person / 2)) % 16;
          rows.push({
            participant_id:"P"+String(person + 1).padStart(3,"0"), item_id:"I"+String(item + 1).padStart(2,"0"),
            trial_index:String(trial + 1), condition, group, signal, response:value ? "1":"0",
            confidence:String(1 + Math.floor(random() * 7)),rt_ms:String(Math.round(500 - Math.log(1-random())*460)),valid_trial:"TRUE"
          });
        });
      }
    }
    return rows; // Cell order also defines the initial condition order.
  }
  function reaction() {
    const rows = [], random = rng(216);
    for (let p=1;p<=32;p++) {
      const baseline=465+170*random();
      for (const condition of ["congruent","incongruent"]) {
        for (let i=0;i<8;i++) rows.push({participant_id:"P"+p, condition,
          rt_ms:String(Math.round(baseline - 95*Math.log(1-random())+(condition==="incongruent"?65:0))), valid_trial:"TRUE"});
      }
    }
    return rows;
  }
  function model() {
    return [["condition",.20,.08,.32],["group",-.06,-.15,.03],["interaction",.12,.02,.22]]
      .map(([term,estimate,lower,upper])=>({term,estimate:String(estimate),lower:String(lower),upper:String(upper)}));
  }
  function imagery() {
    const rows=[], random=rng(701);
    for(const modality of ["visual","auditory"]) {
      for(const [index,delay] of ["immediate","one_day","one_week"].entries()){
        for(let i=0;i<36;i++){
          const expected=(modality==="visual"?[5.8,5.15,4.25]:[5.15,4.1,3.7])[index];
          const person=Math.sin(i*7)*0.94;
          for(let k=0;k<4;k++){
            const rating=Math.round(expected+person+(random()-0.5)*2.7);
            rows.push({participant_id:"P"+(i+1),delay,modality,vividness:String(Math.max(1,Math.min(7,rating)))});
          }
        }
      }
    }
    return rows;
  }
  function involuntary() {
    const rows=[], random=rng(809);
    for(const cue of ["neutral","emotional"])for(let i=0;i<38;i++) {
      for(let k=0;k<12;k++){
        const probability=(cue==="neutral"?0.22:0.36) + Math.cos(i)*0.12;
        rows.push({participant_id:"P"+(i+1),cue,occurrence:random()<probability?"1":"0"});
      }
    }
    return rows;
  }
  function config(rows,mode) {
    const h = Object.keys(rows[0]);
    const get = (...names) => names.map(n=>h.find(x=>x.toLowerCase()===n)).find(Boolean)||"";
    const optional = (...names) => names.map(name=>h.find(k=>k.toLowerCase()===name &&
      rows.some(row=>String(row[k]??"").trim()))).find(Boolean)||"";
    const model = mode==="model";
    return {id:get("participant_id","participant","subject","subject_id","id","pid"),
      item:optional("item_id","item","stimulus"),valid:optional("valid_trial","valid","include"),
      x:model?get("term","contrast","condition","x"):get("condition","time","x","factor"),
      y:model?get("estimate","emmean","predicted","prediction","mean"):get("response","value","rt_ms","rt","score","y","accuracy","dv"),
      group:optional("group","series"),filter:"",level:"",binary:false,
      lower:get("lower","lower.cl","conf.low","asymp.lcl","lo"),upper:get("upper","upper.cl","conf.high","asymp.ucl","hi"),
      design:"unspecified",interval:"ci",reference:"none",reverse:false};
  }
  function make(rows,name,example="",mode="raw") {
    const c=config(rows,mode);
    if(mode==="raw") Object.assign(c,{aggregateY:"mean",minY:"",maxY:"",ciMethod:"t"});
    if (example==="recognition") Object.assign(c,{binary:true,eventName:"Yes response",filter:"signal",level:"0"});
    if (example==="model")c.reference="0";
    if (example==="reaction" || example==="recognition") c.design="within";
    const kind=mode==="model"?"forest":example==="reaction"?"paired":example?"line":"dot";
    return {version:1,name,example,mode,rows,config:c,kind,labels:{},view:"figure",lang:"en",
      style:"paper",width:174,palette:"ocean",full:false,precision:3,number:1,
      title:["",""],note:["",""],sourceWarnings:[],pair:[],limits:["",""]};
  }
  function example(id) {
    if(id==="imagery"){
      const p=make(imagery(),"Imagery vividness",id);
      Object.assign(p.config,{x:"delay",y:"vividness",group:"modality",design:"within"});
      return p;
    }
    if(id==="involuntary"){
      const p=make(involuntary(),"Involuntary recall",id);
      Object.assign(p.config,{x:"cue",y:"occurrence",design:"within",binary:true,eventName:"Recall occurred"});
      p.kind="paired";
      return p;
    }
    if(id==="reaction")return make(reaction(),"Paired response times",id);
    if(id==="model")return make(model(),"Model estimates",id,"model");
    return make(recognition(),"Recognition experiment", "recognition");
  }
  function imported(rows,c) {
    if (!c.x||!c.y||!c.lower||!c.upper) throw Error("Select columns for the condition, estimate, and both interval bounds.");
    const seen = new Set();
    const cells=rows.map((r,i)=>{
      const x=r[c.x], group=c.group?r[c.group]:"";
      const key=JSON.stringify([x,group]);
      if(!x || c.group&&!group || seen.has(key))throw Error("Check row "+(i+2)+". Provide one model result per condition and group, with no blank labels.");
      seen.add(key);
      const [mean,lo,hi]=[c.y,c.lower,c.upper].map(k=>{
        const s=r[k];
        if(!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)||!Number.isFinite(Number(s)))throw Error("Row "+(i+2)+" needs a valid estimate and interval bounds.");
        return Number(s);
      });
      if (lo>mean||hi<mean)throw Error("The interval in row "+(i+2)+" excludes the estimate. Check the bounds and scale.");
      return {x,group,mean,lo,hi,n:null,sd:null,se:null,trials:null,points:[]};
    });
    return {cells,warnings:[],used:rows.length,excluded:0,filtered:0};
  }
  function analyze(p) {
    const c=p.config;
    const model=p.mode==="model";
    if(!c.x||!c.y||(!model&&!c.id))throw Error("Select the required columns in the sidebar.");
    const roles=(model?[c.x,c.group,c.y,c.lower,c.upper]:[c.id,c.item,c.x,c.group,c.y,c.valid,c.filter]).filter(Boolean);
    if (roles.some(k=>!Object.hasOwn(p.rows[0],k)))throw Error("A selected column is missing from the data.");
    if (new Set(roles).size!==roles.length) throw Error("Choose a different column for each role.");
    const contrast=p.kind==="diff"||p.kind==="contrast";
    if(contrast && c.ciMethod==="wilson")throw Error("Wilson intervals do not apply to paired differences.");
    // Contrasts resample participant-level differences, never their component cells.
    const result=model?imported(p.rows,c):PsyStats.summarize(p.rows,contrast?{...c,ciMethod:"t"}:c,!contrast);
    const xLevels=[...new Set(result.cells.map(s=>s.x))];
    if(c.reverse)xLevels.reverse();
    const groups=[...new Set(result.cells.map(s=>s.group))];
    if(xLevels.length>30 || groups.length>6) throw Error("Filter the data to at most 30 x-axis conditions and 6 series.");
    result.cells.sort((a,b)=>groups.indexOf(a.group)-groups.indexOf(b.group)||xLevels.indexOf(a.x)-xLevels.indexOf(b.x));
    if(!model) {
      const membership=new Map();
      for(const cell of result.cells)for(const {id} of cell.points){
        if(!membership.has(id))membership.set(id,new Set());
        membership.get(id).add(cell.x);
      }
      const overlap=[...membership.values()].some(set=>set.size>1);
      if(c.design==="between" && overlap)throw Error("A participant appears in multiple x-axis conditions. Check the IDs or select a within-subjects design.");
      if(["paired","diff"].includes(p.kind)) {
        if(c.design!=="within")throw Error("Select a within-subjects design for the x-axis to plot paired results.");
        if(xLevels.length<2)throw Error("Pairing requires at least two x-axis conditions.");
        if(p.kind==="diff"){
          result.allLevels=xLevels.slice();
          const pair=p.pair?.length===2 ? p.pair : xLevels.slice(0,2);
          if(!pair.every(k=>xLevels.includes(k))||pair[0]===pair[1])throw Error("Select two different conditions from the available data.");
          const selected=result.cells.filter(s=>pair.includes(s.x)).sort((a,b)=>pair.indexOf(a.x)-pair.indexOf(b.x));
          if(selected.length!==groups.length*2)throw Error("At least one series lacks a selected condition for pairing.");
          xLevels.splice(0,xLevels.length,...pair);
          result.cells=PsyStats.contrasts(selected,c.ciMethod);
          result.ciMethod=c.ciMethod??"t";
          if(c.binary)result.warnings.push(...PsyStats.intervalWarnings(result.cells,-1,1));
          const pairedTrials=selected.reduce((sum,s)=>sum+s.trials,0);
          result.outsidePair=result.used-pairedTrials;
          result.filtered+=result.outsidePair;
          result.used=pairedTrials;
          result.participants=new Set(selected.flatMap(s=>s.points.map(d=>d.id))).size;
        }else{
          for(const group of groups){
            const series=result.cells.filter(s=>s.group===group);
            if(series.length!==xLevels.length)throw Error("Lines cannot be drawn because some series are missing conditions.");
            for(let i=1;i<series.length;i++)PsyStats.contrasts([series[i-1],series[i]]);
          }
        }
      }
    }
    result.groups=groups;
    result.xLevels=xLevels;
    return result;
  }
  globalThis.PsyData={parse,readRows,csv,make,example,analyze};
})();
