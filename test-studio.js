"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const vm=require("node:vm");
const fs=require("node:fs");
for(const file of ["stats","data","labels","plot","distributions","design","expert","studio","word","slides"])
  require("./"+file);
const studio=PsyStudio;
const portable=value=>JSON.parse(JSON.stringify(value));
function board(...ids){
  const b=studio.board();
  b.items=ids.map(id=>studio.snapshot(studio.example(id)));
  return b;
}

test("2–4 panels combine methods, data and model results in both languages and layouts",async()=>{
  const sets=[["flow","rain"],["scatter","mixed","timeline"],["prediction","rain","mixed","sdt"]];
  for(const ids of sets)for(const columns of [1,2]){
    const b=board(...ids);
    Object.assign(b,{columns,number:12,title:["Study & results","方法と結果"],note:["Shared note","共通注記"]});
    b.items.forEach((p,i)=>{p.title=["Pane "+(i+1),"パネル "+(i+1)];});
    const saved=structuredClone(b);
    for(const lang of ["en","ja"])for(const [style,width] of [["paper",85],["paper",174],["slide",174]]){
      const host=Object.assign(studio.example("reaction"),{lang,style,width});
      const {a,l,scene}=studio.panels(host,b),j=Number(lang==="ja");
      assert.equal(a.used,ids.length);
      assert.equal(l.number,j?"図12":"Figure 12");
      assert.equal(l.title,b.title[j]);
      assert.equal(l.tag,"DEMO");
      assert.deepEqual(l.missing,[]);
      assert.ok(l.note.endsWith(b.note[j]));
      assert.equal(scene.title,l.title);
      assert.equal(scene.note,l.note);
      assert.equal(scene.lang,lang);
      const svg=PsyPlot.svg(scene);
      assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
      if(!j)assert.match(svg,/Study &amp; results/);
      const titles=b.items.map((item,i)=>{
        const letter="ABCD"[i];
        assert.ok(l.note.includes("("+letter+")"));
        const label=scene.shapes.find(s=>s.type==="text"&&s.text.trim().replace(/\s+/g," ")===letter+" "+item.title[j]);
        assert.ok(label);
        return label;
      });
      for(let i=1;i<titles.length;i++){
        if(i%columns){
          assert.ok(titles[i].x>titles[i-1].x);
          assert.equal(titles[i].y,titles[i-1].y);
        }else{
          assert.equal(titles[i].x,titles[0].x);
          assert.ok(titles[i].y>titles[i-1].y);
        }
      }
      for(const s of scene.shapes){
        for(const key of ["x","y","x1","y1","x2","y2"]){
          if(key in s)assert.ok(s[key]>=0&&s[key]<=(key[0]==="x"?scene.w:scene.h));
        }
        for(const key of ["size","weight","r","w","h","width"])
          if(key in s)assert.ok(Number.isFinite(s[key])&&s[key]>=0);
      }
      if(style==="slide"){
        assert.deepEqual([scene.w,scene.h],[960,540]);
        assert.equal((await PsySlides.makePptx(scene).text()).slice(0,2),"PK");
      }else{
        assert.equal(scene.w,width*72/25.4);
        if(width===85&&columns===2)assert.match(a.warnings.join(""),/Smallest text/);
      }
    }
    assert.deepEqual(b,saved);
  }
});

test("snapshots copy independent data, captions, diagram branches and settings without a nested board",()=>{
  const p=studio.example("scatter");
  p.board=board("flow","rain");
  p.view="table";
  p.labels.pre=["Initial score","初回得点"];
  const a=studio.snapshot(p),b=studio.snapshot(p);
  assert.equal(p.view,"table");
  assert.equal(a.view,"figure");
  assert.ok(!Object.hasOwn(a,"board"));
  const original=studio.analyze(a).cells[0].r;
  p.rows[0].pre="999";p.config.x="unknown";p.labels.pre[1]="変更";
  a.note[0]="First only";a.sourceWarnings.push("A");
  assert.equal(studio.analyze(a).cells[0].r,original);
  assert.equal(a.labels.pre[1],"初回得点");
  assert.equal(b.note[0],"");
  assert.deepEqual(b.sourceWarnings,[]);
  const flow=p.board.items[0],copy=studio.snapshot(flow);
  copy.diagram.steps[1].alt.title[0]="New";
  assert.notEqual(flow.diagram.steps[1].alt.title[0],"New");
});

