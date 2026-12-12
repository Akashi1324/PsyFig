// SPDX-License-Identifier: GPL-3.0-only
"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
for(const module of ["stats","data","labels","plot","distributions","design","expert","studio",
  "preview","project","word","slides","export"])require("./"+module);
const ids=["imagery","recognition","reaction","involuntary","model","rain","scatter","mixed","sdt","flow","timeline","prediction"];
const render=(p,a)=>PsyStudio.draw(p,a,PsyStudio.labels(p,a));
test("reading mode uses the same estimates across examples, views and publication languages",()=>{
  const reader=PsyPreview.create();
  for(const id of ids){
    const p=PsyStudio.example(id);
    assert.equal(p.lang,"en");
    for(const lang of ["en","ja"])for(const style of ["paper","slide"])
      for(const view of p.mode==="design"?["figure"]:["figure","table"]){
        Object.assign(p,{lang,style,view});
        const before=JSON.stringify(p),a=PsyStudio.analyze(p),formal=render(p,a);
        const {scene,l}=reader.render(p,a);
        assert.equal(scene.lang,"zh");
        assert.match(l.number,view==="figure"?/^图 /:/^表 /);
        assert.match(l.title,/\p{Script=Han}/u);
        assert.match(l.note,/^注：(模拟数据|示例)/);
        assert.doesNotMatch(PsyPlot.svg(scene),/undefined|Infinity|NaN/);
        assert.deepEqual(reader.entries().filter(t=>!t.value),[]);
        const official=PsyStudio.labels(p,a);
        if(l.numeric)assert.deepEqual(l.numeric,official.numeric);
        if(l.table){
          const start=l.numericStart??l.table.numericStart??l.table.headers.length-(p.mode==="model"?2:5);
          const numbers=table=>table.rows.map(row=>row.slice(start));
          assert.deepEqual(numbers(l.table),numbers(official.table));
        }
        assert.deepEqual(render(p,a),formal);
        assert.equal(JSON.stringify(p),before);
      }
  }
});
test("auto titles track the translated axes and sharing the same term does not edit formal labels",()=>{
  const p=PsyStudio.example("imagery"),reader=PsyPreview.create(),a=PsyStudio.analyze(p);
  const original=PsyStudio.labels(p,a).title;
  reader.render(p,a);
  const axis=reader.entries().find(t=>t.en==="Retention interval");
  reader.edit(axis.key,"测试间隔");
  const {l}=reader.render(p,a);
  assert.equal(l.x,"测试间隔");
  assert.ok(l.title.includes(l.x));
  assert.equal(PsyStudio.labels(p,a).title,original);
});
test("a paired contrast retains order, percentage points and interval semantics",()=>{
  const p=PsyStudio.example("involuntary"),reader=PsyPreview.create();
  p.kind="diff";
  const a=PsyStudio.analyze(p),{l}=reader.render(p,a);
  assert.equal(l.contrast,"情绪性 − 中性");
  assert.equal(l.unit,100);
  assert.match(l.note,/百分点/);
  assert.match(l.interval,/置信区间/);
  assert.deepEqual(l.table.rows[0].slice(1),PsyStudio.labels(p,a).table.rows[0].slice(1));
});
test("Chinese panel translations reuse only this render's analysis and leave both outputs intact",()=>{
  const p=PsyStudio.pairedSDT(),reader=PsyPreview.create();
  for(const style of ["paper","slide"])for(const lang of ["en","ja"]){
    Object.assign(p,{lang,style});
    const cache=[],before=JSON.stringify(p),out=PsyStudio.panels(p,p.board,cache);
    assert.equal(cache.length,2);
    const zh=reader.render(p,out.a,p.board,cache);
    assert.equal(zh.l.title,"三种条件下的再认表现");
    assert.match(zh.l.note,/^注：\(A\).*模拟数据.*\(B\).*模拟数据/);
    assert.doesNotMatch(zh.l.note,/Note\.|注．|注：.*注：/);
    assert.match(PsyPlot.svg(zh.scene),/虚报率/);
    assert.deepEqual(PsyStudio.panels(p,p.board).scene,out.scene);
    assert.equal(JSON.stringify(p),before);
  }
});
test("preview edits are escaped, reversible, and never serialized into projects or panels",()=>{
  const reader=PsyPreview.create(),p=PsyStudio.example("imagery");
  p.title=["My custom title",""];p.lang="ja";
  const a=PsyStudio.analyze(p),before=JSON.stringify(p);
  assert.equal(reader.render(p,a).l.title,"My custom title");
  const row=reader.entries().find(t=>t.en===p.title[0]);
  assert.equal(row.value,"");
  reader.edit(row.key,"临时标题 <x>");
  const out=reader.render(p,a);
  assert.match(PsyPlot.svg(out.scene),/临时标题 &lt;x&gt;/);
  assert.equal(PsyProject.restore(JSON.parse(before)).lang,"ja");
  assert.equal(JSON.stringify(p),before);
  assert.doesNotMatch(JSON.stringify(PsyStudio.snapshot(p)),/临时标题/);
  assert.ok(PsyStudio.labels(p,a).missing.length>0);
  assert.equal(PsyPreview.create().render(p,a).l.title,"My custom title");
  reader.edit(row.key,"");
  assert.equal(reader.render(p,a).l.title,"My custom title");
});
test("untranslated CJK levels cannot silently become English labels",()=>{
  const rows=PsyData.readRows(PsyData.parse("participant_id,condition,score\n1,前测,3\n1,後測,4\n2,前测,2\n2,後測,3"));
  const p=PsyData.make(rows,"Sample"),a=PsyStudio.analyze(p);
  const {l}=PsyPreview.create().render(p,a);
  assert.equal(l.label("前测"),"前测");
  assert.deepEqual(PsyStudio.labels(p,a).missing,["前测","後測"]);
  p.labels={"前测":["Before","事前"],"後測":["After","事後"]};
  assert.deepEqual(PsyStudio.labels(p,a).missing,[]);
  const s=PsyStudio.example("sdt");
  s.rows[0].condition="前测";
  assert.ok(PsyExpert.entries(s,{xLevels:["前测"],groups:[]}).some(([k,en])=>k==="前测"&&!en));
});
test("all publication paths refuse preview scenes, labels and mismatched languages",async()=>{
  const reader=PsyPreview.create(),p=PsyStudio.example("sdt"),a=PsyStudio.analyze(p);
  const out=reader.render(p,a),l=PsyStudio.labels(p,a),s=render(p,a);
  for(const cmd of ["svg","print","docx","pptx","caption","png300","tif600","csv","raw","save"]){
    const invalid=/English|英文/;
    await assert.rejects(PsyExport.run(cmd,{...p,lang:"zh"},a,l,s),invalid);
    await assert.rejects(PsyExport.run(cmd,p,a,out.l,s),invalid);
    await assert.rejects(PsyExport.run(cmd,p,a,l,out.scene),invalid);
    await assert.rejects(PsyExport.run(cmd,{...p,lang:"ja"},a,l,s),invalid);
  }
  assert.throws(()=>PsyProject.restore({...p,lang:"zh"}));
  const css=fs.readFileSync(__dirname+"/style.css","utf8");
  assert.match(css,/@media print\{\.reading-info,\.reading-sheet,[^{]+\{display:none!important/);
  assert.match(css,/@media screen\{\.reading-sheet\+\.output-sheet\{display:none/);
});
