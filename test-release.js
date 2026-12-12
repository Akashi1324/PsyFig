// SPDX-License-Identifier: GPL-3.0-only
"use strict";
const fs=require("node:fs"),path=require("node:path");
const assert=require("node:assert/strict"),test=require("node:test");
const read=file=>fs.readFileSync(path.join(__dirname,file),"utf8");
for(const file of ["stats","data","labels","plot","distributions","design","expert","studio","project","contrast","plan"])
  require("./"+file);

test("public demo and previews reproduce from simulated values alone",()=>{
  const p=PsyStudio.pairedSDT();
  assert.deepEqual(JSON.parse(read("examples/Recognition-DEMO.psyfig.json")),p);
  for(const lang of ["en","ja"]){
    const slide=PsyStudio.panels({...p,lang,style:"slide"},p.board);
    assert.equal(read("examples/Recognition-DEMO-"+lang+".svg").trim(),PsyPlot.svg(slide.scene));
  }
});

test("standalone file matches source, has no remote scripts and keeps the offline policy",()=>{
  const expected=read("index.html")
    .replace(/<link rel="stylesheet" href="([\w.-]+)">/g,(_,file)=>"<style>\n"+read(file)+"\n</style>")
    .replace(/<script src="([\w.-]+)"><\/script>/g,(_,file)=>"<script>\n"+read(file)+"\n</script>");
  const standalone=read("PsyFig.html");
  assert.ok(standalone===expected,"Rebuild PsyFig.html with python3 build.py.");
  assert.match(standalone,/default-src 'none'/);
  assert.doesNotMatch(standalone,/<script[^>]*\bsrc=|<link[^>]*\bhref=|\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bsendBeacon\s*\(/i);
});

test("the example plan reproduces both contrast figures without embedding any rows",()=>{
  const t=JSON.parse(read("examples/Contrasts-DEMO.psyfig-plan.json"));
  assert.deepEqual(t,PsyPlan.make(PsyContrast.sample()));
  assert.ok(!("rows" in t));
  const q=PsyPlan.apply(PsyContrast.sample(),t);
  const a=PsyStudio.analyze(q);
  for(const lang of ["en","ja"]){
    const p={...q,lang,style:"slide"};
    const view=PsyStudio.draw(p,a,PsyStudio.labels(p,a));
    assert.equal(read("examples/Contrasts-DEMO-"+lang+".svg").trim(),PsyPlot.svg(view));
  }
});
