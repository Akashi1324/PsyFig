// Synthetic values only. Run with node --test test-aggregation.js.
"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
for(const module of ["stats","data","labels","plot","distributions","studio","preview","export"])require("./"+module);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+" vs "+b);
const raw=text=>PsyData.make(PsyData.readRows(PsyData.parse(text)),"Synthetic");
const example=values=>raw("id,condition,score\n"+values.map((v,i)=>[i,"pre",v].join(",")).join("\n"));

test("participant-level summaries retain original rows and weight people equally",()=>{
  const p=PsyData.example("reaction"),before=structuredClone(p.rows);
  assert.equal(PsyData.analyze(p).cells[0].points[0].value,600);
  p.config.aggregateY="median";
  assert.equal(PsyData.analyze(p).cells[0].points[0].value,583.5);
  assert.deepEqual(p.rows,before);
  const q=raw("id,condition,score\n"+[1,2,3,4,5,6,7,8,9,1000].map(x=>"a,pre,"+x).join("\n")+"\nb,pre,10");
  q.config.aggregateY="trimmed";
  const result=PsyData.analyze(q);
  assert.deepEqual(result.cells[0].points.map(point=>point.value),[5.5,10]);
  assert.equal(result.cells[0].mean,7.75);
  assert.equal(result.used,11);
  assert.ok(result.warnings.some(w=>w.includes("10")));
  const g=raw("id,condition,score\na,pre,1\na,pre,9\nb,pre,5");
  g.config.aggregateY="geometric";
  near(PsyData.analyze(g).cells[0].mean,4);
  g.rows[1].score="0";
  assert.throws(()=>PsyData.analyze(g),/positive|正数/);
  g.config.minY="1";
  near(PsyData.analyze(g).cells[0].mean,3);
});

test("inclusive outcome limits follow trial filters and validity, with disjoint counts",()=>{
  const p=raw("id,condition,score,correct,valid\na,pre,bad,0,?\na,pre,bad,1,no\na,pre,99,1,yes\na,pre,100,1,yes\nb,pre,500,1,yes\nb,pre,501,1,yes");
  Object.assign(p.config,{filter:"correct",level:"1",minY:"100",maxY:"500"});
  const a=PsyData.analyze(p);
  assert.deepEqual([a.used,a.excluded,a.filtered,a.outOfRange,a.belowMin,a.aboveMax],[2,3,1,2,1,1]);
  assert.equal(a.cells[0].mean,300);
  p.config.maxY="100";
  assert.equal(PsyData.analyze(p).used,1);
  p.config.maxY="99";
  assert.throws(()=>PsyData.analyze(p));
  p.config.maxY="1e999";
  assert.throws(()=>PsyData.analyze(p));
  p.config.maxY="";
  assert.equal(PsyData.analyze(p).used,3);
});

test("blank optional columns are ignored but partial ones still require explicit cleanup",()=>{
  const p=raw("id,condition,score,group,item_id,valid\na,pre,100,,,\nb,post,150,,,");
  assert.deepEqual([p.config.group,p.config.item,p.config.valid],["","",""]);
  assert.equal(PsyData.analyze(p).used,2);
  p.rows[0].group="A";
  const q=PsyData.make(p.rows,"sample");
  assert.equal(q.config.group,"group");
  assert.throws(()=>PsyData.analyze(q));
});

test("proportion t bounds remain untruncated, with per-person uncertainty warnings",()=>{
  const p=example([1,0,1]);
  p.config.binary=true;
  const a=PsyData.analyze(p),s=a.cells[0];
  near(s.mean,2/3);
  near(s.lo,2/3-4.302652729696142/3);
  near(s.hi,2/3+4.302652729696142/3);
  assert.match(a.warnings.join(""),/\[0, 1\]/);
  assert.ok(PsyLabels.build(p,a).table.rows[0].at(-1).startsWith("[-0."));
  const constant=example([0,0,0]);
  constant.config.binary=true;
  for(const ciMethod of ["t","bootstrap"]){
    constant.config.ciMethod=ciMethod;
    assert.match(PsyData.analyze(constant).warnings.join(""),/zero-width|宽度为零/);
  }
  assert.deepEqual(PsyStats.intervalWarnings([{lo:-.5,hi:.5}],-1,1),[]);
  assert.match(PsyStats.intervalWarnings([{lo:-1.2,hi:.8}],-1,1).join(""),/-100, 100/);
});