test("portable boards restore old panels with both in-place and replacement migrations",()=>{
  const b=board("scatter","flow","sdt","mixed");
  const expected=studio.panels(studio.example("rain"),b);
  const loaded=portable(b);
  for(const item of loaded.items){delete item.pair;delete item.limits;}
  const restored=studio.validateBoard(loaded,item=>{
    const defaults={pair:[],limits:["",""]};
    if(item.mode==="raw")return {...item,...defaults};
    Object.assign(item,defaults);
    if(item.mode==="design")PsyDesign.validate(item);
    else PsyExpert.validate(item);
  });
  assert.deepEqual(restored,b);
  assert.deepEqual(studio.panels(studio.example("rain"),restored),expected);
  const second=studio.validateBoard(portable(restored),item=>item);
  assert.deepEqual(second,restored);
});

test("board validation rejects recursion, nonfigure items, extra panels and malformed metadata",()=>{
  const b=board("flow","rain");
  const reject=patch=>assert.throws(()=>studio.validateBoard({...b,...patch},item=>item));
  for(const patch of [{columns:3},{number:0},{number:1.5},{number:1000},{title:["single"]},
    {note:["","x".repeat(513)]},{items:Array(5).fill(b.items[0])},
    {items:[{...b.items[0],board:studio.board()}]},{items:[{...b.items[1],view:"table"}]}])reject(patch);
  assert.throws(()=>studio.validateBoard(portable(b),item=>({...item,board:studio.board()})),/standalone figures/);
  assert.throws(()=>studio.validateBoard(portable(b),item=>{item.view="table";}),/standalone figures/);
  assert.throws(()=>studio.panels(b.items[0],studio.board()),/Add to panels/);
  b.items[1].config.x="";
  assert.throws(()=>studio.panels(b.items[0],b),/Panel B/);
});

test("board captions omit empty notes and retain panel-specific warnings, provenance and missing translations",()=>{
  const b=board("flow","scatter"),host=studio.example("rain");
  host.lang="ja";
  b.title[0]="English only";b.note[0]="English only";
  b.items[0].example="";
  b.items[0].note=["",""];
  b.items[0].sourceWarnings.push("source warning");
  b.items[1].labels.pre=["Pretest",""];
  const {a,l}=studio.panels(host,b);
  assert.match(a.warnings.join(""),/A .*source warning/);
  assert.match(a.warnings.join(""),/simulated and custom/);
  assert.ok(l.missing.includes("Shared title")&&l.missing.includes("Shared note"));
  assert.match(l.missing.join(""),/B .*pre/);
  assert.doesNotMatch(l.note,/\(A\)/);
  assert.match(l.note,/\(B\)/);
  b.items[1]=studio.snapshot(b.items[0]);
  assert.equal(studio.panels(host,b).l.note,"");
});

// Use a new module instance and a memory-only storage stub for each test.
const journalSource=fs.readFileSync(require.resolve("./journals.js"),"utf8");
function journals(storage=new Map()){
  const scope={localStorage:{
    getItem:key=>storage.get(key)??null,
    setItem:(key,value)=>storage.set(key,value)
  }};
  vm.runInNewContext(journalSource,scope);
  return scope.PsyJournals;
}

test("portable journal templates persist only style and profile identifiers, never study content",()=>{
  const storage=new Map(),j=journals(storage),p=studio.example("scatter");
  j.apply(p,j.get("plos"));
  Object.assign(p,{precision:4,fontSize:11,palette:"leaf",board:board("sdt","flow")});
  p.title[0]="private project caption";
  const profile=j.create(p,"  My style  ");
  const parsed=j.parse({...portable(profile),rows:p.rows,config:p.config,title:p.title,board:p.board,url:"private"});
  assert.deepEqual(portable(parsed),portable(profile));
  assert.deepEqual(Object.keys(profile).sort(),["type","name","id","base","format","width","fontSize","dpi","palette","grid","precision"].sort());
  assert.equal(profile.base,"plos");
  assert.equal(profile.name,"My style");
  assert.equal(j.put(parsed),true);
  assert.doesNotMatch([...storage.values()].join(""),/participant_id|private|diagram|rows|sourceWarnings/);
  const reopened=journals(storage),template=reopened.get(profile.id);
  assert.deepEqual(portable(template),portable(profile));
  const destination=studio.example("timeline"),before=structuredClone(destination);
  destination.style="slide";
  reopened.apply(destination,template);
  assert.deepEqual(destination,{...before,...portable(j.settings(p)),journal:profile.id,journalBase:"plos",style:"paper"});
  assert.equal(reopened.rule(destination).id,"plos");
});

