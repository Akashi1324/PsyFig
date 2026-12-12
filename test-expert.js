"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
for(const moduleName of ["stats","data","labels","plot","word","slides","expert"])require("./"+moduleName);

const imported=(mode,csv)=>PsyExpert.configure(PsyData.make(PsyData.readRows(PsyData.parse(csv)),"Results","",mode));
const countHeader="participant_id,condition,hit,miss,false_alarm,correct_rejection\n";
const near=(a,b,eps=1e-12)=>assert.ok(Math.abs(a-b)<eps,a+" != "+b);
const run=p=>{const a=PsyExpert.analyze(p),l=PsyExpert.build(p,a);return {a,l,cell:a.cells[0]};};

test("SDT reproduces Stanislaw & Todorov (1999), Table 6, yes responses 3–6",()=>{
  const p=imported("sdt",countHeader+"P1,A,92,8,44,56");
  p.config.correction="none";
  const {a,cell,l}=run(p);
  assert.equal(a.trials,200);
  assert.equal(cell.h,.92);assert.equal(cell.f,.44);
  // Reference values computed separately with statistics.NormalDist.inv_cdf.
  near(cell.d.mean,1.5560407758064096);near(cell.c.mean,-.6270511724064276);
  assert.equal(cell.d.lo,null);assert.equal(cell.c.hi,null);
  assert.deepEqual(l.table.rows[0].slice(-2),["1.556","-0.627"]);
  assert.equal(l.numeric[1][l.numeric[0].indexOf("d_prime")],cell.d.mean);
  assert.equal(l.numeric[1].at(-1),"imported");
});

test("Hautus log-linear adjustment always changes the four counts, leaving observed rates intact",()=>{
  const p=imported("sdt",countHeader+"P1,A,8,2,1,9\nP1,B,10,0,0,10\nP1,C,0,100000000,100000000,0");
  const {a}=run(p);
  const [u,v,w]=a.cells;
  near(u.hCalc,8.5/11);near(u.fCalc,1.5/11);
  near(u.d.mean,1.8446621568568151);near(u.c.mean,.17447248366510543);
  assert.equal(v.h,1);assert.equal(v.f,0);
  near(v.d.mean,3.3812432591697954);near(v.c.mean,0);
  near(w.d.mean,-11.461457739864747);near(w.c.mean,0);
  p.config.correction="none";
  assert.throws(()=>run(p),/0 or 1/);
});

test("Trial input supports arbitrary yes/no codes and matches pooled count input",()=>{
  const p=imported("sdt","id,condition,signal,response,valid\nP,A,old,yes,1\nP,A,old,no,true\nP,A,new,no,1\nP,A,new,no,1\nP,A,,,0");
  Object.assign(p.config,{signalYes:"old",signalNo:"new",answerYes:"yes",answerNo:"no"});
  const {a,cell}=run(p);
  assert.equal(a.excluded,1);assert.equal(a.used,4);assert.equal(a.trials,4);
  const other=run(imported("sdt",countHeader+"P,A,1,1,0,2")).cell;
  assert.deepEqual(cell,other);
  p.rows[0].response="unknown";assert.throws(()=>run(p),/unrecognized stimulus or response code/);
  p.config.answerYes="no";assert.throws(()=>run(p),/distinct codes/);
});

test("SDT means weight each person once and are distinct from pooling over trials",()=>{
  const p=imported("sdt",countHeader+"P1,A,6,2,0,5\nP1,A,2,0,1,4\nP2,A,80,20,20,80");
  const {cell,a}=run(p);
  assert.equal(a.used,3);assert.equal(a.trials,220);assert.equal(a.participants,2);
  near(cell.h,.8);near(cell.f,.15);
  near(cell.d.mean,(1.8446621568568151+1.6621169585931486)/2);
  near(cell.d.hi,cell.d.mean+12.7062047361747*(1.8446621568568151-1.6621169585931486)/2,1e-10);
  p.config.aggregate="pooled";
  const pooled=run(p).cell;
  near(pooled.f,21/110);assert.notEqual(cell.d.mean,pooled.d.mean);
  assert.equal(pooled.d.hi,null);
  const overall=run(imported("sdt","hit,miss,fa,cr\n88,22,21,89"));
  assert.equal(overall.a.participants,null);
  assert.equal(overall.cell.d.mean,pooled.d.mean);
  assert.match(overall.l.note,/pooled/);
});

