// SPDX-License-Identifier: GPL-3.0-only
// Repeated 2 x 2 contrasts. Columns vary first within each row of the design.
(() => {
  "use strict";
  const defaultWeights=[-1,1,1,-1];
  const focuses=["interaction","all","simple","main","custom"];
  function valid(v){
    return v&&focuses.includes(v.focus)&&[v.x,v.group].every(pair=>Array.isArray(pair)&&pair.length===2&&
      pair.every(s=>typeof s==="string"&&s.trim())&&pair[0]!==pair[1])&&
      Array.isArray(v.weights)&&v.weights.length===4&&v.weights.every(Number.isFinite);
  }
  function sample(){
    // A generic repeated design, deliberately different from a between-group trial.
    const rows=[];
    for(let i=1;i<=32;i++)for(const modality of ["visual","auditory"])for(const time of ["pre","post"]){
      const offset=modality==="visual"?0:1,post=Number(time==="post");
      const score=60+(i%9)-4+Math.round(5*Math.sin(2*i+offset+post*4))+
        post*(offset?4:12)+offset;
      rows.push({participant_id:"P"+i,time,modality,score:String(score)});
    }
    const p=PsyData.make(rows,"Planned contrasts · 2 × 2","simulation");
    Object.assign(p.config,{design:"within",x:"time",group:"modality",y:"score"});
    p.kind="contrast";
    p.contrast={x:["pre","post"],group:["visual","auditory"],focus:"interaction",weights:defaultWeights.slice()};
    return p;
  }
  function analyze(p,a){
    const c=p.config;
    if(p.mode!=="raw"||c.design!=="within"||!c.group)
      throw Error("Select a within-subjects design and a second repeated factor. Each person must contribute all four cells.");
    if(c.ciMethod==="wilson")throw Error("Use participant t or bootstrap intervals for paired contrasts.");
    if(a.xLevels.length!==2||a.groups.length!==2||a.cells.length!==4)
      throw Error("This contrast requires exactly two levels per factor and four observed cells. Check the filters.");
    const spec=p.contrast??{x:a.xLevels.slice(),group:a.groups.slice(),focus:"interaction",weights:defaultWeights.slice()};
    if(!valid(spec)||!spec.x.every(k=>a.xLevels.includes(k))||!spec.group.every(k=>a.groups.includes(k)))
      throw Error("The saved contrast levels no longer match the data. Reset the contrast order.");
    const cells=spec.group.flatMap(g=>spec.x.map(x=>a.cells.find(s=>s.group===g&&s.x===x)));
    const maps=cells.map(s=>new Map(s.points.map(pt=>[pt.id,pt.value])));
    const ids=Array.from(new Set(maps.flatMap(m=>Array.from(m.keys())))).sort();
    const incomplete=ids.filter(id=>maps.some(m=>!m.has(id))).length;
    if(incomplete||maps.some((m,i)=>m.size!==cells[i].points.length))
      throw Error("Participants missing a condition · "+incomplete+" / "+ids.length+
        ". Check IDs and trial filters. Between-group and incomplete designs require external model estimates. No one was silently removed.");
    if(ids.length<2)throw Error("At least two complete participants are required.");
    const w=spec.weights;
    const size=w.reduce((s,n)=>s+Math.abs(n),0);
    if(spec.focus==="custom"&&(!Number.isFinite(size)||!size||Math.abs(w.reduce((s,n)=>s+n,0))>size*1e-12))
      throw Error("Use finite weights summing to zero, with at least one nonzero weight.");
    const defs=[
      ["interaction",defaultWeights],
      ["a0",[-1,1,0,0]],["a1",[0,0,-1,1]],["b0",[1,0,-1,0]],["b1",[0,1,0,-1]],
      ["mainA",[-.5,.5,-.5,.5]],["mainB",[.5,.5,-.5,-.5]],["custom",w]
    ];
    const selected={interaction:[0,1,2],simple:[1,2,3,4],main:[5,6],all:[0,1,2,3,4,5,6],custom:[7]}[spec.focus];
    const results=selected.map(index=>{
      const [key,weights]=defs[index];
      // Center within person before summing to avoid cancellation at large offsets.
      const values=ids.map(id=>{
        let total=0;
        for(let i=1;i<4;i++)total+=weights[i]*(maps[i].get(id)-maps[0].get(id));
        return total;
      });
      return {key,weights:weights.slice(),...PsyStats.describe(values,c.ciMethod)};
    });
    if(results.some(r=>![r.mean,r.se,r.lo,r.hi].every(Number.isFinite)))throw Error("Contrast out of range. Rescale weights or input values.");
    const warnings=[...a.warnings];
    if(c.binary)for(const result of results){
      const max=result.weights.reduce((s,v)=>s+Math.max(0,v),0);
      if(result.lo< -max-1e-12||result.hi>max+1e-12){
        warnings.push("At least one interval exceeds its contrast bounds. Endpoints have not been clipped."); break;
      }
    }
    if(results.some(r=>r.lo===r.hi))warnings.push("A zero-width contrast interval can reflect identical observed differences.");
    return {...a,ciMethod:c.ciMethod||"t",cells,results,spec,groups:spec.group.slice(),xLevels:spec.x.slice(),warnings};
  }
  function build(p,a){
    const t=(en,ja,zh)=>p.lang==="zh"?zh:p.lang==="ja"?ja:en;
    const l=PsyLabels.build(p,a),c=p.config,sp=a.spec;
    const [x0,x1]=sp.x.map(l.label),[b0,b1]=sp.group.map(l.label);
    const A=x1+" − "+x0,B=b0+" − "+b1;
    const unit=c.binary?100:1;
    const scale=c.binary?t("pp","ポイント","百分点"):l.y;
    const mean=t("Average","平均","平均");
    const labels={
      interaction:t("Interaction","交互作用","交互作用"),
      a0:A+" · "+b0,a1:A+" · "+b1,b0:B+" · "+x0,b1:B+" · "+x1,
      mainA:A+" · "+mean,mainB:B+" · "+mean,
      custom:t("Custom contrast","指定対比","自定义对比")
    };
    const custom=sp.focus==="custom",n=a.results[0].n;
    const title=(p.lang==="zh"?p.zhText(...p.title):p.title[Number(p.lang==="ja")].trim())||
      (sp.focus==="interaction"?t("Interaction","交互作用","交互作用"):
      custom?labels.custom:t("Planned contrasts","計画対比","计划对比"))+" · "+l.y;
    const extra=p.lang==="zh"?p.zhText(...p.note):p.note[Number(p.lang==="ja")].trim();
    const direction=custom?sp.group.flatMap(g=>sp.x.map(x=>l.label(x)+" / "+l.label(g)))
      .map((s,i)=>s+" × "+sp.weights[i]).join(", "):"("+A+") × ("+B+")";
    const method=c.ciMethod==="bootstrap"?t("participant percentile bootstrap","参加者ブートストラップ・パーセンタイル法","参与者自助法·百分位"):"t";
    const end=t(". ","。","。");
    const note=t("Note. ","注．","注：")+(l.tag?l.tag+t(". ","。","。"):"")+
      (custom?t("Weights","重み","权重"):t("Direction","対比の向き","方向"))+" · "+direction+end+
      "n = "+n+end+t("Within-person contrasts","参加者内対比の平均","参与者内对比的均值")+(c.binary?t(" in percentage points","（ポイント）","（百分点）"):"")+end+
      t("Unadjusted 95% CIs","未調整の95%信頼区間","未做多重比较校正的 95% 置信区间")+" ("+method+")"+end+
      (c.filter?l.label(c.filter)+" = "+l.label(c.level)+end:"")+
      ((c.minY||c.maxY||(c.aggregateY&&c.aggregateY!=="mean"))?PsyLabels.methodNote(c,p.lang,true,true)+" ":"")+extra;
    const fmt=v=>{
      if(!v)return "0";
      const s=(v*unit).toFixed(p.precision);
      return Number(s)===0?(v*unit).toExponential(2):s;
    };
    const rows=a.results.map(r=>{
      let lo=fmt(r.lo),hi=fmt(r.hi);
      if(lo===hi&&r.lo!==r.hi){lo=String(r.lo*unit);hi=String(r.hi*unit);}
      return [labels[r.key],String(r.n),fmt(r.mean),fmt(r.se),"["+lo+", "+hi+"]"];
    });
    const estimate=t("Estimate","推定値","估计值")+(c.binary?" ("+scale+")":"");
    const headers=[t("Contrast","対比","对比"),"n",estimate,"SE",t("95% CI","95%信頼区間","95% 置信区间")];
    const numeric=[["contrast","n","estimate","se","lower","upper","unit","ci_method","factor_a","a0","a1","factor_b","b0","b1",
      "w_a0b0","w_a1b0","w_a0b1","w_a1b1","measure","aggregation","filter","retained_level","validity","min_y","max_y","data"],
      ...a.results.map(r=>[r.key,r.n,r.mean*unit,r.se*unit,r.lo*unit,r.hi*unit,c.binary?"percentage_points":"input_units",
        c.ciMethod||"t",c.x,...sp.x,c.group,...sp.group,...r.weights,c.y,c.aggregateY||"mean",c.filter,c.level,c.valid,c.minY||"",c.maxY||"",p.example?"simulated":"imported"])];
    if(globalThis.PsyExport?.metadata){
      const audit=PsyExport.metadata(p,a,a.results[0]);
      const extraFields=Object.keys(audit).filter(k=>!numeric[0].includes(k));
      numeric[0].push(...extraFields);
      for(const row of numeric.slice(1))row.push(...extraFields.map(k=>audit[k]));
    }
    const number=l.number;
    return {...l,number,title,note:note.trim(),scale,unit,numericStart:1,numeric,direction,
      table:{number,title,headers,rows,note:note.trim(),lang:p.lang,numericStart:1}};
  }

  function draw(p,a,l){
    const t=(en,ja,zh)=>p.lang==="zh"?zh:p.lang==="ja"?ja:en;
    const slide=p.style==="slide",w=slide?960:p.width*72/25.4;
    const pad=slide?30:6,s=slide?17:(p.fontSize||(w<330?8.5:10.5)),space=w-2*pad;
    const colors=PsyPlot.palettes[p.palette],ink="#192230",quiet="#414c59",rule="#ccd4dc",shapes=[];
    const measure=(v,b=false)=>PsyPlot.measure(v,s,b)*1.06+2;
    const fail=()=>{throw Error("Shorten labels, reduce decimal places or use a wider figure or table.");};
    function text(x,y,str,align="start",bold=false,color=ink,size=s){
      const width=PsyPlot.measure(str,size,bold)*1.05+1;
      shapes.push({type:"text",x,y,text:str,align,bold,color,size,width,angle:0});
    }
    function line(x1,y1,x2,y2,color=rule,weight=s*.075,dash=false){
      shapes.push({type:"line",x1,y1,x2,y2,color,weight,dash});
    }
    function marker(x,y,i){
      const r=s*.33,color=colors[i];
      if(i===1)shapes.push({type:"rect",x:x-r,y:y-r,w:2*r,h:2*r,fill:"#ffffff",color,weight:s*.14});
      else shapes.push({type:"circle",x,y,r,fill:color,color,weight:0});
    }
    let y=pad;
    function block(str,size,bold=false,color=ink){
      for(const part of PsyPlot.wrap(str,size,space/1.07,bold)){
        text(pad,y+size*.65,part,"start",bold,color,size);y+=size*1.32;
      }
    }
    if(slide){block(l.title,26,true);y+=s*.4;}
    const n="n = "+a.results[0].n,method=p.config.ciMethod==="bootstrap"?"bootstrap":"t";
    const head=t("Estimate","推定値","估计值")+" [95% "+method+" CI]"+(p.config.binary?" · "+l.scale:"");
    if(!slide)block([l.tag,n,l.direction].filter(Boolean).join("   ·   "),s,false,quiet);
    const profile=a.spec.focus==="interaction";
    const digits=v=>Number(v.toPrecision(4)).toString();
    if(profile){
      // A common vertical scale for the four participant means. Offsets move labels only.
      const points=a.cells.map(c=>c.mean),min=Math.min(...points),max=Math.max(...points);
      const left=pad+space*(space<32*s?.37:.34),right=w-left;
      const top=y+s*2.8,bottom=top+s*(slide?4.9:6);
      const yPos=v=>min===max?(top+bottom)/2:bottom-(v-min)/(max-min)*(bottom-top);
      const labels=a.groups.map(l.label);
      const ys=points.map(yPos);
      const fmt=v=>p.config.binary?digits(v*100)+"%":digits(v);
      const axes=a.xLevels.map(l.label);
      if(axes.some(label=>measure(label,true)>right-left-s))fail();
      for(const [i,x] of [left,right].entries()){
        text(x,y+s*.85,axes[i],"middle",true);
        line(x,top-.4*s,x,bottom+.4*s);
      }
      if(p.grid!==false)for(const f of [0,.5,1])line(left,top+(bottom-top)*f,right,top+(bottom-top)*f,rule,s*.055);
      for(let j=0;j<2;j++){
        const idx=j*2;
        line(left,ys[idx],right,ys[idx+1],colors[j],s*.16,!!j);
        marker(left,ys[idx],j);marker(right,ys[idx+1],j);
      }
      for(let side=0;side<2;side++){
        const x=side?right:left,dir=side?1:-1;
        const pos=[ys[side],ys[side+2]];
        const sideLabels=labels.map((label,j)=>label+"  "+fmt(points[j*2+side]));
        const split=sideLabels.some(v=>measure(v)>left-pad-1.25*s);
        const gap=s*(split?2.65:1.5);
        if(Math.abs(pos[1]-pos[0])<gap){
          const first=pos[0]<=pos[1]?0:1;
          const start=Math.max(top,Math.min(bottom-gap,(pos[0]+pos[1]-gap)/2));
          pos[first]=start;pos[1-first]=start+gap;
        }
        for(let j=0;j<2;j++){
          const k=j*2+side;
          const lines=split?[labels[j],fmt(points[k])]:[sideLabels[j]];
          if(lines.some(str=>measure(str)>left-pad-1.15*s))fail();
          if(Math.abs(pos[j]-ys[k])>.25*s)line(x+dir*s*.4,ys[k],x+dir*s,pos[j],colors[j]);
          lines.forEach((str,index)=>text(x+dir*s*1.15,pos[j]+(index-(lines.length-1)/2)*s*1.18,str,side?"start":"end",false,colors[j]));
        }
      }
      y=bottom+s*1.62;
    }
    line(pad,y,w-pad,y);
    const values=l.table.rows.map(row=>row[2]+"  "+row[4]);
    const numWidth=Math.max(measure(head,true),...values.map(v=>measure(v,true)));
    const nameWidth=Math.min(space*.38,Math.max(...l.table.rows.map(r=>measure(r[0],true)))+.75*s);
    const stack=space-nameWidth-numWidth<10*s;
    if(numWidth>space)fail();
    text(w-pad,y+.95*s,head,"end",true,quiet);
    y+=s*1.95;
    const x0=pad+(stack?0:nameWidth)+s,x1=w-pad-(stack?0:numWidth)-s;
    const lo=Math.min(0,...a.results.map(v=>Math.min(v.lo,v.mean)*l.unit));
    const hi=Math.max(0,...a.results.map(v=>Math.max(v.hi,v.mean)*l.unit));
    const range=hi-lo||1;
    const min=lo===hi?-.5:lo-.08*range,max=lo===hi?.5:hi+.08*range;
    const pos=v=>x0+(v-min)/(max-min)*(x1-x0);
    const rowLayout=l.table.rows.map((row,i)=>{
      const key=a.results[i].key;
      const available=(stack?space:nameWidth)/1.07;
      const parts=row[0].split(" · ");
      const title=parts.length===2&&measure(row[0])>available&&measure(parts[1])<=available?
        [...PsyPlot.wrap(parts[0],s,available),parts[1]]:PsyPlot.wrap(row[0],s,available,key==="interaction");
      const h=stack?(title.length*1.27+3.05)*s:Math.max(2.48,title.length*1.28+.6)*s;
      const item={key,title,h,top:y,cy:y+(stack?h-1.02*s:h/2)};
      y+=h;
      return item;
    });
    if(stack)for(const row of rowLayout)line(pos(0),row.cy-s*.73,pos(0),row.cy+s*.73,quiet,s*.085,true);
    else line(pos(0),rowLayout[0].top,pos(0),y,quiet,s*.085,true);
    for(const [i,row] of rowLayout.entries()){
      const {key,title,top,h,cy}=row,main=key==="interaction",r=a.results[i];
      const color=main?colors[0]:ink;
      const firstY=stack?top+s*.46:cy-(title.length-1)*.64*s;
      title.forEach((v,j)=>text(pad,firstY+j*1.28*s,v,"start",main,color));
      text(w-pad,stack?cy-1.43*s:cy,values[i],"end",main,color);
      const [x,low,high]=[r.mean,r.lo,r.hi].map(v=>pos(v*l.unit));
      line(low,cy,high,cy,color,s*.13);
      for(const u of [low,high])line(u,cy-.29*s,u,cy+.29*s,color,s*.11);
      shapes.push({type:"circle",x,y:cy,r:s*(main?.39:.31),fill:color,color,weight:0});
      if(stack&&i<a.results.length-1)line(pad,top+h-.08*s,w-pad,top+h-.08*s,rule,s*.045);
    }
    line(x0,y,x1,y,quiet);
    const ticks=[0];
    const stepGuess=(max-min)/Math.max(2,Math.min(6,Math.floor((x1-x0)/(3.6*s))));
    const magnitude=10**Math.floor(Math.log10(stepGuess));
    const step=magnitude*[1,2,2.5,5,10].find(k=>k*magnitude>=stepGuess);
    for(let i=1;i<=6;i++)for(const sign of [-1,1]){
      const v=sign*i*step;
      if(!Number.isFinite(v)||v<min||v>max)continue;
      const half=measure(digits(v))/2;
      if(pos(v)<half||pos(v)>w-half||ticks.some(u=>Math.abs(pos(v)-pos(u))<measure(digits(u))/2+half+.5*s))continue;
      ticks.push(v);
    }
    for(const v of ticks){
      line(pos(v),y,pos(v),y+s*.28,quiet);
      text(pos(v),y+s*.97,digits(v),"middle",false,quiet);
    }
    y+=s*1.85;
    if(slide){
      const foot=PsyPlot.wrap(l.note,14,space/1.07);
      y=Math.max(y,540-14*1.32*foot.length-16);
      block(l.note,14,false,quiet);
    }
    if(!Number.isFinite(y)||y>(slide?537:1900)||shapes.some(o=>Object.values(o).some(v=>typeof v==="number"&&!Number.isFinite(v))))fail();
    return {shapes,w,h:slide?540:y+pad,lang:p.lang,title:l.title,note:l.note};
  }
  globalThis.PsyContrast={valid,sample,analyze,build,draw};
})();
