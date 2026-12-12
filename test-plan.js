// SPDX-License-Identifier: GPL-3.0-only
"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
for(const f of ["stats","data","labels","plot","distributions","design","expert","contrast","studio","project","plan"])require("./"+f);
const roundTrip=x=>JSON.parse(JSON.stringify(x));
const analyze=p=>PsyStudio.analyze(p);
const levels=a=>a.cells.map(s=>[s.x,s.group]);
function reload(mode,example){
  const fields=Object.keys(example.rows[0]);
  const csv=PsyData.csv([fields,...example.rows.map(row=>fields.map(k=>row[k]))]);
  const rows=PsyData.readRows(PsyData.parse(csv));
  const p=PsyData.make(rows,example.name+"_DEMO_data","",["rain","scatter"].includes(mode)?"raw":mode);
  if(PsyStudio.expert(p))PsyExpert.configure(p);
  if(mode==="rain"||mode==="scatter")p.kind=mode;
  if(mode==="scatter")Object.assign(p.config,{x:"pre",y:"post"});
  p.example="simulation";
  return p;
}
test("all six CSV samples reopen with their default roles, simulation flag and plotted results",()=>{
  for(const mode of ["raw","rain","scatter","model","sdt","mixed"]){
    const sample=PsyPlan.sample(mode),p=reload(mode,sample);
    assert.equal(sample.example,"simulation");
    assert.match(sample.name,/^[A-Za-z-]+$/);
    if(mode==="raw")assert.deepEqual(Object.keys(sample.rows[0]),["participant_id","condition","score"]);
    assert.deepEqual(p.rows,sample.rows);
    const expected=analyze(sample),actual=analyze(p);
    assert.deepEqual(actual.cells,expected.cells);
    const template=PsyPlan.make(sample,expected);
    const next=PsyPlan.apply(p,roundTrip(template));
    assert.equal(next.example,"simulation");
    assert.deepEqual(analyze(next).cells,expected.cells);
    for(const lang of ["en","ja"]){
      p.lang=lang;
      const l=PsyStudio.labels(p,actual);
      assert.deepEqual(l.missing,[]);
      assert.match(l.note,/Simulated|シミュレーション/);
      const s=PsyStudio.draw(p,actual,l);
      assert.doesNotMatch(PsyPlot.svg(s),/NaN|Infinity|undefined/);
    }
  }
  assert.throws(()=>PsyPlan.sample("unknown"));
});
test("analysis settings carry only active labels and roles, excluding observations, subject levels and project metadata",()=>{
  const p=PsyPlan.sample("raw");
  Object.assign(p,{name:"private name",title:["private title",""],note:["private note",""],
    sourceWarnings:["private warning"],board:{items:[{rows:["private data"]}]}});
  p.rows[0].participant_id="private ID";
  p.config.extra="private metadata";
  p.labels={pre:["Earlier","前"],obsolete:["private label",""]};
  const t=PsyPlan.make(p);
  assert.doesNotMatch(JSON.stringify(t),/private|participant_id":|P02|rows|title|board|sourceWarnings|metadata|obsolete/);
  assert.deepEqual(t.labels,{pre:["Earlier","前"]});
  const target=PsyPlan.sample("raw");
  Object.assign(target,{lang:"ja",style:"slide",example:"",name:"Target",title:["Keep this",""]});
  const before=structuredClone(target),next=PsyPlan.apply(target,t);
  assert.deepEqual(target,before);
  assert.deepEqual([next.lang,next.style,next.example,next.name,next.title[0]],["ja","slide","","Target","Keep this"]);
  next.labels.pre[0]="Modified";
  assert.equal(t.labels.pre[0],"Earlier");
  assert.equal(p.labels.pre[0],"Earlier");
  const random=PsyExpert.example("mixed","random");
  random.labels.S01=["private label",""];
  assert.doesNotMatch(JSON.stringify(PsyPlan.make(random)),/S0[1-6]|private/);
});
test("row permutations leave explicit condition and group order intact without moving the source rows",()=>{
  for(const original of [PsyData.example("imagery"),PsyPlan.sample("model"),
      PsyExpert.example("mixed","mixedPrediction"),PsyPlan.sample("sdt"),PsyPlan.sample("scatter")]){
    for(const reverse of [false,true]){
      original.config.reverse=reverse;
      const expected=analyze(original),t=PsyPlan.make(original,expected);
      const dest=structuredClone(original);dest.rows.reverse();dest.config.reverse=!reverse;
      const previous=JSON.stringify(dest);
      const q=PsyPlan.apply(dest,roundTrip(t));
      assert.equal(JSON.stringify(dest),previous);
      assert.deepEqual(q.rows,dest.rows);
      const a=analyze(q);
      assert.deepEqual(levels(a),levels(expected));
      assert.deepEqual(a.xLevels,expected.xLevels);
      assert.deepEqual(a.groups,expected.groups);
      assert.equal(q.config.reverse,reverse);
      assert.deepEqual(PsyPlan.make(q,a),t);
    }
  }
});
test("paired contrasts, filters, binary meanings and response-time settings survive a template round trip",()=>{
  const p=PsyPlan.sample("raw");p.kind="diff";p.pair=["post","pre"];
  Object.assign(p.config,{design:"within",minY:"20",maxY:"100",aggregateY:"median",ciMethod:"t"});
  const a=analyze(p),q=PsyPlan.apply(PsyPlan.sample("raw"),PsyPlan.make(p,a));
  assert.deepEqual(q.pair,["post","pre"]);
  assert.deepEqual(analyze(q).cells,a.cells);
  assert.equal(q.config.aggregateY,"median");
  assert.equal(q.config.minY,"20");
  const legacy=PsyPlan.sample("raw");
  for(const k of ["eventName","minY","maxY","aggregateY","ciMethod"])delete legacy.config[k];
  const settings=PsyPlan.make(legacy);
  assert.equal(settings.config.aggregateY,"mean");
  assert.equal(settings.config.ciMethod,"t");
  const flag=PsyPlan.sample("raw");
  for(const row of flag.rows){row.status="keep";row.score=String(Number(row.score)%2);}
  Object.assign(flag.config,{filter:"status",level:"keep",binary:true,eventName:"Correct"});
  const t=PsyPlan.make(flag),target=structuredClone(flag);
  Object.assign(target.config,{filter:"",level:"",binary:false,eventName:""});
  const applied=PsyPlan.apply(target,t);
  assert.equal(applied.config.eventName,"Correct");
  assert.equal(applied.config.level,"keep");
  for(const row of target.rows)row.status="discard";
  assert.throws(()=>PsyPlan.apply(target,t));
});
test("a two-by-two analysis retains explicit direction, focus and custom weights across row reordering",()=>{
  const p=PsyPlan.sample("raw");
  p.rows=p.rows.flatMap(row=>["A","B"].map(group=>({...row,group,
    score:String(Number(row.score)+(group==="A"&&row.condition==="post"?3:0))})));
  Object.assign(p.config,{group:"group",design:"within"});
  p.kind="contrast";
  p.contrast={x:["post","pre"],group:["B","A"],focus:"custom",weights:[-1,1,1,-1]};
  const evaluate=r=>analyze(PsyProject.restore(roundTrip(r)));
  const a=evaluate(p),t=PsyPlan.make(p,a),dest=structuredClone(p);
  assert.deepEqual(t.contrast,p.contrast);
  dest.rows.reverse();delete dest.contrast;dest.kind="dot";
  const before=structuredClone(dest),q=PsyPlan.apply(dest,roundTrip(t));
  assert.deepEqual(q.contrast,t.contrast);
  assert.equal(q.kind,"contrast");
  const restored=evaluate(q);
  assert.deepEqual(restored.spec,a.spec);
  assert.deepEqual(restored.results,a.results);
  const implicit=PsyContrast.sample();
  delete implicit.contrast;
  assert.deepEqual(PsyPlan.make(implicit,evaluate(implicit)).contrast,evaluate(implicit).spec);
  assert.deepEqual(dest,before);
  for(const patch of [{group:["A","C"]},{x:["pre","pre"]},{weights:[-1,"1",1,-1]},
    {focus:"unknown"},{rows:[]}]){
    assert.throws(()=>PsyPlan.apply(dest,{...t,contrast:{...t.contrast,...patch}}));
    assert.deepEqual(dest,before);
  }
  dest.rows=dest.rows.filter(r=>r.group==="B");
  assert.throws(()=>PsyPlan.apply(dest,t));
});
test("grouped templates require every saved combination without retaining ID-like levels",()=>{
  const p=PsyData.example("imagery"),t=PsyPlan.make(p),target=structuredClone(p);
  const {x,group}=analyze(p).cells[0];
  target.rows=target.rows.filter(row=>row[p.config.x]!==x||row[p.config.group]!==group);
  assert.throws(()=>PsyPlan.apply(target,t));
  const id=PsyPlan.sample("raw");
  id.rows.forEach(row=>row.subject_id="person-"+row.condition);
  id.config.x="subject_id";
  assert.throws(()=>PsyPlan.make(id));
});
test("trial-level SDT mappings are reusable but saved SDT results never accept count templates",()=>{
  const trial=PsyExpert.configure(PsyData.make(PsyData.readRows(PsyData.parse(
    "participant_id,signal,response,condition\n1,1,0,A\n1,0,0,A\n2,1,1,A\n2,0,0,A")),"Sample","","sdt"));
  const t=PsyPlan.make(trial);
  assert.equal(t.config.input,"trials");
  assert.deepEqual(analyze(PsyPlan.apply(trial,roundTrip(t))),analyze(trial));
  const p=PsyPlan.sample("sdt"),l=PsyStudio.labels(p,analyze(p));
  const rows=PsyData.readRows(PsyData.parse(PsyData.csv(l.numeric)));
  const saved=PsyExpert.fromSummary(rows,"Results"),before=structuredClone(saved);
  assert.throws(()=>PsyPlan.make(saved));
  assert.throws(()=>PsyPlan.apply(saved,PsyPlan.make(p)));
  assert.deepEqual(saved,before);
});
test("invalid data, missing levels, unsafe keys and incompatible modes are rejected atomically",()=>{
  const p=PsyPlan.sample("raw"),before=structuredClone(p),plan=PsyPlan.make(p);
  const edits=[
    t=>t.rows=[],t=>t.config.extra=true,t=>t.config.aggregateY="unknown",t=>t.config.y="missing",
    t=>t.order.x[0]="missing",t=>t.order.x.push("post"),t=>t.pair=["pre","post"],
    t=>t.order.cells=[[0,999]],t=>t.labels.pre=["ok",{}],t=>t.labels.missing=["bad",""],
    t=>t.labels=JSON.parse('{"__proto__":["x","y"]}'),t=>t.config.reverse="false",
    t=>t.config.minY="Infinity",t=>t.config.eventName="X".repeat(121),t=>t.kind="prediction"
  ];
  for(const mutate of edits){
    const bad=structuredClone(plan);mutate(bad);
    assert.throws(()=>PsyPlan.apply(p,bad));
    assert.deepEqual(p,before);
  }
  assert.throws(()=>PsyPlan.apply(p,PsyPlan.make(PsyPlan.sample("sdt"))));
  const missing=PsyPlan.sample("raw");missing.rows=missing.rows.filter(r=>r.condition==="pre");
  assert.throws(()=>PsyPlan.apply(missing,plan));
  const s=PsyPlan.sample("sdt"),st=PsyPlan.make(s);
  s.config.input="summary";
  assert.throws(()=>PsyPlan.apply(s,st));assert.throws(()=>PsyPlan.make(s));
  assert.throws(()=>PsyPlan.make(PsyStudio.example("timeline")));
  assert.ok(PsyPlan.validateOrder(undefined));
  assert.ok(!PsyPlan.validateOrder(null));
});
