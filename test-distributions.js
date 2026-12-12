"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
for(const file of ["stats","data","labels","plot","distributions","word","slides","studio"])require("./"+file);

function project(csv,kind="scatter"){
  const rows=PsyData.readRows(PsyData.parse(csv));
  const p=PsyData.make(rows,"test");
  p.kind=kind;
  return p;
}
function scene(p){
  const a=PsyStudio.analyze(p),l=PsyStudio.labels(p,a);
  return PsyStudio.draw(p,a,l);
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,String(a)+" != "+b);

test("scatter uses the same retained trials for X and Y, weighting each participant once",()=>{
  const p=project([
    "id,x,y,group,valid,phase",
    "a,1,1,A,1,pre","a,3,5,A,yes,pre","b,4,7,A,是,pre","c,6,11,A,true,pre",
    "a,400,bad,B,false,pre","a,,,B,invalid,post",
    "d,1,6,B,1,pre","e,3,4,B,1,pre","f,4,1,B,1,pre"
  ].join("\n"));
  Object.assign(p.config,{filter:"phase",level:"pre"});
  const result=PsyDist.scatter(p);
  assert.deepEqual([result.used,result.excluded,result.filtered,result.participants],[7,1,1,6]);
  assert.deepEqual(result.xLevels,[]);
  assert.deepEqual(result.groups,["A","B"]);
  assert.match(result.warnings.join(""),/Trial counts per participant vary/);
  assert.doesNotMatch(result.warnings.join(""),/no valid trials/);
  const [a,b]=result.cells;
  assert.deepEqual([a.n,a.trials,a.x,a.xMean,a.yMean],[3,4,"",4,7]);
  assert.deepEqual(a.points[0],{id:"a",x:2,value:3});
  near(a.r,1);near(a.slope,2);near(a.intercept,-1);
  near(b.r,-66/Math.sqrt(42*114));near(b.slope,-11/7);near(b.intercept,55/7);
  const labels=PsyStudio.labels(p,result);
  assert.deepEqual(labels.table.rows[0].slice(-3),["1.000","2.000","-1.000"]);
  assert.deepEqual(labels.numeric[2].slice(8,11),[b.r,b.slope,b.intercept]);
  p.rows[4].valid="yes";p.rows[4].y="0";
  assert.throws(()=>PsyDist.scatter(p),/participant appears in multiple series/);
});

test("scatter rejects malformed fields, invalid flags, role collisions and unsupported series counts",()=>{
  const p=project("id,x,y,valid\na,1,0,yes\nb,2,1,no");
  for(const [column,bad] of [["x",""],["x","0x1"],["y","1e-999"],["valid","unknown"]]){
    const draft=structuredClone(p);
    draft.rows[0][column]=bad;
    assert.throws(()=>PsyDist.scatter(draft),/Row 2/);
  }
  p.config.x="y";assert.throws(()=>PsyDist.scatter(p),/different column for each role/);
  p.config.x="missing";assert.throws(()=>PsyDist.scatter(p),/column is missing/);
  const many=project("id,x,y,group\n"+Array.from({length:7},(_,i)=>[i,i,0,i].join(",")).join("\n"));
  assert.throws(()=>PsyDist.scatter(many),/6 series/);
});

test("scatter omits undefined statistics and fits while preserving all points",()=>{
  for(const rows of ["a,1,1","a,1,1\nb,1,3","a,3,1\nb,4,1","a,.1,1\nb,.1,2\nb,.1,3\nb,.1,4"]){
    const p=project("id,x,y\n"+rows);
    const {cells:[s],warnings}=PsyDist.scatter(p);
    assert.deepEqual([s.r,s.slope,s.intercept],[null,null,null]);
    assert.match(warnings.join(""),/Pearson/);
    const chart=scene(p);
    assert.equal(chart.shapes.filter(z=>z.type==="circle").length,s.n+1);
    assert.doesNotMatch(PsyPlot.svg(chart),/NaN|Infinity|undefined/);
    assert.match(PsyPlot.svg(chart),/r = —/);
  }
  const p=project("id,x,y\na,3,7\nb,5,3");
  const {cells:[s],warnings}=PsyDist.scatter(p);
  near(s.r,-1);near(s.slope,-2);near(s.intercept,13);
  assert.match(warnings.join(""),/2 participants/);
  p.rows.push({id:"c",x:"3",y:"7"});
  assert.match(PsyDist.scatter(p).warnings.join(""),/identical coordinates/);
});

