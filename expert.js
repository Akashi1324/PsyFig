/* Offline yes/no signal detection and visualization of supplied mixed-model results. */
(function () {
  "use strict";
  const kinds={
    mixed:{
      fixed:["Fixed","M17 2v24M3 6h22M13 14h23M8 22h13",[[11,6],[25,14],[15,22]]],
      mixedPrediction:["Predictions","M10 9v15M20 5v13M30 1v11M7 9h6M7 24h6M17 5h6M17 18h6M27 1h6M27 12h6",[[10,16],[20,12],[30,6]]],
      random:["Random","M20 1v26M16 4h19M14 11h15M9 17h14M3 24h14",[[27,4],[21,11],[16,17],[10,24]]]
    },
    sdt:{
      indices:["d′ and c","M10 2v24M30 2v24M4 8h13M9 19h10M27 8h9M23 19h11",[[11,8],[14,19],[32,8],[28,19]]],
      rates:["Rates","M8 7h24M12 20h12M8 4v6M12 17v6",[[32,7],[24,20]]],
      operating:["ROC points","M7 2v22h26M7 24l24-22",[[12,6],[18,12],[26,8]]]
    }
  };
  // Each entry lists the editor label, English and Japanese output, then Chinese preview text.
  const scales={
    coefficient:["Coefficient","Coefficient","回帰係数","回归系数"],
    logit:["Logit coefficient","Logit coefficient","ロジット係数","Logit 系数"],
    odds:["Odds ratio","Odds ratio","オッズ比","优势比"],
    ratio:["Ratio","Ratio","比","比值"],
    linear:["Linear predictor","Linear predictor","線形予測子","线性预测量"],
    probability:["Probability (0–1)","Predicted probability","予測確率","预测概率"],
    response:["Response","Predicted response","応答尺度の予測値","预测响应值"],
    deviation:["Deviation","Random deviation","ランダム効果の偏差","随机效应偏差"]
  };
  const availableScales={fixed:["coefficient","logit","odds","ratio"],mixedPrediction:["response","probability","linear"],random:["deviation","logit"]};
  const intervalNames={ci:["Confidence","CI","信頼区間","置信区间"],cri:["Credible","CrI","信用区間","可信区间"],pi:["Prediction","PI","予測区間","预测区间"],none:["None","","",""]};
  const intervals=kind=>kind==="mixedPrediction"?["ci","cri","pi","none"]:["ci","cri","none"];
  const predictionTargets={
    unspecified:["Unspecified","Prediction target unspecified.","予測の対象は未指定。","未指定预测目标。"],
    fixed:["Random effects = 0","Random effects set to zero.","ランダム効果をゼロに設定。","随机效应设为零。"],
    conditional:["Conditional","Conditional on supplied random effects.","所与のランダム効果を条件とした予測。","预测以给定的随机效应为条件。"],
    marginal:["Marginal","Averaged over random effects.","ランダム効果の分布について周辺化した予測。","预测值按随机效应的分布取平均。"]
  };
  const countKeys=["hit","miss","falseAlarm","correctRejection"];
  const unique=values=>[...new Set(values)];
  const isRatio=c=>c.scale==="odds"||c.scale==="ratio";
  const invalid=message=>{throw Error(message);};

  const countColumns=["hit","miss","false_alarm","correct_rejection"];
  const summaryColumns=["condition","group","participants",...countColumns,"hit_rate","false_alarm_rate",
    "mean_hit_rate_for_z","mean_false_alarm_rate_for_z","d_prime","d_lo95","d_hi95","criterion_c","c_lo95","c_hi95","aggregation","correction"];
  const auditColumns=["units","extreme_units","missing_signal_units","missing_noise_units","signal_min","signal_max","noise_min","noise_max"];
  const hasValues=(rows,key)=>key&&rows.some(r=>r[key]?.trim())?key:"";
  function isSummary(rows) {
    const r=rows?.[0];
    return !!r&&(["mean_hit_rate_for_z","mean_false_alarm_rate_for_z"].some(k=>Object.hasOwn(r,k))||
      (Object.hasOwn(r,"d_prime")&&Object.hasOwn(r,"criterion_c")&&["aggregation","correction","hit_rate"].some(k=>Object.hasOwn(r,k))));
  }
  function summaryConfig(rows) {
    return {input:"summary",x:hasValues(rows,"condition"),group:hasValues(rows,"group"),
      id:hasValues(rows,"participants"),aggregate:rows[0].aggregation,correction:rows[0].correction};
  }
  function fromSummary(rows,name="SDT estimates") {
    if(!isSummary(rows))invalid("Choose an SDT estimates file exported by PsyFig.");
    const p=PsyData.make(rows,name,rows[0].data==="simulated"?"sdt":"","sdt");
    Object.assign(p.config,summaryConfig(rows),{valid:"",signal:"",y:"",reverse:false,
      signalYes:"1",signalNo:"0",answerYes:"1",answerNo:"0"});
    countKeys.forEach((k,i)=>p.config[k]=countColumns[i]);
    p.kind=rows[0].sdt_kind||"indices";p.view=rows[0].sdt_view||"figure";
    analyze(p);
    return p;
  }
  // Call only after the user chooses to replace the stored estimates with pooled estimates.
  function fromTotals(rows,name="Pooled SDT counts") {
    const source=fromSummary(rows,name);
    const counts=rows.map(r=>Object.fromEntries(["condition","group",...countColumns].map(k=>[k,r[k]])));
    const p=configure(PsyData.make(counts,name,source.example,"sdt"));
    p.config.correction=source.config.correction;
    p.kind=source.kind;p.view=source.view;
    p.sourceWarnings.push("Recalculated from pooled counts. Individual estimates and intervals cannot be recovered from totals.");
    return p;
  }
  function readSummary(p) {
    const c=p.config,seen=new Set(),warnings=["Stored estimates and methods. Participant records cannot be reconstructed from this summary."];
    let trials=0;
    const cells=p.rows.map((row,i)=>{
      const n=i+2,fail=()=>invalid("Invalid or inconsistent SDT summary in row "+n+".");
      if([...summaryColumns,"data"].some(k=>typeof row[k]!=="string")||
        row.aggregation!==c.aggregate||row.correction!==c.correction||
        row.data!==(p.example?"simulated":"imported")||row.sdt_kind!==p.rows[0].sdt_kind||
        (row.sdt_kind!==undefined&&!Object.hasOwn(kinds.sdt,row.sdt_kind))||
        row.sdt_view!==p.rows[0].sdt_view||(row.sdt_view!==undefined&&!["figure","table"].includes(row.sdt_view)))fail();
      const x=c.x?field(row,c.x,n):"",group=c.group?field(row,c.group,n):"",key=JSON.stringify([x,group]);
      if(seen.has(key))fail();
      seen.add(key);
      const read=k=>row[k]?.trim()?number(row,k,n):null;
      const integer=k=>{
        const v=number(row,k,n);
        if(!Number.isSafeInteger(v)||v<0)fail();
        return v;
      };
      const totals=countColumns.map(integer),people=c.id?integer("participants"):null;
      const individual=c.aggregate==="participant",units=individual?people:1;
      if(people===0||!units)fail();
      trials+=totals.reduce((sum,v)=>sum+v,0);
      if(trials>=2**52)fail();
      const audit=auditColumns.map(k=>row[k]?.trim()?integer(k):null);
      if(audit[0]===null)audit[0]=units;
      if(audit[0]!==units||audit.slice(1,4).some(v=>v>units))fail();
      if(audit.slice(1).some(v=>v!==null)&&audit.slice(1).some(v=>v===null))fail();
      const [h,f,hCalc,fCalc]=["hit_rate","false_alarm_rate","mean_hit_rate_for_z","mean_false_alarm_rate_for_z"].map(read);
      if([h,f,hCalc,fCalc].some(v=>v!==null&&(v<0||v>1)))fail();
      const signal=totals[0]+totals[1],noise=totals[2]+totals[3];
      if(audit[1]!==null){
        for(const [total,missing,min,max] of [[signal,audit[2],audit[4],audit[5]],[noise,audit[3],audit[6],audit[7]]]){
          if(min>max||min*units>total||max*units<total||max>total||(min===0)!==(missing>0)||(total===0)!==(missing===units))fail();
        }
      }
      if(c.correction==="none"&&(h!==hCalc||f!==fCalc))fail();
      if(c.correction==="loglinear"&&[hCalc,fCalc].some(v=>v===0||v===1))fail();
      if(audit[1]===0&&[h,f].some(v=>v===0||v===1))fail();
      if((h===null)!==(hCalc===null)||(f===null)!==(fCalc===null)||
        (h===null)!==(!signal||audit[2]>0)||(f===null)!==(!noise||audit[3]>0))fail();
      const estimate=(key,base)=>{
        const mean=read(key),lo=read(base+"_lo95"),hi=read(base+"_hi95");
        if((lo===null)!==(hi===null)||(lo!==null)!==(mean!==null&&units>=2)||lo!==null&&(lo>mean||hi<mean))fail();
        return {n:units,mean,lo,hi,sd:null,se:null};
      };
      const d=estimate("d_prime","d"),criterion=estimate("criterion_c","c");
      const unavailable=h===null||f===null||(c.correction==="none"&&audit[1]>0);
      if((d.mean===null)!==unavailable||(criterion.mean===null)!==unavailable||
        (d.lo===null)!==(criterion.lo===null))fail();
      return {x,group,n:people,totals,points:[],h,f,hCalc,fCalc,d,c:criterion,audit};
    });
    return finishSDT(p,{cells,warnings,participants:null,used:cells.length,trials,excluded:0,filtered:0});
  }

  function configure(p) {
    if(p.mode==="sdt"&&isSummary(p.rows))return Object.assign(p,fromSummary(p.rows,p.name));
    const c=p.config, headers=Object.keys(p.rows[0]);
    const get=(...names)=>names.map(key=>headers.find(h=>h.toLowerCase()===key)).find(Boolean)||"";
    c.group=get("group","series");
    c.reverse=false;
    if(p.mode==="mixed"){
      c.x=get("term","contrast","condition","predictor","level","grp","x");
      c.y=get("estimate","emmean","predicted","prediction","prob","condval","odds_ratio","ratio");
      c.lower=get("lower","lower.cl","conf.low","conf_low","asymp.lcl","lcl","lo");
      c.upper=get("upper","upper.cl","conf.high","conf_high","asymp.ucl","ucl","hi");
      p.kind=c.y.toLowerCase()==="condval"?"random":/^(predicted|prediction|emmean|prob)$/i.test(c.y)?"mixedPrediction":"fixed";
      if(p.kind==="random"&&get("grp")){c.x=get("grp");c.group=get("term","group");}
      c.scale=({prob:"probability",odds_ratio:"odds",ratio:"ratio"})[c.y.toLowerCase()]||availableScales[p.kind][0];
      c.interval=c.lower||c.upper?"ci":"none";
      c.coverage="95"; c.target="unspecified";
    }else{
      p.kind="indices";c.x=get("condition","time","x");
      c.id=get("participant_id","subject_id","participant","subject","pid","id");
      c.valid=get("valid_trial","valid","include");
      c.hit=get("hit","hits","h"); c.miss=get("miss","misses","m");
      c.falseAlarm=get("false_alarm","false_alarms","falsealarm","fa");
      c.correctRejection=get("correct_rejection","correct_rejections","correctrejection","cr");
      c.signal=get("signal","signal_present","stimulus_type","truth","target");
      c.y=get("response","answer","yes","decision");
      c.input=c.hit||c.falseAlarm||!c.signal&&!c.y?"counts":"trials";
      c.aggregate=c.id?"participant":"pooled";c.correction="loglinear";
      c.signalYes="1";c.signalNo="0";
      c.answerYes="1";c.answerNo="0";
    }
    c.group=hasValues(p.rows,c.group);
    if(p.mode==="sdt")c.x=hasValues(p.rows,c.x);
    return p;
  }

  function example(mode,kind) {
    if(mode==="mixed"){
      const prediction=kind==="mixedPrediction", random=kind==="random";
      const data=prediction?
        [["pre","control",.46,.37,.55],["post","control",.49,.41,.57],["pre","training",.44,.36,.52],["post","training",.70,.61,.78]]:
        random?[["S01","",-.23,-.44,-.02],["S02","",.14,-.08,.36],["S03","",-.07,-.29,.15],["S04","",.31,.06,.56],["S05","",.05,-.19,.29],["S06","",-.16,-.4,.08]]:
        [["training","",.34,.07,.61],["time","",-.18,-.36,0],["interaction","",.22,-.08,.52],["baseline","",.47,.29,.65]];
      const key=prediction?"condition":random?"level":"term";
      const rows=data.map(([x,group,m,lo,hi])=>({[key]:x,...(group?{group}:{}),estimate:String(m),lower:String(lo),upper:String(hi)}));
      const p=configure(PsyData.make(rows,"Mixed-effects model","mixed","mixed"));
      if(prediction){p.kind=kind;p.config.scale="probability";p.config.target="marginal";}
      if(random){p.kind=kind;p.config.scale="deviation";p.config.interval="cri";}
      return p;
    }
    const rows=[];
    for(const [condition,h,f] of [["neutral",14,4],["related",16,8],["distinctive",17,2]]){
      for(let i=0;i<16;i++){
        const hit=h+((3*i+f)%7)-3, fa=f+(h+i)%5-2;
        rows.push({participant_id:"P"+String(i+1).padStart(2,"0"),condition,hit:String(hit),miss:String(20-hit),
          false_alarm:String(fa),correct_rejection:String(20-fa)});
      }
    }
    const p=configure(PsyData.make(rows,"Signal detection","sdt","sdt"));
    if(kind&&Object.hasOwn(kinds.sdt,kind))p.kind=kind;
    return p;
  }

  // Validate settings independently of statistical completeness so a partially mapped
  // file can still be reopened and repaired. The host validates the common fields.
  function validateConfig(p) {
    const bad=()=>invalid("Invalid plot settings or column names. Check the saved project file.");
    if(!p||!p.config||!p.rows?.[0]||typeof p.mode!=="string"||typeof p.kind!=="string"||
      !Object.hasOwn(kinds,p.mode)||!Object.hasOwn(kinds[p.mode],p.kind))bad();
    const c=p.config, mixed=p.mode==="mixed";
    const keys=mixed?["lower","upper"]:["id","valid","signal",...countKeys];
    for(const key of ["x","y","group",...keys]){
      if(typeof c[key]!=="string"||c[key]&&!Object.hasOwn(p.rows[0],c[key]))bad();
    }
    if(typeof c.reverse!=="boolean")bad();
    if(mixed){
      if(!availableScales[p.kind].includes(c.scale)||!intervals(p.kind).includes(c.interval)||
        !["80","90","95","99"].includes(c.coverage)||typeof c.target!=="string"||!Object.hasOwn(predictionTargets,c.target))bad();
    }else{
      if(!["counts","trials","summary"].includes(c.input)||!["participant","pooled"].includes(c.aggregate)||
        !["none","loglinear"].includes(c.correction))bad();
      if((c.input==="summary")!==isSummary(p.rows))bad();
      if(c.input==="summary"){
        if(Object.entries(summaryConfig(p.rows)).some(([k,v])=>c[k]!==v))bad();
        if(p.rows.length>120||!["","sdt","simulation"].includes(p.example))bad();
      }
      for(const key of ["signalYes","signalNo","answerYes","answerNo"])
        if(typeof c[key]!=="string"||c[key].length>128)bad();
    }
    return p;
  }

  function validate(p) {
    validateConfig(p);
    if(p.mode==="sdt"&&p.config.input==="summary")readSummary(p);
    return p;
  }
  function field(row,key,n) {
    const value=row[key]?.trim();
    if(!value)invalid("Row "+n+" has an empty value in “"+key+"”.");
    return value;
  }
  function number(row,key,n) {
    const value=field(row,key,n),v=Number(value);
    if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)||!Number.isFinite(v)||
      v===0&&/^[+-]?[0.]*[1-9]/.test(value))invalid("Row "+n+" needs a finite decimal number in “"+key+"”.");
    return v;
  }
  function checkRoles(required,optional) {
    if(required.some(k=>!k))invalid("Select all required columns.");
    const keys=required.concat(optional.filter(Boolean));
    if(unique(keys).length!==keys.length)invalid("Use a different column for each role.");
  }
  function analyzeMixed(p) {
    const c=p.config,bounds=c.interval!=="none";
    checkRoles([c.x,c.y,...(bounds?[c.lower,c.upper]:[])],[c.group]);
    const seen=new Set(),warnings=[];
    const cells=p.rows.map((row,i)=>{
      const n=i+2,x=field(row,c.x,n),group=c.group?field(row,c.group,n):"";
      const key=JSON.stringify([x,group]);
      if(seen.has(key))invalid("Row "+n+" duplicates an earlier result. Use one row per item and series.");
      seen.add(key);
      const mean=number(row,c.y,n),lo=bounds?number(row,c.lower,n):null,hi=bounds?number(row,c.upper,n):null;
      if(bounds&&(lo>mean||hi<mean))invalid("The interval in row "+n+" must contain the point estimate. Check the bounds and scale.");
      if(isRatio(c)&&(lo??mean)<=0)invalid("Ratios and interval bounds in row "+n+" must be greater than 0. For log odds, select the logit scale.");
      if(c.scale==="probability"&&((lo??mean)<0||(hi??mean)>1))invalid("Probabilities and interval bounds in row "+n+" must lie between 0 and 1. Check the link function and scale.");
      return {x,group,mean,lo,hi,points:[]};
    });
    if(!p.example)warnings.push("Check the scale, interval type and level. PsyFig plots estimates as supplied, without fitting a model or transforming values.");
    if(p.kind==="mixedPrediction"&&c.target==="unspecified")warnings.push("Choose a prediction target. In nonlinear models, setting random effects to zero generally differs from averaging over their distribution.");
    return {cells,used:cells.length,filtered:0,excluded:0,warnings};
  }

  // Invert the upper normal tail with Newton iterations on log Q(z). For z >= 2
  // use the continued fraction for Q(z)/phi(z) to avoid subtractive cancellation.
  function normalQuantile(yes,no,cache) {
    const small=Math.min(yes,no)/(yes+no);
    if(small===.5)return 0;
    if(!cache.has(small)){
      let z=Math.sqrt(-2*Math.log(2*small));
      for(let step=0;step<9;step++){
        const density=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI);
        let tail;
        if(z<2){
          let term=z,sum=z;
          for(let j=3;j<101;j+=2){
            term*=z*z/j;sum+=term;
            if(Math.abs(term)<1e-17)break;
          }
          tail=.5-density*sum;
        }else{
          let remainder=0;
          for(let k=112;k>=1;k--)remainder=k/(z+remainder);
          tail=density/(z+remainder);
        }
        const delta=Math.log(tail/small)*tail/density;
        z+=delta;
        if(Math.abs(delta)<1e-14)break;
      }
      cache.set(small,z);
    }
    return yes>no?cache.get(small):-cache.get(small);
  }

  // Yes/no measures: Stanislaw & Todorov (1999), doi:10.3758/BF03207704.
  // Add 0.5 to ALL cells before z only (Hautus, 1995, doi:10.3758/BF03203619).
  function analyzeSDT(p) {
    const c=p.config,counts=c.input==="counts",individual=c.aggregate==="participant";
    if(individual&&!c.id)invalid("Select a participant ID column to average across participants. For totals, select “Pool trials”.");
    checkRoles(counts?countKeys.map(k=>c[k]):[c.signal,c.y],[c.id,c.group,c.x,c.valid]);
    if(!counts&&(!c.signalYes||!c.signalNo||!c.answerYes||!c.answerNo||c.signalYes===c.signalNo||c.answerYes===c.answerNo))
      invalid("Use distinct codes for signal and noise, and for yes and no responses.");
    const ids=new Set(),strata=new Map(),warnings=[],cache=new Map();
    let excluded=0,trials=0;
    for(const [i,row] of p.rows.entries()){
      const n=i+2;
      if(c.valid){
        const flag=field(row,c.valid,n).toLowerCase();
        if(["0","false","no","否"].includes(flag)){excluded++;continue;}
        if(!["1","true","yes","是"].includes(flag))invalid("Use 1/0, TRUE/FALSE, yes/no or 是/否 for the validity flag in row "+n+".");
      }
      const x=c.x?field(row,c.x,n):"",group=c.group?field(row,c.group,n):"",id=c.id?field(row,c.id,n):"";
      const key=JSON.stringify([x,group]);
      if(!strata.has(key)){
        if(strata.size>=120)invalid("More than 120 combinations. Check the condition and group columns.");
        strata.set(key,{x,group,people:new Map(),ids:new Set(),totals:[0,0,0,0]});
      }
      const s=strata.get(key),unit=individual?id:"";
      if(id){ids.add(id);s.ids.add(id);}
      if(!s.people.has(unit))s.people.set(unit,[0,0,0,0]);
      const values=s.people.get(unit);
      const add=(k,value)=>{
        trials+=value;
        // Beyond 2^52 the half-cell offset may round to 0 or 1.
        if(!Number.isSafeInteger(trials)||trials>=2**52)invalid("The trial total is too large for reliable calculations. Check the four cell counts.");
        values[k]+=value;s.totals[k]+=value;
      };
      if(counts){
        countKeys.forEach((k,j)=>{
          const v=number(row,c[k],n);
          if(v<0||!Number.isSafeInteger(v))invalid("All four counts in row "+n+" must be nonnegative integers.");
          add(j,v);
        });
      }else{
        const signal=field(row,c.signal,n),answer=field(row,c.y,n);
        if(![c.signalYes,c.signalNo].includes(signal)||![c.answerYes,c.answerNo].includes(answer))
          invalid("Row "+n+" contains an unrecognized stimulus or response code. Check all four codes.");
        add((signal===c.signalYes?0:2)+(answer===c.answerYes?0:1),1);
      }
    }
    if(!strata.size)invalid("No valid trials remain. Check the validity flag.");
    const offset=c.correction==="loglinear" ? .5 : 0;
    const cells=[...strata.values()].map(s=>{
      const points=[];
      let signalMin=Infinity,signalMax=0,noiseMin=Infinity,noiseMax=0,extreme=0,noSignal=0,noNoise=0;
      for(const [id,[hit,miss,fa,cr]] of s.people){
        const signal=hit+miss,noise=fa+cr;
        signalMin=Math.min(signalMin,signal);signalMax=Math.max(signalMax,signal);
        noiseMin=Math.min(noiseMin,noise);noiseMax=Math.max(noiseMax,noise);
        if(!signal)noSignal++;
        if(!noise)noNoise++;
        const boundary=!!((signal&&(!hit||!miss))||(noise&&(!fa||!cr)));
        if(boundary)extreme++;
        const ok=signal>0&&noise>0&&(offset>0||!boundary);
        const zh=ok?normalQuantile(hit+offset,miss+offset,cache):null;
        const zf=ok?normalQuantile(fa+offset,cr+offset,cache):null;
        points.push({id,signal,noise,boundary,h:signal?hit/signal:null,f:noise?fa/noise:null,
          d:ok?zh-zf:null,c:ok?-(zh+zf)/2:null,
          hCalc:signal?(hit+offset)/(signal+2*offset):null,fCalc:noise?(fa+offset)/(noise+2*offset):null});
      }
      // Keep the full sample fixed for each estimate. Never drop a person or impute zero.
      const summary=k=>PsyStats.describe(points.some(v=>v[k]===null)?[]:points.map(v=>v[k]));
      return {x:s.x,group:s.group,n:c.id?s.ids.size:null,totals:s.totals,points,
        audit:[points.length,extreme,noSignal,noNoise,signalMin,signalMax,noiseMin,noiseMax],
        h:summary("h").mean,f:summary("f").mean,hCalc:summary("hCalc").mean,fCalc:summary("fCalc").mean,
        d:summary("d"),c:summary("c")};
    });
    if(excluded)warnings.push("Rows removed by the validity flag: "+excluded);
    if(c.id&&[...strata.values()].some(s=>s.ids.size!==ids.size))
      warnings.push("Participant sets differ across conditions or groups. Summaries use the IDs present in each cell.");
    return finishSDT(p,{cells,warnings,participants:c.id?ids.size:null,used:p.rows.length-excluded,trials,excluded,filtered:0});
  }
  const percent=(n,total)=>n===null?"— / "+total:n+" / "+total+" ("+(100*n/total).toFixed(1)+"%)";
  function finishSDT(p,a) {
    const {cells,warnings}=a,individual=p.config.aggregate==="participant";
    const sum=i=>cells.some(s=>s.audit[i]===null)?null:cells.reduce((n,s)=>n+s.audit[i],0);
    a.units=sum(0);a.extremes=sum(1);a.missingSignal=sum(2);a.missingNoise=sum(3);
    if(a.extremes)warnings.push("Units with a raw rate of 0 or 1: "+percent(a.extremes,a.units)+
      (p.config.correction==="loglinear"?". Add 0.5 to every cell for d′ and c only.":". Without correction, d′ and c are unavailable for affected conditions."));
    if(a.missingSignal||a.missingNoise)warnings.push("Missing signal trials prevent H. Missing noise trials prevent FA. Either prevents d′ and c. Affected estimates are unavailable for the full condition.");
    if(!individual)warnings.push("Pooled estimates weight trials and can differ from the mean of individual estimates.");
    if(individual&&cells.some(s=>s.n===1))warnings.push("A 95% t interval requires at least two participants.");
    if(p.config.input==="summary"&&new Set(cells.map(s=>s.n)).size>1)warnings.push("Sample sizes differ between rows.");
    const operating=cells.filter(s=>s.h!==null&&s.f!==null);
    if(p.kind==="operating"&&unique(operating.map(s=>s.h+","+s.f)).length<operating.length)
      warnings.push("Some operating points overlap. Check the table.");
    return a;
  }

  function diagnostics(p,a) {
    if(p?.mode!=="sdt")return "";
    const esc=PsyPlot.esc, c=p.config;
    const start='<details class="sdt-diagnostics"';
    const title="Signal detection checks";
    if(!a?.cells?.[0]?.audit){
      try{a=analyze(p);}catch(err){
        return start+' open><summary>'+title+'</summary><p class="note">'+esc(err.message)+'</p></details>';
      }
    }
    const saved=c.input==="summary", individual=c.aggregate==="participant";
    const level=individual?"Participant × condition":"Pooled conditions";
    const method=individual?"Calculate within each participant and condition, then average with equal weights.":"Pool counts within each condition before calculating rates and z scores.";
    const correction=c.correction==="loglinear"?"Add 0.5 to all four counts in every unit for d′ and c only.":"No correction. A rate of 0 or 1 prevents finite d′ and c.";
    const missing="A dash marks unavailable values. Without signal trials H is unavailable, without noise trials FA is unavailable, and either gap prevents d′ and c. Estimates never silently omit participants.";
    const source=saved?"Saved estimates. Individual records and unreported diagnostics cannot be recovered from totals.":
      c.input==="trials"?"Trial data":c.id?"Participant counts":"Aggregate counts";
    const counts=percent(a.extremes,a.units);
    const head=title+" · Extreme rates "+counts;
    let html=start+'><summary>'+esc(head)+'</summary><p class="note">'+esc(source+" · "+level+" · "+method+" "+correction)+'</p>';
    html+='<p class="note">'+esc("Units with H or FA equal to 0 or 1, counted once: "+counts+
      " · No signal "+(a.missingSignal??"—")+" · No noise "+(a.missingNoise??"—"))+'</p>';
    const table=(header,rows)=>'<div class="table-scroll"><table><thead><tr>'+header.map(h=>'<th>'+esc(h)+'</th>').join("")+
      '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v??"—")+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
    const name=s=>[s.x,s.group].filter(Boolean).join(" · ")||"Overall";
    const range=(lo,hi)=>lo===null?"—":lo===hi?String(lo):lo+"–"+hi;
    const span=i=>a.cells.some(s=>s.audit[i]===null)?"—":range(
      Math.min(...a.cells.map(s=>s.audit[i])),Math.max(...a.cells.map(s=>s.audit[i+1])));
    const sum=i=>a.cells.reduce((n,s)=>n+s.totals[i]+s.totals[i+1],0);
    html+='<p class="note">'+esc("Signal trials "+sum(0)+" · Noise trials "+sum(2)+
      " · Per unit (signal / noise) "+span(4)+" / "+span(6))+'</p>';
    const rates=s=>[s.h,s.f,s.hCalc,s.fCalc].map(v=>format(v,4));
    const columns=["Raw H","Raw FA","H for z","FA for z"];
    html+=table(["Condition / group","n","Signal","Noise","Signal per unit","Noise per unit","Extreme","No signal","No noise",
      ...columns,"d′","c"],a.cells.map(s=>{
        const [n,boundary,noSignal,noNoise,minS,maxS,minN,maxN]=s.audit;
        return [name(s),s.n,s.totals[0]+s.totals[1],s.totals[2]+s.totals[3],range(minS,maxS),range(minN,maxN),
          percent(boundary,n),noSignal,noNoise,...rates(s),format(s.d.mean,4),format(s.c.mean,4)];
      }));
    html+='<p class="note">'+esc("H = hit rate. FA = false alarm rate. The z columns show rates after the selected correction. For participant means the z transform precedes averaging. "+missing)+'</p>';
    if(!saved&&individual){
      // Bound the rendered DOM and show incomplete records first.
      const limit=500,rows=[];
      for(const incomplete of [true,false])for(const s of a.cells)for(const v of s.points){
        if(rows.length>=limit)break;
        if((v.d===null)!==incomplete)continue;
        rows.push([name(s),v.id,v.signal,v.noise,...rates(v),format(v.d,4),format(v.c,4)]);
      }
      html+='<details><summary>'+esc("Participant details, unavailable estimates first "+rows.length+" / "+a.units)+'</summary>'+
        table(["Condition / group","ID","Signal","Noise",...columns,"d′","c"],rows)+'</details>';
    }
    return html+'</details>';
  }

  function analyze(p) {
    validateConfig(p);
    const a=p.mode==="mixed"?analyzeMixed(p):p.config.input==="summary"?readSummary(p):analyzeSDT(p);
    a.groups=unique(a.cells.map(s=>s.group));a.xLevels=unique(a.cells.map(s=>s.x));
    if(a.cells.length>120||a.groups.length>6)invalid("Filter the data to at most 120 combinations and 6 series.");
    if(p.kind==="random")a.cells.sort((u,v)=>u.mean-v.mean);
    if(p.config.reverse){a.cells.reverse();a.xLevels.reverse();}
    return a;
  }

  const common={term:["Term","項"],group:["Group","群"],level:["Level","水準"],condition:["Condition","条件"]};
  const demoTerms={training:["Training","訓練"],time:["Time","時点"],interaction:["Training × time","訓練 × 時点"],
    baseline:["Baseline","ベースライン"],neutral:["Neutral","中性"],related:["Related","関連"],distinctive:["Distinctive","弁別的"],
    control:["Control","統制"],pre:["Pretest","事前"],post:["Posttest","事後"]};
  function entries(p,a) {
    const c=p.config;
    return unique([c.x,c.group,...a.xLevels,...a.groups].filter(Boolean)).map(k=>{
      const pair=Object.hasOwn(p.labels,k)?p.labels[k]:
        Object.hasOwn(common,k)?common[k]:
        p.example===p.mode&&Object.hasOwn(demoTerms,k)?demoTerms[k]:
        [/\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(k)?"":k,
          /^[.0-9+% /-]+$/.test(k)||p.kind==="random"&&a.xLevels.includes(k)?k:""];
      return [k,...pair];
    });
  }
  function format(value,digits) {
    if(value===null)return "—";
    const rounded=value.toFixed(digits);
    return Number(rounded)===0&&value!==0?value.toExponential(2):rounded;
  }
  function bounds(cell,precision) {
    let d=precision;
    while(d<12&&cell.lo<cell.hi&&format(cell.lo,d)===format(cell.hi,d))d++;
    const show=d===12?String:n=>format(n,d);
    return "["+show(cell.lo)+", "+show(cell.hi)+"]";
  }
  function build(p,a,language=p.lang) {
    const c=p.config,ja=language==="ja",zh=p.lang==="zh"&&language==="zh",j=Number(ja);
    const t=(en,jp,cn)=>zh?cn:ja?jp:en,output=zh?3:j+1;
    const custom=pair=>zh?p.zhText(pair[0],pair[1]):pair[j].trim();
    const keys=entries(p,a),dict=new Map();
    for(const [key,en,jp] of keys){
      if(zh)dict.set(key,en||jp?p.zhText(en,jp):p.zhText(key,""));
      else dict.set(key,(ja?jp:en)||key);
    }
    const label=k=>dict.get(k)??k;
    const missing=zh?[]:keys.filter(row=>!row[j+1]).map(row=>row[0]);
    if(!zh&&!p.title[j].trim()&&p.title[1-j].trim())missing.push("Custom title");
    if(!zh&&!p.note[j].trim()&&p.note[1-j].trim())missing.push("Additional note");
    const table=p.view==="table",mixed=p.mode==="mixed",fmt=n=>format(n,p.precision);
    const number=(table?t("Table ","表","表 "):t("Figure ","図","图 "))+p.number;
    const tag=p.example?t("Simulated data","シミュレーションデータ","模拟数据"):"";
    const notes=tag?[tag+t(".","。","。")]:[];
    const rowNames=s=>[...(c.x?[label(s.x)]:[]),...(c.group?[label(s.group)]:[]),...(!c.group&&!c.x?[t("Overall","全体","总体")]:[])];
    const headers=[...(c.x?[label(c.x)]:[]),...(c.group?[label(c.group)]:[]),...(!c.group&&!c.x?[t("Condition","条件","条件")]:[])];
    const numericStart=headers.length;
    let title,rows,numeric,y="",interval="";
    if(mixed){
      const prediction=p.kind==="mixedPrediction",random=p.kind==="random";
      title=prediction?t("Mixed-model Predictions","混合効果モデルの予測値","混合效应模型的预测值"):
        random?t("Conditional Random Effects","ランダム効果の条件付き推定値","随机效应的条件估计值"):t("Fixed Effects of the Mixed Model","混合効果モデルの固定効果","混合效应模型的固定效应");
      y=random&&c.scale==="logit"?t("Deviation (logit)","偏差（ロジット）","偏差（Logit）"):scales[c.scale][output];
      if(c.interval!=="none")interval=c.coverage+"%"+t(" ",""," ")+intervalNames[c.interval][output];
      const names={ci:"confidence",cri:"credible",pi:"prediction"};
      const intervalText=interval?t(" with "+c.coverage+"% "+names[c.interval]+" intervals","および"+interval,"及其 "+interval):"";
      notes.push(t("Supplied estimates"+intervalText+".","外部モデルの推定値"+intervalText+"。","外部模型的估计值"+intervalText+"。"));
      if(prediction)notes.push(predictionTargets[c.target][output]);
      if(random)notes.push(t("Deviations from the fixed effects, ordered by estimate.","固定効果からの偏差を推定値順に表示。","相对于固定效应的偏差按估计值排序。"));
      if(isRatio(c)&&!table)notes.push(t("Log axis. The reference is 1.","対数軸。基準値は1。","采用对数坐标轴，参考值为 1。"));
      headers.push(y,...(interval?[interval]:[]));
      rows=a.cells.map(s=>[...rowNames(s),fmt(s.mean),...(interval?[bounds(s,p.precision)]:[])]);
      numeric=[["term_or_level","group","estimate","lower","upper","kind","scale","interval","coverage_pct","prediction_target"],
        ...a.cells.map(s=>[s.x,s.group,s.mean,s.lo,s.hi,p.kind,c.scale,c.interval,interval?Number(c.coverage):"",prediction?c.target:""])];
    }else{
      const individual=c.aggregate==="participant",useCI=individual&&!table&&p.kind==="indices"&&a.cells.some(s=>s.d.lo!==null);
      title=table?t("Signal Detection Measures","信号検出指標","信号检测指标"):p.kind==="rates"?t("Hit and False Alarm Rates","ヒット率と誤警報率","命中率与虚报率"):
        p.kind==="operating"?t("Operating Points in ROC Space","ROC 空間の動作点","ROC 空间中的操作点"):t("Sensitivity and Response Criterion","感度と反応基準","敏感性与反应判准");
      notes.push(individual?t("Equal-weight participant means.","参加者ごとの指標の等重み平均。","先计算每位参与者的指标，再等权平均。"):t("Trials pooled within each condition.","条件内の全試行を合算。","合并各条件内的全部试次。"));
      if(useCI)notes.push(t("Bars show 95% t intervals across participants for n ≥ 2.","n ≥ 2 では参加者間の95%信頼区間（t 分布）を表示。","当 n ≥ 2 时，误差线表示基于参与者间变异和 t 分布计算的 95% 置信区间。"));
      if(table||p.kind!=="indices")notes.push(t("H and FA are observed hit and false alarm rates.","H と FA は補正前のヒット率と誤警報率。","H 和 FA 分别表示未经校正的命中率和虚报率。"));
      if(table||p.kind==="indices")notes.push(c.correction==="loglinear"?
        t("Equal-variance Gaussian d′ and c use 0.5 added to every cell.","等分散正規モデルの d′ と c は全セルに0.5を加えて算出。","四格计数各加 0.5 后，按等方差正态模型计算 d′ 和 c。"):
        t("Equal-variance Gaussian d′ and c use uncorrected rates.","等分散正規モデルの d′ と c は補正なしで算出。","按等方差正态模型用未经校正的比率计算 d′ 和 c。"));
      if(!table&&p.kind==="operating")notes.push(t("Each point represents one condition. The diagonal marks H = FA.","各点は一つの条件を示す。対角線は H = FA。","每个点代表一个条件。对角线表示 H = FA。"));
      if(a.cells.some(s=>table||p.kind==="indices"?s.d.mean===null:s.h===null||s.f===null))
        notes.push(t("A dash marks an unavailable estimate. A missing rate never leads to a smaller analysis sample.","算出できない指標はダッシュで示し、欠測のある参加者を除外して再計算していない。","横线表示无法估计。未因比率缺失而剔除参与者重新计算。"));
      headers.push(...(c.id?["n"]:[]),"H","FA","d′","c");
      rows=a.cells.map(s=>[...rowNames(s),...(c.id?[String(s.n)]:[]),fmt(s.h),fmt(s.f),fmt(s.d.mean),fmt(s.c.mean)]);
      const summary=v=>[v.mean,v.lo,v.hi];
      numeric=[[...summaryColumns,...auditColumns,"sdt_kind","sdt_view"],
        ...a.cells.map(s=>[s.x,s.group,s.n,...s.totals,s.h,s.f,s.hCalc,s.fCalc,...summary(s.d),...summary(s.c),c.aggregate,c.correction,...s.audit,p.kind,table?"table":"figure"])];
    }
    numeric.forEach((row,i)=>row.push(i===0?"data":p.example?"simulated":"imported"));
    title=custom(p.title)||title;
    const extra=custom(p.note);
    if(extra)notes.push(extra);
    const note=t("Note. ","注．","注：")+notes.join(t(" ","",""));
    return {number,title,note,tag,label,missing,interval,x:label(c.x),y,unit:1,numericStart,numeric,rowNames,
      table:{number,title,note,lang:language,headers,rows,numericStart}};
  }

  function controls(p) {
    const c=p.config,mixed=p.mode==="mixed",esc=PsyPlot.esc,cols=Object.keys(p.rows[0]);
    const select=(key,title,options)=>'<label class="row"><span>'+title+'</span><select data-expert="'+key+'">'+options.map(([v,name])=>
      '<option value="'+esc(v)+'"'+(v===c[key]?' selected':'')+'>'+esc(name)+'</option>').join("")+'</select></label>';
    const column=(key,title,required=true)=>select(key,title,[["",required?"Select column":"None"],...cols.map(k=>[k,k])]);
    const pair=(name,left,right)=>{
      const input=(k,key)=>'<input maxlength="128" aria-label="'+key+'" data-expert="'+k+'" value="'+esc(c[k])+'">';
      return '<div class="row"><span>'+left+' / '+right+'</span>'+input(name+"Yes",left+" code")+input(name+"No",right+" code")+'</div>';
    };
    const tip=text=>'<p class="note" style="font-size:12px">'+text+'</p>';
    const descriptions={fixed:"Fixed effects",mixedPrediction:"Model predictions",random:"Random effects",
      indices:"d′ and c (sensitivity and criterion)",rates:"Rates of hits and false alarms",operating:"ROC points by condition"};
    const buttons=Object.entries(kinds[p.mode]).map(([kind,[name,path,points]])=>
      '<button data-expert-kind="'+kind+'" title="'+descriptions[kind]+'" aria-label="'+descriptions[kind]+'" class="'+(p.kind===kind?"on":"")+'" aria-pressed="'+(p.kind===kind)+'">'+
      '<svg viewBox="0 0 40 28" aria-hidden="true"><path d="'+path+'" fill="none" stroke="currentColor" stroke-width="1.4"/>'+
      points.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.1" fill="currentColor"/>').join("")+'</svg>'+name+'</button>').join("");
    let html='<section><div class="section-title">'+(mixed?"Mixed-effects model":"Signal detection (yes/no)")+'</div><div class="kinds">'+buttons+'</div></section>';
    html+='<section><div class="section-title">'+(mixed?"Model results":"Data columns")+'<button class="mini" data-expert-order>Reverse order</button></div>';
    if(!mixed&&c.input==="summary"){
      html+=tip("Saved SDT estimates. Scale, aggregation and correction are locked. To recalculate, import individual records or explicitly pool the original totals.");
    }else if(mixed){
      const prediction=p.kind==="mixedPrediction",random=p.kind==="random";
      html+=column("x",prediction?"Condition":random?"Level ID":"Term")+column("group","Series",false)+column("y","Estimate")+
        select("scale","Scale",availableScales[p.kind].map(k=>[k,scales[k][0]]))+
        (prediction?select("target","Target",Object.entries(predictionTargets).map(([k,v])=>[k,v[0]])):"")+
        select("interval","Interval",intervals(p.kind).map(k=>[k,intervalNames[k][0]]));
      if(c.interval!=="none")html+=select("coverage","Level",["80","90","95","99"].map(v=>[v,v+"%"]))+column("lower","Lower")+column("upper","Upper");
      html+=tip(prediction?"Plot predictions by category. Conditional predictions use the supplied random effects. Marginal predictions average over their distribution. Report the values of other covariates.":
        random?"Import deviations from the fixed effects for one slope or intercept at a time. Rows are sorted by estimate.":
        isRatio(c)?"Supply positive ratios and bounds on the same scale. The log axis has a reference line at 1.":"Use the same scale for coefficients and bounds. The reference line is at 0. Describe contrast coding in the figure note.");
      if(p.example==="mixed")html+=tip("Switching plots loads the corresponding simulated results.");
    }else{
      html+=select("input","Input",[["counts","Cell counts"],["trials","Trial data"]])+column("id","Participant ID",c.aggregate==="participant")+
        column("x","Condition",false)+column("group","Group",false);
      if(c.input==="counts")html+=countKeys.map((k,i)=>column(k,["Hits","Misses","False alarms","Correct rejections"][i])).join("");
      else html+=column("signal","Stimulus")+pair("signal","Signal","Noise")+column("y","Response")+pair("answer","Yes","No")+
        tip("Both columns must be binary. Code the participant’s yes/no response independently of its accuracy.");
      html+=column("valid","Valid",false)+'</section><section><div class="section-title">Calculation</div>'+
        select("aggregate","Summary",[["participant","Participant mean"],["pooled","Pool trials"]])+
        select("correction","Correction",[["loglinear","Add 0.5 per cell"],["none","None (0 < p < 1)"]])+
        tip("The equal-variance Gaussian model requires both signal and noise trials for each estimate. Correction applies only to d′ and c. Rates show observed proportions.")+
        '<details><summary>Measures and assumptions</summary>'+
        tip("d′ = z(H) − z(FA) and c = −[z(H) + z(FA)] / 2. A positive c indicates a conservative criterion. Participant means give equal weight to each person’s estimates. Pooling combines trials within each condition.")+
        tip("Use the same task and definition of “yes” for signal and noise trials. A single criterion gives one operating point, insufficient to estimate an empirical ROC curve or its area (AUC).")+'</details>';
    }
    return html+'</section>';
  }
  function bind(container,p,changed) {
    const c=p.config;
    for(const node of container.querySelectorAll("[data-expert]")){
      node.onchange=()=>{
        const key=node.dataset.expert;
        c[key]=node.value.trim();
        if(["x","group","id","input"].includes(key))delete p.order;
        changed();
      };
    }
    container.querySelector("[data-expert-order]").onclick=()=>{c.reverse=!c.reverse;changed();};
    for(const node of container.querySelectorAll("[data-expert-kind]")){
      node.onclick=()=>{
        const kind=node.dataset.expertKind;
        if(p.mode==="mixed"&&p.kind!==kind){
          if(p.example==="mixed"){
            const demo=example("mixed",kind);
            p.rows=demo.rows;p.config=demo.config;
          }else{
            if(!availableScales[kind].includes(c.scale))c.scale=availableScales[kind][0];
            if(!intervals(kind).includes(c.interval))c.interval="ci";
          }
        }
        p.kind=kind;p.view="figure";changed();
      };
    }
  }

  // Shared horizontal interval panels for signed coefficients, ratios, d′ and c.
  // A ratio has a multiplicative scale, including its reference and tick positions.
  function axis(values,log,probability,budget) {
    if(probability)return {at:x=>x,ticks:(budget>=14?[0,.25,.5,.75,1]:[0,.5,1]).map(v=>[v,String(v)])};
    let low=Math.min(0,...values),high=Math.max(0,...values);
    if(!Number.isFinite(high-low)||high-low>1e12)invalid("The range is too wide. Try different units.");
    if(high===low){low=-1;high=1;}
    const gap=(high-low)/(budget>19?5:budget>12?3:2);
    if(gap<1e-12)invalid("The range is too narrow. Try different units.");
    const base=10**Math.floor(Math.log10(gap));
    const step=base*[1,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*base>=gap);
    const start=Math.floor(low/step+1e-10),stop=Math.ceil(high/step-1e-10);
    const at=v=>(v/step-start)/(stop-start);
    const ticks=[];
    for(let i=start;i<=stop;i++){
      const v=i*step;
      const actual=log?10**v:v;
      if(!Number.isFinite(actual)||log&&actual===0)invalid("The ratio range is too wide. Check the estimates and bounds.");
      const display=n=>String(Number(n.toPrecision(log?3:9))).replace("-","−");
      ticks.push([v,display(actual)]);
    }
    if(unique(ticks.map(v=>v[1])).length!==ticks.length)invalid("The ratios are too close to 1 to label. Try a different scale.");
    return {at,ticks};
  }
  function draw(p,a,l) {
    if(p.kind==="mixedPrediction"){
      const c=p.config;
      return PsyPlot.draw({...p,kind:"dot",view:"figure",limits:["",""],full:c.scale==="probability",
        config:{...c,binary:c.scale==="probability"}},a,l);
    }
    const {wrap,measure,palettes}=PsyPlot;
    const slide=p.style==="slide",mixed=p.mode==="mixed",ja=p.lang==="ja",zh=p.lang==="zh";
    const t=(en,jp,cn)=>zh?cn:ja?jp:en;
    const w=slide?960:p.width*72/25.4,pad=slide?36:8,s=slide?20:p.fontSize||(w<320?8.5:10.5);
    const colors=palettes[p.palette],ink="#192230",muted="#4c5866",grid="#dce2e6",shapes=[];
    const fail=()=>invalid("The plot is too crowded. Shorten the labels, use fewer conditions, widen the figure or switch to a table.");
    function text(x,y,str,align="middle",size=s,bold=false,color=ink,angle=0) {
      if(!slide)size=Math.max(8,size);
      const width=measure(str,size,bold)*1.05+1;
      shapes.push({type:"text",x,y,text:str,align,size,bold,color,width,angle});
    }
    function line(x1,y1,x2,y2,color=ink,weight=.08*s,dash=false){
      shapes.push({type:"line",x1,y1,x2,y2,color,weight,dash});
    }
    function point(x,y,index,marker=index){
      const color=colors[index%colors.length],r=s*.34;
      const paint={fill:marker%2?"#ffffff":color,color,weight:s*.13};
      if(marker%4<2)shapes.push({type:"circle",x,y,r,...paint});
      else shapes.push({type:"rect",x:x-r,y:y-r,w:r*2,h:r*2,...paint});
      if(marker>=4)line(x-r*1.7,y,x+r*1.7,y,color,s*.1);
    }
    let top=pad;
    const footSize=slide?15:Math.max(s*.86,8),foot=slide?wrap(l.note,footSize,w-2*pad):[];
    const end=slide?540-pad*.7-foot.length*footSize*1.3:0;
    if(slide){
      for(const str of wrap(l.title,28,w-2*pad,true)){
        text(pad,top+14,str,"start",28,true);
        top+=35;
      }
      top+=s*.65;
    }
    const names=a.cells.map(cell=>l.rowNames(cell).join(" · ")+(p.kind==="operating"&&(cell.h===null||cell.f===null)?" —":""));
    const n=names.length;
    let contentBottom;
    if(p.kind==="operating"){
      if(n>6)invalid("The ROC plot can show up to 6 condition combinations. Use fewer conditions or switch to Rates.");
      const legendBelow=!slide&&w<29*s;
      const columns=legendBelow?(w/s<21?1:2):1;
      const legendW=legendBelow?(w-2*pad)/columns:Math.min(w*.37,Math.max(...names.map(str=>measure(str,s)))+s*2.2);
      const legends=names.map(str=>wrap(str,s,legendW-1.95*s));
      const legendH=legends.reduce((h,v)=>h+(v.length*1.18+.72)*s,0);
      const size=legendBelow?w-2*pad-6*s:Math.min(w-2*pad-legendW-7*s,slide?end-top-4.2*s:w*.58);
      if(size<8*s||(!legendBelow&&legendH>size+1.3*s))fail();
      const left=legendBelow?pad+4.8*s:(w-size-legendW+2.5*s)/2,right=left+size,bottom=top+s*.7+size;
      for(const f of size<11*s?[0,.5,1]:[0,.25,.5,.75,1]){
        const x=left+f*size,y=bottom-f*size;
        if(p.grid!==false&&f>0){line(x,bottom-size,x,bottom,grid,s*.06);line(left,y,right,y,grid,s*.06);}
        line(x,bottom,x,bottom+s*.28);line(left-s*.28,y,left,y);
        text(x,bottom+s*1.07,String(f));text(left-s*.61,y,String(f),"end");
      }
      line(left,bottom-size,left,bottom);line(left,bottom,right,bottom);
      line(left,bottom,right,bottom-size,muted,s*.08,true);
      text(left+size/2,bottom+2.55*s,t("False alarm rate (FA)","誤警報率（FA）","虚报率（FA）"));
      text(left-3.95*s,bottom-size/2,t("Hit rate (H)","ヒット率（H）","命中率（H）"),"middle",s,false,ink,-90);
      let cursor=legendBelow?bottom+3.8*s:bottom-(size+legendH)/2;
      a.cells.forEach((cell,i)=>{
        if(cell.h!==null&&cell.f!==null)point(left+cell.f*size,bottom-cell.h*size,i);
        const anchor=legendBelow?pad+(i%columns)*legendW+.7*s:right+2*s;
        point(anchor,cursor+legends[i].length*.59*s,i);
        legends[i].forEach((str,k)=>text(anchor+1.05*s,cursor+(k+.5)*1.18*s,str,"start"));
        if(i%columns===columns-1||i===n-1){
          const count=Math.max(...legends.slice(i-i%columns,i+1).map(lines=>lines.length));
          cursor+=s*(count*1.18+.72);
        }
      });
      contentBottom=legendBelow?cursor:bottom+3.4*s;
    }else{
      const rates=p.kind==="rates",log=isRatio(p.config);
      const panels=mixed?[[null,l.y]]:rates?[["h",t("Hit rate","ヒット率","命中率")],["f",t("False alarm rate","誤警報率","虚报率")]]:
        [["d",t("Sensitivity (d′)","感度（d′）","敏感性（d′）")],["c",t("Criterion (c)","反応基準（c）","判准（c）")]];
      const values=l.table.rows.map(row=>row.slice(l.numericStart).join("  "));
      const textWidth=mixed?Math.max(...values.map(x=>measure(x,s*.9)),measure(l.interval,s*.9,true)):0;
      const numericWidth=mixed&&w>=395&&textWidth<w*.35?textWidth+s*1.5:0;
      const stacked=!mixed&&w<27*s;
      const labelWidth=Math.min(w*(mixed||stacked ? .32 : .255),Math.max(...names.map(x=>measure(x,s)))+s*.25);
      const rows=names.map(name=>wrap(name,s,labelWidth));
      const left=pad+labelWidth+1.45*s,right=w-pad-numericWidth-s*1.2;
      const gap=3.2*s,panelWidth=stacked?right-left:(right-left-gap*(panels.length-1))/panels.length;
      if(panelWidth<5*s)fail();
      const titles=panels.map(([key,title])=>{
        const available=panelWidth+1.6*s;
        if(!mixed&&!ja&&!zh&&measure(title,s,true)>available&&title.includes(" ("))
          return title.split(/ (?=\()/);
        return wrap(title,s,available,true);
      });
      const headerH=(Math.max(...titles.map(v=>v.length))*1.22+.72)*s;
      const rowHeights=rows.map(r=>Math.max(1.85,r.length*1.18+.42)*s);
      const minH=rowHeights.reduce((x,y)=>x+y,0);
      const plotHeight=slide?end-top-headerH-2.5*s:Math.max(.31*w,minH,8.4*s);
      if(plotHeight<minH-.1)fail();
      const start=top+headerH,bottom=start+plotHeight;
      let cursor=start;
      const yPositions=rows.map((row,i)=>{
        const rowH=rowHeights[i]+(plotHeight-minH)/n,y=cursor+rowH/2;
        if(numericWidth)text(w-pad,y,values[i],"end",s*.9);
        cursor+=rowH;
        return y;
      });
      if(numericWidth)text(w-pad,start-1.24*s,l.interval?t("Estimate  ","推定値  ","估计值  ")+l.interval:t("Estimate","推定値","估计值"),"end",s*.9,true);
      panels.forEach(([key],j)=>{
        const x0=left+(stacked?0:j*(gap+panelWidth)),x1=x0+panelWidth;
        const dy=stacked?j*(plotHeight+headerH+2.45*s):0;
        if(stacked||!j)rows.forEach((row,index)=>row.forEach((str,k)=>
          text(pad+labelWidth,yPositions[index]+dy+(k-(row.length-1)/2)*1.18*s,str,"end")));
        titles[j].forEach((str,i)=>text((x0+x1)/2,start+dy-s*(1.24+(titles[j].length-1-i)*1.22),str,"middle",s,true));
        const cells=a.cells.map(cell=>mixed?cell:rates?{mean:cell[key],lo:null,hi:null}:cell[key]);
        const transform=v=>log?Math.log10(v):v;
        const limits=cells.filter(v=>v.mean!==null).flatMap(v=>[transform(v.lo??v.mean),transform(v.hi??v.mean)]);
        const scale=axis(limits,log,rates,panelWidth/s);
        const pos=v=>x0+panelWidth*scale.at(v);
        let before=-Infinity;
        for(const [v,label] of scale.ticks){
          const x=pos(v),half=measure(label,Math.max(8,s*.91))*.5;
          if(x-half<before+s*.28||x+half>w-pad+1||x-half<pad+labelWidth-s*.4)fail();
          before=x+half;
          if(v===0&&!rates)line(x,start+dy,x,bottom+dy,muted,s*.085,true);
          else if(p.grid!==false)line(x,start+dy,x,bottom+dy,grid,s*.062);
          line(x,bottom+dy,x,bottom+dy+.29*s);
          text(x,bottom+dy+1.07*s,label,"middle",s*.91);
        }
        line(x0,bottom+dy,x1,bottom+dy);
        cells.forEach((v,i)=>{
          if(v.mean===null){text((x0+x1)/2,yPositions[i]+dy,"—","middle",s,false,muted);return;}
          const g=mixed?a.groups.indexOf(a.cells[i].group):j;
          const y=yPositions[i]+dy,color=colors[g];
          if(v.lo!==null&&v.hi!==null){
            const lo=pos(transform(v.lo)),hi=pos(transform(v.hi));
            line(lo,y,hi,y,color,.135*s);
            for(const x of [lo,hi])line(x,y-.29*s,x,y+.29*s,color,.115*s);
          }
          point(pos(transform(v.mean)),y,g,mixed?g:j*3);
        });
      });
      contentBottom=bottom+s*1.9+(stacked?plotHeight+headerH+2.45*s:0);
    }
    if(slide)foot.forEach((str,i)=>text(pad,end+footSize*(.8+1.3*i),str,"start",footSize,false,muted));
    else if(l.tag){text(w-pad,contentBottom+.75*footSize,l.tag,"end",footSize,false,muted);contentBottom+=1.35*footSize;}
    const h=slide?540:contentBottom+pad;
    if(!Number.isFinite(h)||h>1900)fail();
    return {w,h,shapes,lang:p.lang,title:l.title,note:l.note};
  }
  globalThis.PsyExpert={example,configure,analyze,build,draw,controls,bind,validate,entries,isSummary,fromSummary,fromTotals,diagnostics};
})();