test("Wilson uses one independent binary outcome per participant, including singletons",()=>{
  const p=example([1,0,1]);
  Object.assign(p.config,{ciMethod:"wilson",binary:true});
  const s=PsyData.analyze(p).cells[0];
  near(s.lo,.2076596008020477);
  near(s.hi,.9385080552796037);
  const single=example([0]);
  Object.assign(single.config,{ciMethod:"wilson",binary:true});
  const lone=PsyData.analyze(single).cells[0];
  assert.equal(lone.lo,0);near(lone.hi,.7934506856227626);
  assert.equal(lone.sd,null);
  p.rows.push({...p.rows[0]});
  assert.throws(()=>PsyData.analyze(p),/Wilson/);
  p.rows.at(-1).condition="post";
  assert.throws(()=>PsyData.analyze(p),/Wilson/);
  p.rows.pop();
  p.kind="diff";
  assert.throws(()=>PsyData.analyze(p),/Wilson/);
  p.kind="dot";p.config.binary=false;
  assert.throws(()=>PsyData.analyze(p),/Wilson/);
});

test("participant bootstrap preserves pairs, uses a reproducible seed and bounded replicate counts",()=>{
  const p=raw("id,condition,score\na,pre,1\na,pre,3\na,post,3\nb,pre,20\nb,post,21\nc,pre,500\nc,post,501");
  p.kind="diff";
  Object.assign(p.config,{design:"within",ciMethod:"bootstrap"});
  const a=PsyData.analyze(p).cells[0];
  assert.deepEqual([a.mean,a.lo,a.hi],[1,1,1]);
  p.rows[2].score="7";
  const b=PsyData.analyze(p);
  assert.deepEqual([b.cells[0].lo,b.cells[0].hi],[1,5]);
  assert.deepEqual(PsyData.analyze(structuredClone(p)),b);
  assert.deepEqual([1000,1001,10000,10001].map(PsyStats.bootstrapReps),[2000,1000,1000,500]);
  assert.equal(PsyStats.describe([5],"bootstrap").lo,null);
});

test("captions describe the selected methods in both outputs and the Chinese preview",()=>{
  const p=PsyData.example("reaction");
  Object.assign(p.config,{minY:"10",maxY:"9999",aggregateY:"median",ciMethod:"bootstrap"});
  for(const kind of ["paired","diff","rain","box","swarm"])for(const view of ["figure","table"]){
    Object.assign(p,{kind,view});
    const a=PsyData.analyze(p);
    for(const lang of ["en","ja","zh"]){
      const l=lang==="zh"?PsyPreview.create().render(p,a).l:PsyLabels.build(p,a,lang);
      assert.match(l.note,/median|中央値|中位数/);
      assert.match(l.note,/10 ≤ Y ≤ 9999/);
      assert.doesNotMatch(l.note,/participant means|個人平均|个人均值/);
      if(view==="table"||!["rain","box"].includes(kind))assert.match(l.note,/bootstrap|ブートストラップ/);
      assert.equal(l.note,l.table.note);
    }
  }
});

const loadSummary=async p=>{
  const blob=PsyExport.numeric(p,PsyData.analyze(p));
  return PsyData.readRows(PsyData.parse(await blob.text()));
};

