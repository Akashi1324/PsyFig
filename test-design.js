"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
for(const m of ["data","plot","word","slides","design"])require("./"+m);

function render(p){
  const a=PsyDesign.analyze(p),l=PsyDesign.build(p,a);
  return {a,l,s:PsyDesign.draw(p,a,l)};
}
test("design templates round trip and render on paper and slides in both languages",async()=>{
  for(const kind of ["flow","timeline","prediction"])for(const lang of ["en","ja"])
    for(const [style,width] of [["paper",85],["paper",174],["slide",174]])for(const palette of ["ocean","leaf","mono"]){
      const p=JSON.parse(JSON.stringify(PsyDesign.example(kind)));
      Object.assign(p,{style,width,lang,palette});
      assert.equal(PsyDesign.validate(p),p);
      const {a,l,s}=render(p);
      assert.ok(a.used>0);
      assert.deepEqual(l.missing,[]);
      assert.match(l.note,lang==="ja"?/作例/:/Example/);
      assert.doesNotMatch(PsyPlot.svg(s),/undefined|NaN|Infinity/);
      for(const shape of s.shapes){
        assert.ok(["line","rect","text","circle"].includes(shape.type));
        for(const [key,v] of Object.entries(shape)){
          if(typeof v==="number")assert.ok(Number.isFinite(v));
          if(["x","x1","x2"].includes(key))assert.ok(v>=0&&v<=s.w);
          if(["y","y1","y2"].includes(key))assert.ok(v>=0&&v<=s.h);
        }
        if(shape.type==="rect")assert.ok(shape.h>0&&shape.w>0&&shape.x+shape.w<=s.w&&shape.y+shape.h<=s.h);
      }
      if(style==="slide"){
        assert.equal(s.w/s.h,16/9);
        assert.equal((await PsySlides.makePptx(s).text()).slice(0,2),"PK");
      }else assert.equal(s.w,width*72/25.4);
    }
});
test("English controls preserve the selected output language for diagram content",()=>{
  for(const [kind,name] of [["flow","Procedure flowchart"],["timeline","Trial timeline"],["prediction","Theoretical predictions"]]){
    const p=PsyDesign.example(kind);
    assert.equal(p.name,name);
    p.lang="ja";
    const html=PsyDesign.controls(p);
    assert.match(html,/Start blank/);
    assert.match(html,/Edit diagram and labels/);
    const first=kind==="prediction"?p.diagram.levels[0]:p.diagram.steps[0].title;
    assert.ok(html.includes(first[1]));
  }
});
test("a flow forks, continues in two lanes, and rejoins without reordering",()=>{
  const p=PsyDesign.example("flow");
  p.example="";
  p.diagram.steps[2].alt={title:["Second group","第 2 群"],detail:["",""]};
  const {s,l}=render(p);
  assert.equal(l.tag,"");
  const boxes=s.shapes.filter(sh=>sh.type==="rect");
  assert.equal(boxes.length,6);
  assert.deepEqual(boxes.map(b=>b.x),[boxes[0].x,boxes[1].x,boxes[2].x,boxes[1].x,boxes[2].x,boxes[0].x]);
  assert.equal(boxes[1].y,boxes[2].y);
  assert.ok(boxes[1].x+boxes[1].w<boxes[2].x);
  assert.ok(boxes[5].y>boxes[4].y+boxes[4].h);
  p.lang="ja";p.diagram.steps[2].alt.title[1]="";
  assert.deepEqual(render(p).l.missing,["Stage 3 right branch"]);
});
test("timeline widths are proportional and cumulative elapsed time does not drift",()=>{
  const p=PsyDesign.example("timeline");
  const times=[16.667,33.334,0.1,0.2,0.3];
  p.diagram.steps.forEach((s,i)=>s.ms=times[i]);
  const {a,s}=render(p);
  assert.equal(a.totalMs,50.601);
  assert.deepEqual(a.intervals[4],{start:50.301,end:50.601});
  const bars=s.shapes.filter(sh=>sh.type==="rect");
  assert.equal(bars.length,times.length);
  for(let i=1;i<times.length;i++){
    assert.ok(Math.abs(bars[i-1].x+bars[i-1].w-bars[i].x)<1e-8);
    assert.ok(Math.abs(bars[i].w/bars[0].w-times[i]/times[0])<1e-8);
  }
  for(const bad of [null,0,-1,0.0001,Infinity,1e15,"100"]){
    p.diagram.steps[0].ms=bad;
    assert.throws(()=>PsyDesign.validate(p),/duration/);
  }
});
test("prediction retains a built-in label without template or note and rejects malformed matrices",()=>{
  const p=PsyDesign.example("prediction");
  p.example="";p.note=["",""];
  for(const lang of ["en","ja"])for(const style of ["paper","slide"]){
    Object.assign(p,{style,lang});
    const {a,s,l}=render(p);
    assert.ok(a.cells.every(c=>c.lo===null&&c.hi===null));
    assert.match(l.note,lang==="ja"?/観測データは含まない/:/No observed data/);
    assert.match(s.shapes.map(sh=>sh.text||"").join(""),lang==="ja"?/仮説上の予測値/:/Hypothetical values/);
  }
  const d=p.diagram;
  d.bounds=[0,50];
  assert.throws(()=>PsyDesign.validate(p),/include all predicted values/);
  d.bounds=[];
  d.series[1].values.pop();
  assert.throws(()=>PsyDesign.validate(p),/predicted value/);
  d.series[1].values.push(Infinity);
  assert.throws(()=>PsyDesign.validate(p),/predicted value/);
  d.series[1].values[2]=2;
  d.levels[0]=d.levels[1];
  assert.throws(()=>PsyDesign.validate(p),/unique/);
});
test("diagram labels are text, missing translations are reported, malformed JSON is rejected",()=>{
  const p=PsyDesign.example("flow");
  p.diagram.steps[0].title=['"><svg onload="test">&',""];
  p.note=["A",""];
  const html=PsyDesign.controls(p), svg=PsyPlot.svg(render(p).s);
  for(const source of [html,svg]){
    assert.doesNotMatch(source,/<svg onload=/);
    assert.match(source,/&lt;svg/);
  }
  p.lang="ja";
  const {l,s}=render(p);
  assert.deepEqual(l.missing,["Figure note","Stage 1"]);
  assert.doesNotMatch(PsyPlot.svg(s),/onload/);
  for(const value of [null,["",""],["\u0001",""],"invalid",["a",123]]){
    p.diagram.steps[0].title=value;
    assert.throws(()=>PsyDesign.validate(p));
  }
});

