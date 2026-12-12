(function () {
  "use strict";
  // Design projects share the project wrapper with datasets, but contain no observations.
  const names={flow:"Procedure flowchart",timeline:"Trial timeline",prediction:"Theoretical predictions"};
  const event=(en,ja,a="",b="")=>({title:[en,ja],detail:[a,b]});
  const phase=(ms,...texts)=>({...event(...texts),ms});
  function example(kind){
    if(!Object.hasOwn(names,kind))throw Error("Select a procedure flowchart, trial timeline or theoretical predictions.");
    const p=PsyData.make([{diagram:kind}],names[kind],kind,"design");
    p.kind=kind;
    if(kind==="flow"){
      p.title=["Experimental Procedure","実験の流れ"];
      p.note=["Participants are randomly assigned to one study condition.","参加者はいずれかの学習条件に無作為に割り当てられる。"];
      p.diagram={steps:[
        event("Instructions","教示"),
        {...event("Read words","単語を読む","24 items","24 語"),alt:event("Hear words","単語を聞く","24 items","24 語")},
        event("Distractor task","妨害課題","2 min","2 分"),
        event("Recognition test","再認テスト","24 old and 24 new words","旧語 24 語と新語 24 語")
      ]};
    }else if(kind==="timeline"){
      p.title=["Time Course of a Trial","1 試行の流れ"];
      p.diagram={steps:[
        phase(500,"Fixation","注視点","+","+"),
        phase(200,"Prime","プライム","BOOK","BOOK"),
        phase(300,"Blank","空白"),
        phase(500,"Target","ターゲット","PAGE","PAGE"),
        phase(1500,"Response window","反応受付")
      ]};
    }else{
      p.title=["Predicted Recall by Delay and Study Strategy","保持間隔と学習方略別の予測再生率"];
      p.diagram={x:["Retention interval","保持間隔"],y:["Predicted recall (%)","予測再生率（%）"],
        levels:[["Immediate","直後"],["1 day","1 日後"],["1 week","1 週間後"]],
        series:[{title:["Retrieval","検索練習"],values:[80,72,65]},{title:["Restudy","再学習"],values:[85,59,42]}],
        bounds:[0,100]};
    }
    return p;
  }

  function validate(p){
    const check=(ok,message)=>{if(!ok)throw Error(message||"Invalid diagram format. Reopen the project file.");};
    check(p && p.mode==="design" && p.view==="figure" && typeof p.kind==="string" &&
      Object.hasOwn(names,p.kind) && (p.example==="" || p.example===p.kind));
    const d=p.diagram;
    check(d && typeof d==="object" && !Array.isArray(d));
    const clean=v=>typeof v==="string" && !/[\u0000-\u001f\u007f\uD800-\uDFFF\uFFFE\uFFFF]/u.test(v);
    check(clean(p.name)&&p.name.trim(),"Enter a project name.");
    function pair(v,field,optional=false,limit=120){
      check(Array.isArray(v)&&v.length===2 && v.every(s=>clean(s)&&s.length<=limit),
        field+" requires two single-line fields of up to "+limit+" characters each.");
      check(optional||v.some(s=>s.trim()),"Enter “"+field+"” in at least one language.");
    }
    pair(p.title,"Figure title",false,240);
    pair(p.note,"Figure note",true,512);
    if(p.kind==="prediction"){
      pair(d.x,"X-axis label");pair(d.y,"Y-axis label");
      check(Array.isArray(d.levels)&&d.levels.length>=2&&d.levels.length<=12,"Use 2–12 conditions.");
      check(Array.isArray(d.series)&&d.series.length>=1&&d.series.length<=4,"Use 1–4 series.");
      const number=n=>Number.isFinite(n)&&Math.abs(n)<=1e10;
      check(Array.isArray(d.bounds)&&(!d.bounds.length || d.bounds.length===2 && d.bounds.every(number) &&
        d.bounds[1]-d.bounds[0]>=1e-10),"Enter both y-axis limits in ascending order or leave both blank.");
      d.levels.forEach((v,i)=>pair(v,"Condition "+(i+1)));
      d.series.forEach((r,i)=>{
        pair(r?.title,"Series "+(i+1));
        check(Array.isArray(r.values)&&r.values.length===d.levels.length&&r.values.every(number),
          "Series "+(i+1)+" needs one finite predicted value per condition.");
        check(!d.bounds.length||r.values.every(n=>d.bounds[0]<=n&&n<=d.bounds[1]),"Widen the y-axis range to include all predicted values.");
      });
      for(const [group,label] of [[d.levels,"Condition"],[d.series.map(r=>r.title),"Series"]])
        for(const j of [0,1]){
          const labels=group.map(pair=>pair[j].trim()).filter(Boolean);
          check(new Set(labels).size===labels.length,label+" names must be unique.");
        }
    }else{
      check(Array.isArray(d.steps)&&d.steps.length>=2&&d.steps.length<=12,"Use 2–12 stages.");
      const stage=(s,field)=>{pair(s?.title,field);pair(s.detail,field+" details",true);};
      d.steps.forEach((s,i)=>{
        const field="Stage "+(i+1);
        stage(s,field);
        if(p.kind==="flow"){
          if(s.alt!==undefined)stage(s.alt,field+" right branch");
        }else{
          check(s.alt===undefined && Number.isFinite(s.ms) && s.ms>0 && s.ms<=86400000 &&
            Number(s.ms.toFixed(3))===s.ms,
            field+" needs a positive duration in milliseconds with up to 3 decimal places. Each stage can last up to 24 hours.");
        }
      });
    }
    return p;
  }
  function analyze(p){
    validate(p);
    const d=p.diagram, warnings=[];
    if(p.kind==="prediction"){
      const xLevels=d.levels.map((_,i)=>"x"+i), groups=d.series.map((_,i)=>"s"+i);
      const cells=d.series.flatMap((r,i)=>r.values.map((mean,k)=>({
        mean,x:xLevels[k],group:groups[i],lo:null,hi:null,points:[]
      })));
      return {used:cells.length,warnings,xLevels,groups,cells};
    }
    const a={used:d.steps.length,warnings};
    if(p.kind==="timeline"){
      // Sum integer microseconds before converting to milliseconds for display.
      let us=0;
      a.intervals=d.steps.map(s=>{
        const start=us/1000;
        us+=Math.round(s.ms*1000);
        return {start,end:us/1000};
      });
      a.totalMs=us/1000;
      const area=(p.style==="slide"?960:p.width*72/25.4)*.45;
      if(d.steps.some(s=>s.ms/a.totalMs*area<.6))
        warnings.push("Some events are very short. Bars are drawn to scale. Check the duration column for exact values.");
    }
    return a;
  }

  function build(p,a,language=p.lang){
    const ja=language==="ja", zh=p.lang==="zh"&&language==="zh", index=Number(ja);
    const t=(en,jp,cn)=>zh?cn:ja?jp:en;
    const missing=[];
    function get(pair,name){
      if(zh)return p.zhText(pair[0],pair[1]);
      if(pair[index].trim())return pair[index].trim();
      if(pair.some(s=>s.trim())){
        missing.push(name);
        return ja?"［未訳］":"[missing]";
      }
      return "";
    }
    const title=get(p.title,"Figure title"), extra=get(p.note,"Figure note");
    const tags=[];
    if(p.example)tags.push(t("Example","作例","示例"));
    if(p.kind==="prediction")tags.push(t("Hypothetical values","仮説上の予測値","假设值"));
    const tag=tags.join(t(" · ","・"," · "));
    const notes=[];
    if(tag)notes.push(tag+t(".","。","。"));
    if(p.kind==="prediction")notes.push(t("No observed data are shown.","観測データは含まない。","图中不含观测数据。"));
    if(p.kind==="timeline")notes.push(t("Bar widths show durations to scale.","各帯の幅は呈示時間に比例する。","条带宽度与各阶段的时长成正比。"));
    if(extra)notes.push(extra);
    const note=notes.length?t("Note. ","注．","注：")+notes.join(t(" ","","")):"";
    const l={title,number:t("Figure ","図","图 ")+p.number,tag,note,missing};
    const d=p.diagram;
    if(p.kind==="prediction"){
      const labels=new Map();
      l.x=get(d.x,"X-axis label");l.y=get(d.y,"Y-axis label");
      a.xLevels.forEach((id,i)=>labels.set(id,get(d.levels[i],"Condition "+(i+1))));
      a.groups.forEach((id,i)=>labels.set(id,get(d.series[i].title,"Series "+(i+1))));
      l.label=id=>labels.get(id);
      l.unit=1;
    }else{
      const text=(s,k)=>({title:get(s.title,k),detail:get(s.detail,k+" details")});
      l.rows=d.steps.map((s,i)=>{
        const k="Stage "+(i+1);
        return s.alt?[text(s,k),text(s.alt,k+" right branch")]:[text(s,k)];
      });
    }
    return l;
  }

  function draw(p,a,l){
    if(p.kind==="prediction"){
      // Use the common line renderer with hypothetical points and no intervals.
      return PsyPlot.draw({...p,kind:"line",config:{group:"series",reference:"none",binary:false},
        limits:p.diagram.bounds.length?p.diagram.bounds.map(String):["",""]},a,l);
    }
    const {measure,wrap,palettes}=PsyPlot;
    const slide=p.style==="slide", t=(en,jp,cn)=>p.lang==="zh"?cn:p.lang==="ja"?jp:en;
    const w=slide?960:p.width*72/25.4, pad=slide?38:8, area=w-2*pad;
    const size=slide?20:p.fontSize||(w<320?8.5:10.5);
    const small=slide?16:Math.max(8,size*.91);
    const ink="#192230", muted="#465364", white="#ffffff", gray="#d0d6dc";
    const [accent,second]=palettes[p.palette], shapes=[];
    const fail=()=>{throw Error("The diagram does not fit. Shorten the labels, use fewer stages or choose a wider print layout.");};
    function text(x,y,value,align="middle",s=size,color=ink,bold=false){
      const width=measure(value,s,bold)*1.05+1;
      shapes.push({type:"text",text:value,x,y,align,width,size:s,color,bold,angle:0});
    }
    function line(x1,y1,x2,y2,color=muted,weight=size*.08,dash=false){
      shapes.push({type:"line",x1,y1,x2,y2,color,weight,dash});
    }
    function rect(x,y,w,h,fill,color=fill,weight=0){
      shapes.push({type:"rect",x,y,w,h,fill,color,weight});
    }
    const foot=slide?wrap(l.note,small,area*.96):[];
    const bottom=slide?540-24-foot.length*small*1.3:1900-pad;
    let top=pad;
    if(slide){
      for(const s of wrap(l.title,29,area*.96,true)){
        text(pad,top+14.5,s,"start",29,ink,true);
        top+=36;
      }
      top+=14;
    }

    function block(s,limit){
      const titles=wrap(s.title,size,limit*.94,true);
      const detail=wrap(s.detail,small,limit*.94);
      const h=titles.length*size*1.24+detail.length*small*1.27;
      function paint(x,y,align="middle"){
        let pos=y-h/2;
        for(const v of titles){
          text(x,pos+size*.6,v,align,size,ink,true);
          pos+=size*1.24;
        }
        for(const v of detail){
          text(x,pos+small*.65,v,align,small,muted);
          pos+=small*1.27;
        }
      }
      return {h,paint};
    }
    function flow(){
      const single=Math.min(.82*area,Math.max(.6*area,size*22)), paired=(area-size*1.4)/2;
      const stages=l.rows.map(row=>{
        const width=row.length===1?single:paired;
        const cols=row.map((s,i)=>({
          ...block(s,width-1.5*size),
          x:row.length===1?w/2:i===0?pad+width/2:w-pad-width/2
        }));
        return {width,cols,h:Math.max(...cols.map(c=>c.h))+(slide?.64:1.04)*size};
      });
      const body=stages.reduce((n,s)=>n+s.h,0), count=stages.length-1;
      const gap=slide?Math.min(2*size,(bottom-top-body-size*.55)/count):size*1.85;
      if(gap<size*1.04||body+gap*count>bottom-top)fail();
      if(slide)top+=(bottom-top-body-gap*count)/2;
      function connect(prev,next){
        const y=top+gap, mid=top+gap*.42;
        if(prev.length===next.length)prev.forEach(c=>line(c.x,top,c.x,y));
        else{
          const both=prev.length===2?prev:next;
          prev.forEach(c=>line(c.x,top,c.x,mid));
          line(both[0].x,mid,both[1].x,mid);
          next.forEach(c=>line(c.x,mid,c.x,y));
        }
        const tip=Math.min(size*.38,gap*.31);
        next.forEach(c=>{
          for(const direction of [-1,1])line(c.x+direction*tip*.72,y-tip,c.x,y);
        });
        top=y;
      }
      stages.forEach(({cols,h,width},i)=>{
        if(i)connect(stages[i-1].cols,cols);
        cols.forEach((c,k)=>{
          const color=k===0?accent:second;
          rect(c.x-width/2,top,width,h,white,color,size*.09);
          c.paint(c.x,top+h/2);
        });
        top+=h;
      });
    }
    function timeline(){
      const durations=p.diagram.steps.map(s=>String(s.ms));
      const compact=area/size<25;
      const duration=t("Duration","時間","时长");
      const durationTitle=compact?[duration,"(ms)"]:[duration+" (ms)"];
      const timeTitle=(compact?t("Time","時間","时间"):t("Elapsed time","経過時間","累计时间"))+" (ms)";
      const durationW=Math.max(...durationTitle.map(s=>measure(s,small,true)),...durations.map(v=>measure(v,size)))*1.06;
      const left=pad+area*.285, right=w-pad-durationW-size, plot=right-left;
      const coord=ms=>left+plot*ms/a.totalMs;
      const labels=l.rows.map(([s])=>block(s,left-pad-size*.72));
      const heights=labels.map(b=>Math.max(size*2,b.h+size*.52));
      const head=size*(compact?3.1:2.12), tail=size*3.2, body=heights.reduce((sum,h)=>sum+h,0);
      const spare=bottom-top-head-tail-body;
      if(spare<0 || plot<size*5 || measure(timeTitle,small)>plot*1.08)fail();
      const expand=slide?Math.min(size,spare/heights.length):size*.37;
      if(slide)top+=(spare-expand*heights.length)*.5;
      text(pad,top+size*(compact?1.3:.8),t("Event","段階","阶段"),"start",small,ink,true);
      durationTitle.forEach((v,i)=>text(w-pad,top+size*(.8+i*1.14),v,"end",small,ink,true));
      line(pad,top+head-size*.37,w-pad,top+head-size*.37,gray);
      top+=head;
      const barH=size*1.14;
      let previous;
      labels.forEach((s,i)=>{
        const h=heights[i]+expand, y=top+h/2;
        const {start,end}=a.intervals[i], x=coord(start), x2=coord(end);
        s.paint(pad,y,"start");
        text(w-pad,y,durations[i],"end");
        if(i)line(x,previous+barH/2,x,y-barH/2,muted,size*.075,true);
        rect(x,y-barH/2,x2-x,barH,i%2===0?accent:second);
        previous=y;
        top+=h;
      });
      const last=String(a.totalMs);
      const maxTick=measure(last,small);
      if(plot<maxTick+size*1.3 || maxTick/2>w-pad-right)fail();
      const dist=Math.max(size*2,maxTick*1.16+size*.5);
      const target=dist*a.totalMs/plot;
      const scale=10**Math.floor(Math.log10(target));
      const step=[1,2,2.5,5,10].find(k=>k*scale>=target)*scale;
      const ticks=[0];
      for(let t=step;t<a.totalMs&&right-coord(t)>=dist;t+=step){
        const v=+t.toPrecision(10);
        if(measure(String(v),small)<dist-size*.2)ticks.push(v);
      }
      ticks.push(a.totalMs);
      line(left,top,right,top,ink);
      for(const t of ticks){
        const x=coord(t);
        line(x,top,x,top+size*.33,ink);
        text(x,top+size*1.04,String(t),"middle",small);
      }
      text((left+right)/2,top+size*2.47,timeTitle,"middle",small);
      top+=tail;
    }
    if(p.kind==="flow")flow();else timeline();
    if(slide)foot.forEach((s,i)=>text(pad,bottom+small*(.75+1.3*i),s,"start",small,muted));
    else if(l.tag){
      top+=small*1.5;
      text(w-pad,top,l.tag,"end",small,muted);
    }
    const h=slide?540:top+pad;
    if(!Number.isFinite(h)||h>1900)fail();
    return {shapes,w,h,lang:p.lang,title:l.title,note:l.note};
  }

  // Editor is local to this module; all actions edit a draft until Apply is selected.
  const esc=s=>PsyPlot.esc(s);
  function controls(p){
    const d=p.diagram, pred=p.kind==="prediction", clock=p.kind==="timeline";
    const label=pair=>pair[Number(p.lang==="ja")].trim()||"[missing translation]";
    const rows=pred?d.series.map(r=>[label(r.title),r.values.join(" / ")]):
      d.steps.map(s=>[label(s.title)+(s.alt?" / "+label(s.alt.title):""),clock?s.ms+" ms":""]);
    const list=rows.map(([left,right],i)=>'<li><span>'+String(i+1).padStart(2,"0")+'</span><span title="'+esc(left)+'">'+esc(left)+'</span>'+
      (right?'<span title="'+esc(right)+'">'+esc(right)+'</span>':"")+'</li>').join("");
    let hint="Reorder stages or split a stage into two branches. Each branch stays on its side across consecutive stages.";
    if(clock){
      const total=d.steps.reduce((us,s)=>us+Math.round(s.ms*1000),0)/1000;
      hint="Each trial lasts "+total+" ms. Stages run consecutively from 0 ms. Bar widths show duration to scale.";
    }
    if(pred)hint="Lines connect points in condition order. Exported figures retain the “Hypothetical values” label.";
    return '<section class="design-settings"><div class="section-title">'+names[p.kind]+
      '<button type="button" class="mini" data-d-blank>Start blank</button></div>'+
      (pred?'<p class="design-levels">'+esc(d.levels.map(label).join(" → "))+'</p>':"")+
      '<ol class="design-summary">'+list+'</ol><button type="button" id="edit" class="design-edit">Edit diagram and labels</button>'+
      '<p class="note">'+hint+'</p><label class="row"><span>Number</span>'+
      '<input type="number" min="1" max="999" step="1" data-role="number" value="'+esc(p.number)+'"></label></section>';
  }
  function blankProject(p){
    const project={...p,name:names[p.kind],example:"",title:["",""],note:["",""]};
    if(p.kind==="prediction")project.diagram={
      x:["",""],y:["",""],bounds:[],levels:[["",""],["",""]],series:[{title:["",""],values:["",""]}]
    };
    else project.diagram={steps:[0,1].map(()=>p.kind==="timeline"?phase("","",""):event("",""))};
    return project;
  }
  function parseNumber(raw){
    const value=String(raw).trim();
    return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(value)?Number(value):NaN;
  }
  function finalize(draft){
    const p={...draft,diagram:structuredClone(draft.diagram)};
    const d=p.diagram;
    if(p.kind==="prediction"){
      d.series.forEach(s=>{s.values=s.values.map(parseNumber);});
      d.bounds=d.bounds.some(s=>String(s).trim())?[parseNumber(d.bounds[0]),parseNumber(d.bounds[1])]:[];
    }
    if(p.kind==="timeline")d.steps.forEach(s=>{s.ms=parseNumber(s.ms);});
    validate(p);
    return p;
  }
  function editProject(p,changed,blank){
    const draft=blank?blankProject(p):{...p,title:p.title.slice(),note:p.note.slice(),diagram:structuredClone(p.diagram)};
    const d=draft.diagram,pred=p.kind==="prediction",clock=p.kind==="timeline";
    const dialog=document.createElement("dialog");
    dialog.className="design-dialog";
    dialog.setAttribute("aria-labelledby","design-title");
    document.body.append(dialog);
    dialog.onclose=()=>dialog.remove();
    function render(){
      const actions=[],fields=[];
      function input(target,key,label,{numeric=false,max=120,placeholder=""}={}){
        const index=fields.push(value=>{target[key]=value.trim();})-1;
        return '<input type="text" aria-label="'+esc(label)+'" data-d-input="'+index+'" '+
          (numeric?'inputmode="decimal" ':'')+'maxlength="'+max+'" placeholder="'+esc(placeholder)+'" value="'+esc(target[key]??"")+'">';
      }
      function pair(field,label,key,max=120){
        return '<div class="design-pair"><span>'+esc(label)+'</span>'+input(field,0,key+" EN",{max})+
          input(field,1,key+" JA",{max})+'</div>';
      }
      function button(label,act,disabled=false,aria=label){
        const index=actions.push(act)-1;
        return '<button type="button" class="mini" data-d-action="'+index+'" aria-label="'+esc(aria)+'" title="'+esc(aria)+
          '"'+(disabled?' disabled':'')+'>'+label+'</button>';
      }
      function moveTools(list,index,min,field,linked=[]){
        const all=[list,...linked], name=field.toLowerCase()+" "+(index+1);
        const shift=dir=>all.forEach(arr=>{[arr[index],arr[index+dir]]=[arr[index+dir],arr[index]];});
        return '<span class="design-tools">'+
          button("↑",()=>shift(-1),index===0,"Move "+name+" up")+
          button("↓",()=>shift(1),index===list.length-1,"Move "+name+" down")+
          button("Remove",()=>all.forEach(arr=>arr.splice(index,1)),list.length<=min,"Remove "+name)+'</span>';
      }
      function stage(s,i){
        const k="Stage "+(i+1);
        let header=k;
        if(clock)header+='<label>Duration '+input(s,"ms",k+" duration in ms",{numeric:true})+' ms</label>';
        else header+=button(s.alt?"Remove branch":"Add branch",()=>{if(s.alt)delete s.alt;else s.alt=event("","");},false,(s.alt?"Remove branch from ":"Add branch to ")+k.toLowerCase());
        let html='<div class="design-group"><div class="design-row"><b>'+header+'</b>'+moveTools(d.steps,i,2,"Stage")+'</div>';
        html+=pair(s.title,s.alt?"Left":"Name",k)+pair(s.detail,"Details",k+" details");
        if(s.alt)html+=pair(s.alt.title,"Right",k+" right branch")+pair(s.alt.detail,"Details",k+" right branch details");
        return html+'</div>';
      }
      function prediction(){
        let html=pair(d.x,"X axis","X-axis label")+pair(d.y,"Y axis","Y-axis label")+
          '<div class="design-pair"><span>Y limits</span>'+
          input(d.bounds,0,"Y-axis minimum",{numeric:true,placeholder:"Min (auto)"})+
          input(d.bounds,1,"Y-axis maximum",{numeric:true,placeholder:"Max (auto)"})+'</div>';
        const linked=d.series.map(s=>s.values);
        html+='<div class="design-group"><div class="design-row"><b>X-axis conditions</b>'+
          button("Add condition",()=>{d.levels.push(["",""]);linked.forEach(arr=>arr.push(""));},d.levels.length>=12)+'</div>';
        d.levels.forEach((v,i)=>{
          html+='<div class="design-ordered">'+pair(v,"Condition "+(i+1),"Condition "+(i+1))+moveTools(d.levels,i,2,"Condition",linked)+'</div>';
        });
        html+='</div><div class="design-group"><div class="design-row"><b>Prediction series</b>'+
          button("Add series",()=>d.series.push({title:["",""],values:d.levels.map(()=>"")}),d.series.length>=4)+'</div>';
        d.series.forEach((s,i)=>{
          html+='<div class="design-ordered">'+pair(s.title,"Series "+(i+1),"Series "+(i+1))+moveTools(d.series,i,1,"Series")+'</div>';
        });
        html+='</div><div class="design-group"><div class="design-row"><b>Hypothetical values</b></div><div class="design-matrix"><table><thead><tr><th>Condition</th>'+
          d.series.map((_,i)=>'<th>Series '+(i+1)+'</th>').join("")+'</tr></thead><tbody>';
        d.levels.forEach((_,k)=>{
          html+='<tr><td>'+(k+1)+'</td>'+d.series.map((s,i)=>'<td>'+
            input(s.values,k,"Predicted value for condition "+(k+1)+", series "+(i+1),{numeric:true})+'</td>').join("")+'</tr>';
        });
        return html+'</tbody></table></div></div>';
      }
      let intro="Use two branches for separate groups. Each group stays on its side until the branches rejoin at a shared stage.";
      if(clock)intro="Enter durations in milliseconds with up to 3 decimal places. Add a stage for each gap or blank screen. To keep a stimulus unchanged, enter it in both language columns.";
      if(pred)intro="Enter one hypothetical value per condition and series. Values move with their conditions. Exported figures retain the “Hypothetical values” label.";
      const template=blank?"":'<label class="row"><input type="checkbox" data-d-template'+(draft.example?' checked':'')+'>Keep example label</label>';
      dialog.innerHTML='<div class="modal-head"><h2 id="design-title">'+(blank?"New ":"Edit ")+names[p.kind].toLowerCase()+'</h2>'+
        '<button type="button" data-d-close aria-label="Close">×</button></div><div class="design-body">'+
        '<p class="note">'+intro+(pred?' The figure note is optional.':' The figure note and stage details are optional.')+' If you fill in one language, select it before exporting.</p>'+
        '<div class="design-row"><label class="design-name">Project name'+input(draft,"name","Project name",{max:512})+'</label>'+template+'</div>'+
        '<div class="design-pair"><span></span><b>English</b><b>日本語</b></div>'+
        pair(draft.title,"Title","Figure title",240)+pair(draft.note,"Note","Figure note",512)+
        (pred?prediction():d.steps.map(stage).join("")+
          button("Add stage",()=>d.steps.push(clock?phase("","",""):event("","")),d.steps.length>=12))+
        '</div><div class="design-footer"><div class="note" role="alert"></div>'+
        '<div class="actions"><button type="button" data-d-close>Cancel</button><button type="button" class="primary" data-d-apply>Apply</button></div></div>';
      dialog.oninput=e=>{
        const el=e.target;
        if(el.hasAttribute("data-d-template"))draft.example=el.checked?p.kind:"";
        if(el.dataset.dInput!==undefined)fields[Number(el.dataset.dInput)](el.value);
      };
      dialog.onclick=e=>{
        const el=e.target.closest("button");
        if(!el||el.disabled)return;
        if(el.hasAttribute("data-d-close")){dialog.close();return;}
        if(el.hasAttribute("data-d-apply")){
          try{
            const next=finalize(draft);
            Object.assign(p,next);
          }catch(err){
            dialog.querySelector('[role="alert"]').textContent=err.message;
            return;
          }
          dialog.close();changed();return;
        }
        if(el.dataset.dAction!==undefined){
          const top=dialog.scrollTop;
          actions[Number(el.dataset.dAction)]();
          render();
          dialog.scrollTop=top;
        }
      };
    }
    render();dialog.showModal();
  }
  function bind(container,p,changed){
    const controls=container.querySelector(".design-settings");
    controls.querySelector("#edit").onclick=()=>editProject(p,changed,false);
    controls.querySelector("[data-d-blank]").onclick=()=>editProject(p,changed,true);
  }
  globalThis.PsyDesign={example,analyze,build,draw,controls,bind,validate};
})();
