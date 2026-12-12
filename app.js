(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const esc=PsyPlot.esc;
  const icons={
    plus:"M4 12h16M12 4v16",panels:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    help:"M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M9 9a3 3 0 1 1 5.1 2.2c-1.2 1-2.1 1.3-2.1 2.9M12 17v.2",
    down:"M6 9l6 6 6-6",close:"M6 6l12 12M6 18L18 6",check:"M5 12l4 4 10-10 M21 12a9 9 0 1 1-6-8",
    folder:"M2 7V5a1 1 0 0 1 1-1h6l2 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7h9",
    save:"M4 3h12l5 5v13H3V3zM8 3v6h8V3M7 21v-8h10v8",
    download:"M12 3v12M7 10l5 5 5-5M4 15v5h16v-5",file:"M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h6",
    figure:"M4 3v17h17M8 14l4-5 4 2 5-7",
    table:"M3 4h18v16H3zM3 9h18M3 14h18M10 9v11",
    data:"M3 6c0-5 18-5 18 0v12c0 5-18 5-18 0zM3 6c0 5 18 5 18 0M3 12c0 5 18 5 18 0",
    slide:"M2 4h20v13H2zM12 17v4m-4 0h8",
    edit:"M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4",
    swap:"M3 8h17l-4-4M21 16H4l4 4",
    arrow:"M6 12h12m-5-5 5 5-5 5"
  };
  function icon(key){
    return '<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
  }
  const examples={
    contrast:["Planned contrasts · 2 × 2","Two within-subject factors and the difference of differences"],
    flow:["Procedure flowchart","Steps and branches"],timeline:["Trial timeline","Events drawn to scale"],prediction:["Theoretical predictions","Hypothetical values by condition"],
    rain:["Raincloud","Distribution and individual scores"],scatter:["Scatterplot","Pearson r and linear fits"],
    sdt:["Signal detection","Sensitivity, bias and operating points"],mixed:["Mixed-effects model","Fixed effects, predictions and random effects"],
    imagery:["Imagery vividness","Repeated ratings"],involuntary:["Involuntary memory","Paired binary responses"],recognition:["Recognition","Hits and false alarms"],reaction:["Response time","Paired observations"],model:["Model contrasts","Estimates and intervals"]};
  const kinds={
    contrast:["Contrasts","M4 4L34 13M4 13L34 4M4 23h30M18 18v10",[[4,4],[4,13],[34,13],[34,4],[24,23]]],
    rain:["Raincloud","M3 13Q7 2 13 9T25 5Q30 2 36 13ZM7 19h22m-16-2h10v4H13z",[[8,25],[14,24],[19,26],[26,24],[31,25]]],
    scatter:["Scatter","M3 24L37 4",[[6,18],[12,23],[15,13],[19,17],[25,8],[31,12],[34,4]]],
    line:["Interaction","M4 22L19 11 35 6 M4 10l15 6 16 4",[[4,22],[19,11],[35,6],[4,10],[19,16],[35,20]]],
    dot:["Interval","M8 8v15m-3-15h6m-6 15h6M20 3v14m-3-14h6m-6 14h6M32 6v16m-3-16h6m-6 16h6",[[8,15.5],[20,10],[32,14]]],
    paired:["Paired","M6 6l26 13M6 20l26-9M6 14l26-9M6 24l26-8",[[6,6],[32,19],[6,20],[32,11],[6,14],[32,5],[6,24],[32,16]]],
    swarm:["Dots","M4 16h12M23 10h12",[[8,6],[13,10],[8,12],[11,21],[7,24],[27,4],[31,7],[28,15],[33,18],[26,22]]],
    box:["Box","M4 10h12v10H4zM10 4v6m0 10v6M4 15h12M24 6h12v10H24zM30 2v4m0 10v7M24 12h12",[]],
    diff:["Difference","M19 1v26M3 7h25M9 15h26M5 23h21",[[11,7],[26,15],[15,23]]],
    forest:["Forest","M18 1v26M2 6h19m4 8h11M9 22h19",[[12,6],[31,14],[20,22]]]
  };
  const viewOpts=[["figure","Figure","figure"],["table","Table","table"],["data","Data","data"]];
  const styleOpts=[["paper","Journal","file"],["slide","Slides","slide"]];
  const langOpts=[["en","EN"],["ja","日本語"]];
  const reading=PsyPreview.create();
  let readChinese=false;
  const outputName=()=>p.lang==="ja"?"日本語":"English";
  let p=PsyData.example("imagery"), analysis, labels, scene, page=0, dirty=false;
  let board=PsyStudio.board(), boardDirty=false, editing=-1;
  function pendingPanel(){
    if(editing<0)return false;
    const old=board.items[editing];
    return ["kind","rows","diagram","config","labels","title","note","limits","full","pair","contrast","order"].some(k=>JSON.stringify(old[k])!==JSON.stringify(p[k]));
  }
  const packed=()=>({...p,...(board.items.length?{board}:{}),...(editing>=0?{editing}:{})});
  const panelID=i=>String.fromCharCode(65+i);
  const dialog=$("dialog");
  const toast=message=>{
    $("toast").textContent=message;$("toast").hidden=false;
    clearTimeout(toast.timer);toast.timer=setTimeout(()=>$("toast").hidden=true,3000);
  };
  function show(title,content){
    $("dialogTitle").textContent=title;
    $("dialogBody").innerHTML=content+'<div id="dialogError" role="alert"></div>';
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  function error(err){
    if(dialog.open)$("dialogError").innerHTML='<div class="message error">'+esc(err.message)+'</div>';
    else toast(err.message);
  }
  function entry(action,name,desc,key="file"){
    return '<button class="entry" data-action="'+action+'">'+icon(key)+'<span>'+esc(name)+'</span><span>'+esc(desc)+'</span></button>';
  }
  function segment(id,options) {
    $(id).innerHTML=options.map(([key,label,image])=>'<button data-id="'+key+'" aria-pressed="'+(p[id]===key)+'" class="'+(p[id]===key?"on":"")+'">'+(image?icon(image):"")+label+'</button>').join("");
    $(id).onclick=e=>{
      const key=e.target.closest("button")?.dataset.id;
      if(!key||p[id]===key)return;
      p[id]=key;
      $("viewport").scrollTop=0;
      if(id==="view")$("controls").scrollTop=0;
      if(id==="style"&&p.view==="data")p.view="figure";
      if(id==="view")page=0;
      refresh();
    };
  }
  function select(name,label,options,current,blank){
    const choices=blank===undefined?options:[["",blank],...options];
    return '<label class="row"><span>'+label+'</span><select data-role="'+name+'">'+choices.map(item=>{
      const [key,text]=Array.isArray(item)?item:[item,item];
      return '<option value="'+esc(key)+'"'+(String(current)===String(key)?" selected":"")+'>'+esc(text)+'</option>';
    }).join("")+'</select></label>';
  }
  const toggle=(name,label,on)=>'<label class="row"><input type="checkbox" data-role="'+name+'" '+(on?"checked":"")+'>'+label+'</label>';
  function kindButton(k){
    const [name,path,dots]=kinds[k];
    return '<button class="'+(k===p.kind?"on":"")+'" data-kind="'+k+'" aria-pressed="'+(k===p.kind)+'"><svg viewBox="0 0 40 28" aria-hidden="true"><path d="'+path+'" fill="none" stroke="currentColor" stroke-width="1.45"/>'+dots.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="1.95" fill="currentColor"/>').join("")+'</svg>'+name+'</button>';
  }
  function standardControls(){
    const c=p.config,model=p.mode==="model";
    const cols=Object.keys(p.rows[0]);
    const col=(k,name,required=false)=>select(k,name,cols,c[k],required?"Select a column":"None");
    const advanced=$("advanced")?.open||!!c.filter;
    const scatter=p.kind==="scatter";
    const filters=c.filter?[...new Set(p.rows.map(row=>row[c.filter]))].filter(Boolean):[];
    const options=model?["forest","dot","line"]:["line","dot","paired","swarm","box","rain","scatter","diff","contrast"];
    let html='<section><div class="section-title">Chart type</div><div class="kinds">'+options.map(kindButton).join("")+'</div></section>';
    html+='<section><div class="section-title">'+(model?"Model estimates":"Map columns")+(scatter||p.kind==="contrast"?"":'<button id="reverse" title="Reverse the order of conditions" class="mini">'+icon("swap")+'Reverse</button>')+'</div>';
    if(!model)html+=col("id","Participant",true);
    html+=col("x",p.kind==="contrast"?"Factor A":scatter?"X value":"Condition",true)+col("y",scatter?"Y value":model?"Estimate":"Measure",true)+col("group",p.kind==="contrast"?"Factor B":"Group",p.kind==="contrast");
    if(model)html+=col("lower","Lower",true)+col("upper","Upper",true)+select("interval","Interval",[["ci","95% confidence"],["cri","95% credible"]],c.interval);
    else html+=(scatter?'<p class="note">Select two numeric columns. Each dot represents one participant. Each group has its own fit.</p>':select("design",p.kind==="contrast"?"Both factors":"Design",[["unspecified","Choose a design"],["within","Within subjects"],["between","Between subjects"]],c.design))+
      '<details id="advanced" '+(advanced?"open":"")+'><summary>Trial filters and measures</summary>'+toggle("binary","Binary response (0 or 1)",c.binary)+col("filter","Filter")+(c.filter?select("level","Keep value",filters,c.level,"Choose"):"")+col("valid","Valid trial")+col("item","Item ID")+'</details>';
    if(model&&p.kind==="forest")html+=select("reference","Reference",[["none","None"],["0","0 · Difference"],["1","1 · Ratio"]],c.reference);
    if(!model&&p.kind==="diff"&&c.x){
      const levels=[...new Set(p.rows.filter(row=>!c.filter||row[c.filter]===c.level).map(row=>row[c.x]))].filter(Boolean);
      if(c.reverse)levels.reverse();
      if(levels.length<=30){
        const pair=p.pair.length?p.pair:levels.slice(0,2);
        html+=select("to","Compare",levels,pair[1])+select("from","Subtract",levels,pair[0]);
      }
    }
    return html+PsyWorkflow.controls(p,select)+'</section>';
  }
  function panelControls(){
    const rows=board.items.map((v,i)=>{
      const action=(key,label,off=false)=>'<button class="mini" data-board="'+key+'" data-i="'+i+'" '+(off?'disabled':'')+'>'+label+'</button>';
      return '<div class="tile"><b>'+panelID(i)+'</b><div><strong>'+esc(v.name)+'</strong><br>'+action("edit","Edit")+action("up","Up",!i)+action("down","Down",i===board.items.length-1)+action("remove","Remove")+'</div></div>';
    });
    return '<section><div class="section-title">Panels <span>'+board.items.length+' / 4</span></div>'+rows.join("")+
      '<p class="note">Add a figure, then create or import another. Each panel keeps its own data and settings.</p>'+
      (board.items.length<4?'<button class="design-edit" id="addSaved">'+icon("folder")+'Add from saved project</button><input id="panelFile" type="file" accept=".json" hidden>':'')+
      select("columns","Columns" ,[[1,"One"],[2,"Two"]],board.columns)+'</section>';
  }
  function settings(){
    const c=p.config,panels=p.view==="panels",design=p.mode==="design"&&!panels,expert=PsyStudio.expert(p)&&!panels;
    const presetWidth=[85,174].includes(p.width)?p.width:"custom";
    let html=panels?panelControls():design?PsyDesign.controls(p):expert?PsyExpert.controls(p):standardControls();
    if(!panels&&!design&&p.config.input!=="summary"){
      html+='<section><div class="section-title">Analysis plan</div><div class="plan-actions"><button class="mini" id="savePlan">Save settings</button><button class="mini" id="openPlan">Apply plan</button></div></section>';
    }
    if(!design){
      html+='<section><div class="section-title">Labels<button class="mini" id="edit">'+icon("edit")+'Edit labels</button></div>';
      html+='<label class="row"><span>Number</span><input type="number" min="1" max="999" step="1" data-role="number" value="'+(panels?board:p).number+'"></label></section>';
    }
    html+='<section><div class="section-title">Layout<button id="formats" class="mini">Manage styles '+icon("arrow")+'</button></div>';
    if(p.style==="paper"){
      html+=select("journal","Preset",PsyJournals.options(),p.journal,"Custom");
      html+=select("preset","Width",[[85,"Single · 85 mm"],[174,"Double · 174 mm"],["custom","Custom"]],presetWidth);
      if(presetWidth==="custom")html+='<label class="row"><span>Width (mm)</span><input type="number" min="75" max="240" data-role="width" value="'+p.width+'"></label>';
      html+='<label class="row"><span>Font size</span><input type="number" step="0.5" min="8" max="14" data-role="fontSize" value="'+(p.fontSize||"")+'" placeholder="Auto (pt)"></label>';
    }
    if(!design)html+=select("precision","Decimals",[0,1,2,3,4,5],p.precision);
    if(p.view!=="table"){
      html+='<div class="row"><span>Colors</span><div class="palette">'+[["ocean","Blue and orange","#176c94","#c15b21"],["mono","Grayscale","#141414","#9d9d9d"],["leaf","Green and purple","#19694f","#80539f"]].map(([k,title,left,right])=>'<button aria-label="'+title+'" title="'+title+'" data-color="'+k+'" class="'+(p.palette===k?"on":"")+'"><span class="swatch" style="background:'+left+'"></span><span class="swatch" style="background:'+right+'"></span></button>').join("")+'</div></div>';
      if(!design||p.kind==="prediction")html+=toggle("grid","Grid lines",p.grid!==false);
      if(!panels&&!design&&!expert&&p.kind!=="contrast"){
      if(!["forest","diff"].includes(p.kind))html+=toggle("full",c.binary?"Show full 0–1 range":"Include zero",p.full);
      html+='<div class="row"><span>Range</span><input type="number" step="any" placeholder="Auto" aria-label="Minimum" data-role="min" value="'+esc(p.limits[0])+'">–<input type="number" step="any" placeholder="Auto" aria-label="Maximum" data-role="max" value="'+esc(p.limits[1])+'"></div>';
      }
    }
    $("controls").innerHTML=html+'</section>';
    $("formats").onclick=formats;
    if($("addSaved")){
      $("addSaved").onclick=()=>$("panelFile").click();
      $("panelFile").onchange=async e=>{
        const f=e.target.files[0];if(!f)return;
        try{
          if(f.size>256*1024**2)throw Error("This project is larger than 256 MB.");
          const source=PsyProject.restore(JSON.parse(await f.text()));
          if(e.target!==$("panelFile"))return;
          const choices=[source,...(source.board?.items||[])];
          show("Add a figure",'<p class="note">This adds a copy of the selected figure and its source data. The original file stays unchanged.</p>'+
            choices.map((item,i)=>entry("attach-"+i,i?panelID(i-1)+" · "+item.name:"Main figure · "+item.name,item.example?"Example":"Custom","figure")).join(""));
          for(const button of $("dialogBody").querySelectorAll("[data-action]")){
            button.onclick=event=>{
              event.stopPropagation();
              try{
                const i=Number(button.dataset.action.slice(7));
                const item=PsyStudio.snapshot(choices[i]);
                PsyStudio.analyze(item);
                board.items.push(item);dialog.close();changed();
              }catch(err){error(err);}
            };
          }
        }catch(err){error(err);}
        finally{e.target.value="";}
      };
    }
    if($("savePlan")){
      $("savePlan").onclick=savePlan;
      $("openPlan").onclick=()=>{importData();$("fileInput").accept=".json";$("fileInput").click();};
    }
    if(design)PsyDesign.bind($("controls"),p,changed);
    else $("edit").onclick=edit;
    if(expert)PsyExpert.bind($("controls"),p,changed);
    if($("reverse"))$("reverse").onclick=()=>{c.reverse=!c.reverse;p.pair.reverse();changed();};
  }
  function changed(){
    if(p.view==="panels")boardDirty=true;else dirty=true;refresh();
  }
  $("controls").onchange=e=>{
    const input=e.target, key=input.dataset.role;
    if(!key)return;
    const value=input.type==="checkbox"?input.checked:input.value;
    if(key==="journal"){
      if(value)PsyJournals.apply(p,PsyJournals.get(value));
      else {delete p.journal;delete p.journalBase;}
    }else if(key==="columns")board.columns=Number(value);
    else if(key==="fontSize"){
      if(!input.checkValidity()){toast("Use a font size from 8 to 14 pt in half-point steps.");settings();return;}
      if(value)p.fontSize=Number(value);else delete p.fontSize;
    }else if(key==="preset") p.width=value==="custom"?150:Number(value);
    else if(["number","precision","width"].includes(key)){
      if(!input.checkValidity()||value===""){toast("Enter a whole number in the allowed range.");settings();return;}
      (key==="number"&&p.view==="panels"?board:p)[key]=Number(value);
    } else if(key==="full"||key==="grid"){p[key]=value;if(key==="full")p.limits=["",""];}
    else if(key==="min"||key==="max")p.limits[key==="min"?0:1]=value;
    else if(key==="from"||key==="to"){
      const other=$("controls").querySelector('[data-role="'+(key==="from"?"to":"from")+'"]');
      if(value===other.value)other.value=[...other.options].find(x=>x.value!==value)?.value||"";
      p.pair=key==="from"?[value,other.value]:[other.value,value];
    }
    else{
      try{PsyWorkflow.set(p,key,value);}catch(err){error(err);settings();return;}
    }
    changed();
  };
  $("controls").onclick=e=>{
    const button=e.target.closest("button");
    if(button?.dataset.board){
      const i=Number(button.dataset.i),cmd=button.dataset.board;
      if(cmd==="edit"){
        const item=PsyStudio.snapshot(board.items[i]);
        if(replace(item,false,true))editing=i;
        refresh();return;
      }
      if(cmd==="remove"){
        if(!confirm("Remove panel "+panelID(i)+" and its copy of the data?"))return;
        board.items.splice(i,1);
        if(i===editing)editing=-1;else if(i<editing)editing--;
        if(!board.items.length)board=PsyStudio.board();
      }else{
        const to=i+(cmd==="up"?-1:1);
        [board.items[i],board.items[to]]=[board.items[to],board.items[i]];
        if(editing===i)editing=to;else if(editing===to)editing=i;
      }
      changed();return;
    }
    if(button?.dataset.flip&&p.contrast){
      const key=button.dataset.flip;
      if(key==="reset"){delete p.contrast;p.config.reverse=false;delete p.order;}
      else if(key==="x"||key==="group")p.contrast[key].reverse();
      changed();return;
    }
    if(button?.dataset.kind){
      if((p.kind==="diff")!==(button.dataset.kind==="diff"))p.limits=["",""];
      p.kind=button.dataset.kind;p.view="figure";changed();
    }
    if(button?.dataset.color){p.palette=button.dataset.color;changed();}
  };
  function htmlTable(headers,values){
    return '<table><thead><tr>'+headers.map(t=>'<th>'+esc(t)+'</th>').join("")+'</tr></thead><tbody>'+values.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
  }
  function dataView(){
    const keys=Object.keys(p.rows[0]), start=page*100,stop=Math.min(start+100,p.rows.length);
    const rows=p.rows.slice(start,stop).map((row,i)=>[start+i+1,...keys.map(k=>row[k])]);
    $("preview").innerHTML=htmlTable(["#",...keys],rows)+'<div id="page"><button id="prev" '+(page?"":"disabled")+'>Previous</button> '+(start+1)+'–'+stop+' / '+p.rows.length+' <button id="next" '+(stop>=p.rows.length?"disabled":"")+'>Next</button></div>';
    for(const [id,n] of [["prev",-1],["next",1]])$(id).onclick=()=>{page+=n;dataView();$("preview").scrollTop=0;};
  }
  function sheet(l,s,extra){
    const article=p.style==="paper" && (p.view==="figure"||p.view==="panels");
    const prefix=article?'<p class="figure-no">'+esc(l.number)+'</p><p class="figure-title">'+esc(l.title)+'</p>':"";
    const suffix=article&&l.note?'<p class="caption">'+esc(l.note).replace(/^Note\./,"<i>Note.</i>")+'</p>':"";
    return '<article lang="'+(s.lang==="zh"?"zh-CN":s.lang)+'" class="sheet '+p.style+' '+extra+'" style="--points:'+s.w+';--print-width:'+s.w+'pt">'+prefix+PsyPlot.svg(s)+suffix+'</article>';
  }
  function renderPreview(panelAnalyses){
    // Keep the formal scene for downloads and native printing, even in reading mode.
    const formal=sheet(labels,scene,"output-sheet"+(labels.missing.length?" incomplete":""));
    if(!readChinese)return formal;
    let translated="",problem="";
    try{
      const result=reading.render(p,analysis,board,panelAnalyses);
      translated=sheet(result.l,result.scene,"reading-sheet");
    }catch{
      // A long local label must never prevent exporting the original.
      problem="Chinese text does not fit. Showing the original. Try shorter terms.";
    }
    const entries=reading.entries(),unknown=entries.filter(item=>!item.value).length;
    const detail=problem||(unknown?"Untranslated · "+unknown:"");
    const bar='<div class="reading-info" role="status"><span>Preview only · Export in <b>'+outputName()+'</b></span>'+
      (detail?'<span>'+detail+'</span>':"")+
      (entries.length?'<button type="button" id="editReading">Edit preview terms</button>':"")+'</div>';
    return bar+translated+formal;
  }
  function editReading(){
    const entries=reading.entries().sort((a,b)=>Number(!!a.value)-Number(!!b.value));
    show("Edit preview terms",'<p class="note">Edit the Chinese preview for matching terms in this tab. Leave a field blank to restore the automatic translation or original text. Edits disappear on reload and stay out of exports and saved projects.</p>'+
      '<div class="gloss-row"><b>Source</b><b>Chinese preview</b></div>'+
      entries.map(({en,ja,value})=>{
        const source=en||ja;
        return '<label class="gloss-row"><span>'+esc(source)+
          (en&&ja&&en!==ja?'<small lang="ja">'+esc(ja)+'</small>':"")+
          '</span><input lang="zh-CN" maxlength="512" placeholder="Keep original" value="'+esc(value)+'"></label>';
      }).join("")+'<div class="actions"><button class="primary" id="applyReading">Apply to preview</button></div>');
    $("applyReading").onclick=()=>{
      $("dialogBody").querySelectorAll(".gloss-row input").forEach((input,i)=>reading.edit(entries[i].key,input.value));
      dialog.close();refresh();
    };
  }
  function refresh(){
    const panels=p.view==="panels",design=p.mode==="design";
    $("projectName").textContent=p.name;
    const demo=panels?board.items.some(v=>v.example):p.example;
    $("demo").hidden=!demo;
    $("demo").textContent=panels?"Includes demo":design?"Example":"Simulated";
    settings();
    segment("view",[...(design?viewOpts.slice(0,1):viewOpts),["panels","Panels"+(board.items.length?" "+board.items.length:""),"panels"]]);
    segment("style",styleOpts);segment("lang",langOpts);
    const preview=$("preview"), data=p.view==="data";
    preview.className=data?"raw":p.style==="slide"?"deck":(panels||p.view==="figure")?"printed":"";
    preview.style.setProperty("--max",p.style==="slide"?"1180px":Math.min(960,Math.max(510,p.width*5.2))+"px");
    const panelAnalyses=[];
    const notes=panels?[]:[...p.sourceWarnings];
    $("reading").hidden=data;
    $("reading").setAttribute("aria-pressed",String(readChinese));
    if(panels&&pendingPanel())notes.push("Panel "+panelID(editing)+" has pending changes. Return to Figure and click Update panel.");
    analysis=labels=scene=null;
    try{
      if(panels){
        if(!board.items.length){
          preview.innerHTML='<div class="sheet empty"><h2>Combine figures</h2><p class="note">Click Add to panels in Figure view, or open a saved project on the left. Combine up to four figures in one language and layout.</p><button class="primary" id="backToFigure">Back to figure</button></div>';
          $("backToFigure").onclick=()=>{p.view="figure";refresh();};
        }else{
          const result=PsyStudio.panels(p,board,panelAnalyses);
          analysis=result.a;labels=result.l;scene=result.scene;
        }
      }else analysis=PsyStudio.analyze(p);
      if(!panels&&analysis?.spec&&p.kind==="contrast"&&!p.contrast){
        p.contrast=structuredClone(analysis.spec);
        if($("contrastSettings"))$("contrastSettings").innerHTML=PsyWorkflow.contrastSettings(p.contrast,select);
      }
      if(p.kind==="diff"&&analysis?.allLevels){
        for(const [key,i] of [["to",1],["from",0]]){
          const picker=$("controls").querySelector('[data-role="'+key+'"]');
          if(picker){
            picker.replaceChildren(...analysis.allLevels.map(s=>new Option(s,s)));
            picker.value=analysis.xLevels[i];
          }
        }
      }
      if(analysis){
        labels??=PsyStudio.labels(p,analysis);
        notes.push(...analysis.warnings);
        if(labels.missing.length)notes.push((panels?"Translate the missing labels in the panel or shared title. ":"Use Edit labels to translate these fields. ")+labels.missing.join(", "));
        if(!data){
          scene??=PsyStudio.draw(p,analysis,labels);
          notes.push(...PsyJournals.audit(p,scene));
          preview.innerHTML=renderPreview(panelAnalyses);
        }
      }
    }catch(e){
      if(!data)preview.innerHTML='<div class="message error">'+esc(e.message)+'</div>';
      else notes.push(e.message);
    }
    const infoBox=$("analysisInfo"),opened=infoBox.querySelector("details")?.open;
    infoBox.innerHTML=PsyWorkflow.summary(p,analysis);
    infoBox.hidden=!infoBox.innerHTML;
    if(opened&&infoBox.querySelector("details"))infoBox.querySelector("details").open=true;
    if($("savePlan"))$("savePlan").disabled=!analysis;
    $("reading").disabled=!scene&&!readChinese;
    if(data)dataView();
    $("warnings").innerHTML=notes.length?'<div class="message">'+notes.map(esc).join("<br>")+'</div>':"";
    let info=[];
    if(panels)info.push([board.items.length,"panels"]);
    else if(!analysis){if(!design)info.push([p.rows.length,"rows"]);}
    else if(design){
      info.push([analysis.used,p.kind==="prediction"?"predictions":"steps"]);
      if(analysis.totalMs)info.push([analysis.totalMs,"ms"]);
    }else if(["model","mixed"].includes(p.mode))info.push([analysis.used,"estimates"]);
    else{
      if(analysis.participants!=null)info.push([analysis.participants,"participants"]);
      info.push([analysis.trials??analysis.used,p.mode==="sdt"?"trials":"valid rows"]);
      if(p.config.input!=="summary")info.push([analysis.filtered+analysis.excluded,"excluded"]);
    }
    if(!data)info.push([p.style==="slide"?"16∶9":p.width+" mm",""]);
    $("counts").innerHTML=info.map(([n,label])=>'<span><b>'+n+'</b>'+label+'</span>').join("");
    $("review").hidden=panels||design;$("review").disabled=!labels;
    $("pin").hidden=p.view!=="figure";
    $("pin").disabled=!scene||editing<0&&board.items.length>=4;
    $("pin").innerHTML=editing>=0?icon("check")+"Update panel "+panelID(editing):icon("plus")+"Add to panels";
    $("edit").disabled=panels?!board.items.length:!analysis&&!design;
    $("export").disabled=panels&&!scene;
    $("save").title=board.items.length?"The project includes all source columns for the current figure and every panel.":"Save the source data and settings to your device";
  }
  function edit(){
    const panels=p.view==="panels",target=panels?board:p;
    const entries=panels?[]:PsyStudio.expert(p)?PsyExpert.entries(p,analysis):PsyLabels.entries(p,analysis);
    const arr=[["Title",...target.title],["Extra note",...target.note],...entries];
    const input=(s,key)=>'<input maxlength="240" aria-label="'+esc(key)+'" value="'+esc(s)+'" placeholder="'+(key.startsWith("Title")?"Automatic":"")+'">';
    show("Edit labels",'<p class="note">Leave the title blank to generate one. Check labels in both languages. To keep a term unchanged, enter it in both columns.</p><div class="trans"><span>Source</span><b>English</b><b>日本語</b></div>'+arr.map(([k,en,ja])=>'<div class="trans"><span>'+esc(k)+'</span>'+input(en,k+" EN")+input(ja,k+" JA")+'</div>').join("")+'<div class="actions"><button id="applyText" class="primary">Apply</button></div>');
    $("applyText").onclick=()=>{
      const inputs=[...$("dialogBody").querySelectorAll("input")].map(v=>v.value.trim());
      target.title=inputs.slice(0,2);target.note=inputs.slice(2,4);
      if(panels){dialog.close();changed();return;}
      const updated=new Map(Object.entries(p.labels));
      entries.forEach(([k,en,ja],i)=>{
        const values=inputs.slice(i*2+4,i*2+6);
        if(values[0]!==en||values[1]!==ja)updated.set(k,values);
      });
      p.labels=Object.fromEntries(updated);dialog.close();changed();
    };
  }
  function review(){
    const a=analysis,c=p.config;
    if(labels.numeric){
      const [head,...values]=labels.numeric;
      const rows=values.map(row=>row.map(x=>x==null?"—":typeof x==="number"?Number(x.toPrecision(8)):x));
      show("Check values",'<p class="note">'+esc(labels.note)+'</p><div class="table-scroll">'+htmlTable(head,rows)+'</div><p class="note">This preview shows up to eight significant digits. The CSV keeps the full precision.</p><div class="actions"><button class="primary" data-action="csv">Export values as CSV</button></div>');
      return;
    }
    const fmt=n=>n===null?"—":Number(n.toPrecision(8)).toString();
    const model=p.mode==="model";
    const head=[p.kind==="diff"?"Difference":c.x,...(c.group?[c.group]:[]),...(!model?["n","Trials","Mean","SD","SE"]:["Estimate"]),"Lower","Upper"];
    const rows=a.cells.map(s=>[s.x,...(c.group?[s.group]:[]),...(!model?[s.n,s.trials,fmt(s.mean),fmt(s.sd),fmt(s.se)]:[fmt(s.mean)]),fmt(s.lo),fmt(s.hi)]);
    const desc=model?"Estimates and bounds are shown on their original scale. Check the interval type against your model.":esc(PsyLabels.methodNote(c,"en",p.kind==="diff"));

    show("Check values",'<p class="note">'+desc+'</p><div class="table-scroll">'+htmlTable(head,rows)+'</div><p class="note">'+(model?"":p.rows.length+' rows. Filtered out '+a.filtered+' rows and excluded '+a.excluded+' rows for validity or range. '+(p.kind==="diff"?"Differences subtract the first condition from the second for each person. For binary outcomes, this table gives proportion differences and the plot shows percentage points.":"Intervals around condition means do not test group differences or interactions."))+'</p><div class="actions"><button class="primary" data-action="csv">Export values as CSV</button></div>');
  }

  function replace(next,saved=false,fromPanel=false,approvedBoard=false){
    if(dirty&&!confirm("Discard unsaved changes to the current figure and switch?"))return false;
    if(saved){
      if(boardDirty&&!approvedBoard&&!confirm("Opening a project replaces unsaved panels. Continue?"))return false;
      board=next.board||PsyStudio.board();delete next.board;boardDirty=false;
    }else{
      // Carry output choices across figures, but never copy variable mappings or participant data.
      for(const k of ["lang","style","journal","journalBase","width","palette","grid","precision","format","dpi","fontSize"]){
        if(k in p)next[k]=p[k];
        else if(fromPanel)delete next[k];
      }
    }
    editing=next.editing??-1;delete next.editing;
    p=next;dirty=false;page=0;dialog.close();refresh();
    $("controls").scrollTop=0;$("viewport").scrollTop=0;
    return true;
  }
  function choose(){
    const list=keys=>keys.map(k=>entry("demo-"+k,...examples[k],"figure")).join("");
    show("New or open",entry("open","Open project","Includes saved panels","folder")+entry("import","Import data","CSV, TSV, Excel or paste","data")+
      '<h3>Study design</h3>'+list(["flow","timeline","prediction"])+
      '<h3>Analysis with simulated data</h3>'+list(["contrast","rain","scatter","mixed","sdt"])+entry("dual","Recognition in two panels","Replaces current panels after confirmation","panels")+
      '<h3>Example studies</h3>'+list(["imagery","involuntary","recognition","reaction","model"])+
      '<p class="note">Single examples and data imports keep your panels. Saved projects and the two-panel demo load their own layouts.</p>');
  }
  function help(){
    show("Using PsyFig",'<h3>Choose a starting point</h3>'+
      '<p class="note">Open New to try a simulated study. For an experimental diagram, start blank or edit the example. Give blank screens their own duration in a timeline. Prediction figures always identify the values as hypothetical.</p>'+
      '<h3>Prepare your data</h3><p class="note">Import a UTF-8 CSV, TSV or Excel workbook, or paste rows with a header. Use a unique anonymous ID for each participant. Each row can be one trial or a per-person mean for a condition.</p>'+
      '<h3>Chinese preview</h3><p class="note">EN and 日本語 set the output language. Chinese preview translates built-in captions and familiar terms offline. Choose Edit preview terms to fill gaps. The translations apply only to this tab until reload. Switch off the preview to check the actual layout.</p>'+
      htmlTable(["participant_id","condition","score"],[["P01","pre","4"],["P01","post","6"],["P02","pre","3"],["P02","post","4"]])+
      '<h3>Check the units</h3><p class="note">Map the columns and choose the design. For binary data, check what 1 means. You need trials in which the event did not happen to estimate an occurrence rate. Validity flags accept 1/0 or TRUE/FALSE. Missing measurements are never filled with zeros.</p>'+
      '<h3>Review the analysis</h3><p class="note">Check what 1 means, the trial filter and the participant count above the plot. Open the strip to review exclusions. Use Filter or a validity flag to keep correct trials. Set inclusive limits in the original units before choosing the summary per person. Use the default mean or select a median, trimmed mean or geometric mean.</p>'+
      '<h3>Planned contrasts</h3><p class="note">Try New → Planned contrasts. Map two repeated factors, each with two levels. Every ID must occur in all four cells. For each person, find the change in A at each level of B, then subtract the second change from the first. Swap either factor to reverse the interaction. Mean differences in binary rates are in percentage points. Use an external model for mixed or incomplete designs.</p>'+
      '<p class="note">Intervals use participant t or participant bootstrap. They do not adjust for multiple comparisons or model item variability. Wilson intervals require one independent binary observation per person. Summary CSVs preserve reported values. Reopen a project for full editing or save an analysis plan to reuse settings without observation rows.</p>'+
      '<h3>Explore distributions and models</h3><p class="note">Rainclouds omit density for fewer than three people or a constant measure. Scatterplots use a pair of means per person and fit a line within each group. Mixed-effects figures use estimates from a model you already fitted. Signal detection takes yes/no trials or counts. By default it adds 0.5 to all four cells for d′ and c.</p>'+
      '<h3>Combine and share</h3><p class="note">Choose Add to panels for each figure, then open Panels to arrange up to four snapshots. After editing one, click Update panel. Check bilingual labels before export. Journal presets store layout preferences only. Check the latest journal guidelines before submission.</p>'+
      '<h3>Protect your data</h3><p class="note">Saved projects include every imported column for the current figure and all panels. Remove identifiers and hidden spreadsheet data before import. Share a reviewed export instead of the project file.</p>');
  }
  function checkData(q){
    function form(){
      show("Confirm the analysis",'<div class="review-form" id="reviewForm">'+PsyWorkflow.rawReview(q,select,toggle)+
        '<div class="actions"><button id="cancelCheck">Cancel</button><button id="mapLater">Edit in sidebar</button><button id="useMapping" class="primary">Confirm and plot</button></div></div>');
      $("checkResult").innerHTML=PsyWorkflow.result(q);
      $("reviewForm").onchange=e=>{
        const input=e.target,key=input.dataset.role;
        if(!key)return;
        PsyWorkflow.set(q,key,input.type==="checkbox"?input.checked:input.value);
        if(["binary","filter","y"].includes(key))form();
        else $("checkResult").innerHTML=PsyWorkflow.result(q);
      };
      $("cancelCheck").onclick=()=>dialog.close();
      $("mapLater").onclick=()=>{q.view="data";replace(q);};
      $("useMapping").onclick=()=>{
        try{PsyStudio.analyze(q);replace(q);}catch(e){error(e);}
      };
    }
    form();
  }
  function restoreSummary(rows,name,warnings){
    const normal=PsyExpert.fromSummary(rows,name);
    normal.sourceWarnings.push(...warnings);
    show("Signal detection estimates",
      '<p class="note">This file contains estimates and counts. Restore the estimates to preserve the original method. Pooling counts can change d′ and c. Individual observations cannot be recovered from totals.</p>'+
      '<div class="actions"><button id="repool">Recompute pooled</button><button class="primary" id="keepEstimates">Keep estimates</button></div>');
    $("keepEstimates").focus();
    $("keepEstimates").onclick=()=>replace(normal);
    $("repool").onclick=()=>{
      if(!confirm("Recalculate from pooled counts? This changes the analysis unit and can change the estimates."))return;
      try{
        const q=PsyExpert.fromTotals(rows,name);
        q.sourceWarnings.push(...warnings);
        replace(q);
      }catch(e){error(e);}
    };
  }
  function loadPlan(source){
    if(p.view==="panels")throw Error("Open the individual figure before applying a plan.");
    const next=PsyPlan.apply(p,source);
    if(!confirm("Apply column mappings, trial filters, order and labels to the current data? Review the analysis and any existing caption afterward."))return;
    p=next;
    if(p.view==="data")p.view="figure";
    dialog.close();changed();
  }
  function savePlan(){
    try{
      const plan=PsyPlan.make(p,analysis);
      if(!confirm("Save settings without observation rows? Column names, condition names, filter values and labels remain in the file. Check them before sharing."))return;
      PsyExport.save(new Blob([JSON.stringify(plan,null,2)],{type:"application/json"}),"PsyFig-"+p.kind+".psyfig-plan.json");
    }catch(e){error(e);}
  }
  function importData(){
    show("Import data",'<p class="note">Files are processed locally. Use one row per trial, one per participant in each condition, or one per model estimate.</p>'+
      '<label class="row"><span>Data type</span><select id="mode"><option value="raw">Trials or participant means</option><option value="scatter">Scatterplot · two measures per person</option><option value="rain">Raincloud · distribution by condition</option><option value="sdt">Signal detection · counts or trials</option><option value="mixed">Mixed-effects model · fitted results</option><option value="model">Estimates with 95% intervals</option></select></label>'+
      '<input hidden type="file" id="fileInput" accept=".csv,.txt,.tsv,.xlsx,.json"><button class="file" id="filePick">'+icon("folder")+'Choose CSV, TSV, Excel or a saved project</button>'+
      '<div id="worksheet"></div><p class="note">In Excel, paste formulas as values first. Percentages are read as fractions and dates as serial numbers.</p>'+
      '<h3>Or paste rows with column names</h3><textarea rows="6" id="pasted"></textarea><div class="note" id="formatHelp"></div><div class="actions"><button id="template">Download example data</button><button class="primary" id="importNow">Load data</button></div>');
    const formats={
      raw:["participant_id,condition,score\nP01,A,5\nP01,B,6\nP02,A,4\nP02,B,5","Choose the ID, condition, measure and design after importing."],
      scatter:["participant_id,group,pre,post\nP01,A,3,5\nP02,A,4,6\nP03,A,7,5","Each row needs X and Y for the same person. Group is optional. Repeated rows are averaged by person."],
      sdt:["participant_id,condition,hit,miss,false_alarm,correct_rejection\nP01,A,17,3,5,15\nP02,A,13,7,2,18","For trials, use participant_id, condition, signal, response. By default, 1 means signal present or a yes response. Check coding and aggregation after import."],
      mixed:["term,estimate,lower,upper\ntraining,0.3,0.1,0.5","Import fixed effects, predictions or random deviations. Add a group column if needed. Check the scale and intervals."],
      model:["term,estimate,lower,upper\nGroup,0.24,0.11,0.37","Specify the estimate, lower bound, upper bound and interval type."]
    };
    formats.rain=formats.raw;
    const format=()=>{
      const [example,hint]=formats[$("mode").value];
      $("pasted").placeholder=example;$("formatHelp").textContent=hint;
    };
    $("mode").value=["sdt","mixed","model"].includes(p.mode)?p.mode:["scatter","rain"].includes(p.kind)?p.kind:"raw";
    $("mode").onchange=format;format();
    $("template").onclick=()=>PsyExport.run("raw",PsyPlan.sample($("mode").value));
    $("filePick").onclick=()=>$("fileInput").click();
    let sheets=[],name="Pasted data";
    $("pasted").oninput=()=>{if($("pasted").value.trim()){sheets=[];$("worksheet").innerHTML="";$("fileInput").value="";name="Pasted data";}};
    $("fileInput").onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      const button=$("importNow");
      button.disabled=true;sheets=[];$("worksheet").innerHTML="";$("dialogError").textContent="";
      try{
        if(/\.json$/i.test(file.name)){
          if(file.size>256*1024**2)throw Error("This project is larger than 256 MB.");
          const source=JSON.parse(await file.text());
          if(!dialog.open||button!==$("importNow"))return;
          if(source?.type===PsyPlan.type)return loadPlan(source);
          if(source?.type==="PsyFig.layout.1")return loadTemplate(source);
          replace(PsyProject.restore(source),true);return;
        }
        if(file.size>48*1024**2)throw Error("Please reduce the data file to 48 MB or less.");

        name=file.name.replace(/\.[^.]+$/,"");
        let result;
        if(/\.xlsx$/i.test(file.name))result=await PsyExcel.read(file);
        else{
          const bytes=await file.arrayBuffer();
          let text;
          try{text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
          catch{throw Error("Save this file as CSV UTF-8 or Excel .xlsx to preserve IDs and text.");}
          result=[{name:file.name,rows:PsyData.parse(text),warnings:[]}];
        }
        if(!dialog.open||button!==$("importNow"))return;
        if(!result.length)throw Error("No readable data in this file.");
        sheets=result;
        $("pasted").value="";
        $("worksheet").innerHTML=select("sheet","Worksheet",sheets.map((v,i)=>[i,v.name]),0)+'<p id="importInfo" class="note"></p>';
        const picker=$("worksheet").querySelector("select");
        picker.onchange=()=>{
          const s=sheets[Number(picker.value)];
          $("importInfo").textContent=s.rows[0].slice(0,14).join(" · ")+"\n"+(s.warnings||[]).join(" ");
        };picker.onchange();
      }catch(e){if(button===$("importNow"))error(e);}
      finally{button.disabled=false;}
    };
    $("importNow").onclick=()=>{
      try{
        const sheet=sheets.length?sheets[Number($("worksheet").querySelector("select").value)]:{rows:PsyData.parse($("pasted").value)};
        const rows=PsyData.readRows(sheet.rows,sheets.length>0&&/\.xlsx$/i.test($("fileInput").files[0]?.name||""));
        const mode=$("mode").value;
        const summaryType=PsyWorkflow.summaryType(rows);
        if(summaryType==="sdt")return restoreSummary(rows,name,sheet.warnings||[]);
        if(summaryType)throw Error("This is an exported summary. Reopen its .psyfig.json project or load the source rows to avoid analyzing estimates as trials.");
        const project=PsyData.make(rows,name,"",["rain","scatter"].includes(mode)?"raw":mode);
        if(PsyStudio.expert(project))PsyExpert.configure(project);
        if(mode==="rain"||mode==="scatter")project.kind=mode;
        if(mode==="scatter"){
          const cols=Object.keys(rows[0]);
          const find=keys=>keys.map(key=>cols.find(h=>h.toLowerCase()===key)).find(Boolean)||"";
          project.config.x=find(["x","pre","baseline"]);project.config.y=find(["y","post","score","outcome"]);
        }
        project.sourceWarnings=sheet.warnings||[];
        if(/_DEMO_data(?: \(\d+\)| \d+)?$/i.test(name)){
          project.example="simulation";
          project.sourceWarnings.push("Reloaded example data are still labeled as simulated.");
        }
        if(mode==="raw"||mode==="rain")return checkData(project);
        replace(project);
      }catch(e){error(e);}
    };
  }
  function loadTemplate(source){
    const t=PsyJournals.parse(source);
    if(PsyJournals.get(t.id)&&!confirm("Overwrite the existing style with the same name?"))return;
    const persisted=PsyJournals.put(t);
    PsyJournals.apply(p,t);dialog.close();changed();
    toast(persisted?"Style saved and applied.":"This browser cannot keep the style across sessions. Save a copy as a file.");
  }
  function formats(){
    const J=PsyJournals,cur=J.settings(p);
    const old=J.get(p.journal);
    const name=p.journal?.startsWith("local:")?p.journal.slice(6):"";
    show("Journal styles",'<p class="note">Styles contain layout settings only. Save one for each journal or download a copy for another computer.</p>'+
      select("target","Load style",J.options(),old?.id,"Current settings")+'<div id="guide" class="note"></div>'+
      '<label class="row"><span>Width (mm)</span><input id="mm" type="number" min="75" max="240" required></label>'+
      '<label class="row"><span>Font size (pt)</span><input id="pt" type="number" min="8" max="14" step="0.5" required></label>'+
      select("colors","Palette",[["ocean","Blue and orange"],["mono","Grayscale"],["leaf","Green and purple"]],cur.palette)+
      select("places","Decimals",[0,1,2,3,4,5],cur.precision)+
      select("preferred","Image format",[["svg","SVG · Vector"],["tif","TIFF · Lossless LZW"],["png","PNG"]],cur.format)+
      select("resolution","Resolution",[["300","300 dpi"],["600","600 dpi"]],cur.dpi)+
      toggle("lines","Grid lines",cur.grid)+
      '<label class="row"><span>Style name</span><input maxlength="80" id="layoutName" placeholder="e.g. Memory & Cognition · Single column"></label>'+
      '<div class="actions profile-actions"><input type="file" hidden id="layoutFile" accept=".json"><button id="upload">Open file</button><button id="download">Download style</button><button id="forget" hidden>Delete style</button></div>'+
      '<div class="actions profile-actions"><button id="apply">Apply once</button><button class="primary" id="store">Save and apply</button></div>');
    const el=k=>$("dialogBody").querySelector('[data-role="'+k+'"]'),picker=el("target");
    const fill=(v,n)=>{
      $("mm").value=v.width;$("pt").value=v.fontSize;
      el("colors").value=v.palette;el("lines").checked=v.grid;el("places").value=v.precision;
      el("resolution").value=v.dpi;el("preferred").value=v.format;$("layoutName").value=n;
      $("forget").hidden=!picker.value.startsWith("local:");
      const base=J.rule({journalBase:v.base??v.id});
      const hint=base?.id==="plos"?"Use TIFF or EPS with 8–12 pt text. For TIFF, use LZW and 300–600 dpi. ":base?"APA recommends 8–14 pt text in figures. ":"";
      $("guide").innerHTML=(base?'<a target="_blank" rel="noopener noreferrer" href="'+base.url+'">'+esc(base.name)+' guidelines ↗</a> ':"")+hint+"Presets are starting points. Check current instructions before submitting.";
    };
    picker.onchange=()=>{
      const t=J.get(picker.value);
      fill(t||{...cur,base:p.journalBase},t?.base!==undefined?t.name:"");
    };
    fill({...cur,base:p.journalBase},name);
    const get=()=>{
      const src=J.get(picker.value);
      const conf={width:Number($("mm").value),fontSize:Number($("pt").value),palette:el("colors").value,
        precision:Number(el("places").value),format:el("preferred").value,dpi:Number(el("resolution").value),grid:el("lines").checked};
      return {...J.validate(conf),journalBase:src?.base??src?.id??p.journalBase??""};
    };
    const run=fn=>()=>{try{fn();}catch(e){error(e);}};
    $("apply").onclick=run(()=>{
      const t=get();
      J.apply(p,{...t,id:picker.value,base:t.journalBase});
      dialog.close();changed();
    });
    $("store").onclick=run(()=>{
      if(!$("layoutName").value.trim())throw Error("Enter a name for the style.");
      loadTemplate(J.create(get(),$("layoutName").value));
    });
    $("download").onclick=run(()=>{
      const t=J.create(get(),$("layoutName").value.trim()||J.get(picker.value)?.name||"PsyFig");
      PsyExport.save(new Blob([JSON.stringify(t,null,2)],{type:"application/json"}),t.name.replace(/[\\/:*?"<>|]/g,"_")+".psyfig-style.json");
    });
    $("upload").onclick=()=>$("layoutFile").click();
    $("layoutFile").onchange=async e=>{
      const f=e.target.files[0];if(!f)return;
      try{
        if(f.size>32768)throw Error("Choose a style file up to 32 KB.");
        const t=JSON.parse(await f.text());
        if(dialog.open&&e.target===$("layoutFile"))loadTemplate(t);
      }catch(err){error(err);}
    };
    $("forget").onclick=run(()=>{
      if(!picker.value.startsWith("local:")||!confirm("Remove this saved style? Existing projects will keep their settings."))return;
      const ok=J.remove(picker.value);
      if(p.journal===picker.value)delete p.journal;
      dialog.close();refresh();toast(ok?"Style removed.":"Storage is unavailable. This change only affects this session.");
    });
  }
  function exportMenu(){
    let html="";
    const missing=labels?.missing.length, data=p.view==="data",panels=p.view==="panels";
    if(!data)html+='<p class="export-language">Output language · <b>'+outputName()+'</b>'+(readChinese?" · Chinese preview excluded":"")+'</p>';
    if(panels&&pendingPanel())html+='<p class="message">The layout still uses the last saved version of panel '+panelID(editing)+'.</p>';
    if(!data&&missing)html+='<p class="message">'+(panels?"Translate the missing panel labels or shared title first.":"Add missing titles, notes or terms in this language first.")+'</p>'+(panels?"":entry("edit","Edit labels","Review translations","edit"));
    if(!data&&!scene&&!missing)html+='<p class="message">Resolve the preview errors before exporting.</p>';
    if(!data&&!missing&&labels){
      if(p.view==="table")html+=entry("docx","Word table","Editable cells · .docx","table");
      if(scene){
        if(p.style==="slide")html+=entry("pptx","PowerPoint","Editable shapes · 16∶9","slide");
        const pref=p.style==="paper"?p.format:"",dpi=p.dpi||600;
        const mark=(kind,res)=>pref===kind&&(!res||dpi===res)?" · Preferred":"";
        const problems=PsyJournals.audit(p,scene);
        if(problems.length)html+='<p class="message">'+problems.map(esc).join("<br>")+'</p>';
        html+=entry("svg","SVG"+mark("svg"),"Vector text and lines","figure");
        if(p.style==="paper")html+=entry("print","Print or save as PDF","Actual size · Turn off headers and footers","file");
        const options=p.style==="paper"?[300,600]:[144,288];
        for(const kind of (p.style==="paper"?["tif","png"]:["png"]))for(const res of options){
          html+=entry(kind+res,(kind==="tif"?"TIFF":"PNG")+" · "+Math.round(scene.w*res/72)+" × "+Math.round(scene.h*res/72)+mark(kind,res),res+" dpi"+(kind==="tif"?" · LZW":""),"download");
        }
      }
      html+=entry("caption","Title and caption","Plain text · .txt");
    }
    if(!panels&&p.mode!=="design"){
      if(labels)html+=entry("csv","Summary values",p.kind==="contrast"&&p.config.binary?"Percentage points · .csv":"Original units · .csv","table");
      if(p.config.input!=="summary")html+=entry("raw","Source data","All imported columns · .csv","data");
    }
    show("Export"+($("demo").hidden?"":" · "+$("demo").textContent),html);
  }
  $("dialogBody").onclick=async e=>{
    const cmd=e.target.closest("button")?.dataset.action;
    if(!cmd)return;
    if(cmd==="open"){importData();$("fileInput").click();return;}
    if(cmd==="import"){importData();return;}
    if(cmd==="dual"){
      const demo=PsyWorkflow.dual(p,board,message=>confirm(message));
      if(demo)replace(demo,true,false,board.items.length>0);
      return;
    }
    if(cmd==="edit"){dialog.close();$("edit").click();return;}
    if(cmd.startsWith("demo-")){replace(PsyStudio.example(cmd.slice(5)));return;}
    dialog.close();
    const context=p.view==="panels"?{...p,board,name:"PsyFig",example:board.items.some(item=>item.example)?"simulation":""}:p;
    try{await PsyExport.run(cmd,context,analysis,labels,scene);}
    catch(err){error(err);}
  };
  document.querySelectorAll("[data-icon]").forEach(i=>{i.outerHTML=icon(i.dataset.icon);});
  $("choose").onclick=choose;$("importBtn").onclick=importData;
  $("newProject").onclick=choose;$("journalMenu").onclick=formats;
  $("pin").onclick=()=>{
    if(p.view!=="figure"||!scene||editing<0&&board.items.length>=4)return;
    const i=editing<0?board.items.length:editing;
    board.items[i]=PsyStudio.snapshot(p);
    boardDirty=true;dirty=false;
    const updated=editing>=0;
    editing=-1;
    if(updated)p.view="panels";
    refresh();
    toast(updated?"Updated panel "+panelID(i):"Added panel "+panelID(i)+". Open Panels to review or add another figure.");
  };
  $("help").onclick=help;
  $("save").onclick=async()=>{
    try{
      if(pendingPanel()&&!confirm("Panel "+panelID(editing)+" has pending changes. Save both the draft and the previous panel?"))return;
      const project=packed();
      PsyProject.restore(project);
      await PsyExport.run("save",project);toast("Project download requested. Includes source data for the current figure and all panels.");dirty=boardDirty=false;
    }catch(e){error(e);}
  };
  $("close").onclick=()=>dialog.close();
  $("reading").onclick=()=>{
    readChinese=!readChinese;
    $("viewport").scrollTop=0;
    refresh();
  };
  $("preview").addEventListener("click",event=>{
    if(event.target.closest("#editReading"))editReading();
  });
  $("review").onclick=review;
  $("export").onclick=exportMenu;
  window.addEventListener("beforeunload",event=>{if(dirty||boardDirty){event.preventDefault();event.returnValue=true;}});
  refresh();
})();