test("SDT rejects missing classes, noninteger counts, aliases and invalid project metadata",()=>{
  for(const [counts,pattern] of [["1,0,0,0",/both signal and noise/],["0,0,3,2",/both signal and noise/],["1,-2,1,2",/nonnegative integers/],["1,2.5,3,2",/nonnegative integers/],["1,,3,2",/empty value/]]){
    assert.throws(()=>run(imported("sdt",countHeader+"P,A,"+counts)),pattern);
  }
  const p=PsyExpert.example("sdt");
  p.config.hit="miss";assert.throws(()=>run(p),/different column/);
  p.config.correction="invalid";assert.throws(()=>PsyExpert.validate(p),/settings/);
  const q=imported("sdt","hit,miss,fa,cr\n1,1,1,1");
  q.config.aggregate="participant";assert.throws(()=>run(q),/participant ID/);
  q.kind="fixed";assert.throws(()=>PsyExpert.validate(q),/settings/);
});

test("Mixed model output preserves external precision, log axis, interval type, level and scales",()=>{
  const p=imported("mixed","term,odds_ratio,conf.low,conf.high\nA,2,0.5,3\nB,0.5,0.25,1");
  p.config.interval="cri";p.config.coverage="90";
  const {a,l}=run(p);
  assert.match(l.note,/90% credible/);
  assert.match(l.note,/Log axis/);
  const scene=PsyExpert.draw(p,a,l);
  const reference=scene.shapes.find(s=>s.dash),points=scene.shapes.filter(s=>s.type==="circle");
  near(reference.x1,(points[0].x+points[1].x)/2);
  assert.equal(l.numeric[1][2],2);assert.equal(l.numeric[2][3],.25);
  p.rows[0]["conf.low"]="0";assert.throws(()=>run(p),/greater than 0/);
  p.rows[0]["conf.low"]="2.01";assert.throws(()=>run(p),/must contain/);
  p.rows[0]["conf.low"]="1";p.rows[1].term="A";assert.throws(()=>run(p),/duplicates/);
  p.config.interval="pi";assert.throws(()=>PsyExpert.validate(p),/settings/);
});

test("Mixed model prediction and conditional deviations respect declared targets and units",()=>{
  const p=imported("mixed","condition,group,prob,lower.CL,upper.CL\npre,A,0.0012,0.0011,0.0013\npost,A,0.9,0.8,1");
  assert.equal(p.kind,"mixedPrediction");
  Object.assign(p.config,{target:"conditional",interval:"pi"});
  const {l}=run(p);
  assert.match(l.note,/Conditional/);assert.match(l.note,/95% prediction/);
  assert.equal(l.table.rows[0].at(-1),"[0.0011, 0.0013]");
  p.rows[0]["lower.CL"]="-0.01";assert.throws(()=>run(p),/Probabilities/);
  const q=imported("mixed","grp,term,condval\nA,intercept,1.2\nB,intercept,-0.8");
  assert.equal(q.kind,"random");assert.equal(q.config.interval,"none");
  assert.equal(run(q).cell.x,"B");
  q.config.reverse=true;assert.equal(run(q).cell.x,"A");
  q.rows[1].condval="0x3";assert.throws(()=>run(q),/decimal number/);
  q.config.scale="odds";assert.throws(()=>PsyExpert.validate(q),/settings/);
});

test("Imported labels are escaped, editable and retained on JSON round-trip",()=>{
  const p=imported("mixed",'term,estimate,lower,upper,"<img>"\n"<b>&</b>",1,0,2,foo');
  assert.doesNotMatch(PsyExpert.controls(p),/<img>/);
  p.lang="ja";
  const {l}=run(p);
  assert.ok(l.missing.includes("<b>&</b>"));
  p.labels["<b>&</b>"]=["Effect","効果"];
  p.title=["Effects","効果比較"];p.note=["Custom","補足"];
  const copy=PsyExpert.validate(JSON.parse(JSON.stringify(p)));
  const translated=run(copy).l;
  assert.deepEqual(translated.missing,[]);assert.equal(translated.title,"効果比較");
  assert.match(translated.note,/補足/);assert.equal(translated.table.rows[0][0],"効果");
  copy.config.x="notAColumn";assert.throws(()=>PsyExpert.validate(copy),/column names/);
});

