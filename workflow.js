// SPDX-License-Identifier: GPL-3.0-only
(() => {
  "use strict";
  const esc=v=>PsyPlot.esc(v??"");
  const aggregation=[["mean","Mean"],["median","Median"],["trimmed","Trim 10% per tail"],["geometric","Geometric mean"]];
  const intervals=[["t","Participant t"],["bootstrap","Participant bootstrap"],["wilson","Wilson · independent"]];
  const choices=[["interaction","Interaction + A effects"],["simple","Four simple effects"],["main","Two main effects"],["all","All seven contrasts"],["custom","Custom weights"]];
  const designs=[["unspecified","Unconfirmed"],["within","Within subjects"],["between","Between subjects"]];
  const label=(options,value)=>options.find(row=>row[0]===value)?.[1]||"";
  const levels=(p,key)=>[...new Set(p.rows.map(row=>row[key]))].filter(Boolean);
  function event(c){
    return '<label class="row"><span>1 means</span><input maxlength="120" data-role="eventName" placeholder="Describe event" value="'+esc(c.eventName)+'"></label>';
  }
  function controls(p,select){
    const c=p.config;
    if(p.mode!=="raw")return "";
    let html="";
    if(p.kind!=="scatter"){
      const methods=c.binary&&c.design!=="within"&&!["diff","paired","contrast"].includes(p.kind)?intervals:intervals.slice(0,2);
      if(c.ciMethod==="wilson"&&methods.length===2)methods.push(intervals[2]);
      html+=c.binary?event(c):select("aggregateY","Per person",aggregation,c.aggregateY||"mean")+
        '<div class="row"><span>Keep Y</span><input data-role="minY" type="number" step="any" aria-label="Minimum included value" placeholder="Min" value="'+esc(c.minY)+'">–<input data-role="maxY" type="number" step="any" aria-label="Maximum included value" placeholder="Max" value="'+esc(c.maxY)+'"></div>';
      html+=select("ciMethod","95% CI",methods,c.ciMethod||"t");
      if(c.ciMethod==="wilson")html+='<p class="note">Only for one independent observation per person. Verify independence before use.</p>';
    }
    return html+(p.kind==="contrast"?'<div id="contrastSettings">'+contrastSettings(p.contrast,select)+'</div>':"");
  }
  function contrastSettings(sp,select){
    const reset='<button type="button" class="mini" data-flip="reset">Reset order</button>';
    let html='<div class="section-title">Planned contrasts'+(sp?reset:"")+'</div>';
    if(!sp)return html+'<p class="note">Set condition A and group B to two repeated factors. Select within subjects. Each person needs all four cells.</p>';
    html+=select("focus","Show",choices,sp.focus);
    for(const [key,name] of [["x","A"],["group","B"]]){
      const pair=key==="x"?[...sp.x].reverse():sp.group;
      html+='<button type="button" class="flip" data-flip="'+key+'"><b>'+name+'</b><span>'+esc(pair.join(" − "))+'</span><strong>⇄ Swap</strong></button>';
    }
    if(sp.focus==="custom"){
      html+='<p class="note">One weight per cell. Sum to zero. Swapping levels reassigns the weights in this order.</p><div class="weights">';
      sp.group.forEach((g,j)=>sp.x.forEach((x,i)=>{
        const k=2*j+i;
        html+='<label><span>'+esc(x+" / "+g)+'</span><input type="number" step="any" data-role="w'+k+'" value="'+sp.weights[k]+'"></label>';
      }));
      html+='</div>';
    }else html+='<p class="note">Both factors must be repeated. Subtract the second A effect from the first for the interaction. Main effects weight levels equally.</p>';
    return html;
  }
  function set(p,key,value){
    const c=p.config;
    if(key==="focus"&&p.contrast){p.contrast.focus=value;return;}
    if(/^w[0-3]$/.test(key)&&p.contrast){
      if(value===""||!Number.isFinite(Number(value)))throw Error("Enter a finite weight.");
      p.contrast.weights[Number(key[1])]=Number(value);
      return;
    }
    // Changing the subset invalidates an outcome alias inherited from a demo.
    if(["filter","level","binary","y"].includes(key)&&c[key]!==value&&c.y==="response"&&
       Object.hasOwn(p.labels,c.y)&&["false_rate","hit_rate"].some(k=>Object.hasOwn(p.labels,k)&&
         p.labels[k].every((s,j)=>p.labels[c.y][j]===s)))delete p.labels[c.y];
    c[key]=value;
    if(["x","group","filter","level","valid","id"].includes(key)){
      p.pair=[];delete p.order;
      if(["x","group"].includes(key))delete p.contrast;
    }
    if(["y","binary"].includes(key)){p.limits=["",""];delete c.eventName;}
    if(key==="filter")c.level="";
    if(key==="y"){c.binary=false;c.minY=c.maxY="";c.aggregateY="mean";}
    if(key==="binary"&&value){c.aggregateY="mean";c.minY=c.maxY="";}
    if((key==="y"||key==="binary"||key==="design"&&value==="within")&&c.ciMethod==="wilson")c.ciMethod="t";
    if(key==="x")c.reverse=false;
    if(key==="design"&&value!=="within"&&["diff","paired"].includes(p.kind))p.kind="dot";
  }
  function summary(p,a){
    if(p.view==="panels")return "";
    if(p.mode==="sdt")return PsyExpert.diagnostics(p,a);
    if(p.mode!=="raw"||!a)return "";
    const c=p.config,scatter=p.kind==="scatter";
    const keep=[c.filter?c.filter+" = "+c.level:"All trial types",c.valid?c.valid+" = valid":""];
    const measure=scatter?c.x+" × "+c.y:c.y+(c.binary?" · 1 = "+(c.eventName||"unspecified event"):"");
    const stats=[measure,...keep,scatter?"Paired means":"Per person · "+label(aggregation,c.aggregateY||"mean"),
      a.participants+" people",a.used+" / "+p.rows.length+" rows"].filter(Boolean);
    if(!scatter&&(c.minY||c.maxY))stats.push((c.minY||"−∞")+" ≤ Y ≤ "+(c.maxY||"∞"));
    const out=a.outOfRange||0,pair=a.outsidePair||0;
    const detail=["ID · "+c.id,scatter?"":label(designs,c.design),c.x,c.group,
      scatter?"":label(intervals,c.ciMethod||"t")+" · 95% CI",
      "Trial filter "+(a.filtered-pair),"Outside pair "+pair,"Invalid "+(a.excluded-out),
      "Below "+(a.belowMin||0),"Above "+(a.aboveMax||0)];
    let html='<details><summary>'+esc(stats.join(" · "))+'</summary><p class="note">'+esc(detail.filter(Boolean).join(" · "))+'</p>';
    if(a.spec){
      const [x0,x1]=a.spec.x,fmt=v=>Number((v*(c.binary?100:1)).toPrecision(6))+(c.binary?"%":"");
      const change=v=>Number(((v[1].mean-v[0].mean)*(c.binary?100:1)).toPrecision(6));
      const table=a.groups.map((g,j)=>{
        const b=a.cells.slice(2*j,2*j+2);
        return "<tr><td>"+esc(g)+"</td><td>"+fmt(b[0].mean)+"</td><td>"+fmt(b[1].mean)+"</td><td>"+change(b)+"</td></tr>";
      });
      html+='<div class="table-scroll"><table><thead><tr><th>'+esc(c.group)+'</th><th>'+esc(x0)+'</th><th>'+esc(x1)+'</th><th>'+esc(x1+" − "+x0)+(c.binary?" (pp)":"")+'</th></tr></thead><tbody>'+table.join("")+'</tbody></table></div>';
      const interaction=a.results.find(r=>r.key==="interaction");
      if(interaction){
        const unit=c.binary?100:1;
        const parts=a.results.slice(1,3).map(r=>"("+Number((r.mean*unit).toPrecision(6))+")");
        const formula=parts.join(" − ")+" ≈ "+Number((interaction.mean*unit).toPrecision(6))+(c.binary?" pp":"");
        html+='<p class="note">Interaction · '+esc(formula)+' · Rounded display, full precision for calculation.</p>';
      }
    }
    return html+'</details>';
  }
  function rawReview(q,select,toggle){
    const c=q.config,cols=Object.keys(q.rows[0]);
    const col=(k,label,optional=false)=>select(k,label,cols,c[k],optional?"None":"Select");
    return '<p class="note">Check the proposed columns and trial subset. Column names alone do not determine your research question. For a yes rate on only one type of trial, select that type below.</p>'+
      col("id","Participant")+col("x","Condition")+col("group","Group",true)+col("y","Measure")+
      select("design","Design",designs,c.design)+toggle("binary","Binary response (0 or 1)",c.binary)+(c.binary?event(c):"")+
      col("filter","Trial type",true)+(c.filter?select("level","Keep value",levels(q,c.filter),c.level,"Select"):"")+
      col("valid","Validity flag",true)+col("item","Item ID",true)+'<div id="checkResult"></div>';
  }
  function result(q){
    try{
      const a=PsyStudio.analyze(q);
      return summary(q,a)+'<p class="note">'+esc(a.warnings.join(" "))+'</p>';
    }catch(e){return '<p class="message">'+esc(e.message)+'</p>';}
  }
  function summaryType(rows){
    if(PsyExpert.isSummary(rows))return "sdt";
    const keys=Object.keys(rows[0]||{});
    const matches=fields=>fields.every(k=>keys.includes(k));
    return [["quantity","series","measure","condition_column","estimate","data"],
      ["term_or_level","coverage_pct","prediction_target","estimate","interval"],
      ["pearson_r","mean_x","mean_y","retained_level"],["contrast","w_a0b0","w_a1b1","ci_method"]].some(matches)?"estimates":"";
  }
  function dual(p,board,ask){
    if(board.items.length&&!ask("This demo will replace all current panels, including saved panel copies in this workspace. Continue?"))return null;
    const q=PsyStudio.pairedSDT();
    for(const key of ["lang","style","journal","journalBase","width","palette","grid","precision","format","dpi","fontSize"]){
      if(key in p){q[key]=p[key];for(const item of q.board.items)item[key]=p[key];}
    }
    return q;
  }
  globalThis.PsyWorkflow={controls,contrastSettings,set,summary,rawReview,result,summaryType,dual};
})();
