// Participant-level scatterplots and rainclouds. Keep SVG and Office geometry identical.
(() => {
  "use strict";

  function example() {
    let seed=104;
    const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    const rows=[];
    for(const group of ["control","experimental"])for(let i=0;i<36;i++){
      const pre=50+(random()+random()-1)*24;
      const post=53+(group==="experimental"?7:0)+.73*(pre-50)+(random()+random()-1)*16;
      rows.push({participant_id:"P"+String(rows.length+1).padStart(3,"0"),
        group,pre:pre.toFixed(1),post:post.toFixed(1),valid_trial:"TRUE"});
    }
    const p=PsyData.make(rows,"Pretest and posttest","scatter");
    Object.assign(p.config,{x:"pre",y:"post",group:"group"});
    p.kind="scatter";
    return p;
  }

  // Unequal repetitions of an identical decimal can move its mean by one ULP.
  const same=(a,b)=>Math.abs(a-b)<=2*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b));

  // Center differences from a nearby origin first, so a large common offset
  // doesn't dominate the sums. The correlation is the dot product of unit vectors.
  function centered(values) {
    if(values.every(v=>same(v,values[0])))return {norm:0};
    const delta=values.map(v=>v-values[0]);
    const center=PsyStats.describe(delta).mean;
    let norm=0;
    for(let i=0;i<delta.length;i++){
      delta[i]-=center;
      norm=Math.hypot(norm,delta[i]);
    }
    return {norm,unit:norm?delta.map(v=>v/norm):[]};
  }

  function scatter(p) {
    const c=p.config;
    if(p.mode!=="raw" || !c.id || !c.x || !c.y)
      throw Error("Select a participant ID column and numeric columns for the x- and y-axes.");
    const roles=[c.id,c.x,c.y,c.group,c.item,c.valid,c.filter].filter(Boolean);
    if(new Set(roles).size!==roles.length)throw Error("Choose a different column for each role.");
    if(!p.rows.length || roles.some(k=>!Object.hasOwn(p.rows[0],k)))throw Error("A selected column is missing from the data.");
    // Reuse the same validity flags, row filters, duplicate checks and compensated
    // participant averages as the other figures. No grouping by numeric X values.
    let category="__all__";
    while(roles.includes(category))category+="_";
    const rows=p.rows.map(row=>{
      const copy=Object.create(null);
      copy[category]="all";
      for(const k of roles)copy[k]=row[k];
      return copy;
    });
    // Both coordinates must use exactly the same retained trials. Hidden
    // univariate settings remain on the project for switching chart types.
    const config={...c,x:category,design:"between",aggregateY:"mean",minY:"",maxY:"",ciMethod:"t"};
    const result=PsyStats.summarize(rows,config,false);
    if(result.cells.length>6)throw Error("Filter the data to at most 6 series for a scatterplot.");
    if(result.cells.reduce((sum,s)=>sum+s.n,0)!==result.participants)
      throw Error("A participant appears in multiple series. Check the IDs or filter the data so each participant belongs to one series.");
    const horizontal=PsyStats.summarize(rows,{...config,y:c.x,binary:false});
    const groups=result.cells.map(s=>s.group);
    const cells=result.cells.map((s,i)=>{
      const xs=horizontal.cells[i];
      const points=s.points.map(({id,value},k)=>({id,x:xs.points[k].value,value}));
      const cell={...s,x:"",points,xMean:xs.mean,yMean:s.mean,r:null,slope:null,intercept:null};
      const label=s.group?"Series “"+s.group+"”":"This dataset";
      if(s.n<2){
        result.warnings.push(label+" has only one participant. Pearson r and a fitted line are unavailable.");
        return cell;
      }
      const x=centered(points.map(pt=>pt.x)),y=centered(points.map(pt=>pt.value));
      if(!x.norm || !y.norm){
        result.warnings.push(label+" has a constant variable. Pearson r is undefined and the fitted line is omitted.");
        return cell;
      }
      let r=x.unit.reduce((sum,v,k)=>sum+v*y.unit[k],0);
      if(s.n===2 || Math.abs(r)>1-4*Number.EPSILON)r=Math.sign(r);
      const slope=r*y.norm/x.norm,intercept=s.mean-slope*xs.mean;
      if(![slope,intercept,r].every(Number.isFinite))throw Error("The values exceed the range for fitting a line. Change the units.");
      if(s.n===2)result.warnings.push(label+" has only 2 participants. Two distinct points determine a line, so the correlation is necessarily ±1.");
      return {...cell,r,slope,intercept};
    });
    const coordinates=new Set();
    for(const s of cells)for(const pt of s.points)coordinates.add(pt.x+","+pt.value);
    if(coordinates.size<result.participants)
      result.warnings.push("Some participants have identical coordinates. Overlapping points may reduce the visible count.");
    return {...result,xLevels:[],groups,cells};
  }

  function scale(values,limits,count) {
    let low=Math.min(...values),high=Math.max(...values);
    const manual=limits?.some(s=>s!=="");
    if(manual){
      const [start,stop]=limits.map(Number);
      if(limits.some(s=>!String(s).trim())||!Number.isFinite(start)||!Number.isFinite(stop)||start>=stop)
        throw Error("Enter both axis limits with the minimum below the maximum, or leave both blank for automatic scaling.");
      if(low<start||high>stop)throw Error("The axis limits would clip observations. Widen the range.");
      low=start;high=stop;
    }
    if(!manual && same(low,high)){
      const pad=Math.abs(low)*.12||1;
      low-=pad;high+=pad;
    }
    const span=high-low;
    if(!Number.isFinite(span)||span<1e-10||Math.max(Math.abs(high),Math.abs(low))>1e10)
      throw Error("The values exceed the plotting range. Change the units.");
    const gap=span/count, power=10**Math.floor(Math.log10(gap));
    const step=manual?gap:([1,1.5,2,2.5,3,4,5,6,8,10].find(m=>m*power>=gap)||10)*power;
    const min=manual?low:Math.floor(low/step+1e-10)*step;
    const max=manual?high:Math.ceil(high/step-1e-10)*step;
    const num=manual?count:Math.round((max-min)/step);
    const ticks=Array.from({length:num+1},(_,i)=>i===num?max:min+step*i);
    let digits=0;
    while(digits<14 && ticks.some(v=>Math.abs(Number(v.toFixed(digits))-v)>step*1e-7))digits++;
    const labels=ticks.map(v=>(Math.abs(v)<step*1e-7?0:v).toFixed(digits).replace("-","−"));
    if(new Set(labels).size!==labels.length)throw Error("Some tick labels are identical at this precision. Change the units.");
    return {min,max,ticks,labels,pos:v=>(v-min)/(max-min)};
  }

  function lighten(hex) {
    return "#"+hex.slice(1).match(/../g).map(s=>Math.round(255*.69+parseInt(s,16)*.31).toString(16).padStart(2,"0")).join("");
  }

  // Gaussian kernel on the observed range. Width is normalized to the peak
  // in each cell, so it encodes relative density, never group size.
  function density(values,sd,iqr,height) {
    const n=values.length,lo=values[0],hi=values[n-1];
    if(n<3||same(lo,hi))return [];
    const bandwidth=.9*Math.min(sd,iqr>0?iqr/1.34:sd)*n**(-.2);
    if(!(bandwidth>0))return [];
    const steps=Math.min(112,Math.max(24,Math.ceil(height/1.5)));
    const levels=new Set(Array.from({length:steps+1},(_,i)=>i===steps?hi:lo+(hi-lo)*i/steps));
    // Include representative observations when a remote outlier compresses
    // most of the distribution to less than one grid interval.
    if(bandwidth<(hi-lo)/steps)for(let i=0;i<=24;i++){
      const value=values[Math.round((n-1)*i/24)];
      for(const shift of [-3,-1,0,1,3]){
        const v=value+shift*bandwidth;
        if(v>=lo&&v<=hi)levels.add(v);
      }
    }
    const curve=Array.from(levels).sort((v,u)=>v-u).map(value=>{
      let weight=0;
      for(const v of values){
        const z=(value-v)/bandwidth;
        weight+=Math.exp(-.5*z*z);
      }
      return {value,weight};
    });
    const peak=Math.max(...curve.map(pt=>pt.weight));
    return curve.map(({value,weight})=>({value,width:weight/peak}));
  }

  function draw(p,a,l) {
    const {measure,wrap,palettes}=PsyPlot;
    const slide=p.style==="slide",xy=p.kind==="scatter",colors=palettes[p.palette];
    const ink="#192230",subtle="#414c59",paper="#ffffff";
    const w=slide?960:p.width*72/25.4, pad=slide?38:8;
    const size=slide?21:p.fontSize||(w<320?8.5:10.5),footSize=slide?15:Math.max(8,size*.88);
    const shapes=[],points=a.cells.flatMap(s=>s.points);
    if(points.length>5000)throw Error("Filter the data to at most 5,000 participant points.");
    const fail=()=>{throw Error("The figure does not fit. Shorten labels, reduce the series count or font size, or widen the canvas.");};
    function write(x,y,text,align="middle",s=size,color=ink,bold=false,angle=0){
      shapes.push({type:"text",x,y,text,align,size:s,color,bold,angle,width:measure(text,s,bold)*1.05+1});
    }
    function line(x1,y1,x2,y2,color=ink,weight=size*.085,dash=false){
      shapes.push({type:"line",x1,y1,x2,y2,color,weight,dash});
    }
    function rect(x,y,w,h,fill,color=ink,weight=0){
      shapes.push({type:"rect",x,y,w,h,fill,color,weight});
    }
    function marker(x,y,g,r){
      const color=colors[g],fill=g%2?paper:color,weight=r*.36;
      if(g<2)shapes.push({type:"circle",x,y,r,fill,color,weight});
      else if(g<4)rect(x-r,y-r,r*2,r*2,fill,color,weight);
      else if(g===4){
        line(x-r,y-r,x+r,y+r,color,weight*1.3);
        line(x-r,y+r,x+r,y-r,color,weight*1.3);
      }else{
        line(x-r*1.3,y,x+r*1.3,y,color,weight*1.3);
        line(x,y-r*1.3,x,y+r*1.3,color,weight*1.3);
      }
    }
    let top=pad;
    const textWidth=(w-2*pad-1)/1.05; // Allow the same extra width as Office text boxes.
    const foot=slide?wrap(l.note,footSize,textWidth):[];
    const end=slide?540-pad*.7-foot.length*footSize*1.3:0;
    if(slide){
      for(const title of wrap(l.title,29,textWidth,true)){
        write(pad,top+14.5,title,"start",29,ink,true);
        top+=36;
      }
      top+=size*.6;
    }
    if(xy||p.config.group){
      let row=[],total=0;
      function legendRow(){
        let left=(w-total)/2;
        const lineCount=Math.max(...row.map(item=>item.lines.length));
        for(const {g,lines,width,fit} of row){
          const y=top+size*(.7+(lineCount-1)*.59);
          if(fit)line(left,y,left+size*1.5,y,colors[g],size*.12,!!(g%2));
          marker(left+size*.75,y,g,size*.28);
          lines.forEach((t,i)=>write(left+size*1.96,y+(i-(lines.length-1)*.5)*size*1.18,t,"start"));
          left+=width+size*1.5;
        }
        row=[];total=0;top+=size*(1.55+(lineCount-1)*1.18);
      }
      for(const [g,group] of a.groups.entries()){
        const name=group?l.label(group):"",cell=a.cells[g],fit=xy&&cell.slope!==null;
        let stats="";
        if(xy){
          let r=cell.r===null?"—":cell.r.toFixed(p.precision);
          if(cell.r && Number(r)===0)r=cell.r.toExponential(2);
          stats="n = "+cell.n+", r = "+r.replace("-","−");
        }
        const text=[name,stats].filter(Boolean).join("   "),available=w-2*pad-size*2.05;
        const lines=measure(text,size)<=available?[text]:
          [...wrap(name,size,available),...wrap(stats,size,available)];
        if(lines.length>3)fail();
        const width=Math.max(...lines.map(t=>measure(t,size)))+size*2.05;
        if(total && total+width+size*1.5>w-2*pad)legendRow();
        total+=width+(row.length?size*1.5:0);
        row.push({g,lines,width,fit});
      }
      legendRow();
      top+=size*.45;
    }
    top+=size*.7;
    const values=points.map(pt=>pt.value);
    if(!p.limits?.some(v=>v!=="")){
      if(p.full||p.config.binary)values.push(0);
      if(p.config.binary&&(p.full||values.every(v=>v===0)))values.push(1);
    }
    const yScale=scale(values,p.limits,4);
    const tickWidth=Math.max(...yScale.labels.map(t=>measure(t,size)));
    const paperHeight=Math.max(w*(xy?.55:.46),size*15);
    const vertical=wrap(l.y,size,slide?Math.max(size*5,end-top-size*5):paperHeight);
    if(vertical.length>3)fail();
    const left=pad+tickWidth+size*(2.7+(vertical.length-1)*1.24);
    let right=w-pad,xScale,xLabels,xWidth;
    if(xy){
      const xs=points.map(pt=>pt.x);
      for(let count=w<320?4:5;count>=1;count--){
        const axis=scale(xs,null,count);
        const width=Math.max(...axis.labels.map(t=>measure(t,size)));
        right=w-pad-width*.5;
        if(width+size*.45<(right-left)/(axis.ticks.length-1)){
          xScale=axis;
          break;
        }
      }
      if(!xScale)fail();
      xLabels=xScale.labels.map(text=>[text]);
    }else{
      xWidth=(right-left)/a.xLevels.length;
      if(xWidth/a.groups.length<size*1.95)fail();
      xLabels=a.xLevels.map(key=>wrap(l.label(key),size,xWidth-size*.45));
      if(xLabels.some(lines=>lines.length>3))fail();
    }
    if(right-left<w*.38)fail();
    const xTitle=wrap(l.x,size,right-left);
    if(xTitle.length>3)fail();
    const labelRows=Math.max(1,...xLabels.map(ls=>ls.length));
    const bottomSpace=size*(1.55+(labelRows+xTitle.length)*1.21);
    const height=slide?end-top-bottomSpace:paperHeight;
    if(height<size*6||vertical.some(t=>measure(t,size)>height+size))fail();
    const bottom=top+height,h=slide?540:bottom+bottomSpace+pad+(l.tag?size*1.5:0);
    const y=v=>bottom-yScale.pos(v)*height;
    const x=v=>left+(p.config.reverse?1-xScale.pos(v):xScale.pos(v))*(right-left);
    yScale.ticks.forEach((v,i)=>{
      const q=y(v);
      if(i && p.grid!==false)line(left,q,right,q,"#e1e6e9",size*.06);
      line(left-size*.35,q,left,q);
      write(left-size*.76,q,yScale.labels[i],"end");
    });
    xLabels.forEach((lines,i)=>{
      const q=xy?x(xScale.ticks[i]):left+xWidth*(i+.5);
      line(q,bottom,q,bottom+size*.35);
      lines.forEach((t,k)=>write(q,bottom+size*(1.22+k*1.21),t));
    });
    line(left,top,left,bottom);
    line(left,bottom,right,bottom);
    vertical.forEach((t,i)=>write(pad+size*(.54+1.24*i),(top+bottom)/2,t,"middle",size,ink,false,-90));
    xTitle.forEach((t,i)=>write((left+right)/2,bottom+size*(2.05+(labelRows+i)*1.21),t));

    if(xy){
      for(const [g,s] of a.cells.entries()){
        if(s.slope===null)continue;
        // Draw only over observed X, clipping the fitted segment to the plotting
        // window without hiding any data or extrapolating beyond the sample.
        const xs=s.points.map(pt=>pt.x);
        let start=Math.min(...xs),stop=Math.max(...xs);
        if(s.slope){
          const bounds=[yScale.min,yScale.max].map(v=>s.xMean+(v-s.yMean)/s.slope);
          start=Math.max(start,Math.min(...bounds));
          stop=Math.min(stop,Math.max(...bounds));
        }
        const fit=v=>y(s.yMean+s.slope*(v-s.xMean));
        if(start<stop)line(x(start),fit(start),x(stop),fit(stop),colors[g],size*.13,!!(g%2));
      }
      for(const [g,s] of a.cells.entries()){
        const radius=size*(s.n>300?.145:.225);
        for(const pt of s.points)marker(x(pt.x),y(pt.value),g,radius);
      }
    }else{
      const slot=Math.min(xWidth*.94/a.groups.length,size*12);
      for(const s of a.cells){
        const g=a.groups.indexOf(s.group),color=colors[g];
        const center=left+(a.xLevels.indexOf(s.x)+.5)*xWidth+(g-(a.groups.length-1)/2)*slot;
        const sorted=s.points.map(pt=>pt.value).sort((v,u)=>v-u);
        const quantile=f=>{
          const i=(sorted.length-1)*f,a=sorted[Math.floor(i)],b=sorted[Math.ceil(i)];
          return a+(b-a)*(i-Math.floor(i));
        };
        const q1=quantile(.25),med=quantile(.5),q3=quantile(.75),iqr=q3-q1;
        const low=sorted.find(v=>v>=q1-1.5*iqr);
        const high=sorted.slice().reverse().find(v=>v<=q3+1.5*iqr);
        const cloud=density(sorted,s.sd,iqr,y(sorted[0])-y(sorted.at(-1)));
        if(cloud.length){
          const baseline=center-slot*.12,tint=lighten(color);
          const edge=cloud.map(pt=>({x:baseline-slot*.34*pt.width,y:y(pt.value)}));
          // Overlapping narrow, editable bands avoid seams in SVG viewers.
          for(let i=1;i<edge.length;i++){
            const before=edge[i-1],after=edge[i],x=(before.x+after.x)/2;
            const overlap=Math.min(.36,(before.y-after.y)*.4);
            rect(x,after.y,baseline-x,before.y-after.y+(i===1?0:overlap),tint);
          }
          for(let i=1;i<edge.length;i++){
            const before=edge[i-1],after=edge[i];
            line(before.x,before.y,after.x,after.y,color,size*.075);
          }
          for(const point of [edge[0],edge.at(-1)])line(point.x,point.y,baseline,point.y,color,size*.075);
        }
        const b=slot*.069;
        if(low!==high){
          line(center,y(low),center,y(high),color);
          for(const end of [low,high])line(center-.68*b,y(end),center+.68*b,y(end),color);
        }
        if(iqr>0)rect(center-b,y(q3),b*2,y(q1)-y(q3),paper,color,size*.1);
        line(center-b,y(med),center+b,y(med),color,size*.17);
        // Deterministic horizontal spread. Dots keep their exact observed Y.
        const radius=Math.min(slot*.043,size*.15);
        sorted.forEach((v,i)=>marker(center+slot*(.15+.267*((i*.61803398875+.5)%1)),y(v),g,radius));
      }
    }
    if(!slide&&l.tag)write(w-pad,h-pad,l.tag,"end",footSize,subtle);
    foot.forEach((t,i)=>write(pad,end+footSize*(.8+1.3*i),t,"start",footSize,subtle));
    return {w,h,shapes,lang:p.lang,title:l.title,note:l.note};
  }

  globalThis.PsyDist={scatter,draw,example};
})();
