(function () {
  "use strict";
  const ink="#192230", subtle="#414c59", paper="#ffffff";
  const palettes={
    ocean:["#176c94","#c15b21","#237e62","#8053a0","#975069","#8a701c"],
    mono:["#141414","#525252","#333333","#616161","#222222","#444444"],
    leaf:["#19694f","#80539f","#ad580e","#26708e","#934768","#736127"]
  };
  const esc=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  let ctx;
  function measure(s,size,bold) {
    if(typeof document==="undefined")return Array.from(s).reduce((n,x)=>n+(x.charCodeAt(0)>255?1:0.55)*size,0);
    ctx??=document.createElement("canvas").getContext("2d");
    ctx.font=(bold?"bold ":"")+size+'px Arial, "Hiragino Sans", sans-serif';
    return ctx.measureText(s).width;
  }
  function wrap(text,size,limit,bold=false) {
    const lines=[];
    let current="";
    const parts=text.match(/[ -~]+|[^ -~]/gu)||[];
    for(const part of parts.flatMap(v=>v.split(/(\s+)/))) {
      if(!part)continue;
      if(measure(current+part,size,bold)>limit) {
        if(current.trim())lines.push(current.trim());
        current="";
      }
      for(const ch of part) {
        if(measure(current+ch,size,bold)>limit && current.trim()) {
          lines.push(current.trim());
          current="";
        }
        current+=ch;
      }
    }
    if(current.trim())lines.push(current.trim());
    return lines;
  }
  function draw(p,a,l) {
    const slide=p.style==="slide", table=p.view==="table";
    const w=slide?960:p.width*72/25.4;
    const size=slide?21:p.fontSize || (w<320?8.5:10.5);
    const bold=slide?29:12;
    const pad=slide?38:8;
    const colors=palettes[p.palette];
    const shapes=[];
    const fail=()=>{throw Error("The figure does not fit. Shorten labels, reduce the number of series, widen the canvas, or use a table or Word document.");};
    function write(x,y,text,align="middle",s=size,color=ink,strong=false,angle=0){
      const width=measure(text,s,strong)*1.05+1;
      shapes.push({type:"text",x,y,text,align,size:s,color,bold:strong,angle,width});
    }
    function line(x1,y1,x2,y2,color=ink,weight=size*.085,dash=false){
      shapes.push({type:"line",x1,y1,x2,y2,color,weight,dash});
    }
    function rect(x,y,width,height,fill,color=ink,weight=0){
      shapes.push({type:"rect",x,y,w:width,h:height,fill,color,weight});
    }
    function dot(x,y,r,fill,color=ink,weight=0) {
      shapes.push({type:"circle",x,y,r,fill,color,weight});
    }
    function marker(x,y,group){
      const r=size*.36, color=colors[group], fill=group%2?paper:color;
      const weight=size*.15;
      if(group<2 || group>3) {
        if(group%2)rect(x-r,y-r,2*r,2*r,fill,color,weight);
        else dot(x,y,r,fill,color,weight);
        if(group>=4)line(x-r*1.7,y,x+r*1.7,y,color,weight);
      } else {
        line(x-r,y-r,x+r,y+r,color,weight);
        line(x-r,y+r,x+r,y-r,color,weight);
        if(group===3)dot(x,y,r*1.38,"none",color,weight*.7);
      }
    }
    let top=pad;
    const footSize=slide?15:Math.max(8,size*.88);
    const lineWidth=p.kind==="contrast"?(w-2*pad-1)/1.05:w-2*pad;
    const foot=slide||table?wrap(l.note,footSize,lineWidth):[];
    if(!slide&&table){
      write(pad,top+size*.5,l.number,"start",size,ink,true);
      top+=size*1.5;
    }
    if(slide||table) {
      const titles=wrap(l.title,bold,lineWidth,true);
      for(const str of titles) {
        write(pad,top+bold/2,str,"start",bold,ink,true);
        top+=bold*1.24;
      }
      top+=size*.6;
    }
    const end=slide?540-pad*.7-foot.length*footSize*1.3:0;
    let h;
    if(table){
      const {headers,rows}=l.table;
      let s=slide?(p.kind==="contrast"&&rows.length>5?16:20):Math.min(10.5,size);
      const grid=[headers,...rows];
      const numericStart=l.numericStart ?? (headers.length-(p.mode==="model"?2:5));
      const widths=()=>headers.map((_,i)=>Math.max(...grid.map((r,k)=>measure(r[i],s,k===0)))+s*.95);
      const space=w-pad*2;
      let widthsNow=widths();
      while(s>(slide?16:8) && widthsNow.reduce((x,y)=>x+y)>space) {s-=.5; widthsNow=widths();}
      const last=headers.length-1;
      if(widthsNow.slice(numericStart).reduce((x,y)=>x+y,0)+numericStart*s*4>space) {
        widthsNow[last]=Math.max(...grid.flatMap(row=>row[last].split(" ").map(piece=>measure(piece,s,true))))+s;
      }
      const numberWidth=widthsNow.slice(numericStart).reduce((x,y)=>x+y,0);
      const otherWidth=(space-numberWidth)/numericStart;
      if(otherWidth<s*3)fail();
      const spare=Math.max(0,space-widthsNow.reduce((x,y)=>x+y))/headers.length;
      widthsNow=widthsNow.map((n,i)=>spare?n+spare:i<numericStart?otherWidth:n);
      line(pad,top,w-pad,top);
      grid.forEach((row,k)=>{
        const chunks=row.map((text,i)=>wrap(text,s,widthsNow[i]-.5*s,k===0));
        const rowH=(Math.max(...chunks.map(x=>x.length))*1.24+.94)*s;
        let cursor=pad;
        chunks.forEach((values,i)=>{
          const left=k>0&&i===0;
          values.forEach((text,z)=>write(cursor+(left?s*.25:widthsNow[i]/2),top+rowH/2+(z-(values.length-1)/2)*s*1.24,text,left?"start":"middle",s,ink,k===0));
          cursor+=widthsNow[i];
        });
        top+=rowH;
        if(!k || k===grid.length-1)line(pad,top,w-pad,top);
      });
      top+=size;
      if(slide&&top>end)fail();
      h=slide?540:top+foot.length*footSize*1.3+pad;
    } else {
      const forest=l.forest, groups=a.groups;
      const raw=["paired","swarm","box"].includes(p.kind);
      if(!forest && p.config.group){
        const legends=groups.map(g=>l.label(g));
        const widths=legends.map(x=>measure(x,size)+size*3.4);
        const total=widths.reduce((sum,x)=>sum+x,0)+size*(groups.length-1);
        if(total>w-pad*2)fail();
        let start=(w-total)/2;
        for (let i=0;i<groups.length;i++) {
          const y=top+size*.85;
          if(p.kind==="line")line(start,y,start+size*2.25,y,colors[i],size*.15,!!(i%2));
          marker(start+size*1.12,y,i);
          write(start+size*2.8,y,legends[i],"start");
          start+=widths[i]+size;
        }
        top+=size*2.5;
      }
      top+=size*.65;
      const vals=a.cells.flatMap(s=>raw?s.points.map(pt=>pt.value*l.unit):[]);
      if(p.kind!=="box")for(const cell of a.cells)vals.push(cell.mean*l.unit,(cell.lo??cell.mean)*l.unit,(cell.hi??cell.mean)*l.unit);
      if(raw&&vals.length>5000)throw Error("This figure exceeds 5,000 participant points. Filter the data or use an interval plot.");
      const manual=p.limits?.some(s=>s!=="");
      const reference=p.kind==="diff"?0:p.config.reference==="none"?null:Number(p.config.reference);
      if(!manual){
        if(forest&&reference!==null)vals.push(reference);
        if(p.config.binary && !forest) { vals.push(0); if(p.full)vals.push(1); }
        if(p.full && !p.config.binary)vals.push(0);
      }
      let low=Math.min(...vals),high=Math.max(...vals);
      if(manual){
        const [start,stop]=p.limits.map(Number);
        if(p.limits.includes("")||!Number.isFinite(start)||!Number.isFinite(stop)||start>=stop)
          throw Error("Enter both axis limits with the minimum below the maximum, or leave both blank for automatic scaling.");
        if(low<start-1e-10||high>stop+1e-10)throw Error("The axis limits would clip observations or intervals. Widen the range.");
        low=start;high=stop;
      }
      if(low===high){const delta=Math.abs(low)*.12||1;low-=delta;high+=delta;}
      const span=high-low;
      if(!Number.isFinite(span)||span<1e-10||Math.max(Math.abs(high),Math.abs(low))>1e10)
        throw Error("The values exceed the plotting range. Change the units.");
      const gap=span/(w<320?4:5), power=10**Math.floor(Math.log10(gap));
      const step=[1,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*power>=gap-1e-14)*power;
      const min=manual?low:Math.floor(low/step+1e-9)*step, max=manual?high:Math.ceil(high/step-1e-9)*step;
      const ticks=manual?Array.from({length:5},(_,i)=>min+(max-min)*i/4):
          Array.from({length:Math.round((max-min)/step)+1},(_,i)=>min+step*i);
      let decimals=0;
      while(decimals<10 && ticks.some(v=>Math.abs(Number(v.toFixed(decimals))-v)>step*1e-7))decimals++;
      const ticklabel=v=>(Math.abs(v)<step*1e-7?0:v).toFixed(decimals).replace("-","−");
      const tickW=Math.max(...ticks.map(v=>measure(ticklabel(v),size)));
      // Keep the group and the direction of the contrast visible in narrow figures.
      const stacked=p.kind==="diff" && p.config.group && w<320;
      const labels=a.cells.map(cell=>stacked?[l.label(cell.group),l.contrast]:
        [(p.kind==="diff"?l.contrast:l.label(cell.x))+(cell.group?" · "+l.label(cell.group):"")]);
      const labelW=Math.max(...labels.flat().map(s=>measure(s,size)));
      const verticalLabels=forest?[]:wrap(l.y,size*1.04,slide?end-top-4.05*size:Math.max(w*.40,size*15));
      if(verticalLabels.length>3)fail();
      const left=pad+(forest?labelW+size:tickW+size*(2.7+(verticalLabels.length-1)*1.22)),right=w-pad-(forest?tickW/2:0);
      if(right-left<w*.38)fail();
      const xw=(right-left)/a.xLevels.length;
      const xlabels=forest?[]:a.xLevels.map(x=>wrap(l.label(x),size,xw-size*.55));
      if(xlabels.some(v=>v.length>3) || (!forest && xw/groups.length<size*1.6))fail();
      const lines=forest?1:Math.max(1,...xlabels.map(v=>v.length));
      const bottomSpace=size*(2.85+lines*1.2);
      const plotH=slide?end-top-bottomSpace:forest?Math.max(w*.38,a.cells.length*size*(stacked?3:2.3)):Math.max(w*.40,size*15);
      if(plotH<size*5 || (forest&&plotH/a.cells.length<size*1.5))fail();
      const bottom=top+plotH;
      h=slide?540:bottom+bottomSpace+pad+(l.tag?size*1.5:0);
      const pos=v=>(v-min)/(max-min);
      const axis=v=>forest?left+pos(v)*(right-left):bottom-pos(v)*plotH;
      if(forest&&tickW>=(right-left)/(ticks.length-1)*.9)fail();
      if(forest && reference!==null){
        if(reference<min||reference>max)throw Error("The reference line falls outside the axis limits. Widen the range.");
        const refX=axis(reference);
        line(refX,top,refX,bottom,"#687683",size*.08,true);
      }
      ticks.forEach(v=>{
        const q=axis(v);
        if(forest){
          line(q,bottom,q,bottom+size*.36);
          write(q,bottom+size*1.25,ticklabel(v));
        } else {
          if(v>min && p.grid!==false)line(left,q,right,q,"#e1e6e9",size*.06);
          line(left-size*.35,q,left,q);
          write(left-size*.76,q,ticklabel(v),"end");
        }
      });
      line(left,bottom,right,bottom);
      if(!forest){
        line(left,top,left,bottom);
        verticalLabels.forEach((label,i)=>{
          if(measure(label,size*1.04)>plotH+size)fail();
          write(pad+size*(.54+1.22*i),(top+bottom)/2,label,"middle",size*1.04,ink,false,-90);
        });
        xlabels.forEach((values,i)=>{
          const q=left+(i+.5)*xw;
          line(q,bottom,q,bottom+size*.36);
          values.forEach((v,k)=>write(q,bottom+size*(1.22+1.2*k),v));
        });
      }
      const xlabel=forest?l.y:l.x;
      if(measure(xlabel,size*1.04)>w-pad*2)fail();
      write(stacked?w/2:(left+right)/2,bottom+bottomSpace-size*.72,xlabel,"middle",size*1.04);
      const coord=(x,g)=>left+(a.xLevels.indexOf(x)+.5)*xw+
        (g-(groups.length-1)/2)*Math.min(xw*.7/groups.length,size*(p.kind==="line"?1.12:3.7));
      const pale=["#abbfca","#dbbdab","#afd0c6","#cebbdb","#d2b4c0","#d7ccaa"];
      if(!forest)for(const [g,group] of groups.entries()){
        const series=a.cells.filter(c=>c.group===group);
        const tint=p.palette==="mono"?"#bcbcbc":pale[g];
        if(p.kind==="line"){
          for(let k=1;k<series.length;k++){
            const prev=series[k-1], next=series[k];
            if(a.xLevels.indexOf(next.x)!==a.xLevels.indexOf(prev.x)+1)continue;
            line(coord(prev.x,g),axis(prev.mean),coord(next.x,g),axis(next.mean),colors[g],size*.17,!!(g%2));
          }
        }
        if(p.kind==="paired")for(let k=1;k<series.length;k++){
          const one=series[k-1],two=series[k];
          const values=new Map(two.points.map(r=>[r.id,r.value]));
          one.points.forEach(pt=>line(coord(one.x,g),axis(pt.value),coord(two.x,g),axis(values.get(pt.id)),tint,size*.055));
        }
        if(raw)for(const s of series){
          const q=coord(s.x,g);
          const spread=Math.min(size*1.85,xw*.29/groups.length);
          const sorted=s.points.map(pt=>pt.value).sort((v,u)=>v-u);
          if(p.kind==="box"){
            const quant=f=>{
              const at=(sorted.length-1)*f,i=Math.floor(at);
              return sorted[i]+(sorted[Math.ceil(at)]-sorted[i])*(at-i);
            };
            const q1=quant(.25),q3=quant(.75),med=quant(.5),tail=1.5*(q3-q1);
            const ends=[sorted.find(v=>v>=q1-tail),sorted.slice().reverse().find(v=>v<=q3+tail)];
            line(q,axis(ends[0]),q,axis(ends[1]),colors[g]);
            ends.forEach(e=>line(q-spread*.55,axis(e),q+spread*.55,axis(e),colors[g]));
            rect(q-spread,axis(q3),spread*2,axis(q1)-axis(q3),paper,colors[g],size*.1);
            line(q-spread,axis(med),q+spread,axis(med),colors[g],size*.2);
          }
          sorted.forEach((v,i)=>dot(q+(p.kind==="paired"?0:spread*.89*((i*.61803399%1)*2-1)),axis(v),size*.145,p.kind==="box"?colors[g]:tint));
        }
      }
      if(p.kind!=="box")a.cells.forEach((s,i)=>{
        const g=groups.indexOf(s.group), color=colors[g], cap=size*.39;
        const q=forest?top+plotH*(i+.5)/a.cells.length:coord(s.x,g);
        if(forest)labels[i].forEach((str,k)=>write(left-size*.84,q+(k-(labels[i].length-1)/2)*size*1.2,str,"end"));
        if(s.lo!==null){
          const ends=[axis(s.lo*l.unit),axis(s.hi*l.unit)];
          if(forest)line(ends[0],q,ends[1],q,color,size*.14);
          else line(q,ends[0],q,ends[1],color,size*.14);
          for(const end of ends){
            if(forest)line(end,q-cap,end,q+cap,color,size*.12);
            else line(q-cap,end,q+cap,end,color,size*.12);
          }
        }
        if(forest)marker(axis(s.mean*l.unit),q,g);
        else marker(q,axis(s.mean),g);
      });
      if(!slide&&l.tag)write(w-pad,h-pad,l.tag,"end",footSize,subtle);
    }
    const footY=slide?end+footSize*.8:top+footSize*.55;
    foot.forEach((s,i)=>write(pad,footY+i*1.3*footSize,s,"start",footSize,subtle));
    if(!Number.isFinite(h)||h>1900)fail();
    return {shapes,w,h,lang:p.lang,title:l.title,note:l.note};
  }
  function svg(scene){
    const {w,h,shapes,lang,title,note}=scene;
    const nodes=shapes.map(s=>{
      const border=' stroke="'+s.color+'" stroke-width="'+s.weight+'"';
      if(s.type==="line")return '<line x1="'+s.x1+'" y1="'+s.y1+'" x2="'+s.x2+'" y2="'+s.y2+'"'+border+(s.dash?' stroke-dasharray="'+s.weight*4+' '+s.weight*3+'"':"")+'/>';
      if(s.type==="circle")return '<circle cx="'+s.x+'" cy="'+s.y+'" r="'+s.r+'" fill="'+s.fill+'"'+border+'/>';
      if(s.type==="rect")return '<rect x="'+s.x+'" y="'+s.y+'" width="'+s.w+'" height="'+s.h+'" fill="'+s.fill+'"'+border+'/>';
      return '<text x="'+s.x+'" y="'+s.y+'" text-anchor="'+s.align+'" dominant-baseline="central" font-size="'+s.size+'" font-weight="'+(s.bold?700:400)+'" fill="'+s.color+'"'+(s.angle?' transform="rotate('+s.angle+' '+s.x+' '+s.y+')"':"")+'>'+esc(s.text)+'</text>';
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" xml:lang="'+lang+'" role="img" width="'+w+'pt" height="'+h+'pt" viewBox="0 0 '+w+' '+h+'" font-family="Arial, Hiragino Sans, Yu Gothic, sans-serif"><title>'+esc(title)+'</title><desc>'+esc(note)+'</desc><rect width="100%" height="100%" fill="white"/>'+nodes.join("")+'</svg>';
  }
  globalThis.PsyPlot={draw,svg,esc,measure,wrap,palettes};
})();
