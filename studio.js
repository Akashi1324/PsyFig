(() => {
  "use strict";
  function expert(p){return ["mixed","sdt"].includes(p.mode);}
  function analyze(p){
    if(p.mode==="design")return PsyDesign.analyze(p);
    let a=expert(p)?PsyExpert.analyze(p):p.kind==="scatter"?PsyDist.scatter(p):PsyData.analyze(p);
    if(p.order&&typeof PsyPlan!=="undefined")a=PsyPlan.order(p,a);
    return p.kind==="contrast"?PsyContrast.analyze(p,a):a;
  }
  function labels(p,a){
    if(p.mode==="design")return PsyDesign.build(p,a);
    if(expert(p)){
      const l=PsyExpert.build(p,a);
      l.numericStart=l.table.numericStart??l.numericStart??1;
      return l;
    }
    return p.kind==="contrast"?PsyContrast.build(p,a):PsyLabels.build(p,a);
  }
  function draw(p,a,l){
    if(p.mode==="design")return PsyDesign.draw(p,a,l);
    if(p.view==="table")return PsyPlot.draw(p,a,l);
    if(p.kind==="contrast")return PsyContrast.draw(p,a,l);
    if(expert(p))return PsyExpert.draw(p,a,l);
    if(["rain","scatter"].includes(p.kind))return PsyDist.draw(p,a,l);
    return PsyPlot.draw(p,a,l);
  }
  function example(id){
    if(id==="contrast")return PsyContrast.sample();
    if(["flow","timeline","prediction"].includes(id))return PsyDesign.example(id);
    if(["sdt","mixed"].includes(id))return PsyExpert.example(id);
    if(id==="scatter")return PsyDist.example();
    if(id==="rain"){
      const p=PsyData.example("reaction");
      p.kind="rain";
      return p;
    }
    return PsyData.example(id);
  }
  function board(){return {items:[],columns:2,number:1,title:["",""],note:["",""]};}
  function validateBoard(b,restore){
    if(!Array.isArray(b.items)||b.items.length>4||![1,2].includes(b.columns)||
       !Number.isInteger(b.number)||b.number<1||b.number>999)throw Error("Invalid panel settings.");
    for(const pair of [b.title,b.note]){
      if(!Array.isArray(pair)||pair.length!==2||pair.some(s=>typeof s!=="string"||s.length>512))
        throw Error("Invalid panel text.");
    }
    for(const [i,item] of b.items.entries()){
      if(item.board||item.view!=="figure")throw Error("Only standalone figures can be added to a panel layout.");
      const updated=restore(item)??item;
      if(updated.board||updated.view!=="figure")throw Error("Only standalone figures can be added to a panel layout.");
      b.items[i]=updated;
    }
    return b;
  }
  function snapshot(p){
    const {board:unused,editing:link,...independent}=p;
    const copy=structuredClone(independent);
    copy.view="figure";
    return copy;
  }
  function transform(s,k,x,y){
    const shape={...s};
    for(const key of ["x","x1","x2"])if(key in s)shape[key]=x+k*s[key];
    for(const key of ["y","y1","y2"])if(key in s)shape[key]=y+k*s[key];
    for(const key of ["r","w","h","width","weight","size"])if(key in s)shape[key]=k*s[key];
    return shape;
  }
  function panels(p,b,analyses=[]){
    const zh=p.lang==="zh",ja=p.lang==="ja",j=Number(ja),slide=p.style==="slide";
    const count=b.items.length;
    if(!count)throw Error("Choose Add to panels in Figure view to arrange figures here.");
    const columns=Math.min(count,b.columns),rows=Math.ceil(count/columns);
    const w=slide?960:p.width*72/25.4;
    const gap=slide?18:9, margin=slide?28:2;
    const cellWidth=(w-margin*2-gap*(columns-1))/columns;
    const s=slide?17:p.fontSize||10;
    const titles=[],warnings=[],missing=[],notes=[];
    const groupedWarnings=new Map();
    const letter=i=>String.fromCharCode(65+i);
    const cells=b.items.map((item,i)=>{
      const q={...item,lang:p.lang,...(zh?{zhText:p.zhText}:{}),style:"paper",view:"figure",palette:p.palette,grid:p.grid,
        width:Math.max(80,cellWidth*25.4/72),fontSize:slide?14:p.fontSize||null,precision:p.precision};
      try{
        // Only reuse analyses from the same refresh for the translated preview.
        const a=analyses[i]??(analyses[i]=analyze(q)),l=labels(q,a);
        const fig=draw(q,a,l);
        if(l.missing?.length)missing.push(letter(i)+" · "+l.missing.join(" / "));
        for(const warn of [...(q.sourceWarnings||[]),...(a.warnings||[])]){
          if(!groupedWarnings.has(warn))groupedWarnings.set(warn,new Set());
          groupedWarnings.get(warn).add(letter(i));
        }
        const heading=letter(i)+"   "+l.title;
        titles.push(PsyPlot.wrap(heading,s,cellWidth-3,true));
        if(l.note.trim())notes.push("("+letter(i)+") "+l.note.replace(/^(Note\.\s*|注[.．：]\s*)/,""));
        return fig;
      }catch(e){throw Error("Panel "+letter(i)+" · "+e.message+" Try a single column or a wider layout.");}
    });
    for(const [warn,ids] of groupedWarnings)warnings.push([...ids].join(",")+" · "+warn);
    const title=zh?(p.zhText(...b.title)||"多面板图"):b.title[j]||(ja?"複数パネルの図":"Figure Panels");
    for(const [pair,name] of [[b.title,"Shared title"],[b.note,"Shared note"]])if(!zh&&pair[1-j]&&!pair[j])missing.push(name);
    const extra=zh?p.zhText(...b.note):b.note[j];
    const note=(!notes.length&&!extra)?"":(zh?"注：":ja?"注．":"Note. ")+[...notes,extra].filter(Boolean).join(ja||zh?"　":" ");
    const number=(zh?"图 ":ja?"図":"Figure ")+b.number;
    const shapes=[];
    function write(text,x,y,size,bold){
      shapes.push({type:"text",text,x,y,size,align:"start",color:"#192230",bold,angle:0,width:PsyPlot.measure(text,size,bold)*1.05+1});
    }
    const heading=slide?PsyPlot.wrap(title,26,w-margin*2,true):[];
    heading.forEach((v,i)=>write(v,margin,margin+13+i*31,26,true));
    let y=margin+heading.length*31+(slide?8:0);
    const rowHeight=(540-y-margin-gap*(rows-1))/rows;
    let slideCaption=false;
    for(let row=0;row<rows;row++){
      const start=row*columns;
      const group=cells.slice(start,start+columns);
      const titleHeight=Math.max(...titles.slice(start,start+columns).map(t=>t.length))*s*1.25+4;
      if(slide&&rowHeight-titleHeight<70)throw Error("Shorten panel titles or remove a panel.");
      const scale=Math.min(...group.map(fig=>cellWidth/fig.w),
        slide?(rowHeight-titleHeight)/Math.max(...group.map(fig=>fig.h)):Infinity);
      // Use spare space for the methods note, without shrinking plots to make it fit.
      const height=titleHeight+Math.max(...group.map(fig=>fig.h))*scale;
      const spare=slide?Math.max(0,rowHeight-height):0;
      const lines=slide&&rows===1&&note?PsyPlot.wrap(note,15,w-2*margin-6):[];
      slideCaption=lines.length>0&&spare>=lines.length*20+18;
      const top=y+(spare-(slideCaption?lines.length*20+18:0))/2;
      if(slideCaption)lines.forEach((str,k)=>write(str,margin,top+height+25+k*20,15,false));
      group.forEach((fig,index)=>{
        const x=margin+index*(cellWidth+gap);
        titles[start+index].forEach((str,k)=>write(str,x,top+s*(.55+k*1.25),s,true));
        const offset=x+(cellWidth-fig.w*scale)/2;
        for(const shape of fig.shapes)shapes.push(transform(shape,scale,offset,top+titleHeight));
      });
      y+=(slide?rowHeight:height)+gap;
    }
    if(slide&&note&&!slideCaption)warnings.push("The full caption does not fit on this slide. Find it under Export → Title and caption.");
    const h=slide?540:y-gap+margin;
    if(!(h>0)||!Number.isFinite(h)||h>2000)throw Error("The layout is too tall. Reduce the number of panels or adjust the column count.");
    const smallest=Math.min(...shapes.filter(v=>v.type==="text").map(v=>v.size));
    if(smallest<(slide?12:7.99))warnings.push("Smallest text is "+smallest.toFixed(1)+" pt. Use fewer panels or a larger canvas.");
    const simulated=b.items.some(i=>i.example);
    if(simulated&&b.items.some(i=>!i.example))warnings.push("This layout mixes simulated and custom content. Verify the source of each panel.");
    return {a:{warnings,used:count},l:{number,title,note,missing,tag:simulated?"DEMO":""},
      scene:{w,h,shapes,lang:p.lang,title,note}};
  }
  function pairedSDT(){
    const p=example("sdt"),b=board();
    const rates=snapshot(p),indices=snapshot(p);
    rates.kind="rates";
    rates.name="Hit and false alarm rates";
    indices.name="Sensitivity and bias";
    b.items=[rates,indices];
    b.title=["Recognition Across Three Conditions","3 条件における再認成績"];
    return {...p,name:"Recognition in two panels",view:"panels",board:b};
  }
  globalThis.PsyStudio={pairedSDT,expert,analyze,labels,draw,example,board,panels,snapshot,validateBoard};
})();
