// SPDX-License-Identifier: GPL-3.0-only
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
for(const file of ["stats","data","labels","plot","distributions","design","expert","studio","contrast","plan","project","workflow","export"])
  require("./"+file);
const read=rows=>PsyData.readRows(PsyData.parse(PsyData.csv(rows)));
const wf=PsyWorkflow;
test("a raw reimport starts without a study target and reproduces the demo after an explicit choice",()=>{
  const demo=PsyStudio.example("recognition");
  const p=PsyData.make(read([Object.keys(demo.rows[0]),...demo.rows.map(Object.values)]),"data");
  assert.equal(p.config.filter,"");
  assert.equal(p.config.binary,false);
  const before=PsyStudio.analyze(p);
  const source=JSON.stringify(p.rows);
  for(const k of ["design","binary","filter","level","eventName"])wf.set(p,k,demo.config[k]);
  const a=PsyStudio.analyze(p);
  assert.deepEqual(a.cells,PsyStudio.analyze(demo).cells);
  assert.notEqual(before.cells[0].mean,a.cells[0].mean);
  assert.ok(a.used<before.used);
  assert.ok(wf.summary(p,a).includes("1 = "+demo.config.eventName));
  assert.ok(wf.summary(p,a).includes(a.used+" / "+p.rows.length));
  assert.equal(source,JSON.stringify(p.rows));
  wf.set(p,"eventName","<svg onload='alert(1)'>");
  assert.doesNotMatch(wf.summary(p,a),/<svg/);
  wf.set(p,"y",demo.config.y);
  assert.equal(p.config.eventName,undefined);
});
test("summary CSVs are detected before inferring trial columns",async()=>{
  for(const key of ["contrast","model","mixed","sdt","scatter","reaction"]){
    const p=PsyStudio.example(key),a=PsyStudio.analyze(p),l=PsyStudio.labels(p,a);
    const rows=l.numeric?read(l.numeric):PsyData.readRows(PsyData.parse(await PsyExport.numeric(p,a).text()));
    assert.equal(wf.summaryType(rows),key==="sdt"?"sdt":"estimates");
    assert.equal(wf.summaryType(p.rows),"");
    if(key==="sdt"){
      const q=PsyExpert.fromSummary(rows,"readback"),r=PsyStudio.analyze(q);
      assert.equal(q.config.input,"summary");
      assert.match(wf.summary(q,r),/sdt-diagnostics/);
      assert.deepEqual(PsyStudio.labels(q,r).numeric,l.numeric);
      assert.equal(PsyExpert.fromTotals(rows).config.aggregate,"pooled");
    }
  }
});
test("switching the dual demo requires consent and preserves output choices",()=>{
  const p=Object.assign(PsyStudio.example("contrast"),{lang:"ja",style:"slide",palette:"leaf"});
  const board={...PsyStudio.board(),items:[PsyStudio.snapshot(p)]};
  const before=JSON.stringify({p,board});
  let times=0;
  assert.equal(wf.dual(p,board,()=>{times++;return false;}),null);
  assert.equal(times,1);
  assert.equal(JSON.stringify({p,board}),before);
  const q=wf.dual(p,board,()=>true);
  for(const v of [q,...q.board.items])assert.deepEqual([v.lang,v.style,v.palette],["ja","slide","leaf"]);
  assert.equal(PsyStudio.panels(q,q.board).scene.h,540);
  assert.equal(JSON.stringify({p,board}),before);
});
test("changing mappings and binary settings clears incompatible options",()=>{
  const p=PsyStudio.example("contrast");
  p.order={x:["pre","post"],group:["visual","auditory"]};
  Object.assign(p.config,{aggregateY:"median",minY:"5",maxY:"75"});
  wf.set(p,"binary",true);
  assert.deepEqual([p.config.aggregateY,p.config.minY,p.config.maxY],["mean","",""]);
  wf.set(p,"binary",false);
  wf.set(p,"focus","custom");
  for(let i=0;i<4;i++)wf.set(p,"w"+i,String([0,0,-1,1][i]));
  assert.deepEqual(PsyStudio.analyze(p).results[0].weights,[0,0,-1,1]);
  assert.throws(()=>wf.set(p,"w1",""));
  wf.set(p,"x","modality");
  assert.equal(p.order,undefined);
  assert.equal(p.contrast,undefined);
});
test("older project files get explicit defaults, and invalid plan fields are rejected",()=>{
  const p=PsyStudio.example("recognition");
  for(const key of ["aggregateY","minY","maxY","eventName","ciMethod"])delete p.config[key];
  assert.equal(PsyProject.restore(p).config.ciMethod,"t");
  assert.equal(p.config.aggregateY,"mean");
  assert.ok(p.config.eventName);
  for(const bad of [{order:{x:4}},{config:{...p.config,minY:"bad"}},{contrast:{focus:"all"}}])
    assert.throws(()=>PsyProject.restore({...p,...bad}));
});
test("the audit strip uses the same four cells and changes sign with the contrast",()=>{
  const p=PsyStudio.example("contrast");
  for(const expected of ["≈ 7.875","≈ -7.875"]){
    const a=PsyStudio.analyze(p);
    assert.ok(wf.summary(p,a).includes(expected));
    const header=PsyStudio.labels(p,a).numeric[0];
    assert.ok(header.includes("rows_used")&&header.includes("participant_column"));
    p.contrast.group.reverse();
  }
});

test("an example plan applied to a compatible raw file retains its Japanese outcome and conditions",()=>{
  const demo=PsyStudio.example("recognition");
  const q=PsyPlan.apply(PsyData.make(demo.rows,"raw"),PsyPlan.make(demo));
  const labels=p=>PsyStudio.labels({...p,lang:"ja"},PsyStudio.analyze(p));
  assert.equal(labels(q).y,labels(demo).y);
  assert.deepEqual(labels(q).missing,[]);
  assert.equal(q.example,"");
  wf.set(q,"filter","");
  assert.notEqual(labels(q).y,labels(demo).y);
});