// A tiny form harness exercises the same draft handlers as the browser editor.
// No browser, disk storage, or external DOM package is needed for the regression suite.
function editor(t,p,blank=false){
  const form={
    scrollTop:0,alert:{},setAttribute(){},showModal(){},close(){this.closed=true;},querySelector(){return this.alert;}
  };
  const prior=globalThis.document;
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document;});
  globalThis.document={createElement:()=>form,body:{append(){}}};
  const start={},edit={};
  const controls={querySelector:selector=>selector==="#edit"?edit:start};
  let changes=0;
  PsyDesign.bind({querySelector:()=>controls},p,()=>changes++);
  (blank?start:edit).onclick();
  const field=(name,attribute)=>{
    const tag=form.innerHTML.match(/<(?:input|button) [^>]*>/g).find(v=>v.includes('aria-label="'+name+'"'));
    assert.ok(tag,"Missing input "+name);
    return tag.match(new RegExp(attribute+'="(\\d+)"'))[1];
  };
  function input(name,value){
    const target={dataset:{dInput:field(name,"data-d-input")},value,hasAttribute:()=>false};
    form.oninput({target});
  }
  function click(name){
    const data=["apply","close"].includes(name)?{}:{dAction:field(name,"data-d-action")};
    const element={dataset:data,hasAttribute:attr=>attr==="data-d-"+name};
    form.onclick({target:{closest:()=>element}});
  }
  return {input,click,form,changes:()=>changes};
}
test("moving conditions reorders all prediction series and invalid entries do not overwrite the project",t=>{
  const p=PsyDesign.example("prediction"), before=structuredClone(p);
  const ui=editor(t,p);
  ui.click("Move condition 2 up");
  ui.input("Predicted value for condition 1, series 2","");
  ui.click("apply");
  assert.match(ui.form.alert.textContent,/predicted value/);
  assert.deepEqual(p,before);
  ui.input("Predicted value for condition 1, series 2","46.2");
  ui.click("apply");
  assert.equal(ui.changes(),1);
  assert.equal(p.diagram.levels[0][0],"1 day");
  assert.deepEqual(p.diagram.series.map(s=>s.values),[[72,80,65],[46.2,85,42]]);
});
test("blank timeline accepts custom titles, fractional durations, and new stages",t=>{
  const p=PsyDesign.example("timeline");
  const ui=editor(t,p,true);
  ui.input("Project name","My study");
  ui.input("Figure title EN","Trial 1");
  ui.click("Add stage");
  for(const i of [1,2,3]){
    ui.input("Stage "+i+" EN","Item "+i);
    ui.input("Stage "+i+" duration in ms","16.667");
  }
  ui.click("apply");
  assert.equal(ui.changes(),1);
  assert.equal(p.example,"");
  assert.equal(p.name,"My study");
  assert.equal(PsyDesign.analyze(p).totalMs,50.001);
  assert.deepEqual(p.title,["Trial 1",""]);
});
test("canceling edits leaves the project intact",t=>{
  const p=PsyDesign.example("flow"), before=structuredClone(p);
  const ui=editor(t,p);
  ui.click("Add branch to stage 1");
  ui.input("Stage 1 right branch EN","Different branch");
  ui.click("Remove stage 2");
  ui.click("close");
  assert.equal(ui.changes(),0);
  assert.deepEqual(p,before);
});