test("Six plots and their tables render in two languages, narrow and wide print, and editable slides",async()=>{
  for(const [mode,kinds] of [["sdt",["indices","rates","operating"]],["mixed",["fixed","mixedPrediction","random"]]]){
    for(const kind of kinds)for(const lang of ["en","ja"])for(const style of ["paper","slide"])for(const width of style==="slide"?[174]:[85,174]){
      const p=PsyExpert.example(mode,kind);
      Object.assign(p,{kind,lang,style,width});
      const {a,l}=run(p);
      assert.deepEqual(l.missing,[]);
      assert.match(l.note,/Simulated|シミュレーション/);
      assert.equal(l.numeric[1].at(-1),"simulated");
      assert.ok(l.numeric.every(row=>row.length===l.numeric[0].length));
      assert.ok(l.table.headers.length<=7);
      assert.ok(l.table.rows.every(row=>row.length===l.table.headers.length));
      assert.equal(l.numericStart,l.table.numericStart);
      for(const view of ["figure","table"]){
        p.view=view;
        const labels=PsyExpert.build(p,a);
        const scene=view==="figure"?PsyExpert.draw(p,a,labels):PsyPlot.draw(p,a,labels);
        assert.doesNotMatch(PsyPlot.svg(scene),/undefined|Infinity|NaN/);
        assert.ok(scene.shapes.every(sh=>["text","circle","rect","line"].includes(sh.type)));
        for(const sh of scene.shapes){
          for(const key of ["x","x1","x2"])if(key in sh)assert.ok(sh[key]>=0&&sh[key]<=scene.w);
          for(const key of ["y","y1","y2"])if(key in sh)assert.ok(sh[key]>=0&&sh[key]<=scene.h);
        }
        if(style==="slide"){
          assert.equal(scene.w/scene.h,16/9);
          assert.equal((await PsySlides.makePptx(scene).text()).slice(0,2),"PK");
        }
        if(view==="table")assert.equal((await PsyWord.makeDocx(labels.table).text()).slice(0,2),"PK");
      }
    }
  }
});

test("Switching charts replaces demo fixtures only and preserves imported data",()=>{
  const switchKind=(p,kind)=>{
    let changes=0;
    const button={dataset:{expertKind:kind}};
    const container={querySelectorAll:key=>key==="[data-expert-kind]"?[button]:[],querySelector:()=>({})};
    PsyExpert.bind(container,p,()=>changes++);
    button.onclick();
    assert.equal(changes,1);assert.equal(p.kind,kind);assert.equal(p.view,"figure");
    return run(p);
  };
  const p=PsyExpert.example("mixed");
  assert.equal(switchKind(p,"mixedPrediction").a.groups.length,2);
  assert.equal(p.config.scale,"probability");
  assert.equal(switchKind(p,"random").a.cells.length,6);
  const q=imported("mixed","term,estimate,lower,upper\nA,0.8,0.6,0.9");
  const rows=q.rows;
  switchKind(q,"mixedPrediction");switchKind(q,"random");
  assert.equal(q.rows,rows);
  assert.equal(q.config.scale,"deviation");
});

test("Expert controls stay in English when figure output switches to Japanese",()=>{
  for(const [mode,kind,name,button] of [
    ["mixed","mixedPrediction","Mixed-effects model","Predictions"],
    ["sdt","operating","Signal detection","ROC points"]
  ]){
    const p=PsyExpert.example(mode,kind);
    assert.equal(p.name,name);
    const html=PsyExpert.controls(p);
    assert.ok(html.includes(button+"</button>"));
    assert.match(html,/Reverse order/);
    const {l}=run(p);
    p.lang="ja";
    assert.equal(PsyExpert.controls(p),html);
    assert.notEqual(run(p).l.title,l.title);
  }
});

test("Trial-level recognition data preserve crossed conditions and raw rates",()=>{
  const raw=PsyData.example("recognition");
  const p=PsyExpert.configure(PsyData.make(raw.rows,"Recognition","","sdt"));
  const {x,group,signal,signalYes,signalNo}=p.config;
  assert.deepEqual([x,group,signal,signalYes,signalNo],["condition","group","signal","1","0"]);
  const {a}=run(p);
  assert.equal(a.participants,40);assert.equal(a.trials,640);
  assert.deepEqual(a.groups,["control","experimental"]);
  assert.deepEqual(a.xLevels,["pre","post"]);
  assert.equal(a.cells.length,4);
  a.cells.forEach((s,i)=>{
    near(s.h,[.7,.75,.7,.9][i]);
    near(s.f,[.25,.2,.3,.1][i]);
  });
  assert.ok(a.cells.every(s=>Number.isFinite(s.d.mean)&&Number.isFinite(s.c.mean)));
});
