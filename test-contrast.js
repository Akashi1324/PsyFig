// SPDX-License-Identifier: GPL-3.0-only
// Run with node --test test-contrast.js. All observations are synthetic.
"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
for(const file of ["stats","data","labels","plot","distributions","studio","contrast","plan",
  "project","preview","word","slides","export"])require("./"+file);

const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-10,a+" vs "+b);
const restore=p=>PsyProject.restore(JSON.parse(JSON.stringify(p)));

// Each row is one person. Columns within each modality are pre then post.
const scores=[[2,7,10,11],[5,8,11,15],[3,10,15,13],[4,4,6,7]];
function fixture(matrix=scores){
  const p=PsyStudio.example("contrast");
  p.rows=matrix.flatMap((values,i)=>values.map((value,j)=>({
    participant_id:"P"+i,time:j%2?"post":"pre",modality:j<2?"visual":"auditory",score:String(value)
  })));
  return p;
}

test("all seven contrasts match hand-calculated participant scores, SE and t limits",()=>{
  const p=fixture();
  // Split one person's first score into two trials. Everyone keeps unit weight.
  p.rows[0].score="1";
  p.rows.push({...p.rows[0],score:"3"});
  p.contrast.focus="all";
  const a=PsyStudio.analyze(p);
  assert.deepEqual(a,PsyContrast.analyze(p,PsyData.analyze(p)));
  assert.deepEqual(a.cells.map(s=>s.mean),[3.5,7.25,10.5,11.5]);
  assert.deepEqual([a.participants,a.used],[4,17]);
  const expected={
    interaction:[[-1,1,1,-1],[4,-1,9,-1]],
    a0:[[-1,1,0,0],[5,3,7,0]],
    a1:[[0,0,-1,1],[1,4,-2,1]],
    b0:[[1,0,-1,0],[-8,-6,-12,-2]],
    b1:[[0,1,0,-1],[-4,-7,-3,-3]],
    mainA:[[-.5,.5,-.5,.5],[3,3.5,2.5,.5]],
    mainB:[[.5,.5,-.5,-.5],[-6,-6.5,-7.5,-2.5]]
  };
  assert.deepEqual(a.results.map(r=>r.key),Object.keys(expected));
  for(const r of a.results){
    const [weights,values]=expected[r.key];
    const mean=values.reduce((s,v)=>s+v,0)/4;
    const sd=Math.sqrt(values.reduce((s,v)=>s+(v-mean)**2,0)/3),se=sd/2;
    assert.deepEqual(r.weights,weights);
    assert.equal(r.n,4);
    near(r.mean,mean);near(r.sd,sd);near(r.se,se);
    near(r.lo,mean-3.182446305284263*se);near(r.hi,mean+3.182446305284263*se);
  }
});

test("reversing either factor flips the interaction and its interval, reversing both restores it",()=>{
  for(const method of ["t","bootstrap"]){
    const p=fixture();p.config.ciMethod=method;
    const initial=PsyStudio.analyze(p);
    p.rows.reverse();
    assert.deepEqual(PsyStudio.analyze(p).results,initial.results);
    const ref=initial.results[0];
    for(const reversed of [["x"],["group"],["x","group"]]){
      const q=structuredClone(p);
      reversed.forEach(key=>q.contrast[key].reverse());
      const a=PsyStudio.analyze(q),r=a.results[0];
      assert.deepEqual(a.xLevels,q.contrast.x);
      assert.deepEqual(a.groups,q.contrast.group);
      const sign=reversed.length===1?-1:1;
      near(r.mean,sign*ref.mean);near(r.se,ref.se);
      near(r.lo,sign<0?-ref.hi:ref.lo);near(r.hi,sign<0?-ref.lo:ref.hi);
      const l=PsyStudio.labels(q,a);
      assert.ok(l.direction.includes(a.xLevels.slice().reverse().map(l.label).join(" − ")));
      assert.ok(l.direction.includes(a.groups.map(l.label).join(" − ")));
    }
  }
});