test("rainclouds retain exact Y coordinates, skip degenerate densities, and use SD when IQR is zero",()=>{
  for(const y of [[5],[1,4],[5,5,5],[1,1,1,1,9],[1,2,3,4,5,9]]){
    const p=project("id,x,y\n"+y.map((value,i)=>[i,"A",value].join(",")).join("\n"),"rain");
    p.limits=["0","10"];
    const chart=scene(p);
    const dots=chart.shapes.filter(z=>z.type==="circle");
    const bands=chart.shapes.filter(z=>z.type==="rect"&&!z.weight);
    assert.equal(dots.length,y.length);
    assert.equal(bands.length>0,y.length>=3&&new Set(y).size>1);
    const axis=chart.shapes.find(z=>z.type==="line"&&z.x1===z.x2&&z.y2-z.y1>100);
    y.forEach((v,i)=>near(dots[i].y,axis.y2-(axis.y2-axis.y1)*v/10));
    for(const band of bands){
      assert.ok(band.y>=dots.at(-1).y-1e-8);
      assert.ok(band.y+band.h<=dots[0].y+1e-8);
    }
    assert.deepEqual(chart,scene(p));
  }
});

test("rain and scatter respect numeric limits, grid, palette, labels, reversal and point size",()=>{
  for(const id of ["rain","scatter"]){
    const p=PsyStudio.example(id);
    p.limits=["0","1"];
    assert.throws(()=>scene(p),/clip/);
    p.limits=["","1"];
    assert.throws(()=>scene(p),/Enter both axis limits/);
    Object.assign(p,{limits:["",""],width:85,fontSize:12,palette:"leaf",grid:false});
    p.labels[p.config.x]=["Before & after","前後"];
    const chart=scene(p);
    assert.ok(chart.shapes.some(s=>s.type==="text"&&s.text==="Before & after"&&s.size===12));
    assert.ok(chart.shapes.some(s=>s.color===PsyPlot.palettes.leaf[0]));
    assert.ok(!chart.shapes.some(s=>s.color==="#e1e6e9"));
    assert.match(PsyPlot.svg(chart),/Before &amp; after/);
    p.config.reverse=true;
    assert.notDeepEqual(scene(p).shapes,chart.shapes);
  }
});

test("bilingual single / double column and slide layouts use finite editable primitives",async()=>{
  for(const id of ["scatter","rain","imagery","recognition","involuntary"]){
    const p=PsyStudio.example(id);
    if(id!=="scatter")p.kind="rain";
    for(const lang of ["en","ja"])for(const [style,width] of [["paper",85],["paper",174],["slide",174]]){
      Object.assign(p,{lang,style,width});
      const chart=scene(p),svg=PsyPlot.svg(chart);
      assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
      assert.match(chart.note,/Simulated|シミュレーション/);
      assert.match(chart.note,/Pearson|ピアソン|Gaussian|ガウス/);
      assert.equal(chart.lang,lang);
      for(const shape of chart.shapes){
        assert.ok(["text","rect","line","circle"].includes(shape.type));
        if(style==="slide"&&shape.type==="text"&&shape.align==="start")
          assert.ok(shape.x+shape.width<=chart.w,shape.text);
        for(const [k,v] of Object.entries(shape)){
          if(typeof v==="number")assert.ok(Number.isFinite(v));
          if(["x","x1","x2"].includes(k))assert.ok(v>=0&&v<=chart.w);
          if(["y","y1","y2"].includes(k))assert.ok(v>=0&&v<=chart.h);
          if(["w","h","r","weight"].includes(k))assert.ok(v>=0);
        }
      }
      if(style==="slide"){
        assert.equal(chart.w/chart.h,16/9);
        assert.equal((await PsySlides.makePptx(chart).text()).slice(0,2),"PK");
      }else near(chart.w,width*72/25.4);
    }
  }
});
