// SPDX-License-Identifier: GPL-3.0-only
// Regenerate only the named demo fixtures. No user files are read.
"use strict";
const fs=require("node:fs"), path=require("node:path");
for(const file of ["stats","data","labels","plot","distributions","design","expert","studio","project"])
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