test("custom zero-sum contrasts preserve magnitude, offsets and all four weights",()=>{
  const p=fixture();
  p.contrast.focus="custom";p.contrast.weights=[-2,2,.5,-.5];
  const a=PsyStudio.analyze(p),l=PsyStudio.labels(p,a);
  assert.equal(a.results.length,1);
  near(a.results[0].mean,2*3.75-.5*1);
  assert.deepEqual(a.results[0].weights,p.contrast.weights);
  const csv=PsyData.readRows(PsyData.parse(PsyData.csv(l.numeric)))[0];
  assert.deepEqual(["w_a0b0","w_a1b0","w_a0b1","w_a1b1"].map(k=>Number(csv[k])),p.contrast.weights);
  assert.equal(csv.contrast,"custom");
  for(const row of p.rows)row.score=String(Number(row.score)+1e12);
  assert.deepEqual(PsyStudio.analyze(p).results,a.results);
  for(const weights of [[0,0,0,0],[1,-1,1,0],[1,-1,0],[NaN,1,0,-1],[Infinity,0,0,-Infinity]]){
    p.contrast.weights=weights;
    assert.throws(()=>PsyStudio.analyze(p));
  }
});

test("same sample sizes with different IDs, between-person designs and incomplete pairs are rejected",()=>{
  const different=fixture();
  different.rows[0].participant_id="replacement";
  assert.deepEqual(PsyData.analyze(different).cells.map(c=>c.n),[4,4,4,4]);
  assert.throws(()=>PsyStudio.analyze(different),/2 \/ 5/);
  const separate=fixture();
  for(const row of separate.rows)if(row.modality==="auditory")row.participant_id+="b";
  assert.throws(()=>PsyStudio.analyze(separate),/8 \/ 8/);
  const p=fixture();
  p.config.design="between";
  assert.throws(()=>PsyStudio.analyze(p));
  p.config.design="within";
  p.config.maxY="14";
  assert.throws(()=>PsyStudio.analyze(p),/2 \/ 4/);
  assert.throws(()=>PsyStudio.analyze(fixture([scores[0]])));
  const missing=fixture();
  missing.rows=missing.rows.filter(row=>row.time==="pre"||row.modality==="visual");
  assert.throws(()=>PsyStudio.analyze(missing));
  const stale=fixture();
  stale.contrast.x[1]="unknown";
  assert.throws(()=>PsyStudio.analyze(stale));
});

test("binary contrasts preserve signed percentage points and untruncated uncertainty",()=>{
  const p=fixture([[0,1,1,0],[1,0,0,1],[0,1,1,0]]);
  p.config.binary=true;
  const a=PsyStudio.analyze(p),l=PsyStudio.labels(p,a),r=a.results[0];
  near(r.mean,2/3);
  assert.ok(r.lo< -2&&r.hi>2);
  assert.match(a.warnings.join(" "),/contrast bounds|理论范围/);
  assert.equal(l.unit,100);
  assert.equal(l.table.rows[0][2],"66.667");
  const row=PsyData.readRows(PsyData.parse(PsyData.csv(l.numeric)))[0];
  near(Number(row.estimate),r.mean*100);near(Number(row.lower),r.lo*100);near(Number(row.upper),r.hi*100);
  assert.equal(row.unit,"percentage_points");
  p.config.ciMethod="wilson";
  assert.throws(()=>PsyStudio.analyze(p));
});

function checkScene(scene,lang){
  assert.equal(scene.lang,lang);
  assert.doesNotMatch(PsyPlot.svg(scene),/NaN|Infinity|undefined/);
  for(const s of scene.shapes)for(const key of ["x","x1","x2","y","y1","y2"]){
    if(key in s)assert.ok(s[key]>=0 && s[key]<=(key[0]==="x"?scene.w:scene.h),key+" "+s[key]);
  }
}

