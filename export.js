(function(){
  "use strict";
  function save(blob,filename) {
    const link=document.createElement("a");
    link.href=URL.createObjectURL(blob);
    link.download=filename;
    document.body.append(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  function csvBlob(rows){return new Blob([PsyData.csv(rows)],{type:"text/csv;charset=utf-8"});}
  // Append method information after the original columns. Counts apply to the
  // whole analysis, not the individual cell in this row. The six row counts
  // after rows_total are mutually exclusive and sum to the input row count.
  function metadata(p,a,cell) {
    const c=p.config,aggregate=c.aggregateY??"mean",ci=c.ciMethod??"t";
    const bootstrap=ci==="bootstrap" && cell.n>=2;
    const outsidePair=a.outsidePair??0;
    return {
      within_participant:aggregate,
      trim_fraction_per_tail:aggregate==="trimmed"?0.1:"",
      min_y_inclusive:c.minY??"",max_y_inclusive:c.maxY??"",
      ci_method:ci,bootstrap_reps:bootstrap?PsyStats.bootstrapReps(cell.n):"",
      bootstrap_seed:bootstrap?"0x6d2b79f5":"",
      binary_event:c.binary?c.eventName??"":"",
      design:c.design,participant_column:c.id,item_column:c.item,
      rows_total:p.rows.length,rows_used:a.used,rows_filtered:a.filtered-outsidePair,
      rows_outside_pair:outsidePair,rows_invalid:a.excluded-(a.outOfRange??0),
      rows_below_min:a.belowMin??0,rows_above_max:a.aboveMax??0
    };
  }
  function numeric(p,a){
    const model=p.mode==="model";
    const diff=p.kind==="diff";
    const kind=model?"supplied_estimate":diff?"paired_difference":"participant_mean";
    const interval=model?(p.config.interval==="ci"?"supplied_95ci":"supplied_95cri"):
      p.config.ciMethod==="bootstrap"?"participant_percentile_bootstrap_95ci":
      p.config.ciMethod==="wilson"?"wilson_95ci":"participant_t_95ci";
    const labels=["data","quantity","measure","condition","series","n","trials","estimate","sd","se","lower","upper","interval","scale","condition_column","series_column","filter_column","retained_level","validity_column"];
    const rows=a.cells.map((c,i)=>{
      const row=[p.example?"simulated":"imported",kind,p.config.y,c.x,c.group,c.n,c.trials,c.mean,c.sd,c.se,c.lo,c.hi,interval,
        !model&&p.config.binary?(diff?"proportion_difference":"proportion"):"input_units",
        p.config.x,p.config.group,p.config.filter,p.config.level,model?"":p.config.valid];
      if(!model){
        const details=metadata(p,a,c);
        if(!i)labels.push(...Object.keys(details));
        row.push(...Object.values(details));
      }
      return row;
    });
    return csvBlob([labels,...rows]);
  }
  function source(p){
    const fields=Object.keys(p.rows[0]);
    return csvBlob([fields,...p.rows.map(row=>fields.map(k=>row[k]))]);
  }
  // Canvas exports default to 96 dpi. Replace pHYs to preserve the intended size in print.
  function annotateDpi(bytes,dpi) {
    const chunk=new Uint8Array(21);
    const view=new DataView(chunk.buffer);
    view.setUint32(0,9); chunk.set([112,72,89,115],4);
    view.setUint32(8,Math.round(dpi/.0254));view.setUint32(12,Math.round(dpi/.0254));chunk[16]=1;
    let crc=0xffffffff;
    for(const byte of chunk.slice(4,17)){
      crc^=byte;
      for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    view.setUint32(17,(crc^0xffffffff)>>>0);
    const result=[bytes.subarray(0,8)];
    const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    let offset=8;
    while (offset<bytes.length) {
      const next=offset+12+data.getUint32(offset);
      const type=String.fromCharCode(...bytes.subarray(offset+4,offset+8));
      if(type!=="pHYs")result.push(bytes.subarray(offset,next));
      if(type==="IHDR") result.push(chunk);
      offset=next;
    }
    return new Blob(result,{type:"image/png"});
  }
  async function png(scene,dpi,tiff=false){
    const canvas=document.createElement("canvas");
    canvas.width=Math.round(scene.w*dpi/72); canvas.height=Math.round(scene.h*dpi/72);
    if(canvas.width*canvas.height>27000000)throw Error("This image is too large. Lower the resolution or use SVG.");
    const url=URL.createObjectURL(new Blob([PsyPlot.svg(scene)],{type:"image/svg+xml;charset=utf-8"}));
    try{
      const image=new Image(); image.src=url;
      await image.decode();
      const ctx=canvas.getContext("2d");
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      if(tiff)return PsyTiff.encode(ctx.getImageData(0,0,canvas.width,canvas.height),dpi);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      if(!blob)throw Error("Image export failed. Try a lower resolution.");
      return annotateDpi(new Uint8Array(await blob.arrayBuffer()),dpi);
    }finally{URL.revokeObjectURL(url);}
  }
  function filename(p){return (p.name.replace(/[\\/:*?"<>|]/g,"_").slice(0,70)||"PsyFig")+(p.example?"_DEMO":"");}
  async function run(cmd,p,a,l,s) {
    // Screen-only translations must never enter an exported file.
    if(!["en","ja"].includes(p.lang) || (s && s.lang!==p.lang) ||
       (l?.table && l.table.lang!==p.lang) || l?.previewOnly)
      throw Error("Only English and Japanese output is available. Check the selected language.");
    const prefix=filename(p);
    const number=p.view==="panels"?p.board.number:p.number;
    const stem=prefix+"_"+p.view+number+"_"+p.lang+"_"+p.style;
    switch(cmd){
      case "save":{
        const file=new Blob([JSON.stringify(p)],{type:"application/json"});
        if(file.size>256*1024**2)throw Error("This project exceeds 256 MB. Save its panels separately.");
        return save(file,prefix+".psyfig.json");
      }
      case "raw":return save(source(p),prefix+"_data.csv");
      case "csv":return save(l?.numeric?csvBlob(l.numeric):numeric(p,a),prefix+"_estimates.csv");
      case "caption":return save(new Blob([[l.number,l.title,l.note].join("\n")],{type:"text/plain;charset=utf-8"}),stem+".txt");
      case "svg":return save(new Blob([PsyPlot.svg(s)],{type:"image/svg+xml;charset=utf-8"}),stem+".svg");
      case "docx":return save(PsyWord.makeDocx(l.table),stem+".docx");
      case "pptx":return save(PsySlides.makePptx(s),stem+".pptx");
      case "print":{
        const sizeRule=document.createElement("style");
        sizeRule.textContent="@page { size: "+s.w+"pt "+s.h+"pt; margin:0; }";
        document.head.append(sizeRule);
        window.addEventListener("afterprint",()=>sizeRule.remove(),{once:true}); window.print();return;
      }
      default:{
        const dpi=Number(cmd.slice(3));
        if(cmd.startsWith("tif")){
          const file=await png(s,dpi,true);
          const plos=p.journalBase==="plos";
          if(plos&&file.size>=10000000)throw Error("The TIFF reached 10 MB. Try 300 dpi or a smaller image.");
          return save(file,plos&&!p.example&&p.view!=="table"?"Fig"+number+".tif":stem+"_"+dpi+"dpi.tif");
        }
        return save(await png(s,dpi),stem+"_"+dpi+"dpi.png");
      }
    }
  }
  globalThis.PsyExport={run,numeric,png,save,metadata};
})();