test("summary CSV preserves existing fields and reports disjoint filter and contrast counts",async()=>{
  const p=raw([
    "id,condition,score,valid,correct",
    "a,pre,100,yes,1","a,post,500,yes,1",
    "b,pre,210,yes,1","b,post,390,yes,1",
    "a,other,150,yes,1","b,other,250,yes,1",
    "a,pre,0,no,1","a,post,0,no,0",
    "b,pre,99,yes,1","b,post,501,yes,1"
  ].join("\n"));
  p.kind="diff";
  Object.assign(p.config,{filter:"correct",level:"1",design:"within",aggregateY:"median",
    minY:"100",maxY:"500",ciMethod:"bootstrap"});
  const [r]=await loadSummary(p);
  assert.equal(r.quantity,"paired_difference");
  assert.deepEqual([r.estimate,r.n,r.trials,r.scale],["290","2","4","input_units"]);
  assert.deepEqual([r.interval,r.ci_method,r.bootstrap_reps,r.bootstrap_seed],
    ["participant_percentile_bootstrap_95ci","bootstrap","2000","0x6d2b79f5"]);
  assert.deepEqual([r.within_participant,r.min_y_inclusive,r.max_y_inclusive],["median","100","500"]);
  assert.deepEqual([r.rows_total,r.rows_used,r.rows_filtered,r.rows_outside_pair,r.rows_invalid,r.rows_below_min,r.rows_above_max],
    ["10","4","1","2","1","1","1"]);
  assert.deepEqual([r.filter_column,r.retained_level,r.validity_column,r.participant_column],["correct","1","valid","id"]);
  p.config.aggregateY="trimmed";
  assert.equal((await loadSummary(p))[0].trim_fraction_per_tail,"0.1");
});

test("summary intervals reflect the chosen method without adding raw settings to model rows",async()=>{
  const p=example([0,1,1]);
  Object.assign(p.config,{binary:true,eventName:"Present",ciMethod:"wilson"});
  const [r]=await loadSummary(p);
  assert.deepEqual([r.ci_method,r.interval,r.scale,r.binary_event,r.bootstrap_reps],["wilson","wilson_95ci","proportion","Present",""]);
  near(Number(r.lower),.2076596008020477);
  p.config.ciMethod="t";
  const [t]=await loadSummary(p);
  assert.equal(t.interval,"participant_t_95ci");
  assert.ok(Number(t.lower)<0&&Number(t.upper)>1);
  const [m]=await loadSummary(PsyData.example("model"));
  assert.equal(m.interval,"supplied_95ci");
  assert.equal(Object.keys(m).length,19);
  const q=example([1]);
  q.config.ciMethod="bootstrap";
  const [single]=await loadSummary(q);
  assert.deepEqual([single.bootstrap_reps,single.bootstrap_seed,single.lower,single.upper],["","","",""]);
});

test("scatterplots ignore inactive outcome settings and use matching rows on both axes",()=>{
  const p=raw("id,x,y,valid,phase\na,1,100,1,keep\na,3,200,1,keep\nb,10,400,1,keep\nb,bad,bad,0,keep\nc,bad,bad,1,drop");
  p.kind="scatter";
  Object.assign(p.config,{filter:"phase",level:"keep"});
  const expected=PsyDist.scatter(p);
  assert.deepEqual(expected.cells[0].points,[{id:"a",x:2,value:150},{id:"b",x:10,value:400}]);
  for(const ciMethod of ["bootstrap","wilson"]){
    Object.assign(p.config,{aggregateY:"geometric",minY:"90",maxY:"160",ciMethod});
    const copy=structuredClone(p);
    assert.deepEqual(PsyDist.scatter(p),expected);
    assert.deepEqual(p,copy);
  }
});

test("planned contrasts keep participant values and skip unused component interval warnings",()=>{
  const p=raw("id,condition,group,score\n1,pre,A,1\n2,pre,A,0\n1,post,A,1\n2,post,A,1\n1,pre,B,1\n2,pre,B,0\n1,post,B,0\n2,post,B,0");
  Object.assign(p.config,{binary:true,design:"within"});
  const reference=PsyData.analyze(p);
  assert.ok(reference.warnings.length>0);
  p.kind="contrast";p.config.ciMethod="bootstrap";
  const base=PsyData.analyze(p);
  assert.deepEqual(base.cells,reference.cells);
  assert.deepEqual(base.warnings,[]);
  assert.equal(p.config.ciMethod,"bootstrap");
  p.config.ciMethod="wilson";
  assert.throws(()=>PsyData.analyze(p),/Wilson/);
});
