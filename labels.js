(function(){
  "use strict";
  const terms = {
    delay:["Retention interval","保持間隔"],modality:["Modality","感覚モダリティ"],
    immediate:["Immediate","直後"],one_day:["1 day","1日後"],one_week:["1 week","1週間後"],
    visual:["Visual","視覚"],auditory:["Auditory","聴覚"],vividness:["Vividness rating (1–7)","鮮明度評定（1–7）"],
    cue:["Cue type","手がかりの種類"],neutral:["Neutral","中性"],emotional:["Emotional","情動性"],
    occurrence:["Involuntary recall rate","無意図的想起率"],
    condition:["Condition","条件"], group:["Group","群"], signal:["Signal","信号"],
    low:["Low","低"],high:["High","高"],
    response:["Response","反応"],false_rate:["False recognition rate","虚再認率"],hit_rate:["Hit rate","ヒット率"],
    confidence:["Confidence rating","確信度評定"],rt_ms:["Response time (ms)","反応時間（ms）"],
    congruent:["Congruent","一致"],incongruent:["Incongruent","不一致"],accuracy:["Accuracy","正答率"],
    score:["Score","得点"],estimate:["Estimate","推定値"],term:["Term","項"],interaction:["Interaction","交互作用"],
    contrast:["Contrast","対比"],time:["Time","時間"],control:["Control","統制"],experimental:["Experimental","実験"],
    value:["Value","値"],baseline:["Baseline","ベースライン"],pre:["Pretest","事前テスト"],post:["Posttest","事後テスト"]
  };
  const general = new Set(["condition","group","low","high","response","rt_ms","congruent",
    "incongruent","accuracy","score","estimate","term","interaction","contrast","time","control",
    "experimental","value","baseline","pre","post","visual","auditory","modality"]);
  const fixed = s=>/^[-+.0-9/ %]+$/.test(s);
  function keyFor(p){
    const c=p.config;
    if(p.example==="recognition" && c.y==="response" && c.binary && c.filter==="signal"){
      if(c.level==="0")return "false_rate";
      if(c.level==="1")return "hit_rate";
    }
    return c.y;
  }
  function entries(p,a) {
    const c=p.config;
    const keys=[c.x,keyFor(p),c.group,...(a.xLevels||[]),...a.groups,c.filter,c.filter&&c.level].filter(Boolean);
    return [...new Set(keys)].map(k=>{
      const known=((p.example&&p.example!=="simulation")||general.has(k))&&Object.hasOwn(terms,k);
      const signal=p.example==="recognition" && c.filter==="signal" && k===c.level;
      const value=Object.hasOwn(p.labels,k)?p.labels[k]:known?terms[k]:
        signal && k==="0"?["Absent","なし"]:signal && k==="1"?["Present","あり"]:[/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(k)?"":k,fixed(k)?k:""];
      return [k,...value];
    });
  }
  function methodNote(c,language="en",diff=false,distribution=false) {
    const t=(en,ja,zh)=>language==="zh"?zh:language==="ja"?ja:en;
    const method=c.aggregateY||"mean", ci=c.ciMethod||"t";
    const parts=[];
    const min=c.minY??"", max=c.maxY??"";
    if(min!==""||max!==""){
      const bounds=min===""?"Y ≤ "+max:max===""?"Y ≥ "+min:min+" ≤ Y ≤ "+max;
      parts.push(t("Raw values limited to "+bounds+".","元の測定値を "+bounds+" に限定。","原始测量值限定为 "+bounds+"。"));
    }
    if(method==="median")parts.push(t("Each participant contributes a median.","参加者ごとに中央値を算出。","每位参与者按中位数汇总。"));
    if(method==="trimmed")parts.push(t("Each participant’s mean excludes 10% from each tail, rounded down.","各参加者の両端から各10%（端数切り捨て）を除き平均。","每位参与者两端各截去 10%（向下取整）后求均值。"));
    if(method==="geometric")parts.push(t("Each participant contributes a geometric mean.","参加者ごとに幾何平均を算出。","每位参与者按几何均值汇总。"));
    if(!distribution) {
      const estimate=diff?t("Mean of participant contrasts","各参加者の対比の平均","参与者内对比的均值"):
        c.binary?t("Mean participant proportions (0–1)","参加者別の比率の平均（0–1）","参与者等权平均比例（0–1）"):
        method==="mean"?t("Equally weighted participant means","参加者を等しく重み付けした平均","参与者等权均值"):
        t("Arithmetic mean across participants","参加者間の平均","各参与者汇总值的算术平均");
      if(ci==="wilson")parts.push(t("Proportions (0–1) and 95% Wilson intervals for independent observations.","独立観測の比率（0–1）と95% Wilson 信頼区間。","独立观测的比例（0–1）及其 95% Wilson 置信区间。"));
      else parts.push(estimate+(ci==="bootstrap"?
        t(" and 95% percentile bootstrap intervals resampling participants.","と参加者単位の再標本化による95%ブートストラップ信頼区間（パーセンタイル法）。","及其 95% bootstrap 置信区间（按参与者重抽样，百分位法）。"):
        t(" and 95% t intervals across participants.","と参加者間の95%信頼区間（t 分布）。","及其 95% 置信区间（基于参与者间变异的 t 分布法）。")));
    }
    return parts.join(language==="en"?" ":"");
  }
  function build(p,a,language=p.lang) {
    const zh=language==="zh", ja=language==="ja", j=Number(ja);
    const t=(en,jp,cn)=>zh?cn:ja?jp:en;
    const rows=entries(p,a);
    const dict=new Map(rows.map(row=>[row[0],zh?p.zhText(row[1]||(!row[2]?row[0]:""),row[2]):row[j+1]||row[0]]));
    const label=key=>dict.get(key)??key;
    const c=p.config, model=p.mode==="model", diff=p.kind==="diff";
    const scatter=p.kind==="scatter",rain=p.kind==="rain";
    const table=p.view==="table", forest=p.kind==="forest" || diff;
    const x=label(c.x), y=label(keyFor(p)), series=label(c.group);
    const unit=diff&&c.binary?100:1;
    const contrast=diff?label(a.xLevels[1])+" − "+label(a.xLevels[0]):"";
    const type=table?t("Table ","表","表 "):t("Figure ","図","图 ");
    const outcome=diff?y+t(c.binary?" difference (pp)":" difference",c.binary?"の差（ポイント）":"の差",c.binary?"差值（百分点）":"差值"):y;
    const interval=!model&&c.ciMethod==="bootstrap"?t("95% bootstrap CI","95%ブートストラップ信頼区間","95% bootstrap 置信区间"):
      !model&&c.ciMethod==="wilson"?t("95% Wilson CI","95% Wilson 信頼区間","95% Wilson 置信区间"):
      !model&&c.binary?t("95% t CI","95%信頼区間（t）","95% t 置信区间"):
      model&&c.interval==="cri"?t("95% CrI","95%信用区間","95% 可信区间"):t("95% CI","95%信頼区間","95% 置信区间");
    let defaultTitle;
    if(diff) defaultTitle=t("Paired difference in "+y+" ("+contrast+")",y+"の対応のある差（"+contrast+"）",y+"的配对差值（"+contrast+"）");
    else if(model)defaultTitle=t(y+" by "+x,y+"（"+x+"別）","按"+x+"划分的"+y);
    else defaultTitle=t(y+" by "+x.toLowerCase()+(series?" and "+series.toLowerCase():""),
      x+(series?"と"+series:"")+"別の"+y,"不同"+x+(series?"和"+series:"")+"下的"+y);
    if(p.example==="imagery" && c.y==="vividness" && c.x==="delay" && c.group==="modality" && !diff && !Object.keys(p.labels).length)
      defaultTitle=t("Imagery Vividness by Retention Interval and Modality","保持間隔と感覚モダリティ別のイメージ鮮明度","不同"+x+"和"+series+"下的"+(y==="鲜明度评分（1–7）"?"意象鲜明度":y));
    if(!zh && !ja && !diff && !model && p.example==="recognition" && c.x==="condition"&&c.group==="group"&&!Object.keys(p.labels).length){
      if(keyFor(p)==="false_rate") defaultTitle="False Recognition Rate by Condition and Group";
      if(keyFor(p)==="hit_rate") defaultTitle="Hit Rate by Condition and Group";
    }
    if(scatter)defaultTitle=t(x+" and "+y,x+"と"+y+"の関連",x+"与"+y+"的关系");
    const title=(zh?p.zhText(...p.title):p.title[j].trim())||defaultTitle;
    const tag=p.example?t("Simulated data","シミュレーションデータ","模拟数据"):"";
    const notes=[];
    if(tag)notes.push(tag+t(".","。","。"));
    if(model)notes.push(c.interval==="cri"?t("Supplied model estimates and 95% credible intervals.","外部モデルによる推定値と95%信用区間。","导入的模型估计值及其 95% 可信区间。"):t("Supplied model estimates and 95% confidence intervals.","外部モデルによる推定値と95%信頼区間。","导入的模型估计值及其 95% 置信区间。"));
    else {
      if(diff) notes.push(t("Paired differences ("+contrast+")"+(unit===100?" in percentage points":"")+".","対応のある差（"+contrast+"）"+(unit===100?"。単位はパーセントポイント":"")+"。","配对差值（"+contrast+"）"+(unit===100?"，单位为百分点":"")+"。"));
      if(c.filter)notes.push(label(c.filter)+t(": ","：","：")+label(c.level)+t(".","。","。"));
      const distribution=!table&&(rain||p.kind==="box");
      const methods=methodNote(c,language,diff,distribution);
      if(!scatter&&methods)notes.push(methods);
      const points=c.binary?t("participant proportions","参加者別の比率","个人比例"):
        (c.aggregateY||"mean")==="mean"?t("participant means","参加者別の平均値","个人均值"):
        t("participant summaries","参加者別の代表値","个人汇总值");
      if(scatter)notes.push(t("Pearson correlations and least-squares fits use one mean pair per participant within each series. Undefined statistics are omitted.","系列ごとに参加者別の平均値の組を用いたピアソンの相関係数と最小二乗回帰。算出不能な統計量は省略。","每个系列内，每位参与者贡献一对均值，用于计算皮尔逊相关系数和最小二乘拟合线。省略无法计算的统计量。"));
      else if(!table && rain)notes.push(t("Dots show "+points+". Boxes show quartiles and medians, with whiskers to the last values within 1.5 IQR. Gaussian densities are scaled to equal peak width within the observed range.","点は"+points+"、箱は四分位範囲と中央値、ひげは四分位範囲の1.5倍以内の端の値。ガウス核密度は観測範囲に限定し最大幅を統一。","点表示"+points+"，箱体表示四分位数和中位数，须延伸至距箱体不超过 1.5 倍四分位距的最远观测值。高斯核密度只显示观测范围，最大宽度统一。"));
      else if(!table && p.kind==="box") notes.push(t("Boxes show quartiles and medians. Whiskers extend to the most extreme values within 1.5 IQR. Dots show "+points+".","箱は四分位範囲と中央値、ひげは四分位範囲の1.5倍以内の最も外側の値、点は"+points+"。","箱体表示四分位数和中位数，须延伸至距箱体不超过 1.5 倍四分位距的最远观测值。点表示"+points+"。"));
      else {
        if(!table && p.kind==="paired")notes.push(t("Thin lines connect the same participant.","細線は同一参加者を結ぶ。","细线连接同一参与者的观测值。"));
        if(!table && p.kind==="swarm") notes.push(t("Small dots show "+points+".","小さな点は"+points+"を示す。","小点表示"+points+"。"));
        if(c.binary){
          const min=diff?-1:0;
          if(a.cells.some(s=>s.lo!==null && (s.lo<min||s.hi>1)))
            notes.push(t("Intervals outside the possible range are shown in full.","範囲外の区間端点も表示。","越界的区间端点保留原值。"));
          if(a.cells.some(s=>s.lo!==null && s.lo===s.hi))
            notes.push(t("Zero width does not imply certainty.","幅ゼロでも確実性は示さない。","零宽区间不代表结果确定。"));
        }
        if(c.ciMethod!=="wilson"&&a.cells.some(s=>s.n<2))notes.push(t("No interval for n = 1.","n = 1 の場合、区間は表示しない。","n = 1 时不显示区间。"));
      }
    }
    const extra=zh?p.zhText(...p.note):p.note[j].trim();
    if(extra)notes.push(extra);
    const note=t("Note. ","注．","注：")+notes.join(t(" ","",""));
    const missing=zh?[]:rows.filter(r=>!r[j+1]).map(r=>r[0]);
    if(!zh&&!p.title[j].trim()&&p.title[1-j].trim())missing.push("Custom title");
    if(!zh&&!p.note[j].trim()&&p.note[1-j].trim())missing.push("Additional note");
    const format=(n,digits=p.precision)=>{
      if(n===null)return "—";
      const scaled=n*unit, rounded=scaled.toFixed(digits);
      return scaled!==0 && Number(rounded)===0?scaled.toExponential(2):rounded;
    };
    function formatInterval(s){
      if(s.lo===null)return "—";
      let digits=p.precision;
      while(s.lo<s.hi && format(s.lo,digits)===format(s.hi,digits) && digits<10)digits++;
      if(s.lo<s.hi && format(s.lo,digits)===format(s.hi,digits))
        return "["+s.lo*unit+", "+s.hi*unit+"]";
      return "["+format(s.lo,digits)+", "+format(s.hi,digits)+"]";
    }
    const headers=[diff?t("Contrast","対比","对比"):x,...(series?[series]:[]),...(model?[t("Estimate","推定値","估计值")]:["n","M","SD","SE"]),interval];
    const values=a.cells.map(s=>[diff?contrast:label(s.x),...(series?[label(s.group)]:[]),
      ...(model?[format(s.mean)]:[String(s.n),format(s.mean),format(s.sd),format(s.se)]),
      formatInterval(s)]);
    const number=type+p.number;
    if(scatter){
      const columns=[series||t("Sample","標本","样本"),"n",t("Mean X","X 平均","X 均值"),t("Mean Y","Y 平均","Y 均值"),"r",t("Slope","傾き","斜率"),t("Intercept","切片","截距")];
      const estimates=a.cells.map(s=>[s.group?label(s.group):t("All","全体","全部"),String(s.n),...[s.xMean,s.yMean,s.r,s.slope,s.intercept].map(v=>format(v))]);
      const numeric=[["data","x","y","group","n","trials","mean_x","mean_y","pearson_r","slope","intercept","filter","retained_level","validity"],
        ...a.cells.map(s=>[p.example?"simulated":"imported",c.x,c.y,s.group,s.n,s.trials,s.xMean,s.yMean,s.r,s.slope,s.intercept,c.filter,c.level,c.valid])];
      const legend=table?note+t(" X = "," X＝"," X＝")+x+t(", Y = ","、Y＝","，Y＝")+y+t(".","。","。"):note;
      return {title,number,note:legend,tag,label,missing,series,x,y,unit:1,numericStart:1,numeric,
        table:{number,title,headers:columns,rows:estimates,note:legend,lang:language}};
    }
    return {title,number,note,tag,label,missing,series,x,y:outcome,unit,contrast,interval,forest,
      table:{number,title,headers,rows:values,note,lang:language}};
  }
  globalThis.PsyLabels={entries,build,methodNote};
})();
