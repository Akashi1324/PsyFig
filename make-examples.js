// SPDX-License-Identifier: GPL-3.0-only
// Regenerate only the named demo fixtures. No user files are read.
"use strict";
const fs=require("node:fs"), path=require("node:path");
for(const file of ["stats","data","labels","plot","distributions","design","expert","studio","project","contrast","plan"])
  require("./"+file);
const demo=PsyProject.restore(PsyStudio.pairedSDT());
const output=path.join(__dirname,"examples");
fs.mkdirSync(output,{recursive:true});
function write(suffix,content){
  fs.writeFileSync(path.join(output,"Recognition-DEMO"+suffix),content+"\n","utf8");
}
write(".psyfig.json",JSON.stringify(demo,null,2));
for(const lang of ["en","ja"]){
  const view=PsyStudio.panels({...demo,lang,style:"slide"},demo.board);
  if(view.l.missing.length)throw Error("Incomplete demo labels.");
  write("-"+lang+".svg",PsyPlot.svg(view.scene));
}

const contrast=PsyContrast.sample();
const analysis=PsyStudio.analyze(contrast);
const plan=PsyPlan.make(contrast,analysis);
fs.writeFileSync(path.join(output,"Contrasts-DEMO.psyfig-plan.json"),JSON.stringify(plan,null,2)+"\n","utf8");
for(const lang of ["en","ja"]){
  const p={...contrast,lang,style:"slide"};
  const labels=PsyStudio.labels(p,analysis);
  if(labels.missing.length)throw Error("Incomplete contrast labels.");
  const scene=PsyStudio.draw(p,analysis,labels);
  fs.writeFileSync(path.join(output,"Contrasts-DEMO-"+lang+".svg"),PsyPlot.svg(scene)+"\n","utf8");
}
