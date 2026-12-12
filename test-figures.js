"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
for (const file of ["stats","data","labels","plot","word","slides","export"]) require("./"+file);

test("five example designs produce bilingual graphics and reusable Office files", async () => {
  for (const id of ["imagery","recognition","involuntary","reaction","model"]) {
    for (const style of ["paper","slide"]) for (const view of ["figure","table"]) {
      const p=PsyData.example(id);
      Object.assign(p,{style,view});
      const a=PsyData.analyze(p);
      const en=PsyLabels.build(p,a);
      for (const lang of ["en","ja"]) {
        p.lang=lang;
        const labels=PsyLabels.build(p,a);
        assert.deepEqual(labels.missing,[]);
        assert.deepEqual(labels.table.rows.map(r=>r.slice(-2)),en.table.rows.map(r=>r.slice(-2)));
        assert.match(labels.note,/Simulated|シミュレーション/);
        const scene=PsyPlot.draw(p,a,labels);
        const svg=PsyPlot.svg(scene);
        assert.doesNotMatch(svg,/NaN|undefined|Infinity/);
        if(style==="slide"){
          assert.equal(scene.w/scene.h,16/9);
          assert.equal((await PsySlides.makePptx(scene).text()).slice(0,2),"PK");
        }
        if(view==="table")assert.equal((await PsyWord.makeDocx(labels.table).text()).slice(0,2),"PK");
      }
    }
  }
});

test("recognition: conditional rate, units, exclusions, pair direction and hit rate",async()=>{
  const p=PsyData.example("recognition");
  const rates=()=>PsyData.analyze(p).cells.map(s=>s.mean);
  assert.deepEqual(rates(),[.25,.2,.3,.1]);
  const summary=PsyData.analyze(p);
  assert.equal(summary.participants,40);
  assert.equal(summary.filtered,320);
  assert.deepEqual(summary.xLevels,["pre","post"]);
  assert.deepEqual(summary.groups,["control","experimental"]);
  assert.ok(summary.cells.every(cell=>cell.n===20 && cell.trials===80));
  assert.equal(PsyLabels.build(p,summary).y,"False recognition rate");
  p.kind="diff";
  const a=PsyData.analyze(p),l=PsyLabels.build(p,a);
  assert.equal(a.used,320);
  assert.match(l.note,/Signal: Absent/);
  assert.equal(l.table.rows[0][3],"-5.000");
  assert.equal(l.table.rows[1][3],"-20.000");
  const ticks=PsyPlot.draw(p,a,l).shapes.filter(s=>s.type==="text").map(r=>r.text);
  assert.ok(ticks.some(t=>Number(t.replace("−","-"))<=-20));
  assert.match(await PsyExport.numeric(p,a).text(),/signal","0/);
  p.config.reverse=true;
  assert.equal(rates()[0],.05);
  p.kind="line"; p.config.reverse=false; p.config.level="1";
  assert.deepEqual(rates(),[.7,.75,.7,.9]);
  assert.equal(PsyLabels.build(p,PsyData.analyze(p)).y,"Hit rate");
  assert.match(PsyLabels.build(p,PsyData.analyze(p),"ja").note,/信号：あり/);
});

test("narrow grouped differences show the contrast even with a custom title",()=>{
  const p=PsyData.example("recognition");
  Object.assign(p,{width:85,kind:"diff",title:["Custom","任意のタイトル"]});
  for(const lang of ["en","ja"])for(const level of ["0","1"]){
    p.lang=lang;
    p.config.level=level;
    const a=PsyData.analyze(p),l=PsyLabels.build(p,a);
    const scene=PsyPlot.draw(p,a,l);
    const labels=scene.shapes.filter(s=>s.type==="text");
    assert.equal(labels.filter(s=>s.text===l.contrast).length,a.groups.length);
    assert.ok(l.note.includes(l.contrast));
    for(const g of a.groups)assert.ok(labels.some(s=>s.text===l.label(g)));
  }
});

test("multi-level pairing, selection, exclusions and range checks",()=>{
  const p=PsyData.example("imagery");p.kind="paired";
  const a=PsyData.analyze(p);
  assert.equal(a.participants,36);
  assert.equal(PsyPlot.draw(p,a,PsyLabels.build(p,a)).shapes.filter(s=>s.type==="line"&&s.color==="#abbfca").length,72);
  p.kind="diff";p.pair=["immediate","one_week"];
  const b=PsyData.analyze(p);
  assert.equal(b.used,576);assert.equal(b.filtered,288);
  assert.ok(b.cells[0].mean<0);
  p.limits=["0","1"];
  assert.throws(()=>PsyPlot.draw(p,b,PsyLabels.build(p,b)),/clip/);
});

test("unknown labels stay neutral, UTF-8 errors are rejected, quoted imports survive", ()=>{
  const parsed=PsyData.readRows(PsyData.parse('id,condition,vividness\nあ,neutral,80\nい,neutral,90\n'));
  const p=PsyData.make(parsed,"custom");p.config.y="vividness";
  const a=PsyData.analyze(p);
  assert.equal(a.cells[0].mean,85);
  assert.doesNotMatch(PsyLabels.build(p,a).title,/1–7/);
  assert.equal(PsyLabels.build(p,a).label("neutral"),"neutral");
  assert.ok(PsyLabels.build(p,a,"ja").missing.includes("vividness"));
  assert.throws(()=>PsyData.parse("id,score\n�,4"),/UTF-8/);
  assert.equal(PsyData.readRows(PsyData.parse('ID,condition\n1,"x, y"'))[0].condition,"x, y");
  assert.throws(()=>PsyData.readRows(PsyData.parse("id,x\np1")),/column count/);
});

test("supplied estimates: small effects, optional reference, confidence vs credible intervals",()=>{
  const p=PsyData.make([{term:"A",estimate:"-0.0003",lower:"-0.0004",upper:"-0.0002"}],"sample","","model");
  p.config.interval="cri";
  const a=PsyData.analyze(p), l=PsyLabels.build(p,a);
  assert.match(l.note,/credible/);
  assert.equal(l.table.rows[0][1],"-3.00e-4");
  assert.ok(!PsyPlot.draw(p,a,l).shapes.some(s=>s.dash));
  p.config.reference="0";
  assert.ok(PsyPlot.draw(p,a,l).shapes.some(s=>s.dash));
});