test("all example views render at both print widths and on slides in two languages and the reading preview",()=>{
  const reader=PsyPreview.create();
  for(const focus of ["interaction","simple","main","all","custom"])for(const ciMethod of ["t","bootstrap"]){
    const p=PsyStudio.example("contrast");
    p.config.ciMethod=ciMethod;p.contrast.focus=focus;
    const a=PsyStudio.analyze(p),baseline=PsyStudio.labels(p,a);
    assert.equal(a.results.length,({interaction:3,simple:4,main:2,all:7,custom:1})[focus]);
    for(const [style,width] of [["paper",85],["paper",174],["slide",174]])for(const view of ["figure","table"]){
      Object.assign(p,{style,width,view});
      for(const lang of ["en","ja","zh"]){
        if(lang!=="zh")p.lang=lang;
        const before=JSON.stringify(p);
        const preview=lang==="zh"?reader.render(p,a):null;
        const l=preview?.l??PsyStudio.labels(p,a);
        const scene=preview?.scene??PsyStudio.draw(p,a,l);
        checkScene(scene,lang);
        assert.equal(l.table.lang,lang);
        assert.deepEqual(l.missing,[]);
        assert.deepEqual(l.numeric,baseline.numeric);
        assert.deepEqual(l.table.rows.map(r=>r.slice(1)),baseline.table.rows.map(r=>r.slice(1)));
        assert.match(l.note,/n = 32/);
        if(lang==="zh")assert.match(l.note,/模拟数据/);
        assert.equal(JSON.stringify(p),before);
      }
    }
  }
});

test("project restore, panel snapshots and translated panel previews preserve independent directions",()=>{
  const p=PsyStudio.example("contrast");
  p.view="panels";p.board=PsyStudio.board();
  const left=PsyStudio.snapshot(p);
  p.contrast.group.reverse();p.contrast.focus="main";
  const right=PsyStudio.snapshot(p);
  p.board.items=[left,right];
  const q=restore(p);
  assert.deepEqual(q.board,p.board);
  assert.notDeepEqual(q.board.items[0].contrast.group,q.board.items[1].contrast.group);
  for(const lang of ["en","ja"])for(const style of ["paper","slide"]){
    Object.assign(q,{lang,style});
    const before=JSON.stringify(q),cache=[];
    const formal=PsyStudio.panels(q,q.board,cache);
    checkScene(formal.scene,lang);
    assert.deepEqual(cache.map(a=>a.spec.focus),["interaction","main"]);
    const zh=PsyPreview.create().render(q,formal.a,q.board,cache);
    checkScene(zh.scene,"zh");
    assert.match(zh.l.note,/\(A\).*模拟数据.*\(B\).*模拟数据/);
    assert.equal(JSON.stringify(q),before);
  }
  const invalid=structuredClone(q);
  invalid.board.items[0].contrast.weights=[1,2];
  assert.throws(()=>restore(invalid));
});

test("Word and PowerPoint contain editable estimates and only the selected output language",async()=>{
  const p=PsyStudio.example("contrast");
  p.style="slide";
  p.title=["Review & results","結果と検討"];
  for(const lang of ["en","ja"])for(const view of ["table","figure"]){
    Object.assign(p,{lang,view});
    const a=PsyStudio.analyze(p),l=PsyStudio.labels(p,a),s=PsyStudio.draw(p,a,l);
    const expected=lang==="en"?"Review &amp; results":"結果と検討";
    const other=lang==="en"?"結果と検討":"Review &amp; results";
    const xml=await (view==="table"?PsyWord.makeDocx(l.table):PsySlides.makePptx(s)).text();
    assert.equal(xml.slice(0,2),"PK");
    assert.ok(xml.includes(view==="table"?"word/document.xml":"ppt/slides/slide1.xml"));
    assert.ok(xml.includes(view==="table"?"<w:tbl>":"<a:t>"));
    assert.ok(xml.includes(expected)&&!xml.includes(other));
    assert.ok(xml.includes(l.table.rows[0][2]));
    const preview=PsyPreview.create().render(p,a);
    await assert.rejects(PsyExport.run(view==="table"?"docx":"pptx",p,a,preview.l,preview.scene));
  }
});