test("custom templates, built-ins, returned objects and applied projects do not share mutable settings",()=>{
  const storage=new Map(),j=journals(storage),p=studio.example("rain");
  const builtIn=j.get("apa"),originalWidth=builtIn.width;
  builtIn.width=81;
  assert.equal(j.get("apa").width,originalWidth);
  j.rule({journalBase:"apa"}).width=99;
  assert.equal(j.get("apa").width,originalWidth);
  const one=j.create(p,"APA"),two=j.create(p,"Other");
  j.put(one);j.put(two);
  one.width=125;
  const copy=j.get(one.id);
  copy.palette="leaf";
  assert.equal(j.get(one.id).palette,"ocean");
  assert.equal(j.get(one.id).width,174);
  j.put(one);
  assert.equal(j.options().filter(([id])=>id===one.id).length,1);
  assert.equal(j.get(one.id).width,125);
  assert.equal(j.get(two.id).width,174);
  assert.equal(j.get("apa").width,originalWidth);
  j.apply(p,j.get(one.id));p.width=100;
  assert.equal(j.get(one.id).width,125);
  j.remove(one.id);
  const saved=journals(storage);
  assert.equal(saved.get(one.id),undefined);
  assert.equal(saved.get(two.id).width,174);
  assert.equal(saved.get("apa").width,originalWidth);
});

test("malformed layouts are rejected atomically and offline templates survive unavailable storage in memory",()=>{
  const j=journals({get(){throw Error("blocked");},set(){throw Error("blocked");}});
  const p=studio.example("rain"),before=structuredClone(p);
  const t=j.create(p,"Local");
  assert.equal(j.put(t),false);
  assert.equal(j.get(t.id).name,"Local");
  for(const bad of [{width:74},{width:241},{width:85.5},{precision:6},{precision:-1},{palette:"other"},
    {grid:"false"},{fontSize:7.5},{fontSize:Infinity},{format:"csv"},{dpi:72}]){
    assert.throws(()=>j.apply(p,{...t,...bad}));
    assert.throws(()=>j.parse({...t,...bad}));
    assert.deepEqual(p,before);
  }
  for(const bad of [{name:" "},{name:"x".repeat(81)},{type:"PsyFig.layout.0"}])
    assert.throws(()=>j.put({...t,...bad}));
  assert.equal(j.parse({...t,base:"unknown"}).base,"");
});

test("journal changes affect grid, palette and final-size audit without overwriting snapshot preferences",()=>{
  const j=journals(),p=studio.example("rain"),b=board("rain","scatter");
  b.items.forEach(item=>{item.grid=true;item.palette="leaf";});
  const saved=structuredClone(b);
  j.apply(p,j.get("mc"));
  const chart=studio.panels(p,b).scene;
  assert.ok(chart.shapes.some(s=>s.color===PsyPlot.palettes.mono[0]));
  assert.ok(!chart.shapes.some(s=>s.color==="#e1e6e9"));
  j.apply(p,j.get("apa"));
  assert.ok(studio.panels(p,b).scene.shapes.some(s=>s.color==="#e1e6e9"));
  p.width=85;
  assert.match(j.audit(p,studio.panels(p,b).scene).join(""),/font size/);
  assert.deepEqual(b,saved);
});

test("style audit respects template ancestry, dimensions, font boundaries and intended view",()=>{
  const j=journals(),p=studio.example("scatter");
  j.apply(p,j.get("plos"));
  j.apply(p,j.create(p,"Derived"));
  const scene={w:460,h:280,shapes:[{type:"text",size:8},{type:"text",size:12}]};
  assert.equal(j.audit(p,scene).length,0);
  p.format="svg";p.lang="ja";scene.h=700;scene.shapes[0].size=13;
  const warnings=j.audit(p,scene).join("");
  for(const match of [/dimensions/,/font size/,/TIFF/,/Japanese/])assert.match(warnings,match);
  for(const override of [{style:"slide"},{view:"table"},{journalBase:""}])
    assert.equal(j.audit({...p,...override},scene).length,0);
  assert.equal(j.audit(p,null).length,0);
  j.apply(p,j.get("brm"));
  assert.equal(j.audit(p,scene).length,0);
  scene.shapes[0].size=15;
  assert.match(j.audit(p,scene).join(""),/font size/);
});
