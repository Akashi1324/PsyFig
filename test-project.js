"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
for(const name of ["stats","data","labels","plot","distributions","design","expert","studio","journals","project","tiff","word","slides","export"])require("./"+name);
const roundTrip=p=>PsyProject.restore(JSON.parse(JSON.stringify(p)));
test("saved projects: old and new views, shape changes, both languages and numerics",()=>{
  for(const id of ["imagery","involuntary","reaction","recognition","model","flow","timeline","prediction","rain","scatter","sdt","mixed"]){
    const p=PsyStudio.example(id);
    for(const view of p.mode==="design"?["figure"]:["figure","table","data"]){
      p.view=view;
      for(const lang of ["en","ja"]){
        p.lang=lang;
        const q=roundTrip(p),a=PsyStudio.analyze(q),l=PsyStudio.labels(q,a);
        assert.deepEqual(p,q);
        assert.deepEqual(l.missing,[]);
        if(view!=="data")assert.doesNotMatch(PsyPlot.svg(PsyStudio.draw(q,a,l)),/undefined|Infinity|NaN/);
      }
    }
  }
});
test("companion example uses the same study and the same values in both panels",()=>{
  const p=PsyStudio.pairedSDT();PsyJournals.apply(p,PsyJournals.get("mc"));
  const q=roundTrip(p);
  assert.deepEqual(q,p);
  const [a,b]=q.board.items;
  assert.equal(a.kind,"rates");assert.equal(b.kind,"indices");
  assert.deepEqual(a.rows,b.rows);assert.notEqual(a.rows,b.rows);
  assert.deepEqual(PsyStudio.analyze(a).cells,PsyStudio.analyze(b).cells);
  for(const style of ["slide","paper"])for(const lang of ["en","ja"]){
    const preview=PsyStudio.panels({...q,style,lang},q.board);
    assert.deepEqual(preview.l.missing,[]);
    assert.ok(preview.l.note.includes("(A)")&&preview.l.note.includes("(B)"));
    assert.ok(preview.scene.shapes.length>40);
    if(style==="slide")assert.ok(preview.scene.shapes.some(v=>v.type==="text"&&v.text.includes(lang==="ja"?"注．":"Note.")));
  }
  q.editing=1;
  const item=PsyStudio.snapshot(q);
  assert.equal(item.board,undefined);assert.equal(item.editing,undefined);
  assert.equal(roundTrip(q).editing,1);
  assert.throws(()=>roundTrip({...q,editing:2}));
});
test("reject invalid project metadata, inconsistent views and nested boards",()=>{
  const p=PsyStudio.pairedSDT();
  for(const bad of [{mode:"raw"},{kind:"line"},{grid:3},{fontSize:1},{dpi:25},{format:"pdf"},{journal:[]},{editing:-1}]){
    assert.throws(()=>roundTrip({...p,...bad}));
  }
  const t=PsyStudio.example("timeline");
  assert.throws(()=>roundTrip({...t,view:"table"}));
  t.diagram.steps[0].ms=-100;
  assert.throws(()=>roundTrip(t));
  p.board.items[0].board=PsyStudio.board();
  assert.throws(()=>roundTrip(p));
});
test("TIFF export includes LZW strips, true size, and resolution in both axes",async()=>{
  for(const [width,height,dpi] of [[1,1,300],[321,207,600]]){
    const data=new Uint8ClampedArray(width*height*4);
    const file=PsyTiff.encode({data,width,height},dpi);
    const view=new DataView(await file.arrayBuffer()),tags={};
    for(let i=0;i<view.getUint16(8,true);i++){
      const base=10+i*12;
      tags[view.getUint16(base,true)]={count:view.getUint32(base+4,true),value:view.getUint32(base+8,true)};
    }
    assert.equal(view.getUint16(2,true),42);
    assert.equal(tags[256].value,width);assert.equal(tags[257].value,height);
    assert.equal(tags[259].value,5);assert.equal(tags[277].value,3);
    assert.equal(tags[273].count,Math.ceil(height/tags[278].value));
    for(const tag of [282,283]){
      assert.equal(view.getUint32(tags[tag].value,true),dpi);
      assert.equal(view.getUint32(tags[tag].value+4,true),1);
    }
  }
});
